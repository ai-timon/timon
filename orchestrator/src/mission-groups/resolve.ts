/**
 * Which missions stand behind the work a group names.
 *
 * Almost nobody links a mission by hand: people and agents link tasks. So a
 * mission takes the group of what it was launched for, the nearest first:
 *
 *  1. the mission itself, when a group names it;
 *  2. its task, or a task that one followed (the review of a linked task);
 *  3. the to-do idea its task carries out, then the series of its task;
 *  4. the mission that started it, and so on upwards.
 *
 * A mission that belongs to no group but launched the work of some, a
 * conversation that pilots several goals, is `started` by all of those: shown
 * with them, never counted as theirs.
 *
 * Every row goes through the viewer's scope, at every step of a walk: what the
 * caller may not read is absent and ends the walk there. Each level of a walk is
 * one query, and a part is walked once, so a cycle ends by itself.
 */
import type { Statement } from 'better-sqlite3';
import { db, followedByDepSql, missionScopeSql, taskScopeSql, type DbViewer } from '../db.js';
import type { MissionGroup } from './registry.js';

export type MissionGroupVia = 'mission' | 'task' | 'todo' | 'series' | 'parent' | 'started';
/** `groups`: several when the same piece of work serves several goals. In the order of the groups. */
export type MissionGroupPlace = { groups: string[]; via: MissionGroupVia };

type Found = { groups: Set<number>; via: MissionGroupVia };
type Step = { origin: string; id: string };

const statements = new Map<string, Statement>();
/** The texts vary only with the shape of the caller's scope, never with an id. */
function prepared(sql: string): Statement {
  let statement = statements.get(sql);
  if (!statement) statements.set(sql, statement = db.prepare(sql));
  return statement;
}

/** Adds what `steps` reach and is not placed yet. Returns the new ids: the next level of the walk. */
function place(found: Map<string, Found>, steps: readonly Step[], via: MissionGroupVia | null, groupsOf: (origin: string) => Iterable<number>, viaOf?: (origin: string) => MissionGroupVia): string[] {
  const level = new Map<string, Found>();
  for (const { origin, id } of steps) {
    if (found.has(id)) continue;
    let entry = level.get(id);
    if (!entry) level.set(id, entry = { groups: new Set(), via: via ?? viaOf!(origin) });
    for (const group of groupsOf(origin)) entry.groups.add(group);
  }
  for (const [id, entry] of level) found.set(id, entry);
  return [...level.keys()];
}

