/**
 * The search of the missions list (`GET /api/ui/missions/find`, TODO #1049): by
 * words, by date, in one group of missions, or any of these together.
 *
 * The daemon does the work: it finds the missions the viewer can open by id
 * (full or prefix), by title and by what was said in them, one row per mission, the
 * excerpt already split into highlighted parts. This module only builds the
 * request and reads the answer defensively: a field an older daemon does not
 * send (`archived`) is simply absent.
 */
import type { CalendarPeriod } from '@/components/kit/tracking';
import { dayOf } from './mission-list';

/** Keystrokes closer than this make one request. */
export const MISSION_SEARCH_DEBOUNCE_MS = 250;
/** One page, the daemon's largest: with words there is no second one. */
export const MISSION_SEARCH_LIMIT = 50;

export type MissionSearchExcerptPart = { text: string; match: boolean };

export type MissionSearchResult = {
  mission_id: string;
  agent_name: string;
  status: string;
  started_at: number;
  /** When the excerpt was said; the mission's start for an id match. */
  ts: number;
  title: string | null;
  task_id: string | null;
  task_title: string | null;
  /** Start of the brief, for the title fallback (`lib/mission-title.ts`). */
  mission: string;
  /** `period`: no words were asked, the mission was at work in the period. */
  match: 'id' | 'title' | 'text' | 'period';
  role: 'prompt' | 'user' | 'assistant' | null;
  excerpt: MissionSearchExcerptPart[];
  fragments: number;
  /** When it was last at work in the period asked. */
  active_at?: number | null;
  project?: string | null;
  /** The person archived it (TODO #1228): it still answers a search, with a badge. Absent from an older daemon. */
  archived?: boolean;
};

export type MissionSearchAnswer = {
  results: MissionSearchResult[];
  indexing: boolean;
  /** Asks for the page after this one; words give a single page, the best first. */
  next: string | null;
};

export type MissionSearchGroup = { id: string; title: string };
export type MissionSearch = { q: string; period: CalendarPeriod | null; group: MissionSearchGroup | null };

export const NO_SEARCH: MissionSearch = { q: '', period: null, group: null };

/** Whether something is asked, else the normal list shows. */
export function isSearching({ q, period, group }: MissionSearch): boolean {
  return q.trim() !== '' || period !== null || group !== null;
}

/** Both ends of a day in the reader's own time: a day of 23 or 25 hours keeps its real length. */
function bounds({ from, to }: CalendarPeriod): { since: number; until: number } {
  const [year = 0, month = 1, day = 1] = to.split('-').map(Number);
  return { since: new Date(`${from}T00:00`).getTime(), until: new Date(year, month - 1, day + 1).getTime() - 1 };
}

export function missionSearchUrl({ q, period, group }: MissionSearch, before: string | null = null): string {
  const query = new URLSearchParams({ limit: String(MISSION_SEARCH_LIMIT) });
  const words = q.trim().slice(0, 500);
  if (words) query.set('q', words);
  if (period) {
    const { since, until } = bounds(period);
    query.set('since', String(since));
    query.set('until', String(until));
  }
  if (group) query.set('group', group.id);
  if (before) query.set('before', before);
  return `/api/ui/missions/find?${query}`;
}

/** The moment a result stands for: where the words were said, else when it was at work. */
export function resultMoment(result: MissionSearchResult): number {
  return result.match === 'text' ? result.ts : result.active_at ?? result.ts;
}

/** The results in the order the list shows them, by day: the daemon gives words by relevance. */
export function shownResults(answer: MissionSearchAnswer | null): MissionSearchResult[] {
  return [...answer?.results ?? []].sort((a, b) => resultMoment(b) - resultMoment(a));
}

const day = (date: Date): string => dayOf(date.getTime());

/** The periods people ask for, without opening a month. */
export function periodShortcuts(now: Date = new Date()): { key: 'today' | 'yesterday' | 'week' | 'month'; period: CalendarPeriod }[] {
  const at = (days: number) => day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
  const today = at(0);
  return [
    { key: 'today', period: { from: today, to: today } },
    { key: 'yesterday', period: { from: at(1), to: at(1) } },
    { key: 'week', period: { from: at(6), to: today } },
    { key: 'month', period: { from: `${today.slice(0, 7)}-01`, to: today } },
  ];
}

function isResult(value: unknown): value is MissionSearchResult {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<MissionSearchResult>;
  return typeof r.mission_id === 'string' && typeof r.agent_name === 'string' && typeof r.ts === 'number';
}

/** The daemon's answer, rows it cannot read dropped rather than painted half. */
export function readMissionSearchAnswer(body: unknown): MissionSearchAnswer {
  const b = (body && typeof body === 'object' ? body : {}) as { results?: unknown; indexing?: unknown; next?: unknown };
  const results = Array.isArray(b.results) ? b.results.filter(isResult) : [];
  return {
    results: results.map((r) => ({ ...r, excerpt: Array.isArray(r.excerpt) ? r.excerpt : [] })),
    indexing: b.indexing === true,
    next: typeof b.next === 'string' ? b.next : null,
  };
}

export async function fetchMissionSearch(search: MissionSearch, before: string | null = null, signal?: AbortSignal): Promise<MissionSearchAnswer> {
  const r = await fetch(missionSearchUrl(search, before), { cache: 'no-store', signal });
  if (!r.ok) throw new Error(`mission search: ${r.status}`);
  return readMissionSearchAnswer(await r.json());
}
