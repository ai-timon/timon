/**
 * A turn stopped because its agent went silent reaches the mission's journal
 * and its pilot (issue #793).
 *
 * Before, the stop was a sentence in the error of a `result`: a task stayed
 * open with nobody told. The pilot must hear of it once, by one channel only.
 *
 * Real `agent.ts` stream and real wake loop, fake processes, throwaway home.
 */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import '../tests/helpers/no-load-gate.js';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { randomUUID } from 'node:crypto';

// One replay, far away: what is said while it waits is what these tests read.
process.env.TIMON_TURN_RETRIES = '1';
process.env.TIMON_TURN_RETRY_BASE_MS = '600000';
// Each case leaves its fake conversations open until teardown.
process.env.TIMON_MAX_LIVE_MISSIONS = '50';
process.env.TIMON_DAY_MAX_LIVE_MISSIONS = '50';
const { deliveredInto, emit, LIVE, until } = await import('../tests/helpers/fake-cli.js');
const { interruptAgent, spawnAgent, turnRetryPending, upsertAgent } = await import('./agent.js');
const { dbApi } = await import('./db.js');
const { representBlockedTasks, startWake, warnPilotOfIdleStop } = await import('./wake.js');
const { formatInboxDigest } = await import('./wake-digest.js');
const { idleStopOf, idleTimeoutEventOf, silenceText } = await import('./idle-timeout.js');

const PILOT = 'idle.pilot';
const WORKER = 'idle.worker';
for (const name of [PILOT, WORKER]) {
  upsertAgent({ name, system_prompt: 'Test agent.',
    config: { cwd: process.env.TIMON_HOME, backend: LIVE, skills: [], mcp_servers: [], memory_scope: 'NONE' } });
}

type Rec = Record<string, unknown>;
const SILENT: Rec = {
  type: 'result', subtype: 'error', is_error: true, stop_reason: 'cancelled', total_cost_usd: 0,
  error: 'the agent produced nothing for too long: the turn was stopped', idle_timeout: true, idle_ms: 1_800_000,
};
const DONE: Rec = { type: 'result', subtype: 'success', is_error: false, result: 'Working on it.', total_cost_usd: 0 };

const result = (id: string, payload: Rec): void => emit(id, { type: 'result', payload });
const idleEvents = (id: string): Rec[] => dbApi.listEvents(id)
  .filter((e) => e.type === 'idle_timeout').map((e) => JSON.parse(e.payload) as Rec);
/** Every message about `missionId` the pilot was sent, read or not. */
const toldAbout = (missionId: string): Rec[] => dbApi.listInbox(PILOT, { limit: 500 })
  .filter((m) => m.from_mission === missionId).map((m) => JSON.parse(m.payload) as Rec);

const pilot = await spawnAgent(PILOT, 'Plan the series.');
emit(pilot, { type: 'system', payload: { subtype: 'init', session_id: 'pilot-session' } });
result(pilot, DONE);

/** A live mission of the worker, delegated by the pilot, on a task or not. */
async function delegated(taskTitle?: string): Promise<{ id: string; taskId: string | null }> {
  const id = await spawnAgent(WORKER, 'Do the work.', { channel: taskTitle ? 'dispatcher' : 'agent' }, { explicitResume: null });
  let taskId: string | null = null;
  if (taskTitle) {
    taskId = randomUUID();
    dbApi.createTask(taskId, taskTitle, WORKER, { type: 'code', creatorMissionId: pilot });
    dbApi.assignTaskMission(taskId, id);
    dbApi.updateTaskStatus(taskId, 'IN_PROGRESS');
  }
  dbApi.setMissionLineage(id, { parentMissionId: pilot, parentAgent: PILOT, ...(taskId ? { taskId } : {}) });
  emit(id, { type: 'system', payload: { subtype: 'init', session_id: `worker-${id}` } });
  return { id, taskId };
}

after(() => {
  const pending = dbApi.listInbox(PILOT, { limit: 1000 }).map((m) => m.id);
  if (pending.length) dbApi.expirePendingMessages(pending);
});

test('the mark is read from the field, never from the words of the error', () => {
  assert.deepEqual(idleStopOf(SILENT), { idle_ms: 1_800_000 });
  assert.deepEqual(idleStopOf({ idle_timeout: true }), { idle_ms: null });
  for (const other of [DONE, { ...SILENT, idle_timeout: undefined }, null, 'idle_timeout']) assert.equal(idleStopOf(other), null);
  assert.equal(idleTimeoutEventOf({ type: 'result', idle_timeout: true }), null);
  assert.deepEqual([1_800_000, 45_000, null].map((idle_ms) => silenceText({ idle_ms })), ['for 30 min', 'for 45 s', 'for too long']);
});

