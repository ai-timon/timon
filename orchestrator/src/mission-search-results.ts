/**
 * What the Missions widget's search shows: one row per mission, the missions
 * whose id starts with the query first, then those whose title holds it, then
 * the full-text matches in the index's relevance order.
 *
 * The full-text index answers per fragment (`dbApi.searchMissions`): a
 * mission that talks about the subject in ten turns comes back ten times,
 * which is right for an agent reading excerpts and wrong for a list a person
 * clicks through. The grouping lives here, pure, so it is testable without a
 * database.
 */
import type { MissionIdMatch, MissionSearchHit } from './db.js';
import type { ActiveMission, MissionTitleHit } from './mission-find.js';

/** Match markers handed to SQLite's `snippet()`. Control characters: no
 *  conversation contains them, unlike the guillemets of the agent tool. */
export const EXCERPT_OPEN = '\u0002';
export const EXCERPT_CLOSE = '\u0003';

/** Characters of the brief sent with a result: enough for a list's title
 *  fallback, never a 100 000-character prompt per row. */
const BRIEF_CHARS = 240;

/** A piece of an excerpt; `match` marks what the query found. */
export type ExcerptPart = { text: string; match: boolean };

export type MissionSearchResult = {
  mission_id: string;
  agent_name: string;
  status: string;
  started_at: number;
  /** When the excerpt was said; the mission's start when nothing said matched. */
  ts: number;
  title: string | null;
  task_id: string | null;
  task_title: string | null;
  /** Start of the brief, for the title fallback of the lists. */
  mission: string;
  /** `id`: the id starts with the query. `title`: its title or its task's holds it.
   *  `text`: the conversation holds it. `period`: no words were asked for. */
  match: 'id' | 'title' | 'text' | 'period';
  /** Who said the excerpt; null when it is not something said. */
  role: MissionSearchHit['role'] | null;
  /** What was said, else the title that matched. Empty for `id` and `period`. */
  excerpt: ExcerptPart[];
  /** Fragments of the conversation that matched. */
  fragments: number;
};

/**
 * The query read as the start of a mission id, or null. Four characters at
 * least: fewer would match a sixteenth of the history on one hex digit.
 */
export function missionIdPrefix(q: string): string | null {
  const raw = q.trim().toLowerCase();
  return /^[0-9a-f][0-9a-f-]{3,35}$/.test(raw) ? raw : null;
}

/** Splits a snippet written with `EXCERPT_OPEN` / `EXCERPT_CLOSE` into parts.
 *  An unclosed marker (the snippet was cut inside a match) runs to the end. */
export function excerptParts(snippet: string): ExcerptPart[] {
  const parts: ExcerptPart[] = [];
  let match = false;
  let buf = '';
  const flush = () => {
    if (buf) parts.push({ text: buf, match });
    buf = '';
  };
  for (const ch of snippet) {
    if (ch === EXCERPT_OPEN || ch === EXCERPT_CLOSE) {
      flush();
      match = ch === EXCERPT_OPEN;
      continue;
    }
    buf += ch;
  }
  flush();
  // Neighbouring parts of the same kind (two matches separated by nothing) merge.
  return parts.reduce<ExcerptPart[]>((out, part) => {
    const last = out[out.length - 1];
    if (last && last.match === part.match) last.text += part.text;
    else out.push({ ...part });
    return out;
  }, []);
}

function brief(text: string): string {
  return text.length > BRIEF_CHARS ? text.slice(0, BRIEF_CHARS) : text;
}

function row(
  m: MissionIdMatch, match: MissionSearchResult['match'], said: Partial<Pick<MissionSearchResult, 'ts' | 'role' | 'excerpt' | 'fragments'>> = {},
): MissionSearchResult {
  return {
    mission_id: m.mission_id,
    agent_name: m.agent_name,
    status: m.status,
    started_at: m.started_at,
    ts: m.started_at,
    title: m.title ?? null,
    task_id: m.task_id,
    task_title: m.task_title,
    mission: brief(m.mission),
    match,
    role: null,
    excerpt: [],
    fragments: 0,
    ...said,
  };
}

/** The missions of a period: there was nothing to match. */
export const periodResults = (missions: readonly ActiveMission[]): MissionSearchResult[] => missions.map((m) => row(m, 'period'));

/**
 * One row per mission, at most `limit`: id matches first (most recent
 * first, as found), then the titles, then the text matches by the rank of
 * their best fragment. A mission found both ways keeps its first row; one
 * found by its title shows what was said, since the row already has the title.
 */
export function groupMissionResults(
  idMatches: readonly MissionIdMatch[],
  hits: readonly MissionSearchHit[],
  limit: number,
  titles: readonly MissionTitleHit[] = [],
): MissionSearchResult[] {
  const byId = new Map<string, MissionSearchResult>();
  for (const m of idMatches) if (!byId.has(m.mission_id)) byId.set(m.mission_id, row(m, 'id'));
  for (const m of titles) if (!byId.has(m.mission_id)) byId.set(m.mission_id, row(m, 'title', { excerpt: excerptParts(m.snippet) }));
  for (const h of hits) {
    const seen = byId.get(h.mission_id);
    if (!seen) byId.set(h.mission_id, row(h, 'text', { ts: h.ts, role: h.role, excerpt: excerptParts(h.snippet), fragments: 1 }));
    else if (seen.match !== 'id') {
      if (seen.fragments === 0) Object.assign(seen, { ts: h.ts, role: h.role, excerpt: excerptParts(h.snippet) });
      seen.fragments += 1;
    }
  }
  return [...byId.values()].slice(0, Math.max(0, limit));
}
