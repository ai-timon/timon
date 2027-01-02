/**
 * What the Missions widget finds besides the words of a conversation
 * (`dbApi.searchMissions`): the titles, the missions of a period, and the days
 * that have any.
 *
 * A mission belongs to a period when something happened in it then: it started,
 * or something was said. Its start alone would hide a conversation that runs over
 * several days, and its end is when an idle process was collected.
 *
 * Every read takes the viewer's scope, in SQL.
 */
import { listedAgentProject } from './agent.js';
import { db, missionNarrowSql, missionProjectsOfRows, missionScopeSql, type DbViewer, type MissionNarrow, type MissionIdMatch } from './db.js';
import { toMissionFtsQuery } from './mission-search.js';

export type MissionPeriod = { since: number; until: number };
export const ALL_TIME: MissionPeriod = { since: 0, until: Number.MAX_SAFE_INTEGER };

const COLUMNS = `m.id AS mission_id, m.agent_name, m.status, m.started_at, m.mission, m.title,
  t.id AS task_id, t.title AS task_title`;

export type MissionTitleHit = MissionIdMatch & { snippet: string };

/** The missions whose title, or whose task's title, holds the query. Most relevant first. */
export function findMissionsByTitle(
  viewer: DbViewer | null,
  opts: MissionNarrow & { q: string; limit: number; marks: { open: string; close: string } },
): MissionTitleHit[] {
  const fts = toMissionFtsQuery(opts.q);
  if (!fts) return [];
  const narrow = missionNarrowSql(opts, 'm.');
  const scope = missionScopeSql(viewer, 'm.');
  const where = ['f.text MATCH ?', ...narrow.where, scope.sql];
  return db.prepare(
    `SELECT ${COLUMNS}, snippet(mission_titles_fts, 0, ?, ?, '…', 40) AS snippet
       FROM mission_titles_fts f
       JOIN mission_titles n ON n.id = f.rowid
       JOIN missions m ON m.id = n.mission_id
       LEFT JOIN tasks t ON t.id = m.task_id
      WHERE ${where.join(' AND ')}
      ORDER BY f.rank LIMIT ?`,
  ).all(opts.marks.open, opts.marks.close, fts, ...narrow.params, ...scope.params, opts.limit) as MissionTitleHit[];
}

export type ActiveMission = MissionIdMatch & { active_at: number };
export type ActiveMissionCursor = { at: number; id: string };

/** The missions of a period, the last one that moved in it first. */
export function listActiveMissions(
  viewer: DbViewer | null,
  opts: { period: MissionPeriod; agents?: readonly string[]; ids?: readonly string[]; before?: ActiveMissionCursor; limit: number },
): ActiveMission[] {
  const { since, until } = opts.period;
  const narrow = missionNarrowSql({ agents: opts.agents, ids: opts.ids }, 'm.');
  const scope = missionScopeSql(viewer, 'm.');
  const where = [...narrow.where, scope.sql];
  const params = [...narrow.params, ...scope.params];
  if (opts.before) {
    where.push('(a.at, m.id) < (?, ?)');
    params.push(opts.before.at, opts.before.id);
  }
  // Named missions are read one by one; a period, along its index.
  const among = opts.ids ? 'AND mission_id IN (SELECT value FROM json_each(?))' : '';
  const ids = opts.ids ? [JSON.stringify(opts.ids)] : [];
  return db.prepare(
    `WITH active(mission_id, at) AS (
       SELECT mission_id, MAX(ts) FROM (
         SELECT mission_id, ts FROM mission_search WHERE ${opts.ids ? '+' : ''}ts BETWEEN ? AND ? ${among}
         UNION ALL
         SELECT id AS mission_id, started_at FROM missions WHERE ${opts.ids ? '+' : ''}started_at BETWEEN ? AND ? ${among}
       ) GROUP BY mission_id)
     SELECT ${COLUMNS}, a.at AS active_at
       FROM active a JOIN missions m ON m.id = a.mission_id
       LEFT JOIN tasks t ON t.id = m.task_id
      WHERE ${where.join(' AND ')}
      ORDER BY a.at DESC, m.id DESC LIMIT ?`,
  ).all(since, until, ...ids, since, until, ...(opts.ids ? [JSON.stringify(opts.ids)] : []), ...params, opts.limit) as ActiveMission[];
}

