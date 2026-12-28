import './test-home.js';
/**
 * Where a work return goes once its owner mission holds a large context
 * (issue #445). Without `TIMON_RETURN_RESUME_MAX_CONTEXT` it resumes the owner,
 * whatever its size; above the limit it opens a mission that continues it. Every
 * test runs through `startWake` and the real launch paths, with a fake CLI.
 */
import '../tests/helpers/paid-license.js';
import '../tests/helpers/no-load-gate.js';
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.TIMON_WAKE_SWEEP_MS = '200';
process.env.TIMON_HARD_MAX_LIVE_MISSIONS = '500';
const { deliveredInto, emit, exitClean, launches, ONE_SHOT, sleep, until } = await import('../tests/helpers/fake-cli.js');
const { isRunning, spawnAgent, upsertAgent } = await import('./agent.js');
const { dbApi } = await import('./db.js');
const { getHost } = await import('./host/index.js');
const { readOnlySourceMeta } = await import('./read-only-mission.js');
const { setSetting } = await import('./settings.js');
const { startWake } = await import('./wake.js');
const { continuationOf, outgrewReturns } = await import('./wake-handover.js');

const LIMIT = 100_000;
const LARGE = 150_000;
const SMALL = 40_000;
const MAIN = 'ho.main';
const OTHER = 'ho.other';
const WORKER = 'ho.worker';
const CLAUDE = 'ho.claude';
for (const name of [MAIN, OTHER, WORKER, CLAUDE]) {
  upsertAgent({ name, system_prompt: 'Test agent.', config: {
    cwd: process.env.TIMON_HOME, backend: name === CLAUDE ? 'claude' : ONE_SHOT, skills: [], mcp_servers: [], memory_scope: 'NONE',
  } });
}

const setLimit = (tokens: number | null): void => {
  assert.equal(setSetting('TIMON_RETURN_RESUME_MAX_CONTEXT', tokens === null ? null : String(tokens)).ok, true);
};
beforeEach(() => setLimit(null));
const stop = startWake();
after(stop);

const missionsOf = (agent: string): string[] => dbApi.listMissions(100, [agent]).map((m) => m.id);
const launchesResuming = (session: string): number => launches.filter((l) => l.resume === session).length;

/** The agent answers, its context at `tokens`, and its one-shot process exits. */
async function endTurn(id: string, text: string, tokens: number): Promise<void> {
  emit(id, { type: 'assistant', payload: { message: { role: 'assistant', content: [{ type: 'text', text }] } } });
  emit(id, { type: 'result', payload: { subtype: 'success', result: text, context_tokens: tokens } });
  await until(() => dbApi.missionTurnEnded(id), 'the end of the turn');
  if (!isRunning(id)) return;
  exitClean(id);
  await until(() => !isRunning(id), 'the process exit');
}

async function openSession(id: string): Promise<string> {
  const session = randomUUID();
  emit(id, { type: 'system', payload: { subtype: 'init', session_id: session } });
  await until(() => dbApi.getMission(id)?.session_id === session, 'the session');
  return session;
}

type Launch = NonNullable<Parameters<typeof spawnAgent>[3]>;
async function owner(tokens: number, opts: Launch = {}, source?: Parameters<typeof spawnAgent>[2]): Promise<{ id: string; session: string }> {
  const id = await spawnAgent(MAIN, 'Ship the harvest release.', source, { explicitResume: null, ...opts });
  const session = await openSession(id);
  await endTurn(id, 'Three workers launched.', tokens);
  return { id, session };
}

/** The return of a mission `to` delegated, as `mission-return.ts` queues it. */
function giveBack(to: string | null, report: string, agent = MAIN): string {
  const child = randomUUID();
  dbApi.createMission(child, WORKER, 'help', { channel: 'agent' });
  if (to) dbApi.setMissionLineage(child, { parentMissionId: to, parentAgent: agent });
  dbApi.finishMission(child, 'completed', 0);
  return dbApi.enqueueMessage({
    id: randomUUID(), fromMission: child, fromAgent: WORKER, toAgent: agent, toMission: to, kind: 'notification',
    payload: JSON.stringify({ kind: 'mission_complete', mission_id: child, agent: WORKER, status: 'completed', final_text: report }),
  }).id;
}
const picked = (id: string) => until(() => dbApi.getMessage(id)?.status === 'picked', 'the message to be delivered');

