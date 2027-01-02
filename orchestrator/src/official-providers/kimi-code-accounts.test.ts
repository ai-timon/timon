/**
 * Kimi Code accounts signed in from Timon (`provider-kimi-code/lib/login.js`): the daemon plays the
 * plugin's `kimi login` driver, each account is a `KIMI_CODE_HOME` of its own, a mission and the plan
 * usage of an account read that folder, and the host's own sign-in keeps working as before.
 *
 * `kimi login` is a stand-in (`fake-kimi-login.mjs`), run by node with the environment the daemon built
 * for the real one: no real Kimi Code runs, the network is stubbed, and the daemon's `KIMI_CODE_HOME` is
 * a temporary folder, so nothing reads or writes a real `~/.kimi-code`.
 */
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawn as nodeSpawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
const HERE = dirname(fileURLToPath(import.meta.url));
const FAKE_LOGIN = join(HERE, '..', 'backends', 'acp', '__fixtures__', 'fake-kimi-login.mjs');

/** The daemon's own Kimi Code folder, the host's sign-in: a temporary one, never `~/.kimi-code`. */
const HOST_HOME = mkdtempSync(join(tmpdir(), 'timon-kimi-code-host-'));
process.env.KIMI_CODE_HOME = HOST_HOME;
process.on('exit', () => rmSync(HOST_HOME, { recursive: true, force: true }));

const { mountOfficialProviders, stubCliBinaries, buildUnderSeal } = await import('../../tests/helpers/official-providers.js');
await stubCliBinaries('kimi');
assert.ok((await mountOfficialProviders()).includes('provider-kimi-code'));
const registry = await import('../backends/registry.js');
const accounts = await import('../backends/accounts.js');
const { startAccountLogin, getAccountLogin, setLoginOptions, resetAccountLogins } = await import('../backends/account-login.js');
const { isUsageNotSignedInError } = await import('../backends/usage-error.js');
const { kimiLoginDriver, kimiIdentity } = await import('../../official-providers/provider-kimi-code/lib/login.js');
type BuildSpawnOpts = import('../backends/types.js').BuildSpawnOpts;
type Dialect = import('../backends/types.js').Dialect;

