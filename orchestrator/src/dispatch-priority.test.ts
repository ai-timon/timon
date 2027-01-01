/**
 * The order the dispatcher takes its queue in, and the clock of a long wait
 * (#793). Pure: no database, no dispatcher (`dispatcher-priority.test.ts`
 * drives the real one).
 *
 * `npm test -- src/dispatch-priority.test.ts`
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeEffectivePriorities, LongWaitTracker, sortByEffectivePriority } from './dispatch-priority.js';

type Row = { id: string; priority: number; created_at: number; deps: string[] };
const row = (id: string, priority: number, created_at: number, deps: string[] = []): Row => ({ id, priority, created_at, deps });
const depsOf = (task: Row): string[] => task.deps;
const order = (tasks: Row[]): string[] => sortByEffectivePriority(tasks, depsOf).map((t) => t.id);

test('a low-priority dependency of an urgent task goes before unrelated work', () => {
  const tasks = [row('urgent', 5, 3, ['blocker']), row('unrelated', 3, 1), row('blocker', 1, 2)];
  assert.deepEqual(order(tasks), ['urgent', 'blocker', 'unrelated']);
});

test('the priority goes through a chain of dependencies', () => {
  const tasks = [row('c', 5, 3, ['b']), row('b', 2, 2, ['a']), row('a', 1, 1)];
  assert.deepEqual(Object.fromEntries(computeEffectivePriorities(tasks, depsOf)), { a: 5, b: 5, c: 5 });
});

test('the highest of several dependents wins, and a dependency never lowers a task', () => {
  const tasks = [
    row('p4', 4, 1, ['shared']), row('p2', 2, 2, ['shared', 'high']), row('shared', 1, 3), row('high', 3, 4),
  ];
  assert.deepEqual(Object.fromEntries(computeEffectivePriorities(tasks, depsOf)), { p4: 4, p2: 2, shared: 4, high: 3 });
});

test('a cycle in the dependencies ends the walk', () => {
  const tasks = [row('urgent', 5, 1, ['a']), row('a', 1, 2, ['b']), row('b', 2, 3, ['a']), row('self', 3, 4, ['self'])];
  assert.deepEqual(Object.fromEntries(computeEffectivePriorities(tasks, depsOf)), { urgent: 5, a: 5, b: 5, self: 3 });
});

test('a dependency that is not a candidate is passed over', () => {
  const tasks = [row('urgent', 5, 1, ['running', 'gone']), row('other', 1, 2)];
  assert.deepEqual(Object.fromEntries(computeEffectivePriorities(tasks, depsOf)), { urgent: 5, other: 1 });
});

test('at equal effective priority: own priority, then age, then the order received', () => {
  const tasks = [
    row('young', 1, 9), row('raised', 1, 1), row('urgent', 5, 8, ['raised']), row('twin-1', 5, 7), row('twin-2', 5, 7), row('old', 1, 2),
  ];
  assert.deepEqual(order(tasks), ['twin-1', 'twin-2', 'urgent', 'raised', 'old', 'young']);
});

test('a queue of one priority reads no dependency', () => {
  const tasks = [row('a', 3, 1, ['b']), row('b', 3, 2)];
  const sorted = sortByEffectivePriority(tasks, () => assert.fail('nothing to raise'));
  assert.deepEqual(sorted.map((t) => t.id), ['a', 'b']);
});

test('a long wait is due until it is told, and counts again once it stopped', () => {
  const tracker = new LongWaitTracker();
  assert.deepEqual(tracker.observe(['t'], 0, 100), []);
  assert.deepEqual(tracker.observe(['t'], 99, 100), []);
  assert.deepEqual(tracker.observe(['t'], 100, 100), [{ taskId: 't', waitedMs: 100 }]);
  assert.equal(tracker.observe(['t'], 150, 100).length, 1, 'a notice that was not sent is due again');
  tracker.markTold('t');
  assert.deepEqual(tracker.observe(['t'], 10_000, 100), []);
  assert.deepEqual(tracker.observe([], 10_001, 100), []);
  assert.deepEqual(tracker.observe(['t'], 20_000, 100), [], 'a new wait starts its own clock');
  assert.deepEqual(tracker.observe(['t'], 20_100, 100), [{ taskId: 't', waitedMs: 100 }]);
});
