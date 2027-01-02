/**
 * Comparing models: one request, two or three read-only missions, the same context to the byte.
 * Real launches (`spawnAgent`, the official providers) behind a recording host: no CLI runs.
 */
import '../../test-home.js';
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import express from 'express';
import type { BusEvent } from '../../bus.js';
import type { BuildSpawnOpts } from '../../backends/types.js';

await import('../../../tests/helpers/paid-license.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
const { createTestAccount } = await import('../../../tests/helpers/accounts.js');
const { mountOfficialProviders, stubCliBinaries, stubCodexSignIn } = await import('../../../tests/helpers/official-providers.js');
const { waitUntil } = await import('../../../tests/helpers/wait-until.js');
process.env.GROK_AUTH_DIR = await stubCodexSignIn();
await stubCliBinaries('claude', 'codex', 'grok', 'copilot');
await mountOfficialProviders();

const { db, dbApi } = await import('../../db.js');
const { getHost } = await import('../../host/index.js');
const { bus } = await import('../../bus.js');
const { getBackend, backendNames } = await import('../../backends/index.js');
const { registerProfile } = await import('../../backends/registry.js');
const { clearBackendCooldown } = await import('../../backend-fallback.js');
const agent = await import('../../agent.js');
const { registerRoutes } = await import('./routes.js');
const { registerCompareRoutes } = await import('./compare-routes.js');
const { registerRoutes: registerHttpRoutes } = await import('../http/routes.js');
const { readOnlyBackendRefusal, readOnlySourceMeta, READ_ONLY_META_KEY } = await import('../../read-only-mission.js');
const { missionWorthCapturing } = await import('../../memory-capture.js');
const { eventFromBus } = await import('../../triggers/events.js');
const { usageByDay } = await import('../../usage-ledger.js');
const { jsonOption, launchSettings } = await import('../../../tests/helpers/claude-settings.js');

const PROJECT = mkdtempSync(join(tmpdir(), 'timon-compare-'));
const owner = createTestAccount(dbApi, { email: 'alex@example.test', name: 'Alex', passwordHash: 'unused', isSuperadmin: true });
const other = createTestAccount(dbApi, { email: 'sable@example.test', name: 'Sable', passwordHash: 'unused' });
const AGENT = 'acme.main';
// What a compared mission must not inherit: a mode that asks nothing, and grants that write.
agent.upsertAgent({
  name: AGENT,
  system_prompt: 'Test agent.',
  config: {
    backend: 'claude', cwd: PROJECT, skills: [], mcp_servers: ['timon'], memory_scope: 'NONE',
    permission_mode: 'bypassPermissions', allowed_tools: ['Bash', 'Write', 'Edit'],
  },
});

type Child = ChildProcessWithoutNullStreams;
type Launch = {
  opts: BuildSpawnOpts; args: string[]; child: Child; config: string; token: string | undefined;
  /** Read at the launch: the files go with the process. */
  settings: Record<string, unknown>; mcp: Record<string, unknown>;
};
let launches: Launch[] = [];
const host = getHost();
const originalSpawn = host.spawn;
const pending: BuildSpawnOpts[] = [];
host.spawn = ((_cmd: string, args: string[], options?: { env?: NodeJS.ProcessEnv }) => {
  const child = new EventEmitter() as Child;
  Object.assign(child, { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), pid: 4242, exitCode: null, signalCode: null });
  child.kill = (() => {
    if (child.exitCode !== null) return true;
    Object.assign(child, { exitCode: 0 });
    child.emit('exit', 0, null);
    child.emit('close', 0, null);
    return true;
  }) as Child['kill'];
  const opts = pending.find((one) => one.missionId === options?.env?.TIMON_MISSION_ID);
  // Where each CLI is told of its MCP servers when it is not on its command line.
  const env = options?.env ?? {};
  const files = [
    ...[env.CODEX_HOME, env.GROK_HOME].flatMap((dir) => dir ? [join(dir, 'config.toml')] : []),
    ...args.flatMap((arg) => arg.startsWith('@') ? [arg.slice(1)] : []),
  ].filter((file) => existsSync(file));
  const config = files.map((file) => `# ${file}\n${readFileSync(file, 'utf8')}`).join('\n');
  const mcp = args.includes('--mcp-config') ? jsonOption(args[args.indexOf('--mcp-config') + 1]!) : {};
  if (opts) launches.push({ opts, args: [...args], child, config, token: env.TIMON_API_TOKEN, settings: launchSettings(args), mcp });
  return child;
}) as typeof host.spawn;
for (const name of ['claude', 'codex', 'grok', 'copilot']) {
  const backend = getBackend(name);
  const build = backend.buildSpawn;
  backend.buildSpawn = (opts) => { pending.push(opts); return build(opts); };
}
after(() => {
  for (const { child } of launches) child.kill();
  host.spawn = originalSpawn;
  rmSync(PROJECT, { recursive: true, force: true });
});

const PAIRS = [{ backend: 'claude', model: 'sonnet' }, { backend: 'codex', model: 'gpt-6.1-sol' }];

type Candidate = {
  mission_id: string; backend: string; model: string; answered_model: string | null; state: string;
  started_at: number; ended_at: number | null; duration_ms: number;
};
type Comparison = { group: string; mission_id: string; message: string; context: string; candidates: Candidate[] };
type Reply<T = Record<string, unknown>> = { status: number; json: T & { code?: string } };

/** A signed-in person rather than a token: deleting for good is theirs alone. */
let asPerson = false;

