/**
 * The mission of a routine, or of a task created by hand, is a root. Nobody's
 * mission asked for it: it used to be filed under the latest mission of its
 * orchestrator, whatever that one was about (01/01/2027, the repository guard
 * under a certificate watch). Its
 * return still reaches the orchestrator, in the mission it already has: a new
 * one at each run would only be created to read it.
 *
 * `npm test -- src/routine-mission-lineage.test.ts`
 */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import '../tests/helpers/no-load-gate.js';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { randomUUID } from 'node:crypto';

const { deliveredInto, emit, finishTurn, ONE_SHOT, until } = await import('../tests/helpers/fake-cli.js');
const { spawnAgent, upsertAgent } = await import('./agent.js');
const { dbApi } = await import('./db.js');
const { taskOrchestrator } = await import('./dispatcher.js');
const { enqueueMissionReturn } = await import('./mission-return.js');
const { setTaskTrigger } = await import('./triggers/store.js');
const { handleTaskDone, startWake } = await import('./wake.js');
type TaskRow = import('./db.js').TaskRow;
type TaskType = import('./db.js').TaskType;

const LEAD = 'guard.main';
const WORKER = 'guard.ops';
for (const [name, role] of [[LEAD, 'orchestrator'], [WORKER, 'ops']] as const) {
  upsertAgent({ name, system_prompt: 'Test agent.', config: {
    cwd: process.env.TIMON_HOME, backend: ONE_SHOT, skills: [], mcp_servers: [], memory_scope: 'NONE', role, project: 'guard',
  } });
}

const stop = startWake();
after(stop);

type Opened = { by?: 'routine' | 'trigger'; agent?: string; type?: TaskType; follows?: string; creator?: string };

function open({ by, agent = WORKER, type = 'chore', follows, creator }: Opened): TaskRow {
  const id = randomUUID();
  dbApi.createTask(id, 'Look after the repository', agent, {
    type, project: 'guard', parentTaskId: follows ?? null, creatorMissionId: creator ?? null,
  });
  if (by === 'routine') dbApi.setTaskRoutine(id, randomUUID());
  if (by === 'trigger') setTaskTrigger(id, randomUUID());
  return dbApi.getTask(id)!;
}

/** Runs `task` the way the dispatcher does: the mission first, its lineage next. */
function run(task: TaskRow): string {
  const missionId = randomUUID();
  dbApi.createMission(missionId, task.agent_name, task.title, { channel: 'dispatcher', meta: { task_id: task.id } });
  dbApi.assignTaskMission(task.id, missionId);
  const lineage = taskOrchestrator(task, missionId);
  dbApi.setMissionLineage(missionId, { parentMissionId: lineage.missionId, parentAgent: lineage.agent, taskId: task.id });
  return missionId;
}

const parentOf = (missionId: string) => dbApi.getMission(missionId)!.parent_mission_id;
const returnFrom = (missionId: string) => dbApi.listInbox(LEAD, { limit: 500 }).filter((m) => m.from_mission === missionId);

// An unrelated conversation of the orchestrator, resumable: its latest mission.
const unrelated = await spawnAgent(LEAD, 'Watch the certificate.', undefined, { explicitResume: null });
emit(unrelated, { type: 'system', payload: { subtype: 'init', session_id: randomUUID() } });
await until(() => !!dbApi.getMission(unrelated)?.session_id, 'the session');
await finishTurn(unrelated, 'Nothing new.');

test('the mission of a routine is a root, and still names its orchestrator', () => {
  for (const by of ['routine', 'trigger'] as const) {
    for (const agent of [LEAD, WORKER]) {
      const mission = dbApi.getMission(run(open({ by, agent })))!;
      assert.equal(mission.parent_mission_id, null, `${by} run by ${agent}`);
      assert.equal(mission.parent_agent, LEAD);
      assert.equal(mission.trace_id, mission.id, 'its trace is its own');
      dbApi.finishMission(mission.id, 'completed', 0);
    }
  }
});

test('what a routine starts stays under its mission', () => {
  const code = open({ by: 'routine', type: 'code' });
  const mission = run(code);
  // Opened by the routine's agent.
  assert.equal(parentOf(run(open({ creator: mission }))), mission);
  // Chained by the daemon, which names only the task it follows.
  const review = open({ type: 'review', follows: code.id });
  assert.equal(parentOf(run(review)), mission);
  assert.equal(parentOf(run(open({ type: 'merge', follows: review.id }))), mission);
});

test('a task created by hand is a root too, and what follows it stays under its mission', () => {
  const code = open({ type: 'code' });
  const mission = run(code);
  assert.equal(parentOf(mission), null);
  assert.equal(dbApi.getMission(mission)!.parent_agent, LEAD);
  const review = open({ type: 'review', follows: code.id });
  assert.equal(parentOf(run(review)), mission);
  assert.equal(parentOf(run(open({ type: 'merge', follows: review.id }))), mission);
});

test('a task created by hand still reports into the mission the orchestrator already has', () => {
  const task = open({});
  const mission = run(task);
  dbApi.updateTaskStatus(task.id, 'DONE', { doneComment: 'Done by hand.' });
  handleTaskDone(task.id);
  const [message] = returnFrom(mission);
  assert.equal(message.to_mission, unrelated);
  dbApi.expirePendingMessages([message.id]);
});

test('each run of a routine reports into the mission the orchestrator already has', { timeout: 60_000 }, async () => {
  const missions = dbApi.listMissions(200, [LEAD]).length;
  for (const pass of ['first', 'second']) {
    const task = open({ by: 'routine' });
    const mission = run(task);
    dbApi.updateTaskStatus(task.id, 'DONE', { doneComment: `Result of the ${pass} run.` });
    handleTaskDone(task.id);
    await until(() => deliveredInto(unrelated, `Result of the ${pass} run.`), `the return of the ${pass} run`);
    assert.equal(returnFrom(mission).length, 1, 'one return per run');
    await finishTurn(unrelated, 'Read.');
  }
  assert.equal(dbApi.listMissions(200, [LEAD]).length, missions, 'no mission was created to read them');
});

test('the review of a routine reports to the orchestrator, not to the worker it is filed under', () => {
  const code = open({ by: 'routine', type: 'code' });
  run(code);
  const review = open({ type: 'review', follows: code.id });
  const mission = run(review);
  dbApi.updateTaskStatus(review.id, 'DONE', { doneComment: 'verdict: pass' });
  handleTaskDone(review.id);
  const [message] = returnFrom(mission);
  assert.equal(message.to_mission, unrelated);
  dbApi.expirePendingMessages([message.id]);
});

test('a routine whose process dies before it closes its task reports there too', () => {
  const task = open({ by: 'routine' });
  const mission = run(task);
  assert.equal(enqueueMissionReturn(mission, 'failed'), true);
  const [message] = returnFrom(mission);
  assert.equal(message.to_mission, unrelated);
  dbApi.expirePendingMessages([message.id]);
});
