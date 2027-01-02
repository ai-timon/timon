/**
 * Kimi Code as the release's official provider (`official-providers/provider-kimi-code`): what its row and
 * its manifest declare, the command line, the profile, the sign-in sentence, the session opened through the
 * backend (permissions on the card, the agent's own modes, Timon's MCP servers), the model probe and the
 * version floor. Always against scripted stand-ins, never a real `kimi`: what the agent announces is
 * written down in `provider-kimi-code/lib/agent.js` (Kimi Code 0.27.0 and 2.10.1; the 2.10.1 models and
 * thinking levels are the stand-in `fake-kimi-code-agent.mjs`). It sits beside the `kimi` profile
 * (Claude Code on Moonshot's API, `kimi.test.ts`), which keeps its own id, program and folder. The trust
 * of a real launch is in `acp-trust.test.ts`, the generic ACP contract in `acp.test.ts`.
 */
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn as nodeSpawn } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
process.env.PORT = '3010';
const HERE = dirname(fileURLToPath(import.meta.url));
const FAKE = join(HERE, '..', 'backends', 'acp', '__fixtures__', 'fake-acp-agent.mjs');
/** Kimi Code 2.10.1 as its ACP server answers: models, per-model thinking levels, retired models. */
const FAKE_KIMI = join(HERE, '..', 'backends', 'acp', '__fixtures__', 'fake-kimi-code-agent.mjs');
const posix = process.platform !== 'win32';

/**
 * A `kimi` on the PATH that runs the Kimi Code stand-in, and has it write the arguments and the update
 * switch it was started with next to itself. A shell script, hence POSIX only; elsewhere an empty
 * stand-in makes the profile exist.
 */
const BIN = mkdtempSync(join(tmpdir(), 'timon-kimi-code-bin-'));
process.on('exit', () => rmSync(BIN, { recursive: true, force: true }));
const ARGV_FILE = join(BIN, 'argv.json');
const KIMI_MODES = ['default', 'plan', 'auto', 'yolo'];
if (posix) {
  writeFileSync(join(BIN, 'kimi'), [
    '#!/bin/sh',
    'if [ "$1" = "--version" ]; then echo 2.10.1; exit 0; fi',
    `FAKE_KIMI_ARGV_FILE="${ARGV_FILE}" exec "${process.execPath}" "${FAKE_KIMI}" "$@"`,
    '',
  ].join('\n'));
  chmodSync(join(BIN, 'kimi'), 0o755);
} else {
  writeFileSync(join(BIN, 'kimi.cmd'), '');
}
process.env.PATH = `${BIN}${delimiter}${process.env.PATH ?? ''}`;

const { mountOfficialProviders, buildUnderSeal } = await import('../../tests/helpers/official-providers.js');
assert.ok((await mountOfficialProviders()).includes('provider-kimi-code'));
const { activeProfiles, backendTakesHttpMcp, backendTrust, getDialect, isProductBackend, profileDeclarations, registeredBackendOwners } = await import('../backends/registry.js');
const { getBackend } = await import('../backends/index.js');
const { BUILTIN_DECLARATIONS } = await import('../backends/builtin-declarations.js');
const { openLaunchSeal, closeLaunchSeal } = await import('../backends/launch-seal.js');
const { KIMI_CODE_AGENT, KIMI_SIGN_IN, KIMI_SUPPORTED_MODES, kimiCompactNotice } = await import('../../official-providers/provider-kimi-code/lib/agent.js');
const { KIMI_CODE_PROFILE } = await import('../../official-providers/provider-kimi-code/lib/profile.js');
const { withMinimumVersion } = await import('../../official-providers/provider-kimi-code/lib/version.js');
type BuildSpawnOpts = import('../backends/types.js').BuildSpawnOpts;
type NormalizedEvent = import('../backends/types.js').NormalizedEvent;
type Dialect = import('../backends/types.js').Dialect;
type NativeProviderDefinition = import('../backends/engine/definition.js').NativeProviderDefinition;

const dialect = (): Dialect => getDialect('kimi-code') as Dialect;

function opts(over: Partial<BuildSpawnOpts> = {}, cfg: Partial<BuildSpawnOpts['cfg']> = {}): BuildSpawnOpts {
  return {
    agentName: 'timon.kimi-code-test',
    systemPrompt: 'You are a Timon agent.',
    message: 'hello',
    resumeSession: null,
    cfg: { cwd: tmpdir(), permission_mode: 'acceptEdits', ...cfg },
    missionId: `mission-${Math.random().toString(36).slice(2, 10)}`,
    ...over,
  };
}