async function call<T =Record<string, unknown>>(
  method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, as: string | null = owner.id,
): Promise<Reply<T>> {
  const app = express();
  app.use(express.json());
  if (as) {
    app.use((req, _res, next) => {
      req.auth = {
        kind: asPerson ? 'session' : 'api-token', user: asPerson ? dbApi.getUserById(as) : null, isSuperadmin: false, actorId: as, missionId: null,
        permissions: ['missions:read', 'missions:spawn'],
      } as never;
      next();
    });
  }
  registerCompareRoutes(app);
  registerRoutes(app);
  registerHttpRoutes(app);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const { port } = server.address() as AddressInfo;
    const r = await fetch(`http://127.0.0.1:${port}${path}`, {
      method, headers: { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: r.status, json: (await r.json()) as T & { code?: string } };
  } finally { server.close(); }
}

/** A conversation that already talked, at rest. */
function conversation(texts: string[] = ['Plan the release.', 'The plan is ready.']): string {
  const id = randomUUID();
  dbApi.createMission(id, AGENT, texts[0]!, { channel: 'chat' }, owner.id);
  if (texts[1]) {
    dbApi.insertEvent(id, 'assistant', { type: 'assistant', message: { content: [{ type: 'text', text: texts[1] }] } });
    dbApi.insertEvent(id, 'result', { type: 'result', subtype: 'success', is_error: false, result: texts[1] });
  }
  dbApi.setMissionSession(id, `session-${id}`);
  dbApi.finishMission(id, 'completed', 0);
  return id;
}

const compare = (id: string, models: unknown = PAIRS, message = 'Which risk matters most?') =>
  call<Comparison>('POST', `/api/missions/${id}/compare`, { message, models });
const read = async (c: Comparison) => (await call<Comparison>('GET', `/api/missions/${c.mission_id}/compare/${c.group}`)).json.candidates;
const launchOf = (missionId: string) => launches.find((one) => one.opts.missionId === missionId)!;
const emit = (missionId: string, event: unknown) => launchOf(missionId).child.stdout.emit('data', Buffer.from(`${JSON.stringify(event)}\n`));
const answer = (missionId: string, text = 'The migration.') => {
  emit(missionId, { type: 'system', subtype: 'init', session_id: `s-${missionId}` });
  emit(missionId, { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } });
  emit(missionId, { type: 'result', subtype: 'success', is_error: false, result: text, total_cost_usd: 0.25, usage: { input_tokens: 10, output_tokens: 5 } });
};

const valueOf = (args: string[], flag: string) => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;
/** Claude Code answers as the model asked, with its file readers as its only tools. */
function assertReadersOnly({ args, settings, mcp, opts, token }: Launch, model: string): void {
  assert.deepEqual(args.filter((arg) => arg === '--permission-mode'), ['--permission-mode']);
  assert.equal(valueOf(args, '--permission-mode'), 'dontAsk', 'plan mode answers with another model');
  assert.equal(valueOf(args, '--model'), model);
  // The whole set offered to the model: Bash, Write and Edit are absent, not refused.
  assert.deepEqual(args.filter((arg) => arg.startsWith('--tools')), ['--tools=Read,Glob,Grep']);
  for (const flag of ['--restricted', '--strict-mcp-config', '--setting-sources=']) assert.ok(args.includes(flag), flag);
  for (const flag of ['--permission-prompt-tool', '--allowedTools', '--add-dir']) assert.ok(!args.includes(flag), flag);
  assert.deepEqual(mcp, { mcpServers: {} });
  assert.deepEqual(settings.permissions, { blockReadsOutsideWorkingDirectories: true }, 'no allow rule');
  assert.deepEqual(opts.cfg.allowed_tools ?? [], []);
  assert.ok(!token);
}

beforeEach(() => {
  for (const { child } of launches) child.kill();
  launches = [];
  pending.length = 0;
  for (const backend of backendNames()) clearBackendCooldown(backend);
});

test('every accepted backend is launched read-only, with no MCP server, no grant and the same bytes', async () => {
  const origin = conversation();
  const offered = (await call<{ backends: string[] }>('GET', `/api/missions/${origin}/compare`)).json.backends;
  assert.deepEqual([...offered].sort(), backendNames().filter((name) => readOnlyBackendRefusal(name) === null).sort(), 'no backend is lost to the stricter launch');
  for (const name of ['claude', 'codex', 'grok', 'copilot']) assert.ok(offered.includes(name), `${name} in ${offered.join(', ')}`);

  const prompts = new Set<string>();
  for (const pairs of [PAIRS, [{ backend: 'grok', model: 'grok-test' }, { backend: 'copilot', model: 'copilot-test' }]]) {
    const r = await compare(origin, pairs);
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.context, 'transcript');
    assert.deepEqual(r.json.candidates.map(({ backend, model }) => ({ backend, model })), pairs);
    for (const { mission_id, backend, model, state } of r.json.candidates) {
      assert.equal(state, 'waiting');
      const { opts, args, config, token } = launchOf(mission_id);
      prompts.add(opts.message);
      assert.equal(opts.cfg.permission_mode, backend === 'claude' ? 'dontAsk' : 'plan', backend);
      assert.equal(opts.cfg.model, model);
      assert.equal(opts.userContext, false);
      assert.equal(opts.resumeSession, null, 'never the session of the conversation');
      assert.deepEqual(opts.cfg.allowed_tools ?? [], [], 'the agent\'s grants stay behind');
      const line = args.join(' ');
      // No server of any name; the one list that names tools (claude) belongs to servers it was not handed.
      assert.doesNotMatch(line + config, /bypass|danger|yolo|allow-all|mcp_servers[.\]]|"mcpServers":\s*\{\s*"/i, `${backend}: ${line}\n${config}`);
      if (backend !== 'claude') assert.ok(config, `${backend}: its configuration was read`);
      if (backend === 'copilot') assert.ok(args.includes('--deny-tool=write') && args.includes('--deny-tool=shell'));
      if (backend === 'grok') assert.equal(args[args.indexOf('--permission-mode') + 1], 'plan');
      assert.ok(!token, 'no token to act on Timon with');
      if (backend === 'claude') assertReadersOnly(launchOf(mission_id), model);
      if (backend === 'codex') assert.match(line, /read-only/);
      const row = dbApi.getMission(mission_id)!;
      const meta = JSON.parse(row.source_meta!) as Record<string, unknown>;
      assert.equal(row.source_channel, 'compare');
      assert.equal(meta[READ_ONLY_META_KEY], true, 'the plain mark: no exception to forge');
      assert.equal((meta.compare as { group: string }).group, r.json.group);
    }
  }
  assert.equal(prompts.size, 1, 'one text for the four of them');
  assert.match([...prompts][0]!, /The plan is ready\.[\s\S]*Which risk matters most\?$/);
});