test('a silent agent on an open task: one journal event per stop, one warning into the pilot per series', { timeout: 30_000 }, async () => {
  const stop = startWake();
  try {
    const { id, taskId } = await delegated('port the parser');
    result(id, SILENT);
    assert.deepEqual(idleEvents(id), [{ type: 'idle_timeout', idle_ms: 1_800_000, retrying: false, repeated: false }]);
    // The end of a turn stays its `result`, what the readers of the journal rely on.
    const types = dbApi.listEvents(id).map((e) => e.type);
    assert.ok(types.indexOf('idle_timeout') < types.indexOf('result'));
    assert.equal(dbApi.getMission(id)?.interrupted_reason, null, 'a stopped turn is not a dead mission');
    assert.equal(dbApi.getTask(taskId!)?.status, 'IN_PROGRESS');

    const [warning, ...rest] = toldAbout(id);
    assert.equal(rest.length, 0);
    assert.deepEqual(
      { kind: warning!.kind, task_id: warning!.task_id, idle_timeout: warning!.idle_timeout, idle_ms: warning!.idle_ms, mission_id: warning!.mission_id },
      { kind: 'wake_recap', task_id: taskId, idle_timeout: true, idle_ms: 1_800_000, mission_id: id },
    );
    await until(() => deliveredInto(pilot, 'said nothing for 30 min'), 'the warning in the pilot conversation');
    assert.ok(deliveredInto(pilot, 'port the parser'));

    result(id, SILENT);
    assert.equal(idleEvents(id).at(-1)!.repeated, true, 'every stop is journaled');
    assert.equal(toldAbout(id).length, 1, 'the pilot already knows');

    // The agent came back to life, then hung again: that is news.
    result(id, DONE);
    result(id, SILENT);
    assert.equal(idleEvents(id).at(-1)!.repeated, false);
    assert.equal(toldAbout(id).length, 2);
  } finally {
    stop();
  }
});

test('a mission without a task says it in its return, with no second message', { timeout: 30_000 }, async () => {
  const stop = startWake();
  try {
    const { id } = await delegated();
    dbApi.setMissionReturnOwed(id, 1);
    result(id, SILENT);
    await until(() => toldAbout(id).length > 0, 'the return');
    const told = toldAbout(id);
    assert.deepEqual(told.map((p) => [p.kind, p.status, p.idle_timeout, p.idle_ms]), [['mission_complete', 'failed', true, 1_800_000]]);
    const digest = formatInboxDigest([{ from_agent: WORKER, payload: JSON.stringify(told[0]), created_at: 1 }]);
    assert.match(digest, /Mission ended \(failed\)\.\nIts agent said nothing for 30 min: Timon stopped the turn\./);
  } finally {
    stop();
  }
});

test('a replayed turn sends no return yet: the pilot is warned instead', { timeout: 30_000 }, async () => {
  const stop = startWake();
  try {
    const { id } = await delegated();
    // The provider was already struggling: its failure is transient, Timon replays the turn.
    emit(id, { type: 'provider_retry', payload: { type: 'provider_retry', attempt: 1, max: 3, cause: 'stream lost' } });
    result(id, SILENT);
    assert.equal(turnRetryPending(id), true);
    assert.deepEqual(idleEvents(id).map((e) => e.retrying), [true]);
    const told = toldAbout(id);
    assert.deepEqual(told.map((p) => [p.kind, p.idle_timeout, p.retrying]), [['wake_recap', true, true]]);
    assert.match(String(told[0]!.body), /replays the turn on its own/);
  } finally {
    stop();
  }
});

test('an ordinary end, a failure and a stop by hand journal nothing', async () => {
  const { id } = await delegated('nothing wrong here');
  result(id, DONE);
  result(id, { ...DONE, subtype: 'error', is_error: true, error: 'invalid request' });
  assert.deepEqual(idleEvents(id), []);

  const { id: cut } = await delegated('cut by a person');
  interruptAgent(cut);
  result(cut, SILENT);
  assert.deepEqual(idleEvents(cut), [], 'the turn was being cut already');
});

test('nobody is warned of a chat, a closed task or a task handed to another mission', async () => {
  const stopped = { type: 'idle_timeout', idle_ms: 1_800_000, retrying: false, repeated: false } as const;
  const woken: string[] = [];
  const wake = (agent: string): void => { woken.push(agent); };

  const chat = await spawnAgent(WORKER, 'hello', undefined, { explicitResume: null });
  warnPilotOfIdleStop(chat, stopped, wake);

  const closed = await delegated('already closed');
  dbApi.updateTaskStatus(closed.taskId!, 'DONE', { doneComment: 'done' });
  const before = toldAbout(closed.id).length;
  warnPilotOfIdleStop(closed.id, stopped, wake);
  assert.equal(toldAbout(closed.id).length, before);

  const moved = await delegated('handed over');
  dbApi.assignTaskMission(moved.taskId!, chat);
  warnPilotOfIdleStop(moved.id, stopped, wake);
  assert.equal(toldAbout(moved.id).length, 0);
  assert.deepEqual(woken, []);
});

test('a warning that expired unread does not hand a task a person blocked back to the pilot', async () => {
  const { id, taskId } = await delegated('blocked by a person');
  warnPilotOfIdleStop(id, { type: 'idle_timeout', idle_ms: 1_800_000, retrying: false, repeated: false }, () => undefined);
  assert.equal(toldAbout(id).length, 1);
  dbApi.updateTaskStatus(taskId!, 'BLOCKED', { blockedReason: 'cancelled' });
  dbApi.markTaskReturnNotified(taskId!);
  dbApi.expirePendingMessages(dbApi.listInbox(PILOT, { limit: 500 }).map((m) => m.id));
  representBlockedTasks();
  assert.equal(dbApi.listInbox(PILOT, { limit: 500 })
    .filter((m) => m.status === 'pending' && m.payload.includes(taskId!)).length, 0);
});
