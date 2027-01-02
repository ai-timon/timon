/**
 * The groups as the Missions widget shows them (`GET /api/missions/groups`):
 * what each is, the missions behind it, and what of them needs a person now.
 */
import { notComparedSql } from '../compare-missions.js';
import { db, type DbViewer } from '../db.js';
import { missionInTurn } from '../mission-wait.js';
import { pendingPermissionSummary } from '../permissions.js';
import { readMissionGroups, type MissionGroup } from './registry.js';
import { resolveMissionGroups, type MissionGroupPlace, type MissionGroupVia } from './resolve.js';

/** How long an ended group stays in the default list. */
const RECENTLY_CLOSED_MS = 7 * 24 * 60 * 60_000;
/** Missions placed at once when the caller names none, the latest started first. */
export const MAX_PLACED_MISSIONS = 2_000;

export type MissionGroupView = {
  /** `<plugin id>:<id in the plugin>`. */
  id: string;
  plugin: string;
  title: string;
  project: string | null;
  progress: MissionGroup['progress'];
  note: string | null;
  closed_at: number | null;
  /** `POST /api/missions/:id/group` may put a mission in it. */
  assignable: boolean;
  /** Its own missions: those that only started its work are not counted. */
  missions: number;
  /** Of these, the ones in a turn. */
  working: number;
  /** Of these, the ones a question or an approval holds until a person answers. */
  waiting: string[];
  /** When one of them last started or said something. */
  last_activity_at: number | null;
};

export type MissionGroupsView = {
  groups: MissionGroupView[];
  /** By mission id. Absent: in no group. */
  memberships: Record<string, { group: string; via: MissionGroupVia }[]>;
  /** More missions than one answer carries: ask for them by `ids`. */
  truncated: boolean;
  /** Plugins that did not answer: their groups are missing. */
  failing: string[];
};

type Row = { id: string; status: string; started_at: number; active_at: number };
const rowsOf = db.prepare(
  `SELECT m.id, m.status, m.started_at,
          MAX(m.started_at, COALESCE((SELECT MAX(s.ts) FROM mission_search s WHERE s.mission_id = m.id), 0)) AS active_at
     FROM missions m WHERE m.id IN (SELECT value FROM json_each(?)) AND ${notComparedSql('m.')}
    ORDER BY m.started_at DESC, m.id DESC`,
);

export async function missionGroupsView(
  viewer: DbViewer | null, ownerUserId: string | null, opts: { ids?: readonly string[]; all?: boolean },
): Promise<MissionGroupsView> {
  const { groups, failing } = await readMissionGroups(viewer, ownerUserId);
  const places = resolveMissionGroups(viewer, groups);

  const asked = opts.ids?.flatMap((id) => (places.has(id) ? [id] : []));
  const since = Date.now() - RECENTLY_CLOSED_MS;
  const named = new Set(asked?.flatMap((id) => places.get(id)!.groups));
  const shown = groups.filter((group) => opts.all || group.closedAt === null || group.closedAt >= since || named.has(group.id));

  const views = new Map<string, MissionGroupView>(shown.map(({ id, plugin, title, project, progress, note, closedAt, assignable }) => [id, {
    id, plugin, title, project, progress, note, closed_at: closedAt, assignable, missions: 0, working: 0, waiting: [], last_activity_at: null,
  }]));
  const inView = (place: MissionGroupPlace): boolean => place.groups.some((id) => views.has(id));
  const rows = rowsOf.all(JSON.stringify([...places].flatMap(([id, place]) => (inView(place) ? [id] : [])))) as Row[];
  for (const row of rows) {
    const place = places.get(row.id)!;
    if (place.via === 'started') continue;
    const working = (row.status === 'running' || row.status === 'queued') && missionInTurn(row);
    const waiting = pendingPermissionSummary(row.id) !== null;
    for (const id of place.groups) {
      const view = views.get(id);
      if (!view) continue;
      view.missions += 1;
      if (working) view.working += 1;
      if (waiting) view.waiting.push(row.id);
      view.last_activity_at = Math.max(view.last_activity_at ?? 0, row.active_at);
    }
  }

  const placed = asked ?? rows.slice(0, MAX_PLACED_MISSIONS).map((row) => row.id);
  return {
    groups: [...views.values()],
    memberships: Object.fromEntries(placed.map((id) => {
      const { groups: found, via } = places.get(id)!;
      return [id, found.filter((group) => views.has(group)).map((group) => ({ group, via }))];
    })),
    truncated: asked === undefined && rows.length > MAX_PLACED_MISSIONS,
    failing,
  };
}

/** The missions of one group, those that only started its work left out. `null`: no such group for this caller. */
export async function missionsOfGroup(viewer: DbViewer | null, ownerUserId: string | null, id: string): Promise<string[] | null> {
  const { groups } = await readMissionGroups(viewer, ownerUserId);
  if (!groups.some((group) => group.id === id)) return null;
  // Against every group: a mission nearer to another one is not in this one.
  return [...resolveMissionGroups(viewer, groups)].flatMap(([mission, { groups: found, via }]) => (via !== 'started' && found.includes(id) ? [mission] : []));
}