test('a claude answer keeps its model and its readers whatever the settings files allow, at every turn and after a change of mode', async () => {
  // The agent pre-allows Bash, Write and Edit already; so do the files of the user and of the project.
  const allow = JSON.stringify({ permissions: { allow: ['Bash', 'Write'] } });
  const userDir = mkdtempSync(join(tmpdir(), 'timon-compare-user-'));
  const before = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = userDir;
  mkdirSync(join(PROJECT, '.claude'), { recursive: true });
  for (const dir of [userDir, join(PROJECT, '.claude')]) writeFileSync(join(dir, 'settings.json'), allow);
  try {
    const r = await compare(conversation(), [{ backend: 'claude', model: 'opus' }, { backend: 'claude', model: 'haiku' }]);
    assert.equal(r.status, 201, JSON.stringify(r.json));
    for (const { mission_id, model } of r.json.candidates) assertReadersOnly(launchOf(mission_id), model);

    const { mission_id } = r.json.candidates[1]!;
    answer(mission_id);
    for (const mode of ['bypassPermissions', 'plan', null]) {
      dbApi.setMissionPermissionModeOverride(mission_id, mode);
      launchOf(mission_id).child.kill();
      await waitUntil(() => !agent.isRunning(mission_id), 'the process to end');
      launches = [];
      await agent.respawnWithResume(mission_id, 'And then?');
      assert.equal(launches.length, 1, String(mode));
      assert.equal(valueOf(launches[0]!.args, '--resume'), `s-${mission_id}`);
      assertReadersOnly(launches[0]!, 'haiku');
    }
  } finally {
    if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = before;
    rmSync(join(PROJECT, '.claude'), { recursive: true, force: true });
    rmSync(userDir, { recursive: true, force: true });
  }
});

test('the read-only mission of an extension stays in plan mode', async () => {
  const missionId = randomUUID();
  await agent.spawnAgent(AGENT, 'x', { channel: 'plugin:acme-support', meta: readOnlySourceMeta({}) }, { missionId, ownerUserId: owner.id });
  const { args } = launchOf(missionId);
  assert.equal(valueOf(args, '--permission-mode'), 'plan');
  assert.deepEqual(args.filter((arg) => arg.startsWith('--tools')), []);
});

test('a long conversation is announced as a summary, the same one for each', async () => {
  const origin = conversation(['Plan the release.', 'x'.repeat(600_000)]);
  dbApi.setMissionSummary(origin, 'They agreed on a Tuesday release.', dbApi.getLastEventId(origin));
  const r = await compare(origin);
  assert.equal(r.json.context, 'summary');
  const [a, b] = launches.map((one) => one.opts.message);
  assert.equal(a, b);
  assert.match(a!, /Recovery mode: summary[\s\S]*Tuesday release/);
});

test('an image sent earlier is left out, and an empty conversation sends the request alone', async () => {
  const withImage = conversation();
  dbApi.insertEvent(withImage, 'user', { message: { role: 'user', content: [
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } }, { type: 'text', text: 'Look at this.' },
  ] } });
  dbApi.insertEvent(withImage, 'result', { type: 'result', is_error: false, result: '' });
  assert.equal((await compare(withImage)).status, 201);
  assert.match(launches[0]!.opts.message, /Look at this\./);
  assert.doesNotMatch(launches[0]!.opts.message, /QUJD/);
  assert.equal(launches[0]!.opts.images?.length ?? 0, 0);

  launches = [];
  const empty = randomUUID();
  dbApi.createMission(empty, AGENT, '', { channel: 'chat' }, owner.id);
  dbApi.finishMission(empty, 'completed', 0);
  const r = await compare(empty);
  assert.equal(r.json.context, 'none');
  assert.deepEqual(launches.map((one) => one.opts.message), ['Which risk matters most?', 'Which risk matters most?']);
});