/** A session on `kimi-code` through the backend, a scripted agent behind its pipes (the generic one by default). */
function open(cfg: Partial<BuildSpawnOpts['cfg']> = {}, env: Record<string, string> = {}, agent = FAKE, over: Partial<BuildSpawnOpts> = {}) {
  const child = nodeSpawn(process.execPath, [agent], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  child.stderr.resume();
  const events: NormalizedEvent[] = [];
  const asks: unknown[] = [];
  const spawn = opts(over, cfg);
  const seal = openLaunchSeal(spawn.missionId, 'kimi-code', spawn, () => 'issued-token');
  const driver = getBackend('kimi-code').openSession!({
    io: { stdin: child.stdin, stdout: child.stdout },
    spawn,
    host: {
      emit: (ev) => { events.push(ev); },
      requestPermission: async (req) => { asks.push(req); return { allow: true }; },
    },
  });
  return { driver, events, asks, close: () => { driver.close(); child.kill('SIGKILL'); closeLaunchSeal(seal); } };
}

function said(events: NormalizedEvent[]): string {
  return events.filter((e) => e.type === 'assistant_delta').map((e) => (e.payload as { text: string }).text).join('');
}

test('registered by its own plugin under the `kimi-code` id, as one of the release\'s own providers', () => {
  assert.equal(registeredBackendOwners().dialects['kimi-code'], 'provider-kimi-code');
  assert.equal(backendTrust('kimi-code'), 'official');
  assert.equal(isProductBackend('kimi-code'), true);
});

test('the `kimi` profile stays Claude Code on Moonshot\'s API, with its own folder', () => {
  const kimi = activeProfiles().find((candidate) => candidate.profile.id === 'kimi');
  if (kimi) assert.notEqual(kimi.profile.dialect, 'kimi-code');
  assert.deepEqual(BUILTIN_DECLARATIONS.kimi?.credentialDirs, ['.kimi']);
  assert.notEqual(BUILTIN_DECLARATIONS.kimi?.signInCommand, 'kimi login');
});

test('a session-driven, resumable agent that asks Timon before its tool uses, with stdio MCP servers only', () => {
  const d = dialect();
  assert.equal(d.persistentProcess, true);
  assert.equal(d.finishMissionOnExit, true);
  assert.equal(d.sessionResumable, true);
  assert.equal(d.sessionStore, 'global');
  assert.equal(d.permissionModel, 'protocol');
  assert.equal(d.permissionsByAgent?.('kimi-code') ?? false, false, 'in `default` Kimi Code sends session/request_permission');
  assert.equal(typeof d.discoverModels, 'function');
  assert.equal(d.localEnv, undefined, 'no user file may set a variable on this dialect');
  // Kimi Code announces HTTP servers too; the ACP driver declares the stdio ones only.
  assert.equal(backendTakesHttpMcp('kimi-code'), false);
});

test('the manifest is the one place the program, its identity and the sign-in folder are written', () => {
  const manifest = JSON.parse(readFileSync(join(HERE, '..', '..', 'official-providers', 'provider-kimi-code', 'package.json'), 'utf8')) as {
    timon: { provider: { binaries: Array<{ name: string; identity?: { args?: string[]; pattern: string } }>; credentialDirs: string[] } };
  };
  const declared = profileDeclarations('kimi-code');
  assert.deepEqual(declared?.binary?.names, ['kimi']);
  assert.deepEqual(declared?.credentialDirs, ['.kimi-code']);
  assert.deepEqual(manifest.timon.provider.binaries.map((b) => b.name), ['kimi'], 'the program the operator authorizes');
  assert.deepEqual(manifest.timon.provider.credentialDirs, ['.kimi-code']);

  // The older Python kimi-cli installs a `kimi` too: only Kimi Code's ACP help names `kimi-code`.
  const identity = manifest.timon.provider.binaries[0]!.identity;
  assert.deepEqual(identity?.args, ['acp', '--help']);
  assert.match('Run kimi-code as an Agent Client Protocol (ACP) server over stdio.', new RegExp(identity!.pattern));

  const product = BUILTIN_DECLARATIONS['kimi-code']!;
  const publicOnly = JSON.parse(JSON.stringify(product.binary, (key, value) => (key === 'standaloneInstaller' ? undefined : value)));
  assert.deepEqual(JSON.parse(JSON.stringify(declared?.binary)), publicOnly, 'the plugin declares what the product reads');
  assert.deepEqual(product.binary?.identity, identity, 'the product and the operator check the same identity');
  assert.deepEqual(product.binary?.install, { any: { kind: 'npm', package: '@moonshot-ai/kimi-code' } });
  assert.match(product.binary?.standaloneInstaller?.posix ?? '', /^curl -fsSL https:\/\/code\.kimi\.ai\/kimi-code\/install\.sh \| bash$/);
  assert.match(product.binary?.standaloneInstaller?.windows ?? '', /^irm https:\/\/code\.kimi\.ai\/kimi-code\/install\.ps1 \| iex$/);
  assert.deepEqual(product.binary?.searchDirs, { any: ['~/.kimi-code/bin'] }, 'where the installers write kimi');
  // npm `latest` is a 2.x: a 0.x is offered the update, a 2.x is not flagged as unsupported.
  assert.deepEqual(product.updateCheck, { latest: { npm: '@moonshot-ai/kimi-code' }, supportedMajor: 2 });
  assert.equal(product.installDocs, 'https://moonshotai.github.io/kimi-code/');
});

test('signing in is `kimi login`, the Kimi account, never an API key Timon would hold', () => {
  assert.equal(BUILTIN_DECLARATIONS['kimi-code']?.signInCommand, 'kimi login');
  assert.equal(KIMI_CODE_AGENT.signIn?.fallback, KIMI_SIGN_IN);
  assert.equal(KIMI_CODE_AGENT.signIn?.byMethod?.login, KIMI_SIGN_IN, 'the one method Kimi Code announces');
  assert.match(KIMI_SIGN_IN, /`kimi login`.*under the account that runs Timon/);
  assert.doesNotMatch(JSON.stringify(KIMI_CODE_AGENT.signIn), /API_KEY/);
  assert.equal(KIMI_CODE_AGENT.authenticateWith, undefined, '`authenticate login` only checks a token `kimi login` stored');
});

test('the profile names its program, pins the verified version, invents no model and turns the self-update off', () => {
  const entry = activeProfiles().find((candidate) => candidate.profile.id === 'kimi-code');
  assert.ok(entry, 'the profile exists once its CLI is found');
  assert.equal(KIMI_CODE_PROFILE.dialect, 'kimi-code');
  assert.equal(KIMI_CODE_PROFILE.label, 'Kimi Code');
  assert.equal(KIMI_CODE_PROFILE.vendor, 'Moonshot');
  assert.equal(KIMI_CODE_PROFILE.brand, 'moonshot', 'the logo the `kimi` profile already carries');
  assert.equal(KIMI_CODE_PROFILE.requiredBinary, 'kimi');
  assert.equal(KIMI_CODE_PROFILE.minCliVersion, '0.27.0');
  assert.equal(KIMI_CODE_PROFILE.defaultModel, null);
  assert.deepEqual(KIMI_CODE_PROFILE.models, []);
  // The switch and a moved folder are added around the launch (`env.js`): a profile with an environment
  // of its own would be offered no account.
  assert.equal(KIMI_CODE_PROFILE.env, undefined);
  assert.equal(KIMI_CODE_PROFILE.envFrom, undefined);
  assert.match(KIMI_CODE_PROFILE.subscription?.note ?? '', /`kimi login`/);
});

test('buildSpawn: every mission is `kimi acp`; nothing goes on stdin or argv, the mode rides on the session', async () => {
  for (const mode of ['plan', 'default', 'acceptEdits', 'dontAsk', 'bypassPermissions', undefined]) {
    const o = opts({}, { permission_mode: mode });
    const spawn = await buildUnderSeal('kimi-code', o);
    assert.match(spawn.cmd, /kimi/);
    assert.deepEqual(spawn.args, ['acp'], String(mode));
    assert.equal(spawn.initialStdin, null);
    assert.equal(spawn.cwd, o.cfg.cwd);
    assert.equal(spawn.env.KIMI_CODE_NO_AUTO_UPDATE, '1', String(mode));
    assert.ok(!spawn.args.some((a) => a.includes(o.systemPrompt) || a.includes(o.message)));
  }
});

/* ── A Kimi Code folder moved with KIMI_CODE_HOME ──────────────────────── */

/** Runs `body` with the daemon's `KIMI_CODE_HOME` pointing at a fresh folder outside the home. */
async function withMovedKimiHome(body: (moved: string) => Promise<void>): Promise<void> {
  const moved = mkdtempSync(join(tmpdir(), 'timon-kimi-code-home-'));
  process.env.KIMI_CODE_HOME = moved;
  try {
    await body(moved);
  } finally {
    delete process.env.KIMI_CODE_HOME;
    rmSync(moved, { recursive: true, force: true });
  }
}

test('a mission finds its sign-in where KIMI_CODE_HOME moved it, and the default folder when it is unset', async () => {
  await withMovedKimiHome(async (moved) => {
    const spawn = await buildUnderSeal('kimi-code', opts());
    assert.equal(spawn.env.KIMI_CODE_HOME, moved);
    assert.equal(spawn.env.KIMI_CODE_NO_AUTO_UPDATE, '1', 'the profile\'s own variables stay');
  });
  const spawn = await buildUnderSeal('kimi-code', opts());
  assert.equal(spawn.env.KIMI_CODE_HOME, undefined, 'unset, Kimi Code falls back to `~/.kimi-code` itself');
});

test('KIMI_CODE_HOME widens neither the fence nor the mask: they keep `~/.kimi-code`, even for the home folder itself', async () => {
  const { backendHomeStateDirs, resolveIsolation } = await import('../host/isolation.js');
  const { TimonConfigSchema } = await import('../config/schema.js');
  const home = mkdtempSync(join(tmpdir(), 'timon-kimi-code-user-'));
  try {
    for (const value of [join(home, 'elsewhere'), home, dirname(home)]) {
      process.env.KIMI_CODE_HOME = value;
      // The built-in table and the declaration both name the folder: once or twice, it is the only one.
      assert.deepEqual([...new Set(backendHomeStateDirs('kimi-code', home))], [join(home, '.kimi-code')], value);
      const other = resolveIsolation(TimonConfigSchema.parse({}), { home, backend: 'claude' });
      assert.ok(other.deny.includes(join(home, '.kimi-code')), 'another backend\'s mission still has Kimi Code\'s folder masked');
      assert.ok(!other.deny.some((path) => path === value), 'the variable is never read as a folder to mask');
      const own = resolveIsolation(TimonConfigSchema.parse({}), { home, backend: 'kimi-code' });
      assert.ok(!own.deny.includes(join(home, '.kimi-code')), 'a Kimi Code mission keeps its own folder');
    }
  } finally {
    delete process.env.KIMI_CODE_HOME;
    rmSync(home, { recursive: true, force: true });
  }
});

test('Auto is not offered: Kimi Code\'s own auto runs everything, with no judge behind it', () => {
  const definition = getBackend('kimi-code');
  assert.deepEqual([...KIMI_SUPPORTED_MODES], ['plan', 'default', 'acceptEdits', 'dontAsk', 'bypassPermissions']);
  assert.equal(KIMI_SUPPORTED_MODES.includes('auto'), false);
  const supported = (definition as unknown as { permission?: { supportedModes?: readonly string[] } }).permission?.supportedModes;
  if (supported) assert.deepEqual([...supported], [...KIMI_SUPPORTED_MODES]);
  assert.equal(Object.values(KIMI_CODE_AGENT.sessionModes ?? {}).includes('auto'), false, 'no Timon mode reaches Kimi\'s auto');
});

test('through the backend: Kimi Code asks, Timon\'s card answers', async () => {
  const s = open();
  try {
    const info = await s.driver.start();
    assert.equal(info.capabilities.permissionsByAgent, undefined);
    s.events.length = 0;
    await s.driver.prompt('perm');
    assert.equal(s.asks.length, 1);
    assert.equal(said(s.events), 'selected:allow');
  } finally {
    s.close();
  }
});

test('the session mode follows its table, by ids Kimi Code announces in its `mode` config option', async () => {
  assert.deepEqual({ ...KIMI_CODE_AGENT.sessionModes }, {
    plan: 'plan', default: 'default', acceptEdits: 'default', dontAsk: 'default', bypassPermissions: 'yolo',
  });
  for (const [mode, id] of Object.entries(KIMI_CODE_AGENT.sessionModes ?? {})) assert.ok(KIMI_MODES.includes(id as string), `${mode} → ${id}`);
  // The generic stand-in announces `default`, `plan` and `accept-edits` as a `mode` config option: a mapped
  // mode it does not announce (`yolo`) keeps the one the session opened in.
  const cases = [
    ['plan', 'mode:plan via:set_config_option'],
    ['default', /^mode:default /],
    ['acceptEdits', /^mode:default /],
    ['bypassPermissions', /^mode:default /],
  ] as const;
  for (const [mode, expected] of cases) {
    const s = open({ permission_mode: mode }, { FAKE_ACP_MODES: 'config' });
    try {
      await s.driver.start();
      s.events.length = 0;
      await s.driver.prompt('mode');
      if (typeof expected === 'string') assert.equal(said(s.events), expected, mode);
      else assert.match(said(s.events), expected, mode);
    } finally {
      s.close();
    }
  }
});

test('the session declares Timon\'s two MCP servers over stdio', async () => {
  const s = open();
  try {
    await s.driver.start();
    s.events.length = 0;
    await s.driver.prompt('mcp');
    const servers = JSON.parse(said(s.events)) as Array<{ name: string; command: string; type?: string }>;
    assert.deepEqual(servers.map((x) => x.name), ['timon', 'timon_ask']);
    for (const server of servers) assert.equal(server.command, 'node', server.name);
  } finally {
    s.close();
  }
});

test('an agent that is not signed in names `kimi login`', async () => {
  const s = open({}, { FAKE_ACP_AUTH: '1' });
  try {
    await assert.rejects(() => s.driver.start(), /run `kimi login` in a terminal on this machine/);
  } finally {
    s.close();
  }
});

test('the model list comes from the agent\'s own `session/new`, started with the same command line', { skip: !posix }, async () => {
  const entry = activeProfiles().find((candidate) => candidate.profile.id === 'kimi-code')!;
  const resolved = await entry.runtimeFor();
  const found = await dialect().discoverModels!(resolved.runtime);
  assert.deepEqual(Object.fromEntries(found.map((model) => (typeof model === 'string' ? [model, null] : [model.slug, model.supportedReasoningLevels ?? null]))), KIMI_LEVELS);
  assert.deepEqual(JSON.parse(readFileSync(ARGV_FILE, 'utf8')), { argv: ['acp'], noAutoUpdate: '1', home: null }, 'the probe updates nothing either');
});

/* ── Thinking levels and retired models (Kimi Code 2.10.1) ──────────────── */

/** The levels Kimi Code 2.10.1 accepts on each model of the account: `on` alone on K2.7 Code Highspeed. */
const KIMI_LEVELS = {
  'kimi-code/k3': ['low', 'high', 'max'],
  'kimi-code/k3-256k': ['low', 'high', 'max'],
  'kimi-code/k3.1-pro': ['low', 'high', 'max'],
  'kimi-code/k3.1-pro-highspeed': ['low', 'high', 'max'],
  'kimi-code/kimi-for-coding': ['low', 'high', 'max'],
  'kimi-code/kimi-for-coding-highspeed': ['on'],
};

/** The model probe of the ACP runtime against the Kimi Code stand-in, on any system. */
async function probeKimi(profileId: string, env: Record<string, string> = {}) {
  const { discoverAcpModels } = await import('../backends/acp/models.js');
  return discoverAcpModels({
    command: 'kimi',
    profileId,
    open: async () => {
      const child = nodeSpawn(process.execPath, [FAKE_KIMI], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...env } });
      child.stderr.resume();
      child.stdin.on('error', () => undefined);
      const listeners = new Set<(chunk: Uint8Array) => void>();
      child.stdout.on('data', (chunk: Buffer) => { for (const listener of [...listeners]) listener(chunk); });
      const exited = new Promise<void>((resolve) => { child.once('exit', () => resolve()); });
      return {
        cwd: tmpdir(),
        write: (data: string) => { child.stdin.write(data); },
        onData: (listener: (chunk: Uint8Array) => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
        exited,
        stderr: () => '',
        async stop() { child.kill('SIGKILL'); await exited; },
      };
    },
  });
}

