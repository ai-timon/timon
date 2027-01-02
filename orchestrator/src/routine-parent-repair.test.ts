/**
 * The missions of routines and triggers stored under a guessed parent become
 * roots, their recorded follow-ups go under them, and a doubt changes nothing.
 *
 * `npm test -- src/routine-parent-repair.test.ts`
 */
import './test-home.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';

const { db } = await import('./db.js');
const { repairRoutineParents, repairRoutineParentsOnce, RESTORE_ROUTINE_PARENTS_SQL } = await import('./routine-parent-repair.js');

let clock = 1_000_000;

type TaskOptions = { by?: 'routine' | 'trigger'; creator?: string; follows?: string; deps?: string[]; type?: string };

function task({ by, creator, follows, deps = [], type = 'chore' }: TaskOptions = {}): string {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO tasks (id, title, agent_name, status, created_at, updated_at, type, deps, routine_id, trigger_id, creator_mission_id, parent_task_id)
     VALUES (?, 'Look after the repository', 'guard.ops', 'DONE', 0, 0, ?, ?, ?, ?, ?, ?)`,
  ).run(id, type, JSON.stringify(deps), by === 'routine' ? randomUUID() : null, by === 'trigger' ? randomUUID() : null, creator ?? null, follows ?? null);
  return id;
}

function mission({ of, parent, agent = 'guard.ops', parentAgent = 'guard.main', channel = of ? 'dispatcher' : 'web' }: {
  of?: string; parent?: string; agent?: string; parentAgent?: string; channel?: string;
} = {}): string {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO missions (id, agent_name, mission, status, started_at, source_channel, task_id, parent_mission_id, parent_agent, trace_id)
     VALUES (?, ?, 'brief', 'completed', ?, ?, ?, ?, ?, ?)`,
  ).run(id, agent, (clock += 10), channel, of ?? null, parent ?? null, parent || of ? parentAgent : null, parent ?? id);
  if (of) db.prepare(`UPDATE tasks SET mission_id = ? WHERE id = ?`).run(id, of);
  return id;
}

/** A conversation of the orchestrator: what the guess used to pick. */
const conversation = () => mission({ agent: 'guard.main' });

const parentOf = (id: string) => (db.prepare(`SELECT parent_mission_id FROM missions WHERE id = ?`).get(id) as { parent_mission_id: string | null }).parent_mission_id;
const kept = (id: string) => db.prepare(`SELECT old_parent_mission_id AS old, new_parent_mission_id AS next FROM mission_parent_repairs WHERE mission_id = ?`).get(id);

test('the repair ran once when the database opened, and does not run again', () => {
  assert.ok(db.prepare(`SELECT 1 FROM data_backfills WHERE name = 'routine-parents'`).get());
  const unrelated = conversation();
  const late = mission({ of: task({ by: 'routine' }), parent: unrelated });
  repairRoutineParentsOnce(db);
  assert.equal(parentOf(late), unrelated);
  repairRoutineParents(db);
});

test('the mission of a routine or a trigger becomes a root, each run on its own, and the rest of its lineage stays', () => {
  const unrelated = conversation();
  const watch = mission({ of: task({ by: 'routine' }), parent: unrelated, agent: 'guard.main' });
  // The next run was filed under the previous routine, and so on down.
  const guard = mission({ of: task({ by: 'routine' }), parent: watch, agent: 'guard.main' });
  const hook = mission({ of: task({ by: 'trigger' }), parent: guard });
  assert.equal(repairRoutineParents(db), 3);
  assert.deepEqual([watch, guard, hook].map(parentOf), [null, null, null]);
  assert.deepEqual(kept(guard), { old: watch, next: null });
  assert.deepEqual(db.prepare(`SELECT parent_agent, trace_id FROM missions WHERE id = ?`).get(guard), { parent_agent: 'guard.main', trace_id: watch });
  assert.equal(repairRoutineParents(db), 0, 'a second run finds nothing');
  assert.deepEqual(kept(guard), { old: watch, next: null }, 'and forgets nothing');
});

test('what the daemon chained to it goes under it, what it started stays there', () => {
  const unrelated = conversation();
  const code = task({ by: 'routine', type: 'code' });
  const head = mission({ of: code, parent: unrelated });
  const review = task({ follows: code, type: 'review' });
  const reviewed = mission({ of: review, parent: unrelated });
  const merged = mission({ of: task({ follows: review, type: 'merge' }), parent: unrelated });
  const started = mission({ of: task({ creator: head }), parent: head, parentAgent: 'guard.ops' });
  assert.equal(repairRoutineParents(db), 3);
  assert.deepEqual([head, reviewed, merged, started].map(parentOf), [null, head, head, head]);
  assert.deepEqual(kept(merged), { old: unrelated, next: head });
  assert.equal(kept(started), undefined);
});

test('a doubt leaves the mission where it is', () => {
  const unrelated = conversation();
  const byHand = mission({ of: task(), parent: unrelated });
  const created = mission({ of: task({ by: 'trigger', creator: unrelated }), parent: unrelated });
  const otherAgent = mission({ of: task({ by: 'routine' }), parent: unrelated, parentAgent: 'other.main' });
  const notDispatched = mission({ of: task({ by: 'routine' }), parent: unrelated, channel: 'agent' });
  const delegated = mission({ parent: unrelated });
  // Its chain is only named by its deps.
  const code = task({ by: 'routine' });
  const head = mission({ of: code });
  const loose = mission({ of: task({ deps: [code], type: 'doc' }), parent: unrelated });
  const later = mission({ of: task({ by: 'routine' }), parent: unrelated });
  db.prepare(`UPDATE missions SET started_at = ? WHERE id = ?`).run(1, later);
  assert.equal(repairRoutineParents(db), 0);
  for (const id of [byHand, created, otherAgent, notDispatched, delegated, loose, later]) assert.equal(parentOf(id), unrelated, id);
  assert.equal(parentOf(head), null);
});

test('the former parents can be put back, but not over a parent that changed since', () => {
  const unrelated = conversation();
  const first = mission({ of: task({ by: 'routine' }), parent: unrelated });
  const moved = mission({ of: task({ by: 'routine' }), parent: unrelated });
  repairRoutineParents(db);
  db.prepare(`UPDATE missions SET parent_mission_id = ? WHERE id = ?`).run(first, moved);
  db.exec(RESTORE_ROUTINE_PARENTS_SQL);
  assert.equal(parentOf(first), unrelated);
  assert.equal(parentOf(moved), first);
});
