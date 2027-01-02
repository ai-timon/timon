/**
 * The goals (`plugins/goal`), mounted by the real loader over the built package,
 * behind the real credentials and the real chat route. The CLIs and the judge's
 * model are stand-ins. `goal-engine.test.ts` holds the loop to its bounds; here it
 * is who may act, and what the daemon does with what the loop asks.
 */
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import '../../tests/helpers/no-load-gate.js';
import '../../tests/helpers/trusted-members.js';
import assert from 'node:assert/strict';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { PassThrough } from 'node:stream';
import { after, beforeEach, test } from 'node:test';
import { Context } from '@deepseek-ai/cordis';
import express from 'express';
import type { OneShotRun } from './models-facade.js';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
process.env.TIMON_FALLBACK_ENABLED = '1';
const { stubCliBinaries, stubCodexSignIn } = await import('../../tests/helpers/official-providers.js');
await stubCliBinaries('claude', 'codex');
await stubCodexSignIn();
await import('../../tests/helpers/claude-provider.js');
const { createTestAccount, grantTestPermissions } = await import('../../tests/helpers/accounts.js');
const { getHost } = await import('../host/index.js');
const { spawnAgent, upsertAgent, getTurnState, interruptAgent, killAgent, reapStaleMissions } = await import('../agent.js');
const { clearBackendCooldown } = await import('../backend-fallback.js');
const { dbApi } = await import('../db.js');
const { createHttpPlugin } = await import('../kernel/http-service.js');
const { PLUGINS_DIR } = await import('../paths.js');
const { createDaemonAuthMiddleware } = await import('../plugins-bundled/http/auth.js');
const { registerRoutes } = await import('../plugins-bundled/missions/routes.js');
const { issueMissionApiToken } = await import('../users/api-tokens.js');
const { hashSessionToken, issueSessionToken, SESSION_COOKIE } = await import('../users/session.js');
const { resolveBuiltins } = await import('./builtin.js');
const { daemonHost } = await import('./context.js');
const { PluginLoader } = await import('./loader.js');
const { modelsFor } = await import('./models-facade.js');
const { pluginSpawnLimit } = await import('./policy.js');
const { open: openMissions } = await import('../system-api/missions.js');

type Launch = { child: ChildProcessWithoutNullStreams; args: readonly string[]; input: string[] };
const launches: Launch[] = [];
const host = getHost();
const originalSpawn = host.spawn;
/** The next CLI does not start. */
let broken = false;
host.spawn = ((_cmd: string, args: readonly string[]) => {
  if (broken) { broken = false; throw new Error('the CLI does not start'); }
  const child = new EventEmitter() as ChildProcessWithoutNullStreams;
  child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
  child.pid = 4245; child.exitCode = null; child.signalCode = null;
  child.kill = () => { child.exitCode = 0; child.emit('exit', 0); child.emit('close', 0); return true; };
  const launch: Launch = { child, args: args ?? [], input: [] };
  child.stdin.on('data', (data: Buffer) => { launch.input.push(data.toString()); });
  launches.push(launch);
  return child;
}) as typeof host.spawn;

let judge: () => object = () => ({ verdict: 'not_met', missing: 'one test fails', progress: true });
const asked: Array<Parameters<OneShotRun>[0]> = [];
const TOKEN = 'goal-daemon-token';
const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: true }));
app.use(express.json());
registerRoutes(app);
const root = new Context();
await root.plugin(createHttpPlugin(app));
/** Share of its quota each backend used. */
const used: Record<string, number> = {};
const daemon = daemonHost(root);
const usage: typeof daemon.usage = {
  ...daemon.usage,
  get: async (backend) => ({
    backend, usage: { windows: { five_hour: { utilization: used[backend] ?? 0, resets_at: new Date(Date.now() + 3_600_000).toISOString() } } },
  }) as unknown as Awaited<ReturnType<typeof daemon.usage.get>>,
};
const loader = new PluginLoader(root, {
  dir: PLUGINS_DIR, publicKeys: [], plugins: () => ({}),
  host: { ...daemon, usage, models: { open: (scope) => modelsFor(scope, async (input) => { asked.push(input); return JSON.stringify(judge()); }) } },
  builtins: () => resolveBuiltins({ release: null }).filter((b) => b.pkg === '@timon-ai/plugin-goal'),
});
const [record] = await loader.update();
assert.equal(record?.state, 'active', record?.reason ?? undefined);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const missions: string[] = [];
after(async () => {
  for (const id of missions) killAgent(id, { source: 'test' });
  for (const { child } of launches) if (child.exitCode === null) child.kill();
  host.spawn = originalSpawn;
  server.closeAllConnections();
  await new Promise((resolve) => { server.close(resolve); });
  await loader.dispose();
  await root.fiber.dispose();
});
beforeEach(() => { for (const backend of ['claude', 'codex']) clearBackendCooldown(backend); });