test('each Kimi Code model gets its own thinking levels, not the one the previous model left selected', async () => {
  // Kimi Code keeps the level across a model change and lists it on the new model even when it lacks
  // it: `max` from K2.8 Preview shows on K2.7 Code Highspeed, which refuses it.
  const found = await probeKimi('kimi-code-levels');
  assert.deepEqual(Object.fromEntries(found.map((model) => [model.slug, model.supportedReasoningLevels ?? null])), KIMI_LEVELS);
});

test('the probe deletes the session it opened in Kimi Code\'s history, once every level is read', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'timon-kimi-calls-')), 'calls.json');
  try {
    const found = await probeKimi('kimi-code-delete', { FAKE_KIMI_CALLS_FILE: file });
    // A session deleted too early would refuse the model switches, and the levels would be lost.
    assert.deepEqual(Object.fromEntries(found.map((model) => [model.slug, model.supportedReasoningLevels ?? null])), KIMI_LEVELS);
    const calls = JSON.parse(readFileSync(file, 'utf8')) as string[];
    assert.equal(calls.at(-1), 'delete session-kimi-code');
    assert.equal(calls.filter((call) => call.startsWith('delete ') || call.startsWith('close ')).length, 1);
  } finally {
    rmSync(dirname(file), { recursive: true, force: true });
  }
});