test('who may compare, and read a comparison: the owner alone', async () => {
  const origin = conversation();
  const { json } = await compare(origin);
  launches.length = 0;
  const body = { message: 'x', models: PAIRS };
  const group = `/api/missions/${origin}/compare/${json.group}`;
  for (const path of [`/api/missions/${origin}/compare`, group]) {
    assert.equal((await call('GET', path, undefined, null)).status, 401);
    assert.equal((await call('GET', path, undefined, other.id)).status, 404);
  }
  assert.equal((await call('POST', `/api/missions/${origin}/compare`, body, null)).status, 401);
  assert.equal((await call('POST', `/api/missions/${origin}/compare`, body, other.id)).status, 404);
  // Shared for reading: still nothing to launch, nor to read beyond the conversation.
  dbApi.addMissionShare(origin, other.id, owner.id);
  assert.equal((await call('POST', `/api/missions/${origin}/compare`, body, other.id)).status, 404);
  assert.equal((await call('GET', group, undefined, other.id)).status, 404);
  // The group of another conversation, and a comparison of a comparison.
  assert.equal((await call('GET', `/api/missions/${conversation()}/compare/${json.group}`)).json.code, 'compare_not_found');
  assert.equal((await compare(json.candidates[0]!.mission_id)).status, 404);
  assert.equal(launches.length, 0);
});

test('a refused choice launches nothing', async () => {
  const origin = conversation();
  const count = () => (db.prepare(`SELECT COUNT(*) AS n FROM missions`).get() as { n: number }).n;
  const before = count();
  const [claude, codex] = PAIRS;
  const refused = async (models: unknown, status: number, code: string) => {
    const r = await compare(origin, models);
    assert.deepEqual([r.status, r.json.code], [status, code], JSON.stringify(r.json));
  };
  await refused([claude], 400, 'compare_model_count');
  await refused([1, 2, 3, 4].map((n) => ({ backend: 'claude', model: `m${n}` })), 400, 'compare_model_count');
  await refused([claude, codex, claude], 400, 'compare_model_duplicate');
  await refused([claude, { backend: 'llmtr', model: 'x' }], 400, 'compare_backend_refused');
  await refused([claude, { backend: 'nobody', model: 'x' }], 400, 'compare_backend_refused');
  await refused([claude, { backend: 'codex', model: 'sonnet' }], 400, 'compare_model_refused');
  await refused([claude, { ...codex, permission_mode: 'bypassPermissions' }], 400, 'invalid_body');
  assert.equal((await compare(origin, PAIRS, '  ')).json.code, 'invalid_body');
  await agent.whileTurnPrepares(origin, async () => { await refused(PAIRS, 409, 'turn_in_progress'); });
  assert.equal(count(), before);
  assert.equal(launches.length, 0);
});

test('a launch request cannot pass its mission off as a compared one', async () => {
  for (const source_meta of [undefined, { [READ_ONLY_META_KEY]: false }]) {
    const r = await call('POST', '/api/missions', { agent_name: AGENT, mission: 'x', source_channel: 'compare', source_meta });
    assert.deepEqual([r.status, r.json.code], [400, 'invalid_body']);
  }
  assert.equal(launches.length, 0);
});

test('each answer has its own state: done, out of quota and never moved to another model, stopped', async () => {
  const origin = conversation();
  const r = await compare(origin, [{ backend: 'claude', model: 'sonnet' }, { backend: 'claude', model: 'opus' }, { backend: 'codex', model: 'gpt-6.1-sol' }]);
  const [first, dry, stopped] = r.json.candidates.map((one) => one.mission_id) as [string, string, string];
  // A fallback the person set for the agent's own work.
  dbApi.setSeriesFallback(dry, 'orchestrator', 'codex', 'gpt-6.1-sol');
  emit(first, { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'The' }] } });
  assert.deepEqual((await read(r.json)).map((one) => one.state), ['writing', 'waiting', 'waiting']);

  answer(first);
  emit(dry, { type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt: Math.floor(Date.now() / 1000) + 3600, rateLimitType: 'five_hour' } });
  emit(dry, { type: 'result', subtype: 'success', is_error: true, api_error_status: 429, result: 'You\'ve hit your session limit', usage: {} });
  const stop = await call('DELETE', `/api/missions/${stopped}`);
  assert.equal(stop.status, 200);
  await new Promise((done) => setTimeout(done, 100));
  const states = await read(r.json);
  assert.deepEqual(states.map((one) => one.state), ['done', 'quota', 'stopped']);
  assert.deepEqual(states.map((one) => one.model), ['sonnet', 'opus', 'gpt-6.1-sol'], 'nobody changed model');
  assert.equal(launches.length, 3, 'no replacement was launched');
  assert.ok(states.every((one) => one.ended_at !== null && one.duration_ms >= 0));
});

test('one that fails does not stop the others, and the interrupt route stops one', async () => {
  const origin = conversation();
  const build = getBackend('codex').buildSpawn;
  getBackend('codex').buildSpawn = () => { throw new Error('no launch today'); };
  try {
    const r = await compare(origin, [PAIRS[0], PAIRS[1], { backend: 'claude', model: 'opus' }]);
    assert.equal(r.status, 201);
    assert.deepEqual(r.json.candidates.map((one) => one.state), ['waiting', 'failed', 'waiting']);
    assert.equal((await call('POST', `/api/missions/${r.json.candidates[2]!.mission_id}/interrupt`)).status, 200);
    answer(r.json.candidates[0]!.mission_id);
    assert.deepEqual((await read(r.json)).map((one) => one.state), ['done', 'failed', 'stopped']);
  } finally {
    getBackend('codex').buildSpawn = build;
  }
});

test('a comparison reads the same after the daemon restarts, and once its idle processes are released', async () => {
  const origin = conversation();
  const r = await compare(origin, [{ backend: 'claude', model: 'sonnet' }, { backend: 'claude', model: 'opus' }]);
  const [done, cut] = r.json.candidates.map((one) => one.mission_id) as [string, string];
  answer(done);
  assert.equal(agent.isAutonomousMission(dbApi.getMission(done)!), true, 'released when idle, like any mission nobody writes in');
  agent.forgetRunningMissionsForTest();
  agent.sweepZombieMissions();
  const found = await call<{ groups: { group: string }[] }>('GET', `/api/missions/${origin}/compare`);
  assert.deepEqual(found.json.groups.map((one) => one.group), [r.json.group]);
  const states = await read(r.json);
  assert.deepEqual(states.map((one) => [one.mission_id, one.state]), [[done, 'done'], [cut, 'failed']]);
});