/** Every login the daemon started, with what it handed the CLI. */
const started: Array<{ cmd: string; args: string[]; env: NodeJS.ProcessEnv; cwd: string; child: ChildProcess }> = [];
setLoginOptions({
  // Windows keeps the system whitelist without case (`Path`): forced to 'linux' there, the login would lose it.
  platform: process.platform === 'win32' ? 'win32' : 'linux',
  promptTimeoutMs: 10_000,
  retainMs: 60_000,
  resolveBin: () => null,
  // The daemon's own process, argument list and environment, the program swapped for the stand-in.
  spawn: (cmd, args, opts) => {
    const child = nodeSpawn(process.execPath, [FAKE_LOGIN, ...args], { env: opts.env, cwd: opts.cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    started.push({ cmd, args, env: opts.env, cwd: opts.cwd, child });
    return child;
  },
});
test.after(() => { resetAccountLogins(); for (const { child } of started) child.kill(); });

/** Everything the daemon logs, to look for a token in it. */
const logged: string[] = [];
for (const level of ['log', 'warn', 'error', 'info'] as const) {
  const original = console[level];
  console[level] = (...parts: unknown[]) => { logged.push(parts.map(String).join(' ')); original(...parts); };
}

const initiator = { userId: 'user-kimi', binding: 'session-kimi' };

async function view(id: string, until: (state: string) => boolean): Promise<NonNullable<ReturnType<typeof getAccountLogin>>> {
  const deadline = Date.now() + 20_000;
  for (;;) {
    const current = getAccountLogin(id, initiator);
    if (current && until(current.state)) return current;
    if (Date.now() > deadline) throw new Error(`the flow of ${id} stayed ${current?.state ?? 'absent'}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
const waiting = (id: string) => view(id, (state) => state !== 'starting');
const settled = (id: string) => view(id, (state) => state === 'connected' || state === 'failed');

/** A Kimi Code account, signed in from Timon as `user` (the person approved the device page). */
async function signedIn(name: string, user: string): Promise<import('../backends/accounts.js').BackendAccountRow> {
  const row = accounts.createBackendAccount({ backend: 'kimi-code', name, ownerUserId: null });
  startAccountLogin(row, initiator);
  await waiting(row.id);
  writeFileSync(join(accounts.accountLoginStagingDir(row.id), 'approve'), user);
  const done = await settled(row.id);
  assert.equal(done.state, 'connected', `${name}: ${done.failure ?? ''}`);
  return accounts.getBackendAccount(row.id)!;
}

function opts(over: Partial<BuildSpawnOpts> = {}): BuildSpawnOpts {
  return {
    agentName: 'timon.kimi-code-accounts',
    systemPrompt: 'You are a Timon agent.',
    message: 'hello',
    resumeSession: null,
    cfg: { cwd: tmpdir(), permission_mode: 'acceptEdits' },
    missionId: `mission-${randomUUID().slice(0, 8)}`,
    ...over,
  };
}

/** The profile a launch on `id` carries (`kimi-code` or `kimi-code@<account>`), as the registry builds it. */
async function runtimeOf(id: string): Promise<import('../backends/types.js').ProfileRuntime> {
  const entry = registry.activeProfiles().find((candidate) => candidate.profile.id === id);
  assert.ok(entry, `${id} is in the registry`);
  return (await entry.runtimeFor()).runtime;
}

const TOKEN_RE = /fake-access-signature|fake-refresh/;

test('Kimi Code takes accounts: the plugin declares how `kimi login` signs one in', () => {
  assert.equal(registry.backendTakesAccounts('kimi-code'), true);
  const entry = registry.activeProfiles().find((candidate) => candidate.profile.id === 'kimi-code' && !candidate.account)!;
  assert.equal(registry.profileAccountsDeclaration(entry)?.login.promptKind, 'device-code');
  assert.equal(registry.profileAccountsDeclaration(entry)?.host, undefined, 'the host\'s sign-in stays Kimi\'s own folder');
});

test('the prompt is read from what `kimi login` writes, colours and all, and nothing else passes for one', () => {
  const output = '\nOpening browser for Kimi device login: \u001b[4mhttps://www.kimi.com/code/authorize_device?user_code=AB12-CD34\u001b[0m\n'
    + 'If the browser did not open, paste the URL above and enter code: \u001b[1mAB12-CD34\u001b[0m\n';
  assert.deepEqual(kimiLoginDriver.parse(output), {
    kind: 'device-code', url: 'https://www.kimi.com/code/authorize_device?user_code=AB12-CD34', code: 'AB12-CD34',
  });
  assert.equal(kimiLoginDriver.parse('Opening browser for Kimi device login: https://www.kimi.com/x\n'), null, 'the code is still to come');
  assert.equal(kimiLoginDriver.parse('Login failed: network error\n'), null);
});

test('a sign-in from Timon: `kimi login` in the staging folder, then the sign-in moves into the account\'s own folder', async () => {
  const before = logged.length;
  const row = accounts.createBackendAccount({ backend: 'kimi-code', name: 'Perso', ownerUserId: null });
  const staging = accounts.accountLoginStagingDir(row.id);
  startAccountLogin(row, initiator);
  const call = started.at(-1)!;
  assert.deepEqual(call.args, ['login']);
  assert.equal(call.cwd, staging);
  assert.equal(call.env.KIMI_CODE_HOME, staging, 'the CLI signs in in the staging folder, never the host\'s');
  assert.equal(call.env.KIMI_CODE_NO_AUTO_UPDATE, '1');

  const prompt = await waiting(row.id);
  assert.equal(prompt.state, 'waiting');
  assert.deepEqual(prompt.prompt, { kind: 'device-code', url: 'https://www.kimi.com/code/authorize_device?user_code=KIMI-7Q2X', code: 'KIMI-7Q2X' });

  writeFileSync(join(staging, 'approve'), 'kimi-user-ada');
  const done = await settled(row.id);
  assert.equal(done.state, 'connected');
  assert.equal(done.identity, 'kimi-user-ada', 'the Kimi user id the token names');
  assert.equal(accounts.getBackendAccount(row.id)?.identity_label, 'kimi-user-ada');

  const dir = accounts.accountConfigDir(row.id);
  assert.ok(existsSync(join(dir, 'credentials', 'kimi-code.json')), 'the token is in the account\'s folder');
  assert.ok(existsSync(join(dir, 'config.toml')), 'with the configuration `kimi login` wrote');
  assert.ok(existsSync(join(dir, 'region')));
  assert.equal(existsSync(staging), false, 'no copy survives the flow');
  assert.equal(existsSync(join(HOST_HOME, 'credentials')), false, 'the host\'s folder is untouched');
  if (process.platform !== 'win32') {
    assert.equal(statSync(join(dir, 'credentials', 'kimi-code.json')).mode & 0o777, 0o600);
    assert.equal(statSync(join(dir, 'credentials')).mode & 0o777, 0o700);
  }
  // Nothing of the token leaves: not the flow the browser polls, not the account, not a log.
  assert.doesNotMatch(JSON.stringify(done), TOKEN_RE);
  assert.doesNotMatch(JSON.stringify(accounts.getBackendAccount(row.id)), TOKEN_RE);
  assert.doesNotMatch(logged.slice(before).join('\n'), TOKEN_RE);

  const instance = registry.activeProfiles().find((entry) => entry.profile.id === `kimi-code@${row.id}`);
  assert.ok(instance, 'the account is an instance of Kimi Code');
  assert.equal(instance!.account?.name, 'Perso');
});

test('a code the person refuses, or one Kimi lets expire, fails the flow and installs nothing', async () => {
  const row = accounts.createBackendAccount({ backend: 'kimi-code', name: 'Refused', ownerUserId: null });
  startAccountLogin(row, initiator);
  await waiting(row.id);
  writeFileSync(join(accounts.accountLoginStagingDir(row.id), 'deny'), '');
  const done = await settled(row.id);
  assert.equal(done.state, 'failed');
  assert.equal(done.failure, 'cli_failed', '`kimi login` exits 1 on "Login cancelled"');
  assert.equal(existsSync(join(accounts.accountConfigDir(row.id), 'credentials')), false);
  assert.equal(accounts.getBackendAccount(row.id)?.identity_key, null);
});

test('a flow nobody approves expires, and its `kimi login` is stopped', async () => {
  setLoginOptions({ ttlMs: () => 300 });
  try {
    const row = accounts.createBackendAccount({ backend: 'kimi-code', name: 'Late', ownerUserId: null });
    startAccountLogin(row, initiator);
    const { child } = started.at(-1)!;
    const done = await settled(row.id);
    assert.equal(done.state, 'failed');
    assert.equal(done.failure, 'expired');
    const deadline = Date.now() + 10_000;
    while (child.exitCode === null && child.signalCode === null && Date.now() < deadline) await new Promise((r) => setTimeout(r, 20));
    assert.ok(child.exitCode !== null || child.signalCode !== null, 'the CLI is not left polling');
    assert.equal(existsSync(join(accounts.accountConfigDir(row.id), 'credentials')), false);
  } finally {
    setLoginOptions({ ttlMs: (_backend, declared) => declared ?? 10 * 60_000 });
  }
});

test('two accounts stay apart, and the same Kimi user under a second name is refused', async () => {
  const one = await signedIn('One', 'kimi-user-one');
  const two = await signedIn('Two', 'kimi-user-two');
  const dirOne = accounts.accountConfigDir(one.id);
  const dirTwo = accounts.accountConfigDir(two.id);
  assert.notEqual(dirOne, dirTwo);
  assert.equal(kimiIdentity(dirOne)?.label, 'kimi-user-one');
  assert.equal(kimiIdentity(dirTwo)?.label, 'kimi-user-two');
  assert.notEqual(one.identity_key, two.identity_key);

  const again = accounts.createBackendAccount({ backend: 'kimi-code', name: 'Again', ownerUserId: null });
  startAccountLogin(again, initiator);
  await waiting(again.id);
  writeFileSync(join(accounts.accountLoginStagingDir(again.id), 'approve'), 'kimi-user-one');
  const done = await settled(again.id);
  assert.equal(done.failure, 'duplicate');
  assert.equal(existsSync(join(accounts.accountConfigDir(again.id), 'credentials')), false);
});

test('signing out removes the account\'s stored token, every region\'s', async () => {
  const row = await signedIn('Leaving', 'kimi-user-leaving');
  const dir = accounts.accountConfigDir(row.id);
  writeFileSync(join(dir, 'credentials', 'kimi-code-env-0123456789abcdef.json'), '{}');
  writeFileSync(join(dir, 'credentials', 'unrelated.json'), '{}');
  await kimiLoginDriver.signOut(dir, async () => ({ code: 0, stdout: '' }));
  assert.equal(kimiIdentity(dir), null);
  assert.equal(existsSync(join(dir, 'credentials', 'kimi-code.json')), false);
  assert.equal(existsSync(join(dir, 'credentials', 'kimi-code-env-0123456789abcdef.json')), false);
  assert.ok(existsSync(join(dir, 'credentials', 'unrelated.json')), 'only Kimi Code\'s own token files');
});

test('install refuses a staging folder `kimi login` left without a token', () => {
  const staging = mkdtempSync(join(tmpdir(), 'timon-kimi-code-staging-'));
  const dest = mkdtempSync(join(tmpdir(), 'timon-kimi-code-dest-'));
  try {
    writeFileSync(join(staging, 'config.toml'), '');
    assert.throws(() => kimiLoginDriver.install(staging, dest), /no Kimi Code sign-in/);
    assert.equal(existsSync(join(dest, 'config.toml')), false);
  } finally {
    rmSync(staging, { recursive: true, force: true });
    rmSync(dest, { recursive: true, force: true });
  }
});

test('a mission on the second account runs on its folder, and the fence opens that folder only', async () => {
  const first = await signedIn('Fence one', 'kimi-user-fence-one');
  const second = await signedIn('Fence two', 'kimi-user-fence-two');
  const spawn = await buildUnderSeal(`kimi-code@${second.id}`, opts());
  assert.deepEqual(spawn.args, ['acp']);
  assert.equal(spawn.env.KIMI_CODE_HOME, accounts.accountConfigDir(second.id), 'the account\'s folder, not the daemon\'s KIMI_CODE_HOME');
  assert.equal(spawn.env.KIMI_CODE_NO_AUTO_UPDATE, '1');

  if (process.platform === 'win32') return; // The fence below uses POSIX fixtures: no fence runs on Windows.
  const { resolveFence, fenceAccess } = await import('../host/isolation.js');
  const { TimonConfigSchema } = await import('../config/schema.js');
  const H = '/home/tester';
  const TH = `${H}/.timon`;
  const fence = resolveFence(TimonConfigSchema.parse({}), {
    timonHome: TH, home: H, platform: 'linux', backend: 'kimi-code', account: second.id, cwd: `${H}/code/app`,
    missionId: 'aaaaaaaa-0000-4000-8000-000000000003', timonHomeEntries: [], realpath: (path: string) => path,
  });
  const writes = (path: string) => fenceAccess(fence, path).write;
  assert.equal(writes(`${TH}/backend-accounts/${second.id}/credentials/kimi-code.json`), true, 'the account\'s folder is writable');
  assert.equal(fenceAccess(fence, `${TH}/backend-accounts/${first.id}/credentials/kimi-code.json`).read, false, 'the other account\'s is closed');
  assert.equal(writes(`${H}/.kimi-code/credentials/kimi-code.json`), false, 'the host\'s sign-in stays read-only');
});

test('the host\'s own sign-in is unchanged: the base profile follows the daemon\'s KIMI_CODE_HOME', async () => {
  const spawn = await buildUnderSeal('kimi-code', opts());
  assert.equal(spawn.env.KIMI_CODE_HOME, HOST_HOME);
  assert.equal(spawn.env.KIMI_CODE_NO_AUTO_UPDATE, '1');
});

/* ── Plan usage, per account ─────────────────────────────────────────── */

function stubUsage(t: TestContext): string[] {
  const asked: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_input: string | URL | Request, init?: RequestInit) => {
    const bearer = new Headers(init?.headers).get('authorization') ?? '';
    // Whose quota it is: the user id the stand-in put in the token's claims.
    const claims = JSON.parse(Buffer.from(bearer.replace(/^Bearer /, '').split('.')[1] ?? '', 'base64url').toString('utf8')) as { user_id: string };
    asked.push(claims.user_id);
    const used = claims.user_id.endsWith('-full') ? 1 : 0.2;
    return Response.json({ usages: { limit_5h: { used_ratio: used, reset_time: '2026-12-31T00:00:00Z' } } });
  });
  return asked;
}

test('each account reports its own quotas, so a full one can hand over to the next', async (t) => {
  const asked = stubUsage(t);
  const full = await signedIn('Quota full', 'kimi-user-full');
  const open = await signedIn('Quota open', 'kimi-user-open');
  const dialect = registry.getDialect('kimi-code') as Dialect;
  const fullUsage = await dialect.accountUsage!(await runtimeOf(`kimi-code@${full.id}`), { force: true });
  const openUsage = await dialect.accountUsage!(await runtimeOf(`kimi-code@${open.id}`), { force: true });
  assert.equal(fullUsage?.windows.five_hour?.utilization, 100);
  assert.equal(openUsage?.windows.five_hour?.utilization, 20);
  assert.deepEqual(asked, ['kimi-user-full', 'kimi-user-open'], 'each read with its own account\'s token');
});

test('an account not signed in reports so, even when the host is signed in; the host reads its own folder', async (t) => {
  const asked = stubUsage(t);
  mkdirSync(join(HOST_HOME, 'credentials'), { recursive: true });
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  writeFileSync(join(HOST_HOME, 'credentials', 'kimi-code.json'), JSON.stringify({
    access_token: `${part({ alg: 'none' })}.${part({ user_id: 'kimi-user-host' })}.sig`, expires_at: Date.now() / 1000 + 3600,
  }));
  try {
    const empty = accounts.createBackendAccount({ backend: 'kimi-code', name: 'Empty', ownerUserId: null });
    const dialect = registry.getDialect('kimi-code') as Dialect;
    await assert.rejects(dialect.accountUsage!(await runtimeOf(`kimi-code@${empty.id}`), { force: true }), (error) => isUsageNotSignedInError(error));
    await dialect.accountUsage!(await runtimeOf('kimi-code'), { force: true });
    assert.deepEqual(asked, ['kimi-user-host'], 'the host\'s own folder, as before accounts existed');
  } finally {
    rmSync(join(HOST_HOME, 'credentials'), { recursive: true, force: true });
  }
});