test('the models Kimi Code names as retiring stay offered while it lists them, and go when it stops', async () => {
  const listed = await probeKimi('kimi-code-retiring');
  // Under Kimi Code's own name, so the picker says "Retiring" in its words.
  assert.equal(listed.find((model) => model.slug === 'kimi-code/k3')?.label, 'K3 (Retiring Dec 18)');
  const retired = await probeKimi('kimi-code-retired', { FAKE_KIMI_RETIRED: '1' });
  assert.deepEqual(retired.map((model) => model.slug).filter((slug) => slug.startsWith('kimi-code/k3-') || slug === 'kimi-code/k3'), []);
});

/** A session on the Kimi Code stand-in; `state` and `calls` are its own reports. */
async function kimiSession(cfg: Partial<BuildSpawnOpts['cfg']>, env: Record<string, string> = {}) {
  const s = open(cfg, env, FAKE_KIMI);
  try {
    await s.driver.start();
    const refused = s.events.filter((e) => e.type === 'model_not_applied').map((e) => e.payload as Record<string, unknown>);
    s.events.length = 0;
    await s.driver.prompt('calls');
    const calls = JSON.parse(said(s.events)) as string[];
    s.events.length = 0;
    await s.driver.prompt('state');
    return { calls, state: said(s.events), refused };
  } finally {
    s.close();
  }
}