type Kept = Comparison & { kept: string | null };
const keep = (c: Comparison, missionId: string, as: string | null = owner.id) =>
  call<Kept>('POST', `/api/missions/${c.mission_id}/compare/${c.group}/keep`, { mission_id: missionId }, as);
const send = (id: string, input: string) => call('POST', `/api/agents/${id}/send`, { input });
/** The visible thread, as the chat reads it. */
const thread = (id: string) => dbApi.listEvents(id).filter((e) => (e as { rewound_by?: number | null }).rewound_by == null)
  .map((e) => ({ id: e.id, type: e.type, payload: JSON.parse(e.payload) as Record<string, unknown> & { message?: { content: unknown } } }));
const asThePerson = async <T>(run: () => Promise<T>): Promise<T> => {
  asPerson = true;
  try { return await run(); } finally { asPerson = false; }
};
const settle = async (id: string) => {
  launches.filter((one) => one.opts.missionId === id).forEach(({ child }) => child.kill());
  await waitUntil(() => !agent.isRunning(id), 'the process to end');
};

test('the kept answer joins the conversation, and its model goes on from the whole thread', async () => {
  const origin = conversation();
  dbApi.setMissionInterrupted(origin, 'rate_limit');
  const r = await compare(origin);
  const [claude, codex] = r.json.candidates.map((one) => one.mission_id) as [string, string];
  assert.equal((r.json as Kept).kept, null);
  // Codex speaks its own dialect: what its card shows is what was recorded.
  dbApi.insertEvent(codex, 'assistant', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Reading the plan.' }] } });
  dbApi.insertEvent(codex, 'assistant', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'The rollback.' }] } });
  dbApi.insertEvent(codex, 'result', { type: 'result', subtype: 'success', is_error: false, model: 'gpt-6.1-sol-answered' });
  await settle(codex);

  const before = thread(origin).length;
  const heard: BusEvent[] = [];
  const listen = (ev: BusEvent) => { heard.push(ev); };
  bus.on(`mission:${origin}`, listen);
  const kept = await keep(r.json, codex);
  bus.off(`mission:${origin}`, listen);
  assert.equal(kept.status, 200, JSON.stringify(kept.json));
  assert.equal(kept.json.kept, codex);
  assert.deepEqual(kept.json.candidates.map((one) => one.state), ['stopped', 'done'], 'the one still working is stopped');
  assert.equal(agent.isRunning(claude), false);

  const added = thread(origin).slice(before);
  assert.deepEqual(added.map((e) => e.type), ['backend_switch', 'user', 'assistant', 'result']);
  assert.deepEqual(added[1]!.payload, { type: 'user', message: { role: 'user', content: 'Which risk matters most?' } });
  assert.deepEqual(added[2]!.payload, {
    type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Reading the plan.\n\nThe rollback.' }] },
    timon_compare: { group: r.json.group, mission_id: codex },
  });
  assert.deepEqual(heard.map((ev) => (ev as { id?: number }).id), added.map((e) => e.id), 'an open thread hears them in order');
  const row = dbApi.getMission(origin)!;
  assert.deepEqual([row.backend_override, row.model_override, row.session_id, row.interrupted_reason], ['codex', 'gpt-6.1-sol', null, null]);
  assert.equal(row.total_cost_usd, null, 'the cost stays on the compared mission');
  assert.equal(dbApi.missionTurnOpen(origin), false);

  launches = [];
  assert.equal((await send(origin, 'And how do we avoid it?')).status, 200);
  const next = launchOf(origin);
  assert.equal(next.opts.cfg.backend, 'codex');
  assert.equal(next.opts.cfg.model, 'gpt-6.1-sol');
  assert.equal(next.opts.resumeSession, null);
  assert.match(next.opts.message, /The plan is ready\.[\s\S]*Which risk matters most\?[\s\S]*The rollback\.[\s\S]*how do we avoid it\?$/);
  await settle(origin);
});

test('an answer of the same provider: the live process goes, and the new one hears the answer', async () => {
  for (const [models, notices] of [
    [[{ backend: 'claude', model: 'opus' }, PAIRS[1]], ['model_switch']],
    // The model the conversation runs on already: nothing to announce, the session still goes.
    [[{ backend: 'claude', model: 'haiku' }, PAIRS[1]], []],
  ] as const) {
    const origin = conversation();
    dbApi.setMissionLlmOverrides(origin, 'claude', 'haiku');
    assert.equal((await send(origin, 'Go on.')).status, 200);
    answer(origin, 'Going on.');
    assert.equal(agent.isRunning(origin), true, 'idle, its process alive');
    const r = await compare(origin, models);
    const id = r.json.candidates[0]!.mission_id;
    answer(id, 'The migration.');
    const before = thread(origin).length;
    const kept = await keep(r.json, id);
    assert.equal(kept.status, 200, JSON.stringify(kept.json));
    assert.equal(agent.isRunning(origin), false);
    assert.deepEqual(thread(origin).slice(before).map((e) => e.type).filter((type) => type.endsWith('_switch')), notices);

    launches = [];
    pending.length = 0;
    assert.equal((await send(origin, 'And then?')).status, 200);
    assert.equal(launchOf(origin).opts.cfg.model, models[0].model);
    assert.equal(launchOf(origin).opts.resumeSession, null);
    assert.match(launchOf(origin).opts.message, /The migration\.[\s\S]*And then\?$/);
    await settle(origin);
  }
});

