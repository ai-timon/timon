/**
 * `TIMON_MAX_ACTIVE_TURNS_PER_AGENT` (#146): an agent runs at most that many
 * turns at once, and nothing changes while the setting is off.
 *
 * What counts is the turn: a mission at rest holds no slot. A refusal leaves
 * nothing behind (no mission row, no process, no event), and what can wait
 * (a Kanban task, a wake) waits instead of failing.
 *
 * Real admission, wake loop and dispatcher; the CLIs are played by the test.
 */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import '../tests/helpers/no-load-gate.js';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import type { Dialect } from './backends/types.js';

const { emit, exitClean, finishTurn, launches, LIVE, ONE_SHOT, sleep, until } = await import('../tests/helpers/fake-cli.js');
const {
  agentTurnRefusal, getTurnState, isRunning, killAgent, respawnWithResume, sendToAgent, spawnAgent, steerMission, upsertAgent,
} = await import('./agent.js');
const { db, dbApi } = await import('./db.js');
const { dispatchWaitOf } = await import('./dispatch-wait.js');
const { startDispatcher } = await import('./dispatcher.js');
const { getDialect } = await import('./backends/registry.js');
const { resolve, setSetting } = await import('./settings.js');
const { TurnCapacityError } = await import('./turn-admission.js');
const { startWake } = await import('./wake.js');

const KEY = 'TIMON_MAX_ACTIVE_TURNS_PER_AGENT';
const limit = (value: number | null): void => assert.deepEqual(setSetting(KEY, value === null ? null : String(value)), { ok: true });

const started: string[] = [];
function agent(name: string, backend = LIVE): string {
  upsertAgent({ name, system_prompt: 'Test agent.',
    config: { cwd: process.env.TIMON_HOME, backend, skills: [], mcp_servers: [], memory_scope: 'NONE' } });
  return name;
}
async function open(name: string, text = 'Work.'): Promise<string> {
  const id = await spawnAgent(name, text, undefined, { explicitResume: null });
  started.push(id);
  emit(id, { type: 'system', payload: { subtype: 'init', session_id: randomUUID() } });
  await until(() => !!dbApi.getMission(id)?.session_id, 'the session');
  return id;
}
const missionsOf = (name: string) => dbApi.listMissions(50, [name]);

afterEach(() => {
  limit(null);
  for (const id of started.splice(0)) if (isRunning(id)) killAgent(id, { source: 'test' });
});

test('off by default: an agent opens as many turns as before', async () => {
  const name = agent('limit.off');
  assert.deepEqual([resolve(KEY)?.value, resolve(KEY)?.source], [0, 'default']);
  for (let i = 0; i < 4; i += 1) await open(name);
  assert.equal(missionsOf(name).filter((m) => getTurnState(m.id)?.turnActive).length, 4);
  assert.equal(agentTurnRefusal(name), null);
});

test('at the limit a new mission is refused and leaves nothing behind; other agents are not concerned', async () => {
  const name = agent('limit.spawn');
  limit(2);
  await open(name);
  await open(name);
  const before = launches.length;
  const missionId = randomUUID();
  await assert.rejects(spawnAgent(name, 'One too many.', undefined, { missionId }), (err: unknown) => {
    assert.ok(err instanceof TurnCapacityError);
    assert.deepEqual([err.agent, err.active, err.max], [name, 2, 2]);
    return true;
  });
  assert.equal(dbApi.getMission(missionId), undefined, 'no mission row, so no failed mission');
  assert.equal(launches.length, before, 'no process');
  await open(agent('limit.other'));
});

test('a mission at rest frees its slot, and its next turn needs one', async () => {
  const name = agent('limit.idle');
  limit(1);
  const resting = await open(name);
  await finishTurn(resting, 'Done.');
  assert.ok(isRunning(resting), 'the process stays, only the turn is over');
  const working = await open(name);

  const events = dbApi.listEvents(resting).length;
  assert.equal(await sendToAgent(resting, 'Go on.'), 'turn_in_flight');
  assert.equal(dbApi.listEvents(resting).length, events, 'a refused message is not written in the thread');
  assert.equal(await sendToAgent(working, 'And also this.'), 'delivered', 'the turn that holds the slot still takes input');

  await finishTurn(working, 'Done.');
  assert.equal(await sendToAgent(resting, 'Go on.'), 'delivered');
});

test('a conversation without a process is not resumed past the limit, nor marked failed', async () => {
  const name = agent('limit.resume');
  limit(1);
  const stopped = await open(name);
  killAgent(stopped, { source: 'test' });
  await until(() => !isRunning(stopped), 'the stop');
  const status = dbApi.getMission(stopped)?.status;
  await open(name);
  await assert.rejects(respawnWithResume(stopped, 'Go on.'), TurnCapacityError);
  assert.equal(dbApi.getMission(stopped)?.status, status);
});