export type MissionPlace = {
  /** When it last moved in the period. */
  active_at: number;
  project: string | null;
  /** The mission at the head of its conversation: itself when nothing it may be read under started it. */
  conversation_id: string;
};

/** Where each mission stands, for a row of results. `ids` are already in the viewer's scope. */
export function placeMissions(viewer: DbViewer | null, ids: readonly string[], period: MissionPeriod): Map<string, MissionPlace> {
  if (ids.length === 0) return new Map();
  const wanted = JSON.stringify(ids);
  const rows = db.prepare(
    `SELECT m.id, m.agent_name, m.cwd_override, t.project AS task_project, m.started_at,
            (SELECT MAX(s.ts) FROM mission_search s WHERE s.mission_id = m.id AND +s.ts BETWEEN ? AND ?) AS said_at
       FROM missions m LEFT JOIN tasks t ON t.id = m.task_id
      WHERE m.id IN (SELECT value FROM json_each(?))`,
  ).all(period.since, period.until, wanted) as {
    id: string; agent_name: string; cwd_override: string | null; task_project: string | null; started_at: number; said_at: number | null;
  }[];
  const projects = missionProjectsOfRows(rows);
  const scope = missionScopeSql(viewer, 'm.');
  const heads = new Map((db.prepare(
    `WITH RECURSIVE up(root, id, depth) AS (
       SELECT value, value, 0 FROM json_each(?)
       UNION SELECT up.root, m.id, up.depth + 1 FROM up JOIN missions c ON c.id = up.id JOIN missions m ON m.id = c.parent_mission_id
         WHERE up.depth < 200 AND ${scope.sql})
     SELECT root, id, MAX(depth) FROM up GROUP BY root`,
  ).all(wanted, ...scope.params) as { root: string; id: string }[]).map(({ root, id }) => [root, id]));
  return new Map(rows.map((row) => [row.id, {
    active_at: Math.max(row.said_at ?? 0, row.started_at >= period.since && row.started_at <= period.until ? row.started_at : 0) || row.started_at,
    project: projects.get(row.id) ?? listedAgentProject(row.agent_name),
    conversation_id: heads.get(row.id) ?? row.id,
  }]));
}

/** Every offset of the time zones is a multiple of it. */
const SLICE_MS = 15 * 60_000;
/** No time zone is further from UTC. */
const FURTHEST_MS = 14 * 60 * 60_000;

/** `YYYY-MM-DD` of an instant in a time zone. Throws a RangeError on a zone nobody knows. */
function dayFormat(timeZone: string): (at: number) => string {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit' });
  return (at) => {
    const parts = Object.fromEntries(format.formatToParts(at).map(({ type, value }) => [type, value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
}

/** Whether the daemon can count days in this time zone. */
export function isTimeZone(timeZone: string): boolean {
  try { dayFormat(timeZone); return true; } catch { return false; }
}

/** The days of `month` (`YYYY-MM`) with a mission at work, in the reader's time zone, in order. */
export function missionActiveDays(
  viewer: DbViewer | null,
  opts: { month: string; timeZone: string; agents?: readonly string[] },
): string[] {
  const [year, month] = opts.month.split('-').map(Number) as [number, number];
  const since = Date.UTC(year, month - 1, 1) - FURTHEST_MS;
  const until = Date.UTC(year, month, 1) + FURTHEST_MS;
  const narrow = missionNarrowSql({ agents: opts.agents }, 'm.');
  const scope = missionScopeSql(viewer, 'm.');
  const slices = db.prepare(
    `SELECT DISTINCT a.slice FROM (
       SELECT DISTINCT mission_id, ts / ${SLICE_MS} AS slice FROM mission_search WHERE ts >= ? AND ts < ?
       UNION SELECT id, started_at / ${SLICE_MS} FROM missions WHERE started_at >= ? AND started_at < ?
     ) a JOIN missions m ON m.id = a.mission_id
     WHERE ${[...narrow.where, scope.sql].join(' AND ')}`,
  ).pluck().all(since, until, since, until, ...narrow.params, ...scope.params) as number[];
  const dayOf = dayFormat(opts.timeZone);
  return [...new Set(slices.map((slice) => dayOf(slice * SLICE_MS)))].filter((day) => day.startsWith(opts.month)).sort();
}