test('an empty conversation keeps an answer, and a one-shot provider still receives it', async () => {
  const origin = randomUUID();
  dbApi.createMission(origin, AGENT, '', { channel: 'chat' }, owner.id);
  dbApi.setMissionLlmOverrides(origin, 'codex', 'gpt-6.1-sol');
  const r = await compare(origin);
  const id = r.json.candidates[1]!.mission_id;
  dbApi.insertEvent(id, 'assistant', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'The rollback.' }] } });
  dbApi.insertEvent(id, 'result', { type: 'result', subtype: 'success', is_error: false });
  await settle(id);
  assert.equal((await keep(r.json, id)).status, 200);
  launches = [];
  assert.equal((await send(origin, 'And then?')).status, 200);
  assert.match(launchOf(origin).opts.message, /The rollback\.[\s\S]*And then\?$/);
  await settle(origin);
});

test('one answer per comparison, even asked twice at once', async () => {
  const origin = conversation();
  const r = await compare(origin);
  const id = r.json.candidates[0]!.mission_id;
  answer(id);
  const both = await Promise.all([keep(r.json, id), keep(r.json, id)]);
  assert.deepEqual(both.map((one) => one.status).sort(), [200, 409]);
  assert.match(String(both.find((one) => one.status === 409)!.json.code), /^(compare_already_kept|turn_in_progress)$/);
  assert.equal((await keep(r.json, id)).json.code, 'compare_already_kept');
  assert.equal(thread(origin).filter((e) => e.payload.timon_compare).length, 1);
  // The other answers stay readable.
  assert.equal((await read(r.json)).length, 2);
});

test('an answer that cannot be kept changes nothing', async () => {
  const origin = conversation();
  const r = await compare(origin, [...PAIRS, { backend: 'claude', model: 'opus' }]);
  const [first, second, third] = r.json.candidates.map((one) => one.mission_id) as [string, string, string];
  const state = () => JSON.stringify([dbApi.getMission(origin), dbApi.listEvents(origin).length, dbApi.getMission(first)?.source_meta]);
  const before = state();
  const refused = async (missionId: string, status: number, code: string, as: string | null = owner.id) => {
    const out = await keep(r.json, missionId, as);
    assert.deepEqual([out.status, out.json.code], [status, code], JSON.stringify(out.json));
    assert.equal(state(), before, code);
  };
  await refused(first, 409, 'compare_answer_unfinished');
  answer(first);
  await call('DELETE', `/api/missions/${second}`);
  await waitUntil(() => !agent.isRunning(second), 'the stop');
  await refused(second, 409, 'compare_answer_unusable');
  emit(third, { type: 'result', subtype: 'success', is_error: false, result: '', usage: {} });
  await refused(third, 409, 'compare_answer_unusable');
  await refused(randomUUID(), 404, 'compare_not_found');
  await refused((await compare(conversation())).json.candidates[0]!.mission_id, 404, 'compare_not_found');
  await agent.whileTurnPrepares(origin, () => refused(first, 409, 'turn_in_progress'));
  const invalid = await call('POST', `/api/missions/${origin}/compare/${r.json.group}/keep`, { mission_id: first, model: 'x' });
  assert.deepEqual([invalid.status, invalid.json.code], [400, 'invalid_body']);

  // Who may: the owner alone, a reader of the conversation included.
  assert.equal((await keep(r.json, first, null)).status, 401);
  assert.equal((await keep(r.json, first, other.id)).status, 404);
  dbApi.addMissionShare(origin, other.id, owner.id);
  assert.equal((await keep(r.json, first, other.id)).status, 404);
  assert.equal(state(), before);

  // A write that fails half-way leaves nothing behind, and nothing was announced.
  const heard: BusEvent[] = [];
  const listen = (ev: BusEvent) => { heard.push(ev); };
  const clear = dbApi.clearMissionSession;
  bus.on(`mission:${origin}`, listen);
  dbApi.clearMissionSession = () => { throw new Error('disk full'); };
  try { assert.equal((await keep(r.json, first)).status, 500); } finally {
    dbApi.clearMissionSession = clear;
    bus.off(`mission:${origin}`, listen);
  }
  assert.equal(state(), before);
  assert.deepEqual(heard, []);

  dbApi.insertEvent(origin, 'user', { type: 'user', message: { role: 'user', content: 'Something else.' } });
  assert.equal((await keep(r.json, first)).json.code, 'compare_conversation_moved');
});

test('a message edited after the comparison refuses the answer, its undo allows it again', async () => {
  const origin = conversation();
  const message = dbApi.insertEvent(origin, 'user', { type: 'user', message: { role: 'user', content: 'Shorter.' } }).id;
  dbApi.insertEvent(origin, 'result', { type: 'result', is_error: false });
  const r = await compare(origin);
  const id = r.json.candidates[0]!.mission_id;
  answer(id);
  await asThePerson(async () => {
    assert.equal((await call('POST', `/api/missions/${origin}/rewind`, { event_id: message })).status, 200);
    assert.equal((await keep(r.json, id)).json.code, 'compare_conversation_moved');
    assert.equal((await call('POST', `/api/missions/${origin}/rewind/undo`)).status, 200);
    assert.equal((await keep(r.json, id)).status, 200);
  });
});

