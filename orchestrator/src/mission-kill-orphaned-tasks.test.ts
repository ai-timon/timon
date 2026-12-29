/**
 * Stopping a pilot says which open tasks it leaves behind, and nothing brings that pilot back on
 * its own (#794). The stop used to close the mission row only: its tasks stayed on the board with
 * no word about them, and the next return of the series reopened the mission a person had stopped.
 *
 * An idle reap records the same `terminated` / `killed` as a stop: its pilot must still resume.
 */
import { createTestAccount } from '../tests/helpers/accounts.js';
import './test-home.js';
import '../tests/helpers/paid-license.js';
import '../tests/helpers/trusted-members.js';
import '../tests/helpers/no-load-gate.js';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once, EventEmitter } from 'node:events';
import type { AddressInfo } from 'node:net';
import { PassThrough } from 'node:stream';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import express from 'express';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
const { getHost } = await import('./host/index.js');
await import('../tests/helpers/claude-provider.js');
const { isRunning, killAgent, reapStaleMissions, respawnWithResume, spawnAgent, upsertAgent } = await import('./agent.js');
const { dbApi } = await import('./db.js');
const { recipientForTask, resumablePilot, startWake } = await import('./wake.js');
const { createDaemonAuthMiddleware } = await import('./plugins-bundled/http/auth.js');
const { registerRoutes } = await import('./plugins-bundled/missions/routes.js');
const { issueMissionApiToken } = await import('./users/api-tokens.js');

const PILOT = 'orphan.main';
const WORKER = 'orphan.coder';
for (const name of [PILOT, WORKER]) {
  upsertAgent({
    name,
    system_prompt: 'Test agent.',
    config: { cwd: process.env.TIMON_HOME, backend: 'claude', skills: [], mcp_servers: [], memory_scope: 'NONE' },
  });
}

const DAEMON_TOKEN = 'orphaned-tasks-daemon-token';
const app = express();
app.use(createDaemonAuthMiddleware({ required: true, token: DAEMON_TOKEN }));
app.use(express.json());
registerRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const host = getHost();
const realSpawn = host.spawn;
const children = new Map<string, ChildProcessWithoutNullStreams>();
host.spawn = ((_cmd, _args, options) => {
  const child = new EventEmitter() as ChildProcessWithoutNullStreams;
  child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
  // Alive for the reaper's probe: a dead one would make its mission an orphan, not an idle one.
  const state = child as { pid: number; exitCode: number | null; signalCode: NodeJS.Signals | null };
  Object.assign(state, { pid: process.pid, exitCode: null, signalCode: null });
  child.kill = () => { state.exitCode = 0; child.emit('exit', 0); child.emit('close', 0); return true; };
  children.set(String(options?.env?.TIMON_MISSION_ID), child);
  return child;
}) as typeof host.spawn;

const warnings: string[] = [];
const realWarn = console.warn;
console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(' ')); };

after(() => {
  for (const child of children.values()) child.kill();
  host.spawn = realSpawn;
  console.warn = realWarn;
  server.close();
});

