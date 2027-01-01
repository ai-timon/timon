/**
 * An urgent task held by a low-priority dependency (#793).
 *
 * The queue was read by own priority only: a priority 1 task an urgent one
 * waited for stayed behind every unrelated task, and nobody was told how long
 * the urgent one had been waiting. Asserted on the real dispatcher tick (one
 * slot, a CLI that never ends its turn, throwaway TIMON_HOME): the dependency
 * starts first, and the pilot hears of a long wait once, the task still
 * PENDING, even while the parallel cap keeps the tick from reading its queue.
 *
 * `npm test -- src/dispatcher-priority.test.ts`
 */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import '../tests/helpers/no-load-gate.js';
import { after, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { randomUUID } from 'node:crypto';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
process.env.TIMON_MAX_PARALLEL = '1';
process.env.TIMON_DAY_MAX_PARALLEL = '1';

const { getHost } = await import('./host/index.js');
await import('../tests/helpers/claude-provider.js');
const { upsertAgent, killAgent } = await import('./agent.js');
const { dbApi } = await import('./db.js');
const { setSetting } = await import('./settings.js');
const { openBlockersReader } = await import('./task-deps-gate.js');
const { dispatch, reportLongWaits } = await import('./dispatcher.js');

const MIN = 60_000;
const PILOT = 'priority.pilot';
const WORKER = 'priority.worker';
for (const name of [PILOT, WORKER]) {
  upsertAgent({
    name,
    system_prompt: 'Test agent.',
    config: { backend: 'claude', model: 'opus', cwd: process.env.TIMON_HOME, skills: [], mcp_servers: [], memory_scope: 'NONE' },
  });
}

/** A CLI in its first turn: it never writes a `result`. */
function busyChild(): ChildProcessWithoutNullStreams {
  const child = Object.assign(new EventEmitter(), {
    pid: process.pid,
    exitCode: null,
    signalCode: null as NodeJS.Signals | null,
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    kill: (): boolean => {
      setImmediate(() => {
        child.signalCode = 'SIGTERM';
        child.emit('exit', null, 'SIGTERM');
        child.emit('close', null, 'SIGTERM');
      });
      return true;
    },
  });
  return child as unknown as ChildProcessWithoutNullStreams;
}

const host = getHost();
const originalSpawn = host.spawn;
host.spawn = (() => busyChild()) as typeof host.spawn;
after(() => { host.spawn = originalSpawn; });

const created: string[] = [];
function task(title: string, priority: number, opts: { deps?: string[]; type?: 'chore' | 'code' | 'review'; pilot?: string } = {}): string {
  const id = randomUUID();
  dbApi.createTask(id, title, WORKER, { type: opts.type ?? 'chore', priority, deps: opts.deps, creatorMissionId: opts.pilot, seriesId: opts.pilot });
  created.push(id);
  return id;
}

/** A mission of the pilot, resumable in place. */
function pilotMission(): string {
  const id = randomUUID();
  dbApi.createMission(id, PILOT, 'pilot of the series');
  dbApi.setMissionSession(id, `session-${id}`);
  return id;
}

/** The long-wait recaps in the pilot's inbox, expired at once so the debounced
 *  wake finds nothing to deliver. */
function takeNotices(): { title: string; body: string; to_mission: string | null }[] {
  const rows = dbApi.listInbox(PILOT, { limit: 500 }).filter((m) => m.status === 'pending');
  dbApi.expirePendingMessages(rows.map((m) => m.id));
  return rows.flatMap((m) => {
    const p = JSON.parse(m.payload) as { kind?: string; title?: string; body?: string };
    return p.kind === 'wake_recap' ? [{ title: p.title ?? '', body: p.body ?? '', to_mission: m.to_mission }] : [];
  });
}

afterEach(() => {
  for (const id of created.splice(0)) {
    const row = dbApi.getTask(id);
    if (row?.mission_id) killAgent(row.mission_id, { source: 'test' });
    if (row && row.status !== 'DONE') dbApi.updateTaskStatus(id, 'DONE', { doneComment: 'end of test' });
  }
  // The waits of one test are over for the next one.
  reportLongWaits(0);
  takeNotices();
  setSetting('TIMON_PRIORITY_WAIT_ALERT_MS', null);
});

test('the dependency of an urgent task takes the only slot before a more important unrelated task', async () => {
  const unrelated = task('unrelated work', 3);
  const blocker = task('what the urgent task needs', 1);
  const urgent = task('urgent work', 5, { deps: [blocker] });
  await dispatch();
  assert.equal(dbApi.getTask(blocker)?.status, 'IN_PROGRESS', 'raised by the urgent task');
  assert.equal(dbApi.getTask(unrelated)?.status, 'PENDING');
  assert.equal(dbApi.getTask(urgent)?.status, 'PENDING');
  assert.equal(dbApi.getTask(blocker)?.priority, 1, 'its own priority is left as it was set');
});

test('a code dependency that is done passes the priority on to the review its chain waits for', () => {
  const code = task('code', 1, { type: 'code' });
  dbApi.updateTaskStatus(code, 'DONE', { doneComment: 'done' });
  const review = task('review of the code', 1, { type: 'review', deps: [code] });
  const urgent = task('urgent work', 5, { deps: [code] });
  const blockersOf = openBlockersReader();
  assert.deepEqual(blockersOf(dbApi.getTask(urgent)!), [review]);
  assert.deepEqual(blockersOf(dbApi.getTask(review)!), [], 'a step does not wait for its own chain');
});

test('the pilot hears of a long wait once, and the task stays PENDING', () => {
  const pilot = pilotMission();
  const blocker = task('slow work', 1, { pilot });
  const urgent = task('urgent work', 5, { deps: [blocker], pilot });
  const ordinary = task('ordinary work', 3, { deps: [blocker], pilot });

  reportLongWaits(1_000);
  reportLongWaits(1_000 + 15 * MIN - 1);
  assert.deepEqual(takeNotices(), [], 'nothing before the threshold');

  reportLongWaits(1_000 + 15 * MIN);
  const [notice, ...others] = takeNotices();
  assert.ok(notice, 'said at the threshold');
  assert.equal(others.length, 0);
  assert.equal(notice.to_mission, pilot, 'in the mission that pilots the series');
  assert.match(notice.title, /urgent work/);
  // The gate names no reason for a dependency that is only unfinished.
  assert.ok(notice.body.includes(`has waited 15 min for: chore ${blocker} (PENDING, priority 1)`), notice.body);
  assert.ok(!notice.body.includes(ordinary), 'a task of ordinary priority is not reported');

  for (let tick = 16; tick < 60; tick++) reportLongWaits(1_000 + tick * MIN);
  assert.deepEqual(takeNotices(), [], 'and never again for the same wait');
  assert.equal(dbApi.getTask(urgent)?.status, 'PENDING');
  assert.equal(dbApi.getTask(urgent)?.blocked_reason, null);
});

test('a sequence of urgent tasks costs its pilot one notice', () => {
  const pilot = pilotMission();
  const first = task('first', 4, { pilot });
  const second = task('second', 4, { deps: [first], pilot });
  const third = task('third', 4, { deps: [second], pilot });
  reportLongWaits(1_000);
  reportLongWaits(1_000 + 20 * MIN);
  const notices = takeNotices();
  assert.equal(notices.length, 1);
  assert.match(notices[0]!.title, /^2 high-priority tasks/);
  assert.ok(notices[0]!.body.includes(second) && notices[0]!.body.includes(third));
});

test('a notice that could not be written is tried again, without repeating the others', () => {
  const lost = pilotMission();
  const heard = pilotMission();
  for (const pilot of [lost, heard]) task('urgent work', 5, { deps: [task('slow work', 1, { pilot })], pilot });
  const enqueue = dbApi.enqueueMessage;
  dbApi.enqueueMessage = (message) => {
    if (message.toMission === lost) throw new Error('disk full');
    return enqueue.call(dbApi, message);
  };
  try {
    reportLongWaits(1_000);
    reportLongWaits(1_000 + 15 * MIN);
  } finally {
    dbApi.enqueueMessage = enqueue;
  }
  assert.deepEqual(takeNotices().map((n) => n.to_mission), [heard]);
  reportLongWaits(1_000 + 16 * MIN);
  assert.deepEqual(takeNotices().map((n) => n.to_mission), [lost]);
});

test('a threshold of 0 reports nothing', () => {
  const pilot = pilotMission();
  const blocker = task('slow work', 1, { pilot });
  task('urgent work', 5, { deps: [blocker], pilot });
  setSetting('TIMON_PRIORITY_WAIT_ALERT_MS', '0');
  reportLongWaits(1_000);
  reportLongWaits(1_000 + 600 * MIN);
  assert.deepEqual(takeNotices(), []);
});

test('the wait is reported while the parallel cap stops the tick', async () => {
  const pilot = pilotMission();
  const running = task('running work', 3, { pilot });
  dbApi.updateTaskStatus(running, 'IN_PROGRESS');
  const blocker = task('queued work', 1, { pilot });
  const urgent = task('urgent work', 5, { deps: [blocker], pilot });
  setSetting('TIMON_PRIORITY_WAIT_ALERT_MS', '1');
  await dispatch();
  await new Promise((resolve) => setTimeout(resolve, 20));
  await dispatch();
  await dispatch();
  assert.equal(dbApi.getTask(blocker)?.status, 'PENDING', 'no slot was free');
  assert.equal(takeNotices().filter((n) => n.body.includes(urgent)).length, 1);
});