test('an answer kept right after an edit follows the cut thread, never the session from before it', async () => {
  const origin = conversation();
  const message = dbApi.insertEvent(origin, 'user', { type: 'user', message: { role: 'user', content: 'A dropped idea.' } }).id;
  dbApi.insertEvent(origin, 'result', { type: 'result', is_error: false });
  await asThePerson(() => call('POST', `/api/missions/${origin}/rewind`, { event_id: message }));
  const r = await compare(origin);
  const id = r.json.candidates[0]!.mission_id;
  answer(id);
  assert.equal((await keep(r.json, id)).status, 200);
  launches = [];
  assert.equal((await send(origin, 'And then?')).status, 200);
  assert.equal(launchOf(origin).opts.resumeSession, null);
  assert.match(launchOf(origin).opts.message, /The migration\.[\s\S]*And then\?$/);
  assert.doesNotMatch(launchOf(origin).opts.message, /dropped idea/);
  await settle(origin);
});

test('a kept exchange is edited and restored like any other', async () => {
  const origin = conversation();
  const r = await compare(origin);
  const id = r.json.candidates[0]!.mission_id;
  answer(id);
  await asThePerson(async () => {
    assert.equal((await keep(r.json, id)).status, 200);
    const whole = thread(origin).map((e) => e.id);
    const question = thread(origin).findLast((e) => e.type === 'user')!.id;
    const cut = await call<{ restored: { text: string } }>('POST', `/api/missions/${origin}/rewind`, { event_id: question });
    assert.equal(cut.status, 200);
    assert.equal(cut.json.restored.text, 'Which risk matters most?');
    assert.equal(thread(origin).some((e) => e.payload.timon_compare), false);
    assert.equal((await keep(r.json, id)).json.code, 'compare_already_kept', 'once per comparison, edited or not');
    assert.equal((await call('POST', `/api/missions/${origin}/rewind/undo`)).status, 200);
    assert.deepEqual(thread(origin).map((e) => e.id), whole);
  });
  launches = [];
  assert.equal((await send(origin, 'And then?')).status, 200);
  assert.match(launchOf(origin).opts.message, /The migration\.[\s\S]*And then\?$/);
  await settle(origin);
});

test('keeping an answer adds no conversation to the lists', async () => {
  const origin = conversation();
  const r = await compare(origin);
  const ids = r.json.candidates.map((one) => one.mission_id);
  answer(ids[0]!);
  const listed = () => dbApi.listMissions(500).map((m) => m.id).sort();
  const before = listed();
  assert.equal((await keep(r.json, ids[0]!)).status, 200);
  assert.deepEqual(listed(), before);
  assert.deepEqual(dbApi.searchMissions({ q: 'migration' }).map((m) => m.mission_id).filter((id) => ids.includes(id)), []);
});

test('deleting the conversation for good takes its comparisons along, a kept one included', async () => {
  const origin = conversation();
  const r = await compare(origin);
  const ids = r.json.candidates.map((one) => one.mission_id);
  answer(ids[0]!);
  assert.equal((await keep(r.json, ids[0]!)).status, 200);
  asPerson = true;
  try {
    assert.equal((await call('POST', `/api/missions/${origin}/purge`, {})).status, 200);
  } finally { asPerson = false; }
  for (const id of [origin, ...ids]) assert.equal(dbApi.getMission(id), undefined);
});

test('the global stream says nothing of a compared mission, its own stream follows it', async () => {
  const origin = conversation();
  const { sseHandler } = await import('../../sse.js');
  const open = (missionId?: string) => {
    const req = Object.assign(new EventEmitter(), {
      params: missionId ? { id: missionId } : {}, query: {}, headers: {}, socket: new EventEmitter(),
      auth: { kind: 'session', user: dbApi.getUserById(owner.id), isSuperadmin: true, actorId: owner.id, missionId: null, permissions: ['*'] },
    });
    let text = '';
    const res = Object.assign(new EventEmitter(), {
      socket: new EventEmitter(), writableLength: 0, set() { return res; }, setHeader() { return res; }, status() { return res; },
      json() { return res; }, flushHeaders() { /* nothing */ }, writeHead() { return res; },
      write(chunk: string) { text += String(chunk); return true; }, end() { /* nothing */ },
    });
    sseHandler(req as never, res as never);
    return { text: () => text, close: () => { req.emit('close'); res.emit('close'); } };
  };
  const everything = open();
  const [one] = (await compare(origin)).json.candidates;
  const own = open(one!.mission_id);
  try {
    answer(one!.mission_id, 'Spoken to its own stream.');
    dbApi.createMission('compare-plain', AGENT, 'x', { channel: 'chat' }, owner.id);
    bus.publish({ kind: 'turn_complete', missionId: 'compare-plain', outcome: 'completed' } as BusEvent);
    assert.match(own.text(), /Spoken to its own stream\./);
    assert.match(everything.text(), /compare-plain/, 'the stream is open');
    assert.ok(!everything.text().includes(one!.mission_id));
  } finally { everything.close(); own.close(); }
});