async function until(check: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 8000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const emit = (missionId: string, event: unknown) =>
  children.get(missionId)!.stdout.emit('data', Buffer.from(JSON.stringify(event) + '\n'));

function openTask(pilot: string | null, opts: { status?: 'IN_PROGRESS' | 'BLOCKED' | 'DONE'; seriesId?: string; owner?: string } = {}): string {
  const id = randomUUID();
  dbApi.createTask(id, `task ${id.slice(0, 4)}`, WORKER, {
    type: 'code', creatorMissionId: pilot,
    ...(opts.seriesId ? { seriesId: opts.seriesId } : {}), ...(opts.owner ? { ownerUserId: opts.owner } : {}),
  });
  if (opts.status) dbApi.updateTaskStatus(id, opts.status);
  return id;
}

/** A mission row with no process: `killAgent` closes it on the spot. */
function row(owner: string | null = null, session = true): string {
  const id = randomUUID();
  dbApi.createMission(id, PILOT, 'pilot of the series', { channel: 'chat' }, owner);
  if (session) dbApi.setMissionSession(id, `session-${id}`);
  return id;
}

/** A pilot with a live process whose turn is over. */
async function livePilot(): Promise<string> {
  const id = await spawnAgent(PILOT, 'Plan the series.');
  emit(id, { type: 'system', subtype: 'init', session_id: `session-${id}` });
  emit(id, { type: 'result', subtype: 'success', is_error: false, result: 'Tasks queued.' });
  await until(() => dbApi.missionTurnEnded(id) && !!dbApi.getMission(id)?.session_id, 'the first turn');
  return id;
}

type Orphaned = { mission_status: string; source: string; tasks: Array<{ id: string; title: string; status: string; agent_name: string }> };
const reports = (missionId: string): Orphaned[] => dbApi.listEvents(missionId)
  .filter((e) => e.type === 'orphaned_tasks').map((e) => JSON.parse(e.payload) as Orphaned);
const ids = (tasks: Array<{ id: string }>) => tasks.map((t) => t.id).sort();
const warned = (missionId: string, tag: string) => warnings.filter((l) => l.startsWith(tag) && l.includes(missionId.slice(0, 8)));
/** Past every idle threshold: the reaper frees the process. */
async function reap(id: string): Promise<void> {
  reapStaleMissions([], Date.now() + 86_400_000);
  await until(() => !isRunning(id), 'the idle reap');
}

test('the open tasks of a mission are those it pilots, once each', () => {
  const pilot = row();
  const pending = openTask(pilot);
  const running = openTask(pilot, { status: 'IN_PROGRESS' });
  const blocked = openTask(pilot, { status: 'BLOCKED' });
  openTask(pilot, { status: 'DONE' });
  const unpiloted = openTask(null, { seriesId: pilot });
  openTask(row());
  // Another mission took the helm of this one: the series keeps its id.
  const handedOver = openTask(row(), { seriesId: pilot });

  const found = dbApi.listOpenTasksOwnedByMission(pilot);
  assert.deepEqual(ids(found), [pending, running, blocked, unpiloted].sort());
  assert.ok(!ids(found).includes(handedOver));
  assert.deepEqual(found.find((t) => t.id === blocked), {
    id: blocked, title: `task ${blocked.slice(0, 4)}`, status: 'BLOCKED', agent_name: WORKER,
  });
});

test('a stop reports the open tasks in the log and the thread, and leaves them alone', () => {
  const pilot = row();
  const task = openTask(pilot);
  assert.equal(killAgent(pilot, { source: 'test: stop' }), 'closed');
  assert.deepEqual(reports(pilot).map((r) => [r.mission_status, r.source, ids(r.tasks)]), [['terminated', 'test: stop', [task]]]);
  assert.equal(warned(pilot, '[orphaned-tasks]').length, 1);
  assert.equal(dbApi.getTask(task)?.status, 'PENDING');
  assert.equal(dbApi.getTask(task)?.creator_mission_id, pilot);
});

test('a live pilot is reported once, however many stops it receives', async () => {
  const pilot = await livePilot();
  const task = openTask(pilot);
  const child = children.get(pilot)!;
  const exit = child.kill;
  child.kill = () => true; // The process takes its time to exit.
  assert.equal(killAgent(pilot, { source: 'test: stop' }), 'killed');
  assert.equal(killAgent(pilot, { source: 'test: stop again' }), 'killed');
  assert.deepEqual(reports(pilot).map((r) => ids(r.tasks)), [[task]]);
  assert.equal(resumablePilot(pilot), null, 'refused before the process is even gone');
  child.kill = exit;
  child.kill();
  await until(() => !isRunning(pilot), 'the exit');
  assert.equal(dbApi.getMission(pilot)?.interrupted_reason, 'killed');
});

test('nothing is reported without open tasks, nor when the conversation goes on', () => {
  const alone = row();
  killAgent(alone, { source: 'test: stop' });
  assert.deepEqual(reports(alone), []);
  const closedItsTask = row();
  openTask(closedItsTask);
  killAgent(closedItsTask, { source: 'kanban: task closed', resumable: true });
  assert.deepEqual(reports(closedItsTask), []);
  assert.equal(resumablePilot(closedItsTask), closedItsTask);
});

test('the report does not hide the quota that ended the mission', () => {
  const pilot = row();
  openTask(pilot);
  const refusal = dbApi.insertEvent(pilot, 'rate_limit_event', {
    type: 'rate_limit_event', rate_limit_info: { status: 'rejected', rateLimitType: 'five_hour', resetsAt: 1 },
  });
  const now = Date.now;
  Date.now = () => refusal.timestamp + 30 * 60_000;
  try { killAgent(pilot, { source: 'test: stop' }); } finally { Date.now = now; }
  assert.equal(reports(pilot).length, 1);
  assert.equal(dbApi.detectMissionDeathSignal(pilot)?.reason, 'rate_limit');
});

test('the stop route lists the orphaned tasks the caller may see, beside the fields it had', async () => {
  const alice = createTestAccount(dbApi, { email: 'orphan-alice@example.test', name: 'Alice', passwordHash: 'unused' });
  const bob = createTestAccount(dbApi, { email: 'orphan-bob@example.test', name: 'Bob', passwordHash: 'unused' });
  const stop = async (missionId: string, headers: Record<string, string>) => {
    const res = await fetch(`${base}/api/missions/${missionId}`, { method: 'DELETE', headers });
    return { status: res.status, body: await res.json() as { ok?: boolean; outcome?: string; orphaned_tasks?: Orphaned['tasks'] } };
  };
  const pilot = row(alice.id);
  const mine = openTask(pilot);
  openTask(pilot, { owner: bob.id });

  const anonymous = await stop(pilot, {});
  assert.equal(anonymous.status, 401);
  assert.ok(!('orphaned_tasks' in anonymous.body));
  const caller = row(alice.id);
  const { status, body } = await stop(pilot, { authorization: `Bearer ${issueMissionApiToken(caller)}` });
  assert.equal(status, 200);
  assert.deepEqual(body, {
    ok: true, outcome: 'closed',
    orphaned_tasks: [{ id: mine, title: `task ${mine.slice(0, 4)}`, status: 'PENDING', agent_name: WORKER }],
  });
  const plain = await stop(row(), { authorization: `Bearer ${DAEMON_TOKEN}` });
  assert.deepEqual(plain.body, { ok: true, outcome: 'closed' }, 'no field without orphaned tasks');
});

test('an idle-reaped pilot still resumes; a stopped one does not, until someone reopens it', async () => {
  const pilot = await livePilot();
  const task = openTask(pilot);
  await reap(pilot);
  assert.equal(dbApi.getMission(pilot)?.status, 'terminated');
  assert.equal(dbApi.getMission(pilot)?.interrupted_reason, 'killed', 'the reap records the cause of a stop');
  assert.deepEqual(reports(pilot), []);
  assert.equal(resumablePilot(pilot), pilot);

  assert.ok(await respawnWithResume(pilot, 'Carry on.'));
  killAgent(pilot, { source: 'test: stop' });
  await until(() => !isRunning(pilot), 'the stop');
  assert.equal(resumablePilot(pilot), null);
  assert.equal(resumablePilot(pilot), null);
  const refusals = warned(pilot, '[wake] pilot');
  assert.equal(refusals.length, 1, 'said once');
  assert.match(refusals[0]!, /cannot be resumed \(stopped on purpose\)/);
  assert.deepEqual(recipientForTask(dbApi.getTask(task)!), { agent: PILOT, toMission: null, standIn: '' });

  assert.ok(await respawnWithResume(pilot, 'I need you after all.'));
  emit(pilot, { type: 'result', subtype: 'success', is_error: false, result: 'Back.' });
  await until(() => dbApi.missionTurnEnded(pilot), 'the reopened turn');
  await reap(pilot);
  assert.equal(resumablePilot(pilot), pilot, 'the reopened conversation pilots again');
});

test('a pilot whose turn failed keeps its helm; one without a session says why it cannot', () => {
  const failed = row();
  openTask(failed);
  killAgent(failed, { source: 'test: first turn failed', failed: true });
  assert.deepEqual(reports(failed).map((r) => r.mission_status), ['failed']);
  assert.equal(resumablePilot(failed), failed);
  const blank = row(null, false);
  assert.equal(resumablePilot(blank), null);
  assert.match(warned(blank, '[wake] pilot')[0] ?? '', /no session/);
});

for (const how of ['stopped', 'reaped'] as const) {
  test(`a return of the series of a ${how} pilot ${how === 'stopped' ? 'opens a mission that takes over' : 'lands in that pilot'}`, { timeout: 20_000 }, async () => {
    const pilot = await livePilot();
    const task = openTask(pilot);
    const sibling = openTask(pilot);
    const worker = randomUUID();
    dbApi.createMission(worker, WORKER, 'the work', { channel: 'dispatcher' });
    dbApi.assignTaskMission(task, worker);
    dbApi.setMissionLineage(worker, { parentMissionId: pilot, parentAgent: PILOT, taskId: task });
    if (how === 'stopped') killAgent(pilot, { source: 'test: stop' });
    else await reap(pilot);
    await until(() => !isRunning(pilot), 'the pilot process to end');

    const missions = () => dbApi.listMissions(100, [PILOT]);
    const before = new Set(missions().map((m) => m.id));
    const fresh = () => missions().find((m) => !before.has(m.id))?.id;
    const told = (id: string) => dbApi.listEvents(id).some((e) => e.type === 'user' && e.payload.includes('needs a key'));
    const stopWake = startWake();
    try {
      dbApi.updateTaskStatus(task, 'BLOCKED', { blockedReason: 'needs a key' });
      if (how === 'reaped') {
        await until(() => told(pilot), 'the return in the pilot');
        assert.equal(fresh(), undefined);
        assert.equal(dbApi.getTask(sibling)?.creator_mission_id, pilot);
      } else {
        await until(() => dbApi.getTask(sibling)?.creator_mission_id !== pilot, 'the takeover');
        assert.equal(dbApi.getTask(sibling)?.creator_mission_id, fresh());
        assert.equal(dbApi.getMission(pilot)?.status, 'terminated', 'the stopped pilot stays stopped');
        assert.ok(!told(pilot));
      }
    } finally { stopWake(); }
  });
}