test('two launches at once cannot both take the last slot', async () => {
  const name = agent('limit.race');
  limit(1);
  const outcomes = await Promise.allSettled([spawnAgent(name, 'First.'), spawnAgent(name, 'Second.')]);
  for (const o of outcomes) if (o.status === 'fulfilled') started.push(o.value);
  assert.deepEqual(outcomes.map((o) => o.status), ['fulfilled', 'rejected']);
  assert.equal(missionsOf(name).length, 1);
});

test('a steer that stops the turn keeps its slot until the next one opens', async () => {
  const name = agent('limit.steer', ONE_SHOT);
  limit(1);
  const id = await open(name);
  // The stopped process is gone before the next one is registered.
  const dialect = getDialect(ONE_SHOT) as Dialect;
  const { buildSpawn } = dialect;
  let refused: boolean | null = null;
  dialect.buildSpawn = async (opts) => {
    exitClean(id);
    assert.equal(isRunning(id), false);
    refused = agentTurnRefusal(name) !== null;
    return buildSpawn(opts);
  };
  try {
    assert.deepEqual(await steerMission(id, 'Change course.'), { outcome: 'steered', method: 'restart' });
  } finally { dialect.buildSpawn = buildSpawn; }
  assert.equal(refused, true, 'nothing runs, and the slot is still taken');
  assert.equal(launches.at(-1)!.message, 'Change course.');
});

test('a wake waits for a turn to end instead of failing, then starts once', { timeout: 30_000 }, async () => {
  const name = agent('limit.wake');
  const asker = await open(agent('limit.asker'));
  limit(1);
  const working = await open(name);
  const stop = startWake();
  try {
    const request = dbApi.enqueueMessage({ id: randomUUID(), fromMission: asker, fromAgent: 'limit.asker',
      toAgent: name, kind: 'request', payload: 'Anything new?' });
    await sleep(1_500);
    assert.equal(dbApi.getMessage(request.id)?.status, 'pending');
    assert.equal(missionsOf(name).length, 1, 'no mission was created for it');

    // However long the agent stays full, the request is put off, not left to expire (#708).
    const hour = 60 * 60_000;
    db.prepare('UPDATE agent_messages SET created_at = ? WHERE id = ?').run(Date.now() - 5 * hour, request.id);
    dbApi.expireStalePending(2 * hour);
    assert.equal(dbApi.getMessage(request.id)?.status, 'pending', 'the wait counts as a deferral');

    await finishTurn(working, 'Done.');
    await until(() => dbApi.getMessage(request.id)?.status === 'picked', 'the wake');
    const woken = missionsOf(name).filter((m) => m.id !== working);
    started.push(...woken.map((m) => m.id));
    assert.equal(woken.length, 1);
    assert.equal(woken[0]!.status, 'running');
  } finally { stop(); }
});

test('a Kanban task of a full agent stays pending and says why, the others start', { timeout: 30_000 }, async () => {
  const name = agent('limit.board');
  const other = agent('limit.board-other');
  limit(1);
  const working = await open(name);
  const [held, free] = [randomUUID(), randomUUID()];
  dbApi.createTask(held, 'Waits', name, { type: 'chore' });
  dbApi.createTask(free, 'Starts', other, { type: 'chore' });
  const stop = startDispatcher(40);
  try {
    await until(() => !!dbApi.getTask(free)?.mission_id, 'the task of the other agent');
    started.push(dbApi.getTask(free)!.mission_id!);
    await until(() => dispatchWaitOf(dbApi.getTask(held)!) !== null, 'the reason of the wait');
    const wait = dispatchWaitOf(dbApi.getTask(held)!)!;
    assert.deepEqual([wait.code, wait.current, wait.max], ['agent_turns', 1, 1]);
    assert.equal(dbApi.getTask(held)?.status, 'PENDING');
    assert.equal(missionsOf(name).length, 1);

    await finishTurn(working, 'Done.');
    await until(() => !!dbApi.getTask(held)?.mission_id, 'the held task');
    started.push(dbApi.getTask(held)!.mission_id!);
    assert.equal(missionsOf(name).length, 2);
  } finally { stop(); }
});

test('a one-shot turn gives its slot back at its result, before its process exits', async () => {
  const name = agent('limit.oneshot', ONE_SHOT);
  limit(1);
  const id = await open(name);
  emit(id, { type: 'result', payload: { subtype: 'success', result: 'Done.' } });
  await until(() => getTurnState(id)?.turnActive === false, 'the end of the turn');
  assert.equal(agentTurnRefusal(name), null);
  exitClean(id);
});