/** The one mission `agent` got since `before`. */
function opened(before: string[], agent = MAIN): string {
  const fresh = missionsOf(agent).filter((id) => !before.includes(id));
  assert.equal(fresh.length, 1, 'exactly one mission was opened');
  return fresh[0]!;
}

test('without a limit, a return resumes its owner whatever its context', { timeout: 20_000 }, async () => {
  const { id, session } = await owner(900_000);
  const before = missionsOf(MAIN);
  await picked(giveBack(id, 'default-report'));
  assert.ok(deliveredInto(id, 'default-report'));
  assert.equal(launchesResuming(session), 1, 'the same session is resumed');
  assert.deepEqual(missionsOf(MAIN), before, 'no mission is opened');
  await endTurn(id, 'Handled.', 900_000);
});

test('under the limit, a return still resumes its owner', { timeout: 20_000 }, async () => {
  setLimit(LIMIT);
  const { id, session } = await owner(SMALL);
  const before = missionsOf(MAIN);
  await picked(giveBack(id, 'small-report'));
  assert.ok(deliveredInto(id, 'small-report'));
  assert.equal(launchesResuming(session), 1);
  assert.deepEqual(missionsOf(MAIN), before);
  await endTurn(id, 'Handled.', SMALL);
});

test('above the limit, a return opens a mission that continues its owner, and later returns go there', { timeout: 30_000 }, async () => {
  setLimit(LIMIT);
  const cwd = mkdtempSync(join(tmpdir(), 'timon-handover-'));
  const { id, session } = await owner(LARGE, { cwdOverride: cwd, permissionModeOverride: 'plan', modelOverride: 'witness' });
  const before = missionsOf(MAIN);
  await picked(giveBack(id, 'first-report'));

  const next = opened(before);
  assert.equal(launchesResuming(session), 0, 'the large session is never read again');
  assert.ok(!deliveredInto(id, 'first-report'));
  const launch = launches.at(-1)!;
  assert.equal(launch.resume, null, 'it starts with an empty context');
  for (const part of ['first-report', id, 'Ship the harvest release.', 'Three workers launched.', String(LARGE)]) {
    assert.ok(launch.message.includes(part), `the handover carries ${part}`);
  }
  const row = dbApi.getMission(next)!;
  assert.equal(row.parent_mission_id, id, 'nested under the mission it continues');
  assert.equal(row.parent_agent, null, 'its end is no return to its own agent');
  assert.deepEqual([row.cwd_override, row.permission_mode_override, row.model_override], [cwd, 'plan', 'witness']);
  assert.equal(dbApi.getMissionOrigin(next), 'user', 'it stays among the conversations of the person');

  await openSession(next);
  await endTurn(next, 'Two workers left.', SMALL);
  await picked(giveBack(id, 'second-report'));
  assert.ok(deliveredInto(next, 'second-report'), 'the continuation is resumed in place');
  assert.equal(opened(before), next, 'no third mission');

  // It outgrows the limit in turn. The first request is still the one quoted.
  await endTurn(next, 'One worker left.', LARGE);
  await picked(giveBack(id, 'third-report'));
  const third = missionsOf(MAIN).find((m) => !before.includes(m) && m !== next)!;
  assert.equal(dbApi.getMission(third)?.parent_mission_id, next);
  assert.ok(launches.at(-1)!.message.includes('Ship the harvest release.'));
  assert.ok(launches.at(-1)!.message.includes('One worker left.'));
  assert.equal(continuationOf(id), third);

  // Compacted, or without a limit any more, the owner takes its returns itself.
  dbApi.insertEvent(id, 'result', { type: 'result', context_tokens: SMALL });
  assert.equal(continuationOf(id), id);
  setLimit(null);
  assert.equal(continuationOf(next), next);
  await openSession(third);
  await endTurn(third, 'Done.', SMALL);
});