const account = (name: string): string => {
  const { id } = createTestAccount(dbApi, { email: `goal-${name}@example.test`, name, passwordHash: 'x' });
  grantTestPermissions(dbApi, id, ['plugin:goal', 'missions:spawn']);
  return id;
};
const ada = account('ada');
const ben = account('ben');
function session(userId: string): Record<string, string> {
  const raw = issueSessionToken();
  dbApi.createSession({ tokenHash: hashSessionToken(raw), userId, expiresAt: Date.now() + 3_600_000 });
  return { cookie: `${SESSION_COOKIE}=${raw}` };
}
const asAda = session(ada);
const bearer = (token: string): Record<string, string> => ({ authorization: `Bearer ${token}` });

type Reply = { status: number; json: { goal?: { state: string; reason: string | null; turns: number; maxTurns: number | null } | null; command?: { message: string }; code?: string } };
async function call(method: 'GET' | 'POST', path: string, who: Record<string, string>, body?: unknown): Promise<Reply> {
  const res = await fetch(`${base}${path}`, {
    method, headers: { 'content-type': 'application/json', ...who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) as Reply['json'] };
}
const type = (id: string, input: string, who = asAda) => call('POST', `/api/agents/${id}/send`, who, { input });
const goalOf = async (id: string) => (await call('GET', `/api/plugins/goal/goals/${id}`, asAda)).json.goal;

async function until(check: () => boolean | Promise<boolean>, label: string): Promise<void> {
  const deadline = Date.now() + 15_000;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}`);
    await new Promise((resolve) => { setTimeout(resolve, 10); });
  }
}
const emit = (launch: Launch, event: unknown): void => { launch.child.stdout.emit('data', Buffer.from(`${JSON.stringify(event)}\n`)); };
const said = (id: string): string[] => dbApi.listEvents(id).filter((e) => e.type === 'user').map((e) => e.payload);

/** A conversation of Ada's on claude, at rest, which goes to `next` when claude is dry. */
async function chat(next: string | null = null): Promise<{ id: string; launch: Launch }> {
  const agent = `goal-${randomUUID().slice(0, 8)}`;
  upsertAgent({ name: agent, system_prompt: 'Test agent.', config: {
    cwd: process.env.TIMON_HOME, backend: 'claude', model: 'opus', skills: [], mcp_servers: [], memory_scope: 'NONE',
  } });
  const id = await spawnAgent(agent, 'First question.', undefined, { ownerUserId: ada });
  missions.push(id);
  dbApi.setSeriesFallback(dbApi.seriesIdForMission(id) ?? id, 'orchestrator', next, null);
  const launch = launches.at(-1)!;
  emit(launch, { type: 'system', subtype: 'init', session_id: `session-${id}` });
  emit(launch, { type: 'result', subtype: 'success', is_error: false, result: 'Answered.' });
  assert.notEqual(getTurnState(id)?.turnActive, true);
  return { id, launch };
}
/** The agent runs the tests, and its turn ends. */
function work(launch: Launch, output: string): void {
  const id = `tool-${randomUUID()}`;
  emit(launch, { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command: 'npm test' } }] } });
  emit(launch, { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: output }] } });
  emit(launch, { type: 'result', subtype: 'success', is_error: false, result: 'Done.' });
}

test('an anonymous, another account, an agent and the daemon token are refused on every route', async () => {
  const { id } = await chat();
  assert.equal((await type(id, '/goal the tests pass')).status, 200);
  const path = `/api/plugins/goal/goals/${id}`;
  const agent = bearer(issueMissionApiToken(id));
  const gestures = ['pause', 'resume', 'clear'];
  // The daemon hides the package from a mission's token before the route reads it.
  for (const [who, status] of [[{}, 401], [agent, 404], [bearer(TOKEN), 403]] as const) {
    assert.equal((await call('GET', path, who)).status, status);
    for (const gesture of gestures) assert.equal((await call('POST', `${path}/${gesture}`, who, {})).status, status, gesture);
  }
  const asBen = session(ben);
  assert.deepEqual((await call('GET', path, asBen)).json, { goal: null });
  for (const gesture of gestures) assert.equal((await call('POST', `${path}/${gesture}`, asBen, {})).status, 404, gesture);
  assert.equal((await goalOf(id))?.state, 'active', 'nobody touched it');
  // Typed by the agent itself, the command is a text like another.
  const before = await goalOf(id);
  await type(id, '/goal clear', agent);
  assert.equal((await goalOf(id))?.state, before?.state);
});

test('from the chat to the proof: more turns than a plugin may start by default, each one checked', async () => {
  assert.equal(pluginSpawnLimit('goal').max, null);
  const { id, launch } = await chat();
  asked.length = 0;
  assert.equal((await type(id, '/goal the tests pass')).status, 200);
  assert.equal(said(id).filter((text) => text.includes('the tests pass')).length, 1);
  for (let turn = 1; turn <= 7; turn++) {
    await until(() => getTurnState(id)?.turnActive === true, `turn ${turn}`);
    const count = said(id).length;
    work(launch, `tests 12, fail ${8 - turn}`);
    await until(() => said(id).length > count + 1, `the message after turn ${turn}`);
  }
  assert.equal(asked.length, 7);
  assert.match(said(id).at(-1)!, /The goal is not met yet/);
  assert.match(said(id).at(-1)!, /plugin:goal/, 'the thread says who spoke');
  judge = () => ({ verdict: 'met', evidence: 'tests 12, fail 0', progress: true });
  await until(() => getTurnState(id)?.turnActive === true, 'the last turn');
  work(launch, 'tests 12, fail 0');
  await until(async () => (await goalOf(id))?.state === 'met', 'the goal');
  judge = () => ({ verdict: 'not_met', missing: 'one test fails', progress: true });
  const goal = await goalOf(id);
  assert.deepEqual([goal?.turns, goal?.maxTurns, goal?.reason], [8, null, 'evidence']);
  const over = await call('POST', `/api/plugins/goal/goals/${id}/resume`, asAda, {});
  assert.deepEqual([over.status, over.json.code], [409, 'goal_over']);
});

/** The quota refuses the turn under way. */
function refuse(launch: Launch, id: string): void {
  emit(launch, { type: 'system', subtype: 'init', session_id: `session-${id}` });
  emit(launch, { type: 'rate_limit_event', rate_limit_info: { status: 'rejected', rateLimitType: 'five_hour', resetsAt: Math.floor(Date.now() / 1000) + 3_600 } });
  emit(launch, { type: 'result', subtype: 'success', is_error: true, result: 'You have hit your limit' });
}

test('a quota that runs out moves the goal to the next provider, and pauses it only at the end of the chain', async () => {
  const moving = await chat('codex');
  await type(moving.id, '/goal the build is clean');
  const count = launches.length;
  refuse(moving.launch, moving.id);
  await until(() => dbApi.getMission(moving.id)?.backend_override === 'codex' && launches.length > count, 'the move');
  await until(() => getTurnState(moving.id)?.turnActive === true, 'the turn on the next provider');
  assert.equal((await goalOf(moving.id))?.state, 'active');

  clearBackendCooldown('claude');
  const stuck = await chat(null);
  await type(stuck.id, '/goal the build is clean');
  refuse(stuck.launch, stuck.id);
  await until(async () => (await goalOf(stuck.id))?.state === 'paused', 'the pause');
  const goal = await goalOf(stuck.id) as { reason: string; reopensAt: number | null };
  assert.equal(goal.reason, 'quota');
  assert.ok((goal.reopensAt ?? 0) > Date.now(), 'and says when to come back');
});

test('an early move whose CLI does not start leaves the goal at work where it was', async (t) => {
  t.after(() => { used.claude = 0; broken = false; });
  const { id, launch } = await chat('codex');
  await type(id, '/goal the build is clean');
  used.claude = 92;
  broken = true;
  const count = launches.length;
  work(launch, 'tests 12, fail 1');
  await until(() => launches.length > count && getTurnState(id)?.turnActive === true, 'the turn on the same provider');
  assert.equal(broken, false, 'the move was tried');
  assert.equal((await goalOf(id))?.state, 'active');
  assert.notEqual(dbApi.getMission(id)?.backend_override, 'codex');
  const back = launches.at(-1)!;
  const before = said(id).length;
  emit(back, { type: 'system', subtype: 'init', session_id: `session-${id}` });
  work(back, 'tests 12, fail 1');
  await until(() => said(id).length > before + 1, 'the next message');
  assert.equal(launches.length, count + 1, 'the same process, and no other move');
});

/** The goal waits for a task its agent created. */
async function waiting(): Promise<{ id: string; task: string; launch: Launch }> {
  const { id, launch } = await chat();
  await type(id, '/goal the docs build');
  const task = randomUUID();
  dbApi.createTask(task, 'handed over', dbApi.getMission(id)!.agent_name, { type: 'code', creatorMissionId: id });
  work(launch, 'handed over');
  await until(async () => (await goalOf(id) as { waiting?: boolean } | null)?.waiting === true, 'the wait');
  return { id, task, launch };
}

test('a conversation stopped after a long wait pauses its goal, and what comes next sends nothing', async (t) => {
  const { id, task } = await waiting();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 11 * 60_000 });
  const stopped = await fetch(`${base}/api/missions/${id}`, { method: 'DELETE', headers: asAda });
  const goal = await goalOf(id);
  t.mock.timers.reset();
  assert.equal(stopped.status, 200);
  assert.deepEqual([goal?.state, goal?.reason], ['paused', 'stopped']);

  dbApi.setTaskStatusOnly(task, 'DONE', 'done');
  const [count, questions] = [launches.length, asked.length];
  await type(id, 'What did you find?');
  await until(() => launches.length > count && getTurnState(id)?.turnActive === true, 'the turn of the person');
  const before = said(id).length;
  emit(launches.at(-1)!, { type: 'system', subtype: 'init', session_id: `session-${id}` });
  work(launches.at(-1)!, 'tests 12, fail 1');
  await new Promise((resolve) => { setTimeout(resolve, 200); });
  assert.equal(getTurnState(id)?.turnActive, false);
  assert.equal(said(id).length, before + 1, 'the output of the tool, and no message');
  assert.equal(asked.length, questions);
});

test('a process released for its idleness leaves the goal waiting for the work handed over', async () => {
  const { id, launch } = await waiting();
  // The reaper looks for the process: only one that exists is idle.
  Object.assign(launch.child, { pid: process.pid });
  reapStaleMissions([], Date.now() + 61 * 60_000);
  await until(() => dbApi.getMission(id)?.status === 'terminated', 'the end of the process');
  assert.equal(launch.child.exitCode, 0, 'released, not lost');
  assert.equal((await goalOf(id))?.state, 'active');
});

test('a turn out of time is cut even when its agent ignores the request', async (t) => {
  const missionsApi = openMissions();
  const { id, launch } = await chat();
  assert.deepEqual([missionsApi.turnActive(id), missionsApi.runnerOf(id), missionsApi.waitsFor(id)], [false, null, []]);
  assert.equal(missionsApi.cwdOf(id), process.env.TIMON_HOME);
  assert.equal(missionsApi.stopTurn(id, 'test'), false, 'nothing to cut');
  await type(id, '/goal the docs build');
  assert.equal(missionsApi.turnActive(id), true);
  const die = launch.child.kill.bind(launch.child);
  let asks = 0;
  launch.child.kill = () => { asks += 1; return asks > 1 ? die() : true; };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal(missionsApi.stopTurn(id, 'test'), true);
  assert.deepEqual([asks, missionsApi.turnActive(id)], [1, true], 'it goes on');
  t.mock.timers.tick(30_000);
  t.mock.timers.reset();
  await until(() => !missionsApi.turnActive(id), 'the end of the process');
  assert.ok(asks > 1);
});

test('the Stop button pauses the goal, and the screen resumes, pauses and clears it', async () => {
  const { id } = await chat();
  await type(id, '/goal the docs build');
  interruptAgent(id);
  assert.deepEqual([(await goalOf(id))?.state, (await goalOf(id))?.reason], ['paused', 'stopped']);
  const path = `/api/plugins/goal/goals/${id}`;
  const resumed = await call('POST', `${path}/resume`, asAda, {});
  assert.equal(resumed.status, 200);
  assert.equal(resumed.json.goal?.state, 'active');
  assert.equal((await call('POST', `${path}/pause`, asAda, {})).json.goal?.reason, 'person');
  assert.deepEqual((await call('POST', `${path}/clear`, asAda, {})).json, { goal: null });
  assert.match((await type(id, '/goal')).json.command!.message, /There is no goal here/);
});