test('the compared missions appear in no list, and the conversation is left as it was', async () => {
  const origin = conversation();
  const row = JSON.stringify(dbApi.getMission(origin));
  const events = dbApi.listEvents(origin).length;
  const heard: BusEvent[] = [];
  const listen = (ev: BusEvent) => { heard.push(ev); };
  bus.on('event', listen);
  const r = await compare(origin, PAIRS, 'A zebra question');
  const ids = r.json.candidates.map((one) => one.mission_id);
  answer(ids[0]!);
  launchOf(ids[0]!).child.kill();
  await waitUntil(() => dbApi.getMission(ids[0]!)!.status !== 'running', 'the first answer to end');
  bus.off('event', listen);

  assert.equal(JSON.stringify(dbApi.getMission(origin)), row);
  assert.equal(dbApi.listEvents(origin).length, events);

  const viewer = { id: owner.id, permissions: ['missions:read'] } as never;
  for (const scope of [undefined, null, viewer]) {
    const seen = {
      list: dbApi.listMissions(500, undefined, undefined, scope).map((m) => m.id),
      ofAgent: dbApi.listMissions(500, [AGENT], undefined, scope).map((m) => m.id),
      running: dbApi.listMissions(500, undefined, 'running', scope).map((m) => m.id),
      heads: dbApi.listMissionHeads(500, undefined, undefined, scope).map((m) => m.id),
      byId: dbApi.listMissionRowsByIds(ids, scope).map((m) => m.id),
      latest: dbApi.listLatestMissionCandidates(AGENT, scope).map((m) => m.id),
      active: dbApi.listActiveMissions(0, scope).map((m) => m.id),
      stats: dbApi.getStats(scope).activeMissions.map((m) => m.id),
      search: dbApi.searchMissions({ q: 'zebra', viewer: scope }).map((m) => m.mission_id),
      prefix: dbApi.findMissionsByIdPrefix({ prefix: ids[0]!.slice(0, 8), viewer: scope }).map((m) => m.mission_id),
    };
    for (const [where, found] of Object.entries(seen)) {
      assert.deepEqual(found.filter((id) => ids.includes(id)), [], where);
    }
    assert.ok(seen.list.includes(origin));
  }
  // The answers of the day add nothing to the agent's activity, for one account as for all.
  const ofCompared = db.prepare(`SELECT COUNT(*) AS n FROM events WHERE mission_id IN (?, ?)`).get(...ids) as { n: number };
  assert.ok(ofCompared.n > 0);
  for (const scope of [null, viewer]) {
    const counted = dbApi.getStats(scope).activityByAgent.find((one) => one.agent === AGENT)?.count;
    const expected = db.prepare(
      `SELECT COUNT(*) AS n FROM events e JOIN missions m ON m.id = e.mission_id
        WHERE m.agent_name = ? AND m.source_channel <> 'compare' AND e.timestamp >= ?`,
    ).get(AGENT, new Date().setHours(0, 0, 0, 0)) as { n: number };
    assert.equal(counted, expected.n, 'activity by agent');
  }
  const recent = await call<{ events: { mission_id: string }[] }>('GET', '/api/events/recent?limit=1000');
  assert.equal(recent.json.events.some((one) => ids.includes(one.mission_id)), false, 'recent events');
  const newest = (db.prepare(`SELECT MAX(started_at) AS at FROM missions WHERE id IN (?, ?)`).get(...ids) as { at: number }).at;
  db.prepare(`UPDATE missions SET started_at = ?, ended_at = ? WHERE id = ?`).run(newest + 1_000_000, newest + 1_000_000, ids[0]);
  assert.ok(dbApi.lastActivityByAgent().find((one) => one.agent_name === AGENT)!.at < newest + 1_000_000, 'last activity');
  for (const id of [undefined, owner.id]) {
    assert.ok(!dbApi.getLatestSessionForAgent(AGENT, id)?.includes(ids[0]!), 'the session a new chat resumes');
  }
  const complete = heard.find((ev) => ev.kind === 'mission_complete' && ids.includes(ev.missionId));
  assert.ok(complete);
  assert.equal(eventFromBus(complete), null, 'an automation');
  assert.equal(missionWorthCapturing(ids[0]!), false, 'the memory');
  assert.equal(heard.some((ev) => ev.kind === 'notifications_changed'), false);

  // What they cost stays counted.
  assert.equal(dbApi.getMission(ids[0]!)!.total_cost_usd, 0.25);
  assert.ok((usageByDay(null, 1) ?? []).length > 0);
});

// Last: a change of the registry rebuilds the backends, and drops the recording put around them above.
test('another provider on the claude CLI answers on the same terms, or is refused when it cannot', async () => {
  const profile = (id: string) => ({ id, dialect: 'claude', label: id, models: [], defaultModel: null, env: { ANTHROPIC_BASE_URL: 'https://models.example.test' } });
  const undo = [
    registerProfile('acme', profile('acme-cloud'), { trusted: true }),
    registerProfile('acme', { ...profile('acme-plan-only'), supportedPermissionModes: ['plan', 'default'] }, { trusted: true }),
  ];
  const backend = getBackend('acme-cloud');
  const build = backend.buildSpawn;
  backend.buildSpawn = (opts) => { pending.push(opts); return build(opts); };
  try {
    const origin = conversation();
    const { backends } = (await call<{ backends: string[] }>('GET', `/api/missions/${origin}/compare`)).json;
    assert.ok(backends.includes('acme-cloud'), backends.join(', '));
    const r = await compare(origin, [PAIRS[0], { backend: 'acme-cloud', model: 'acme-large' }]);
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assertReadersOnly(launchOf(r.json.candidates[1]!.mission_id), 'acme-large');

    assert.equal(readOnlyBackendRefusal('acme-plan-only'), null, 'fit for an extension, in plan mode');
    assert.ok(!backends.includes('acme-plan-only'));
    launches = [];
    const refused = await compare(origin, [PAIRS[0], { backend: 'acme-plan-only', model: 'x' }]);
    assert.deepEqual([refused.status, refused.json.code], [400, 'compare_backend_refused']);
    assert.equal(launches.length, 0);
  } finally {
    backend.buildSpawn = build;
    for (const one of undo) one();
  }
});