test('an answer pinned to the conversation that asked resumes it above the limit', { timeout: 20_000 }, async () => {
  setLimit(LIMIT);
  const { id, session } = await owner(LARGE);
  const before = missionsOf(MAIN);
  const worker = randomUUID();
  dbApi.createMission(worker, WORKER, 'help', { channel: 'agent' });
  const request = dbApi.enqueueMessage({ id: randomUUID(), fromMission: id, fromAgent: MAIN, toAgent: WORKER, kind: 'request', payload: 'Ready?' });
  dbApi.pickMessage(request.id);
  await picked(dbApi.enqueueMessage({
    id: randomUUID(), fromMission: worker, fromAgent: WORKER, toAgent: MAIN, toMission: id,
    kind: 'response', inReplyTo: request.id, payload: 'exact-answer',
  }).id);
  assert.ok(deliveredInto(id, 'exact-answer'));
  assert.equal(launchesResuming(session), 1);
  assert.deepEqual(missionsOf(MAIN), before);
  await endTurn(id, 'Noted.', LARGE);
});

test('a mission that owes its own result to somebody is resumed above the limit', { timeout: 20_000 }, async () => {
  setLimit(LIMIT);
  const pilot = randomUUID();
  dbApi.createMission(pilot, OTHER, 'Delegate.');
  const { id, session } = await owner(LARGE);
  dbApi.setMissionLineage(id, { parentMissionId: pilot, parentAgent: OTHER });
  const before = missionsOf(MAIN);
  await picked(giveBack(id, 'delegated-report'));
  assert.ok(deliveredInto(id, 'delegated-report'));
  assert.equal(launchesResuming(session), 1);
  assert.deepEqual(missionsOf(MAIN), before);
  await endTurn(id, 'Handled.', LARGE);
});

test('an owner still in its turn is not continued beside itself', { timeout: 20_000 }, async () => {
  setLimit(LIMIT);
  const { id } = await owner(LARGE);
  setLimit(null);
  await picked(giveBack(id, 'opens-a-turn'));
  setLimit(LIMIT);
  const before = missionsOf(MAIN);
  const waiting = giveBack(id, 'busy-report');
  await sleep(2_500);
  assert.equal(dbApi.getMessage(waiting)?.status, 'pending', 'the return waits for the end of the turn');
  assert.deepEqual(missionsOf(MAIN), before);
  await endTurn(id, 'Turn over.', LARGE);
  await picked(waiting);
  const next = opened(before);
  assert.ok(launches.at(-1)!.message.includes('Turn over.'), 'the handover quotes the latest answer');
  await openSession(next);
  await endTurn(next, 'Done.', SMALL);
});

test('a series follows the mission that continues its pilot, even when the return names another agent', { timeout: 20_000 }, async () => {
  setLimit(LIMIT);
  const { id } = await owner(LARGE);
  const task = randomUUID();
  dbApi.createTask(task, 'Write the notes', WORKER, { type: 'review', creatorMissionId: id });
  const sibling = randomUUID();
  dbApi.createTask(sibling, 'Publish', WORKER, { type: 'code', creatorMissionId: id });
  const run = randomUUID();
  dbApi.createMission(run, WORKER, 'Write the notes', { channel: 'dispatcher' });
  dbApi.assignTaskMission(task, run);
  dbApi.setMissionLineage(run, { parentMissionId: id, parentAgent: OTHER, taskId: task });

  const before = missionsOf(MAIN);
  dbApi.updateTaskStatus(task, 'DONE', { doneComment: 'verdict: changes_requested\n- series-finding' });
  await until(() => missionsOf(MAIN).length > before.length, 'the continuation');
  const next = opened(before);
  await until(() => dbApi.getTask(sibling)?.creator_mission_id === next, 'the series to follow');
  assert.ok(deliveredInto(next, 'series-finding'));
  assert.equal(missionsOf(OTHER).filter((m) => dbApi.getMission(m)?.source_channel === 'wake').length, 0, 'the addressed agent is not woken');
  await openSession(next);
  await endTurn(next, 'Done.', SMALL);

  // The next return of the series lands in the continuation.
  dbApi.updateTaskStatus(sibling, 'BLOCKED', { blockedReason: 'series-block' });
  await until(() => deliveredInto(next, 'series-block'), 'the block to be delivered');
  assert.equal(opened(before), next);
  await endTurn(next, 'Done.', SMALL);
});

