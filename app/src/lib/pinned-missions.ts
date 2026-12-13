import { ALL_FILTER, type KanbanFilters } from './kanban-filters';
import { missionDisplayTitle } from './mission-title';

/**
 * The Kanban's "Pinned missions" column: the missions a person pinned to come
 * back to, across every project, beside the TO DO notebook. Pins are the
 * person's own (`POST /api/missions/:id/pin`); the daemon lists them alone
 * with `?pinned=only`, open or closed, and a deleted mission leaves the list
 * with its row.
 */

/** How many pins the column reads: pins are a handful, the daemon pages past it. */
export const PINNED_COLUMN_LIMIT = 100;

/** The fields of a `GET /api/missions` row the column shows. */
export type PinnedMission = {
  id: string;
  mission: string;
  title?: string | null;
  task_title?: string | null;
  agent_name: string;
  status: string;
  started_at: number;
  ended_at: number | null;
  last_event_at?: number | null;
  pinned_at?: number | null;
};

/**
 * Query of the column's read. The board's project and agent filters narrow it
 * on the daemon's side, like the board's tasks; `archived=hide` is the
 * default and an archived mission is never pinned anyway.
 */
export function pinnedMissionsQuery(filters: Pick<KanbanFilters, 'project' | 'agent'>): string {
  const query = new URLSearchParams({ pinned: 'only', limit: String(PINNED_COLUMN_LIMIT) });
  if (filters.agent !== ALL_FILTER) query.set('agent', filters.agent);
  else if (filters.project !== ALL_FILTER) query.set('project', filters.project);
  return query.toString();
}

/**
 * The keyword filter of the board, on the loaded rows (title, agent, project),
 * the latest pin first: the order the person built the list in.
 */
export function filterPinnedMissions<T extends PinnedMission>(
  rows: readonly T[],
  q: string,
  describe: (m: T) => { agent: string; project: string | null },
): T[] {
  const needle = q.trim().toLowerCase();
  const kept = needle
    ? rows.filter((m) => {
      const { agent, project } = describe(m);
      return [missionDisplayTitle(m), agent, m.agent_name, project].some((f) => f?.toLowerCase().includes(needle));
    })
    : [...rows];
  return kept.sort((a, b) => (b.pinned_at ?? 0) - (a.pinned_at ?? 0));
}