/** The group of every mission behind `groups`, by mission id. */
export function resolveMissionGroups(viewer: DbViewer | null, groups: readonly MissionGroup[]): Map<string, MissionGroupPlace> {
  const missionScope = missionScopeSql(viewer, 'm.');
  const taskScope = taskScopeSql(viewer, 't.');
  const steps = (sql: string, ids: readonly string[], params: readonly unknown[]): Step[] =>
    (ids.length === 0 ? [] : prepared(sql).all(JSON.stringify(ids), ...params) as Step[]);

  const named: Record<MissionGroup['work'][number]['kind'], Map<string, Set<number>>> = {
    mission: new Map(), task: new Map(), series: new Map(), todo: new Map(),
  };
  groups.forEach((group, at) => {
    for (const { kind, ref } of group.work) {
      const known = named[kind].get(ref);
      if (known) known.add(at); else named[kind].set(ref, new Set([at]));
    }
  });
  const seeds = (kind: keyof typeof named): string[] => [...named[kind].keys()];
  const namedBy = (kind: keyof typeof named) => (ref: string): Iterable<number> => named[kind].get(ref) ?? [];

  const tasks = new Map<string, Found>();
  const taskGroups = (id: string): Iterable<number> => tasks.get(id)?.groups ?? [];
  // The link finds the row (`k`), the scope then reads it by its id (`t`): given
  // both at once, SQLite walks every task of the account for each id asked.
  const tasksBy = (link: string, from = 'json_each(?)') =>
    `SELECT w.value AS origin, t.id FROM ${from} w CROSS JOIN tasks k ON ${link} CROSS JOIN tasks t ON t.id = k.id WHERE ${taskScope.sql}`;
  const loose = followedByDepSql('k.');
  const follow = ['k.parent_task_id = w.value', 'k.parent_task_id IS NULL AND k.verification_root_id = w.value', `${loose.dep} = w.value AND ${loose.applies}`]
    .map((link) => tasksBy(link, 'asked')).join(' UNION ALL ');
  const walkTasks = (first: readonly Step[], via: 'task' | 'todo' | 'series'): void => {
    let level = place(tasks, first, via, namedBy(via));
    while (level.length > 0) {
      level = place(tasks, steps(`WITH asked AS (SELECT value FROM json_each(?)) ${follow}`, level,
        [...taskScope.params, ...taskScope.params, ...taskScope.params]), via, taskGroups);
    }
  };
  walkTasks(steps(tasksBy('k.id = w.value'), seeds('task'), taskScope.params), 'task');
  const ideas = seeds('todo').filter((ref) => /^\d{1,15}$/.test(ref));
  walkTasks([
    ...steps(tasksBy('k.todo_id = CAST(w.value AS INTEGER)'), ideas, taskScope.params),
    // An idea promoted before a task could carry its id.
    ...steps(tasksBy('k.id = (SELECT promoted_task_id FROM project_todo WHERE id = CAST(w.value AS INTEGER))'), ideas, taskScope.params),
  ], 'todo');
  walkTasks(steps(tasksBy('k.series_id = w.value'), seeds('series'), taskScope.params), 'series');

  const missions = new Map<string, Found>();
  const missionGroups = (id: string): Iterable<number> => missions.get(id)?.groups ?? [];
  const missionsBy = (link: string) =>
    `SELECT w.value AS origin, m.id FROM json_each(?) w CROSS JOIN ${link} CROSS JOIN missions m ON m.id = k.id WHERE ${missionScope.sql}`;
  place(missions, steps(missionsBy('missions k ON k.id = w.value'), seeds('mission'), missionScope.params), 'mission', namedBy('mission'));
  place(missions, [
    ...steps(missionsBy('missions k ON k.task_id = w.value'), [...tasks.keys()], missionScope.params),
    // The mission a board card names without having been launched for it.
    ...steps(missionsBy('tasks b ON b.id = w.value CROSS JOIN missions k ON k.id = b.mission_id AND k.task_id IS NULL'), [...tasks.keys()], missionScope.params),
  ], null, taskGroups, (id) => tasks.get(id)!.via);
  for (let level = [...missions.keys()]; level.length > 0;) {
    level = place(missions, steps(missionsBy('missions k ON k.parent_mission_id = w.value'), level, missionScope.params), 'parent', missionGroups);
  }

  // Upwards: who launched that work. A mission already in a group keeps it, and
  // what stands above it is reached through its own.
  const started = new Map<string, Set<number>>();
  const climb = (found: readonly Step[], groupsOf: (origin: string) => Iterable<number>): Map<string, Set<number>> => {
    const moved = new Map<string, Set<number>>();
    for (const { origin, id } of found) {
      if (missions.has(id)) continue;
      const known = started.get(id) ?? new Set<number>();
      started.set(id, known);
      for (const group of groupsOf(origin)) {
        if (known.has(group)) continue;
        known.add(group);
        const news = moved.get(id) ?? new Set<number>();
        moved.set(id, news.add(group));
      }
    }
    return moved;
  };
  const parents = missionsBy('missions c ON c.id = w.value CROSS JOIN missions k ON k.id = c.parent_mission_id');
  const above = (moved: Map<string, Set<number>>): Map<string, Set<number>> =>
    climb(steps(parents, [...moved.keys()], missionScope.params), (id) => moved.get(id) ?? []);
  const creators = missionsBy('tasks b ON b.id = w.value CROSS JOIN missions k ON k.id = b.creator_mission_id');
  for (const first of [
    climb(steps(creators, [...tasks.keys()], missionScope.params), taskGroups),
    climb(steps(parents, [...missions.keys()], missionScope.params), missionGroups),
  ]) for (let moved = first; moved.size > 0;) moved = above(moved);

  const inOrder = (found: ReadonlySet<number>): string[] => [...found].sort((a, b) => a - b).map((at) => groups[at]!.id);
  return new Map<string, MissionGroupPlace>([
    ...[...missions].map(([id, { groups: found, via }]) => [id, { groups: inOrder(found), via }] as const),
    ...[...started].map(([id, found]) => [id, { groups: inOrder(found), via: 'started' as const }] as const),
  ]);
}