/** A finished conversation of the Claude Code agent, its context at `tokens`. */
async function converse(tokens: number, source?: Parameters<typeof spawnAgent>[2]): Promise<{ id: string; session: string }> {
  const id = await spawnAgent(CLAUDE, 'Look around.', source, { explicitResume: null });
  const session = randomUUID();
  emit(id, { type: 'system', subtype: 'init', session_id: session });
  emit(id, { type: 'assistant', message: { role: 'assistant', model: 'claude-test', usage: { input_tokens: tokens },
    content: [{ type: 'text', text: 'Seen.' }] } });
  emit(id, { type: 'result', subtype: 'success', is_error: false, result: 'Seen.', session_id: session });
  await until(() => dbApi.missionTurnEnded(id) && dbApi.getMission(id)?.session_id === session, 'the conversation');
  exitClean(id);
  await until(() => !isRunning(id), 'the process exit');
  return { id, session };
}

// The new mission would lose the mark that confines the old one, and read its text.
for (const [kind, meta] of [
  ['a read-only mission', readOnlySourceMeta({})],
  ['the conversion of a browser recording', { browser_recording_id: 'br-00000000-0000-4000-8000-000000000445' }],
] as const) {
  test(`${kind} is never continued by an unconfined mission above the limit`, { timeout: 20_000 }, async () => {
    setLimit(LIMIT);
    // The control: the same conversation without the mark is to be continued.
    assert.equal(outgrewReturns((await converse(LARGE, { channel: 'chat' })).id), true);
    const { id } = await converse(LARGE, { channel: 'chat', meta });
    assert.equal(outgrewReturns(id), false);
    const before = missionsOf(CLAUDE);
    await picked(giveBack(id, 'confined-report', CLAUDE));
    assert.ok(deliveredInto(id, 'confined-report'), 'the return stays in the confined mission');
    assert.deepEqual(missionsOf(CLAUDE), before, 'no mission is opened');
    emit(id, { type: 'result', subtype: 'success', is_error: false, result: 'Done.' });
    await until(() => dbApi.missionTurnEnded(id), 'the end of the turn');
    exitClean(id);
    await until(() => !isRunning(id), 'the process exit');
  });
}

test('a return with no owner mission does not resume a latest conversation above the limit', { timeout: 30_000 }, async (t) => {
  // Only the command line says which session a new mission of this CLI resumes.
  const host = getHost();
  const spawn = host.spawn;
  const commands = new Map<string, readonly string[]>();
  host.spawn = ((cmd, args, options) => {
    commands.set(String(options?.env?.TIMON_MISSION_ID), args);
    return spawn(cmd, args, options);
  }) as typeof host.spawn;
  t.after(() => { host.spawn = spawn; });
  const wakeResumes = async (report: string, session: string): Promise<boolean> => {
    const before = missionsOf(CLAUDE);
    await picked(giveBack(null, report, CLAUDE));
    const wake = opened(before, CLAUDE);
    const resumes = commands.get(wake)!.includes(session);
    emit(wake, { type: 'result', subtype: 'success', is_error: false, result: 'Done.' });
    await until(() => dbApi.missionTurnEnded(wake), 'the end of the wake');
    exitClean(wake);
    await until(() => !isRunning(wake), 'the wake exit');
    return resumes;
  };
  assert.equal(await wakeResumes('unowned-default', (await converse(LARGE)).session), true, 'without a limit it is resumed, as before');
  const large = (await converse(LARGE)).session;
  setLimit(LIMIT);
  assert.equal(await wakeResumes('unowned-limited', large), false, 'above the limit the wake starts empty');
});