test('the agent\'s write folders join the Kimi Code session, normalised; its read folders stay out', async () => {
  const root = tmpdir();
  const s = open({}, {}, FAKE_KIMI, {
    extraDirs: [
      { path: `${join(root, 'kimi-shared', 'sub', '..')}${sep}`, mode: 'write' },
      { path: join(root, 'kimi-reference'), mode: 'read' },
    ],
  });
  try {
    await s.driver.start();
    s.events.length = 0;
    await s.driver.prompt('dirs');
    assert.deepEqual(JSON.parse(said(s.events)), [join(root, 'kimi-shared')]);
  } finally {
    s.close();
  }

  const none = open({}, {}, FAKE_KIMI, { extraDirs: [{ path: join(root, 'kimi-reference'), mode: 'read' }] });
  try {
    await none.driver.start();
    none.events.length = 0;
    await none.driver.prompt('dirs');
    assert.equal(JSON.parse(said(none.events)), 'absent', 'no write folder: the field is left out');
  } finally {
    none.close();
  }
});

/* ── The plan review (ExitPlanMode) ───────────────────────────────────── */

const { PLAN_APPROVE_LABEL, PLAN_REJECT_LABEL } = await import('../backends/acp/extensions.js');
type SessionAskRequest = import('../backends/types.js').SessionAskRequest;
type SessionAskOutcome = import('../backends/types.js').SessionAskOutcome;

/**
 * One turn on the Kimi Code stand-in, its cards answered by `ask` (no `ask`: no card channel). Reports what
 * Kimi got, the cards shown, the Allow/Deny cards and what was told after the turn.
 */
async function askKimi(
  prompt: string,
  permission_mode: string,
  ask?: (req: SessionAskRequest) => Promise<SessionAskOutcome>,
) {
  const child = nodeSpawn(process.execPath, [FAKE_KIMI], { stdio: ['pipe', 'pipe', 'pipe'], env: process.env });
  child.stderr.resume();
  const events: NormalizedEvent[] = [];
  const cards: SessionAskRequest[] = [];
  const grants: unknown[] = [];
  const told: string[] = [];
  const spawn = opts({}, { permission_mode });
  const seal = openLaunchSeal(spawn.missionId, 'kimi-code', spawn, () => 'issued-token');
  const driver = getBackend('kimi-code').openSession!({
    io: { stdin: child.stdin, stdout: child.stdout },
    spawn,
    host: {
      emit: (ev) => { events.push(ev); },
      requestPermission: async (req) => { grants.push(req); return { allow: true }; },
      tellAfterTurn: (text) => { told.push(text); },
      ...(ask ? { ask: async (req: SessionAskRequest) => { cards.push(req); return ask(req); } } : {}),
    },
  });
  try {
    await driver.start();
    events.length = 0;
    await driver.prompt(prompt);
    return { got: said(events), cards, grants, told };
  } finally {
    driver.close();
    child.kill('SIGKILL');
    closeLaunchSeal(seal);
  }
}

/** A plan review: `one` (a lone Approve) or `three` (three approaches). */
const reviewPlan = (which: 'one' | 'three', mode: string, ask?: Parameters<typeof askKimi>[2]) => askKimi(`plan ${which}`, mode, ask);

/** The person ticks `picked` on the plan card, with `text` in its field. */
const answering = (picked: string[], text: string | null = null) => async (req: SessionAskRequest): Promise<SessionAskOutcome> =>
  ({ answered: true, answers: { [req.questions[0]!.question]: { picked, text } } });

