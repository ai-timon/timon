/**
 * Takes the missions of routines and triggers out from under the unrelated
 * mission they used to be filed under, once.
 *
 * Such a task names no creator. The dispatcher then filed its mission under
 * whatever the project's orchestrator did last, and that mission's workstream
 * came with it. Since 01/01/2027 the mission is a root and the follow-ups of
 * its task are filed under it (`orchestrator-mission.ts parentWithoutCreator`);
 * this gives the missions stored before the same place.
 *
 * What proves that a stored parent was guessed, all of it required:
 *  - a routine or a trigger opened the task, which follows no other;
 *  - the task names no creator. The guess was then the only writer of the
 *    parent, and a creator deleted since took the parent away with it;
 *  - the dispatcher ran the mission, and its parent is an earlier mission of
 *    the agent its return went to, as the guess made it.
 * A follow-up (review, merge, doc) is moved under the mission of the task at
 * the head of its chain, when each link of that chain is recorded. One that
 * only names what it follows by its deps stays where it is, and so does the
 * mission of a task created by hand: an old one may have lost its creator
 * before the column existed, and nothing tells the two apart.
 *
 * Placement only, like `wake-parent-backfill.ts`: `parent_agent` and the trace
 * are left as they were. The former parent is kept in `mission_parent_repairs`;
 * `RESTORE_ROUTINE_PARENTS_SQL` puts it back.
 */
import type Database from 'better-sqlite3';

/** Name of this repair in `data_backfills`, which keeps it to one run. */
const REPAIR = 'routine-parents';

/** Undoes the repair, except for a mission whose parent changed since. To run by hand, daemon stopped. */
export const RESTORE_ROUTINE_PARENTS_SQL = `UPDATE missions
  SET parent_mission_id = (SELECT r.old_parent_mission_id FROM mission_parent_repairs r WHERE r.mission_id = missions.id)
  WHERE EXISTS (SELECT 1 FROM mission_parent_repairs r WHERE r.mission_id = missions.id
    AND r.old_parent_mission_id IS NOT NULL AND r.new_parent_mission_id IS missions.parent_mission_id)`;

/** The task at the head of an automated chain. */
const HEAD = `(t.routine_id IS NOT NULL OR t.trigger_id IS NOT NULL) AND t.creator_mission_id IS NULL AND t.parent_task_id IS NULL`;

/** `m` stands where the guess put it: under `p`, an earlier mission of the agent that gets its return. */
const GUESSED = `m.source_channel = 'dispatcher' AND p.agent_name = m.parent_agent COLLATE NOCASE AND p.started_at < m.started_at`;

type Move = { id: string; old: string; next: string | null };

/** Moves the missions whose parent is proven guessed. Idempotent; returns how many moved. */
export function repairRoutineParents(db: Database.Database): number {
  db.exec(`CREATE TABLE IF NOT EXISTS mission_parent_repairs (
    mission_id TEXT PRIMARY KEY, old_parent_mission_id TEXT, new_parent_mission_id TEXT, repaired_at INTEGER NOT NULL)`);
  const keep = db.prepare(`INSERT OR IGNORE INTO mission_parent_repairs (mission_id, old_parent_mission_id, new_parent_mission_id, repaired_at)
    VALUES (?, ?, ?, ?)`);
  const move = db.prepare(`UPDATE missions SET parent_mission_id = ? WHERE id = ?`);
  const now = Date.now();
  const apply = (moves: readonly Move[]): number => {
    for (const { id, old, next } of moves) {
      keep.run(id, old, next, now);
      move.run(next, id);
    }
    return moves.length;
  };
  return db.transaction((): number => {
    const heads = apply(db.prepare(`SELECT m.id, m.parent_mission_id AS old, NULL AS next
        FROM tasks t CROSS JOIN missions m ON m.task_id = t.id CROSS JOIN missions p ON p.id = m.parent_mission_id
       WHERE ${HEAD} AND ${GUESSED}`).all() as Move[]);
    // After the heads: a follow-up goes under a mission that is a root by now,
    // and that started before it, so no cycle can come out of this.
    const followUps = apply(db.prepare(`WITH RECURSIVE chain(task, head) AS (
          SELECT t.id, t.mission_id FROM tasks t WHERE ${HEAD} AND t.mission_id IS NOT NULL
          UNION SELECT k.id, chain.head FROM chain CROSS JOIN tasks k ON k.parent_task_id = chain.task
           WHERE k.creator_mission_id IS NULL AND k.routine_id IS NULL AND k.trigger_id IS NULL)
        SELECT m.id, m.parent_mission_id AS old, h.id AS next
          FROM chain CROSS JOIN missions h ON h.id = chain.head
          CROSS JOIN missions m ON m.task_id = chain.task CROSS JOIN missions p ON p.id = m.parent_mission_id
         WHERE h.task_id <> chain.task AND h.parent_mission_id IS NULL AND h.started_at < m.started_at
           AND m.parent_mission_id <> h.id AND ${GUESSED}`).all() as Move[]);
    return heads + followUps;
  })();
}

/** Once per database: every later boot is spared the scan of the tasks. */
export function repairRoutineParentsOnce(db: Database.Database): void {
  db.exec(`CREATE TABLE IF NOT EXISTS data_backfills (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)`);
  if (db.prepare(`SELECT 1 FROM data_backfills WHERE name = ?`).get(REPAIR)) return;
  db.transaction(() => {
    const moved = repairRoutineParents(db);
    db.prepare(`INSERT INTO data_backfills (name, applied_at) VALUES (?, ?)`).run(REPAIR, Date.now());
    if (moved > 0) console.log(`[db] ${moved} mission(s) of routines and triggers taken out from under an unrelated one`);
  })();
}