test('a plan review goes on the plan card with the plan, never on the Allow/Deny card; Approve approves it', async () => {
  const run = await reviewPlan('one', 'acceptEdits', answering([PLAN_APPROVE_LABEL]));
  assert.equal(run.got, 'plan:plan_approve');
  assert.deepEqual(run.grants, [], 'the plan is not a tool grant');
  assert.equal(run.cards.length, 1);
  const card = run.cards[0]!;
  assert.match(card.id ?? '', /^tool-plan-/);
  const question = card.questions[0]!;
  assert.match(question.question, /^Kimi Code proposes a plan\n\n/);
  assert.match(question.question, /# Fix the parser\n1\. Read it\n2\. Change it/);
  assert.doesNotMatch(question.question, /Requesting approval/);
  assert.deepEqual(question.options?.map((o) => o.label), [PLAN_APPROVE_LABEL, PLAN_REJECT_LABEL]);
  assert.deepEqual(run.told, []);
});

test('Kimi Code\'s approaches are the card\'s ways to approve; the one picked is the one Kimi gets', async () => {
  const run = await reviewPlan('three', 'default', answering(['Rewrite the parser']));
  assert.equal(run.got, 'plan:plan_opt_1');
  assert.deepEqual(run.cards[0]!.questions[0]!.options?.map((o) => o.label),
    ['Patch the parser', 'Rewrite the parser', 'Wrap the parser', PLAN_REJECT_LABEL]);
  assert.deepEqual(run.grants, []);
});

test('Reject with a remark is Revise, and the remark reaches Kimi after its turn', async () => {
  const run = await reviewPlan('three', 'plan', answering([PLAN_REJECT_LABEL], 'keep the old API'));
  assert.equal(run.got, 'plan:plan_revise');
  assert.equal(run.told.length, 1);
  assert.match(run.told[0]!, /keep the old API/);
});

test('Reject with no remark ends Kimi\'s plan mode without carrying the plan out', async () => {
  const run = await reviewPlan('one', 'acceptEdits', answering([PLAN_REJECT_LABEL]));
  assert.equal(run.got, 'plan:plan_reject_and_exit');
  assert.deepEqual(run.told, []);
});

test('in Bypass the plan is approved without a card, as the first approach when there are several', async () => {
  const shown = async (): Promise<SessionAskOutcome> => { throw new Error('no card in Bypass'); };
  const one = await reviewPlan('one', 'bypassPermissions', shown);
  assert.equal(one.got, 'plan:plan_approve');
  assert.deepEqual(one.cards, []);
  const three = await reviewPlan('three', 'bypassPermissions', shown);
  assert.equal(three.got, 'plan:plan_opt_0');
  assert.deepEqual(three.cards, []);
  assert.deepEqual([...one.grants, ...three.grants], []);
});

test('an unattended mission, or no card at all, rejects the plan: never a Revise loop nobody answers', async () => {
  const unattended = await reviewPlan('three', 'acceptEdits', async () => ({ answered: false, reason: 'unattended mission: nobody can answer' }));
  assert.equal(unattended.got, 'plan:plan_reject_and_exit');
  assert.equal(unattended.cards.length, 1);
  assert.deepEqual(unattended.told, []);
  const noChannel = await reviewPlan('one', 'default');
  assert.equal(noChannel.got, 'plan:plan_reject_and_exit');
  assert.deepEqual(noChannel.grants, []);
});

/* ── AskUserQuestion, when Kimi Code asks it as a permission request ───── */

const DATABASE = 'Which database should the service use?';

test('a question Kimi Code asks as a permission request goes on the question card, and the pick goes back', async () => {
  const run = await askKimi('fallback single', 'acceptEdits', answering(['SQLite']));
  assert.equal(run.got, `answers:${JSON.stringify({ [DATABASE]: 'SQLite' })}`);
  assert.deepEqual(run.grants, [], 'never the Allow/Deny card, whose Allow would pick an answer');
  assert.deepEqual(run.cards[0], {
    id: 'tool-ask-1',
    questions: [{ question: DATABASE, options: [{ label: 'Postgres' }, { label: 'SQLite' }] }],
  });
});

test('no answer is ever picked for the person, Bypass included: without one, the question is skipped', async () => {
  for (const ask of [undefined, async (): Promise<SessionAskOutcome> => ({ answered: false, reason: 'the person closed the card' })]) {
    const run = await askKimi('fallback multi', 'bypassPermissions', ask);
    assert.equal(run.got, 'dismissed');
    assert.deepEqual(run.grants, []);
  }
});

test('only the exact shape of Kimi Code\'s question is one: anything else stays with the gate', async () => {
  const hook = KIMI_CODE_AGENT.permissionRequest!;
  const cards = {
    ask: async () => { throw new Error('no card'); },
    approvePlan: async () => { throw new Error('no card'); },
  } as unknown as Parameters<typeof hook>[1];
  const answer = (n: number) => ({ optionId: `q0_opt_${n}`, name: `Answer ${n}`, kind: 'allow_once' });
  const skip = { optionId: 'q0_skip', name: 'Skip', kind: 'reject_once' };
  const grant = { optionId: 'approve_once', name: 'Approve once', kind: 'allow_once' };
  const claims = (title: string, options: Array<typeof skip>) => hook({ toolCall: { title }, options, permissionMode: 'default' }, cards);
  assert.equal(await claims('Bash', [answer(0), answer(1), skip]), null, 'another tool');
  assert.equal(await claims('AskUserQuestion', [answer(0), grant, skip]), null, 'an option that is no answer');
  assert.equal(await claims('AskUserQuestion', [answer(0), answer(1)]), null, 'no way to skip');
  assert.equal(await claims('AskUserQuestion', [skip]), null, 'no answer to pick');
});

test('the plan hook claims Kimi Code\'s plan review only: its other requests stay with the daemon', async () => {
  const hook = KIMI_CODE_AGENT.permissionRequest!;
  const cards = {
    ask: async () => { throw new Error('no card'); },
    approvePlan: async () => { throw new Error('no card'); },
  } as unknown as Parameters<typeof hook>[1];
  const grant = { optionId: 'approve_once', name: 'Approve once', kind: 'allow_once' };
  const reject = { optionId: 'reject', name: 'Reject', kind: 'reject_once' };
  assert.equal(await hook({ toolCall: { title: 'Bash' }, options: [grant, reject], permissionMode: 'acceptEdits' }, cards), null);
  // A tool named like the plan tool, without the plan review's options, is a grant too.
  assert.equal(await hook({ toolCall: { title: 'ExitPlanMode' }, options: [grant, reject], permissionMode: 'acceptEdits' }, cards), null);
});

test('a mission\'s thinking level goes through `thinking`, after the model it belongs to', async () => {
  const run = await kimiSession({ model: 'kimi-code/k3.1-pro', reasoningEffort: 'low' });
  assert.deepEqual(run.calls, ['set_model kimi-code/k3.1-pro', 'thinking=low']);
  assert.equal(run.state, 'model:kimi-code/k3.1-pro thinking:low');
  assert.deepEqual(run.refused, []);

  const highspeed = await kimiSession({ model: 'kimi-code/kimi-for-coding-highspeed', reasoningEffort: 'on' });
  assert.deepEqual(highspeed.calls, ['set_model kimi-code/kimi-for-coding-highspeed', 'thinking=on']);
  assert.equal(highspeed.state, 'model:kimi-code/kimi-for-coding-highspeed thinking:on');
});

test('a level the model lacks is reported in the chat, with Kimi Code\'s reason, and the mission goes on', async () => {
  const run = await kimiSession({ model: 'kimi-code/kimi-for-coding-highspeed', reasoningEffort: 'max' });
  assert.deepEqual(run.calls, ['set_model kimi-code/kimi-for-coding-highspeed', 'thinking=max']);
  assert.equal(run.refused.length, 1);
  assert.equal(run.refused[0]!.requested_effort, 'max');
  assert.match(String(run.refused[0]!.effort_reason), /Unknown thinking value: max/);
  assert.equal(run.refused[0]!.requested_model, undefined, 'the model itself was applied');
  assert.match(run.state, /^model:kimi-code\/kimi-for-coding-highspeed /);
});

test('no level chosen sends none: Kimi Code keeps its own', async () => {
  const run = await kimiSession({ model: 'kimi-code/k3.1-pro' });
  assert.deepEqual(run.calls, ['set_model kimi-code/k3.1-pro']);
  assert.equal(run.state, 'model:kimi-code/k3.1-pro thinking:max');
  assert.deepEqual(run.refused, []);
});

test('an agent left on a model Kimi Code has retired is told so, and runs on Kimi Code\'s default', async () => {
  const run = await kimiSession({ model: 'kimi-code/k3', reasoningEffort: 'high' }, { FAKE_KIMI_RETIRED: '1' });
  assert.equal(run.refused.length, 1);
  const notice = run.refused[0]!;
  assert.equal(notice.requested_model, 'kimi-code/k3');
  assert.equal(notice.active_model, 'kimi-code/kimi-for-coding');
  // Kimi Code answers "Internal error" and puts the reason in `data.details`: that is what the chat must say.
  assert.match(String(notice.model_reason), /Model "kimi-code\/k3" is not configured in config\.toml/);
  assert.equal(notice.requested_effort, undefined, 'the level exists on the model that runs');
  assert.equal(run.state, 'model:kimi-code/kimi-for-coding thinking:high');
});

test('a model change reaches the running Kimi Code session, through the pipes the mission token is sealed on', async () => {
  const child = nodeSpawn(process.execPath, [FAKE_KIMI], { stdio: ['pipe', 'pipe', 'pipe'], env: process.env });
  child.stderr.resume();
  const events: NormalizedEvent[] = [];
  const spawn = opts();
  const seal = openLaunchSeal(spawn.missionId, 'kimi-code', spawn, () => 'issued-token');
  const backend = getBackend('kimi-code');
  // With the token in `mcpEnv`, the plugin's driver writes through a sealed stdin, not the process's own.
  const driver = backend.openSession!({
    io: { stdin: child.stdin, stdout: child.stdout },
    spawn,
    host: { emit: (ev) => { events.push(ev); }, requestPermission: async () => ({ allow: true }) },
    mcpEnv: { TIMON_API_TOKEN: 'issued-token' },
  });
  try {
    await driver.start();
    assert.ok(backend.setModel, 'the backend switches models live');
    assert.equal(await backend.setModel(child, 'kimi-code/k3.1-pro'), true);
    events.length = 0;
    await driver.prompt('state');
    assert.equal(said(events), 'model:kimi-code/k3.1-pro thinking:max');
  } finally {
    driver.close();
    child.kill('SIGKILL');
    closeLaunchSeal(seal);
  }
});

/* ── Native compaction ─────────────────────────────────────────────────── */

test('compacting is Kimi Code\'s own `/compact`, in the same session, not a summary in a new mission', () => {
  assert.equal(KIMI_CODE_AGENT.compact?.command, '/compact');
  assert.deepEqual(dialect().nativeCompact, { command: '/compact' });
});

test('what Kimi Code says of a compaction is read as it says it', () => {
  assert.deepEqual(kimiCompactNotice('Context compaction started — it runs in the background and the compacted context applies once it finishes.'), { state: 'running' });
  assert.deepEqual(kimiCompactNotice('Context compaction scheduled — it will run right after the current turn finishes.'), { state: 'running' });
  assert.deepEqual(
    kimiCompactNotice('Context compaction started — …Compaction completed.\n- Messages compacted: 42\n- Tokens before: 187,654\n- Tokens after: 9,876'),
    { state: 'done', preTokens: 187654, postTokens: 9876 },
  );
  assert.deepEqual(kimiCompactNotice('Context compaction started — …Compaction completed.'), { state: 'done' });
  for (const failed of ['Context compaction started — …Compaction cancelled.', 'Compaction is blocked by the current turn; retry when the turn is idle.', '/compact failed: no session']) {
    assert.deepEqual(kimiCompactNotice(failed), { state: 'failed' }, failed);
  }
  assert.equal(kimiCompactNotice('Hello'), null);
});

test('through the backend: `/compact` goes alone, waits for Kimi Code\'s compaction, and ends on its boundary', async () => {
  const s = open({}, {}, FAKE_KIMI);
  try {
    await s.driver.start();
    assert.equal((await s.driver.prompt('/compact')).stopReason, 'end_turn');
    const boundary = s.events.find((e) => e.type === 'system' && (e.payload as { subtype?: string }).subtype === 'compact_boundary');
    assert.ok(boundary, 'the compaction runner needs a compact_boundary');
    assert.deepEqual((boundary.payload as { compact_metadata: unknown }).compact_metadata, { trigger: 'manual', pre_tokens: 12345, post_tokens: 1234 });
    assert.ok(s.events.indexOf(boundary) < s.events.map((e) => e.type).lastIndexOf('result'), 'before the end of the turn');
    const from = s.events.length;
    await s.driver.prompt('calls');
    assert.ok((JSON.parse(said(s.events.slice(from))) as string[]).includes('compact blocks=1'), 'the command, without Timon\'s instructions in front');
  } finally {
    s.close();
  }
});

test('a Kimi Code compaction that is cancelled ends the turn without a boundary', async () => {
  const s = open({}, { FAKE_KIMI_COMPACT: 'cancel' }, FAKE_KIMI);
  try {
    await s.driver.start();
    assert.equal((await s.driver.prompt('/compact')).stopReason, 'end_turn');
    assert.equal(s.events.some((e) => e.type === 'system' && (e.payload as { subtype?: string }).subtype === 'compact_boundary'), false);
  } finally {
    s.close();
  }
});

/* ── The version floor ─────────────────────────────────────────────────── */

function floored(version: string | null | Error) {
  const launches: string[] = [];
  const asked: string[] = [];
  const inner = { id: 'kimi-code', launch: async () => { launches.push('launched'); return { cmd: 'kimi', args: [], env: {}, initialStdin: null }; } } as unknown as NativeProviderDefinition;
  const services = { binary: { version: async (name: string) => { asked.push(name); if (version instanceof Error) throw version; return version; } } } as never;
  return { definition: withMinimumVersion(inner, services, 'kimi'), launches, asked };
}
const PROFILE = { id: 'kimi-code', cmd: 'kimi', env: {}, minCliVersion: '0.27.0' };

test('a Kimi Code older than the verified version is refused with the command that updates it', async () => {
  const old = floored('0.26.9');
  await assert.rejects(old.definition.launch(opts(), PROFILE), /Kimi Code 0\.26\.9 is older than 0\.27\.0.*kimi upgrade/);
  assert.deepEqual(old.launches, []);
  assert.deepEqual(old.asked, ['kimi']);
});

test('the verified version and a newer one start, and the version is asked once', async () => {
  for (const version of ['0.27.0', 'kimi 0.28.0', '1.0.0', '2.10.0']) {
    const ok = floored(version);
    await ok.definition.launch(opts(), PROFILE);
    await ok.definition.launch(opts(), PROFILE);
    assert.deepEqual(ok.launches, ['launched', 'launched'], version);
    assert.deepEqual(ok.asked, ['kimi'], version);
  }
});

test('an unreadable version is no verdict: the launch goes ahead', async () => {
  for (const version of [null, 'unknown', new Error('spawn failed')]) {
    const unread = floored(version);
    await unread.definition.launch(opts(), PROFILE);
    assert.deepEqual(unread.launches, ['launched']);
  }
  const unpinned = floored('0.1.0');
  await unpinned.definition.launch(opts(), { ...PROFILE, minCliVersion: undefined });
  assert.deepEqual(unpinned.asked, [], 'a profile without a floor asks nothing');
});

/* Last: the catalogue's probe starts every profile's agent, and the Kimi Code stand-in rewrites ARGV_FILE. */
test('the catalogue\'s model probe starts Kimi Code with the daemon\'s KIMI_CODE_HOME', { skip: !posix }, async () => {
  const { primeModelDiscovery } = await import('../backends/catalog.js');
  const { providerRuntime } = await import('../backends/provider-runtime.js');
  const started = (): { home?: string | null } | null => {
    try { return JSON.parse(readFileSync(ARGV_FILE, 'utf8')) as { home?: string | null }; } catch { return null; }
  };
  await withMovedKimiHome(async (moved) => {
    rmSync(ARGV_FILE, { force: true });
    providerRuntime.acp.forgetModels();
    primeModelDiscovery();
    const deadline = Date.now() + 15_000;
    while (started()?.home !== moved && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50));
    assert.equal(started()?.home, moved, 'the probe looks for the account where the sign-in is');
  });
});
