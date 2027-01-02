/**
 * The missions list, as every surface shows it: one row per conversation, what
 * it started folded under it, and the groups a plugin keeps (Chantiers) as the
 * folders of the list.
 *
 * Pure: the reads live in `components/chat/use-mission-list.ts`. What decides
 * the order is here, so its one promise can be tested: a conversation that
 * waits for a person heads the list wherever it stands, folded group or not.
 */
import type { MissionSummary } from '@/components/chat/chat-types';
import { missionDisplayTitle } from './mission-title';

export type MissionWait = {
  /** Null when the waiting task has no mission in the conversation. */
  mission_id: string | null;
  task_id: string | null;
  kind: 'permission' | 'question' | 'approval';
  since: number;
  /** The card to open, when there is one. */
  action_id: string | null;
};

export type ConversationSummary = {
  last_activity_at: number;
  /** The conversation itself, its works left out. */
  state: 'waiting' | 'working' | 'failed' | 'idle';
  works: { total: number; waiting: number; working: number; failed: number };
  work_projects: string[];
  /** Everything in it that waits for a person, at any depth, oldest first. */
  waiting: MissionWait[];
};

export type ConversationRow = MissionSummary & { project: string | null; conversation: ConversationSummary };

/** One thing a conversation started: a task with its review and merge, or a delegated mission. */
export type WorkRow = {
  id: string;
  kind: 'task' | 'mission';
  title: string | null;
  project: string | null;
  state: 'waiting' | 'working' | 'failed' | 'done';
  waiting: MissionWait[];
  last_activity_at: number;
  step: { task_id: string; type: string; iteration: number } | null;
  missions: { id: string }[];
  /** The mission to open; null when it is gone. */
  mission: MissionSummary | null;
};

/** A work of a group, started from a conversation that is not in it. */
export type GroupWorkRow = WorkRow & { conversation_id: string; conversation_title: string | null };

export type MissionGroupRow = {
  id: string;
  plugin: string;
  title: string;
  project: string | null;
  progress: { done: number; total: number; percent?: number | null } | null;
  note: string | null;
  closed_at: number | null;
  /** A person may put a mission in it, or take one out. */
  assignable?: boolean;
  missions: number;
  working: number;
  waiting: string[];
  last_activity_at: number | null;
};

export type MissionGroupLink = { group: string; via: string };

export type MissionGroups = {
  groups: MissionGroupRow[];
  memberships: Record<string, MissionGroupLink[]>;
  failing: string[];
};

export const NO_GROUPS: MissionGroups = { groups: [], memberships: {}, failing: [] };

export type GroupContent = { conversations: ConversationRow[]; works: GroupWorkRow[]; truncated: boolean };

export type ConversationPage = {
  /** The pages read so far, in the order of the list and without a hole down to `next`. */
  rows: ConversationRow[];
  /** What the first page adds from anywhere in the list: everything that waits, and every pin. */
  apart: ConversationRow[];
  next: string | null;
};

/** What a gesture made here changes of a row, before any read says so. */
export type MissionPatch = Partial<Pick<ConversationRow, 'title' | 'pinned' | 'pinned_at' | 'archived'>> & { gone?: boolean };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function isConversation(value: unknown): value is ConversationRow {
  if (!isObject(value) || typeof value.id !== 'string' || !isObject(value.conversation)) return false;
  const { last_activity_at: at, works, waiting } = value.conversation;
  return typeof at === 'number' && isObject(works) && Array.isArray(waiting);
}

const isWork = (value: unknown): value is WorkRow => isObject(value) && typeof value.id === 'string' && typeof value.state === 'string' && Array.isArray(value.waiting);

export function readConversationPage(body: unknown): ConversationPage {
  const page = isObject(body) ? body : {};
  return {
    rows: listOf(page.conversations).filter(isConversation),
    apart: [page.waiting_conversations, page.pinned_conversations].flatMap(listOf).filter(isConversation),
    next: typeof page.next_cursor === 'string' ? page.next_cursor : null,
  };
}

export function readWorks(body: unknown): { works: WorkRow[]; next: string | null } {
  const page = isObject(body) ? body : {};
  return { works: listOf(page.works).filter(isWork), next: typeof page.next_cursor === 'string' ? page.next_cursor : null };
}

export function readGroups(body: unknown): MissionGroups {
  const page = isObject(body) ? body : {};
  return {
    groups: listOf(page.groups).filter((group): group is MissionGroupRow => isObject(group) && typeof group.id === 'string' && typeof group.title === 'string' && Array.isArray(group.waiting)),
    memberships: isObject(page.memberships) ? page.memberships as MissionGroups['memberships'] : {},
    failing: listOf(page.failing).filter((id): id is string => typeof id === 'string'),
  };
}

export function readGroupContent(body: unknown): GroupContent {
  const page = isObject(body) ? body : {};
  return {
    conversations: listOf(page.conversations).filter(isConversation),
    works: listOf(page.works).filter((work): work is GroupWorkRow => isWork(work) && typeof (work as GroupWorkRow).conversation_id === 'string'),
    truncated: page.truncated === true,
  };
}

/** A later page replaces nothing: a row already read keeps its place and its newer state. */
export function mergeRows(first: readonly ConversationRow[], more: readonly ConversationRow[]): ConversationRow[] {
  const seen = new Set(first.map((row) => row.id));
  return [...first, ...more.filter((row) => !seen.has(row.id))];
}

const byActivity = (a: ConversationRow, b: ConversationRow): number =>
  b.conversation.last_activity_at - a.conversation.last_activity_at || (a.id < b.id ? 1 : -1);

/**
 * The list after its top was read again, `size` rows of it. Only the rows past
 * the last one of that read are kept: a row it covered and left out was
 * archived, deleted or moved out of reach. What waits and what is pinned comes
 * from anywhere in the list, so it says nothing of how far the read went.
 */
export function refreshPages(before: ConversationPage | null, read: ConversationPage, size: number): ConversationPage {
  const last = read.rows.at(-1);
  if (!before || !last || read.next === null || before.rows.length <= size) return read;
  const covered = new Set(read.rows.map((row) => row.id));
  const apart = new Map(read.apart.map((row) => [row.id, row]));
  const older = before.rows
    .filter((row) => !covered.has(row.id) && byActivity(last, row) < 0)
    .map((row) => apart.get(row.id) ?? settledDown(row));
  // Older pages stay, and with them the place the next one starts from.
  return older.length > 0 ? { ...read, rows: [...read.rows, ...older], next: before.next } : read;
}

/** The first page names everything that waits and every pin: a row it does not name has neither any more. */
function settledDown(row: ConversationRow): ConversationRow {
  const { conversation } = row;
  if (conversation.waiting.length === 0 && row.pinned_at == null) return row;
  return { ...row, pinned: false, pinned_at: null, conversation: { ...conversation, waiting: [], works: { ...conversation.works, waiting: 0 } } };
}

export function withChanges(rows: readonly ConversationRow[], changeOf: (id: string) => MissionPatch | undefined): ConversationRow[] {
  return rows.flatMap((row) => {
    const change = changeOf(row.id);
    if (!change) return [row];
    const { gone, ...fields } = change;
    return gone ? [] : [{ ...row, ...fields }];
  });
}

/** An archived conversation leaves the list, but not while it waits: an agent is stopped until the person answers. */
export function listedRows(rows: readonly ConversationRow[]): ConversationRow[] {
  return rows.filter((row) => !row.archived || row.conversation.waiting.length > 0);
}

/** The day of a moment in the reader's own time zone, `YYYY-MM-DD`. */
export function dayOf(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function byDay<R>(rows: readonly R[], at: (row: R) => number): { day: string; rows: R[] }[] {
  const days: { day: string; rows: R[] }[] = [];
  for (const row of rows) {
    const day = dayOf(at(row));
    const last = days.at(-1);
    if (last?.day === day) last.rows.push(row);
    else days.push({ day, rows: [row] });
  }
  return days;
}

/** The groups a row belongs to. A conversation that only started their work is not in them. */
export function groupsOf(id: string, { groups, memberships }: MissionGroups): MissionGroupRow[] {
  const ids = new Set((memberships[id] ?? []).filter((link) => link.via !== 'started').map((link) => link.group));
  return groups.filter((group) => ids.has(group.id));
}

/** What a row names beside its agent: the group it is in, else the one it started work for. */
export function groupNameOf(id: string, groups: MissionGroups): string | null {
  const own = groupsOf(id, groups)[0];
  if (own) return own.title;
  const started = (groups.memberships[id] ?? []).map((link) => link.group);
  return started.length === 1 ? groups.groups.find((group) => group.id === started[0])?.title ?? null : null;
}

export type WaitingItem =
  | { kind: 'conversation'; row: ConversationRow }
  /** Started for a group from a conversation this list does not hold. */
  | { kind: 'work'; work: GroupWorkRow; group: MissionGroupRow };

export type RoutineRow = { latest: ConversationRow; earlier: ConversationRow[] };

export type MissionListView = {
  /** What waits for a person, the oldest wait first. */
  waiting: WaitingItem[];
  pinned: ConversationRow[];
  groups: MissionGroupRow[];
  days: { day: string; rows: ConversationRow[] }[];
  routines: RoutineRow[];
};

/** The missions of a group that wait, and that no row read so far shows as waiting. */
export function unseenWaits(group: MissionGroupRow, rows: readonly ConversationRow[]): string[] {
  const seen = new Set(rows.flatMap((row) => row.conversation.waiting.map((wait) => wait.mission_id)));
  return group.waiting.filter((id) => !seen.has(id));
}

/**
 * The open groups this list is about: those of its project, of no project, or
 * that hold one of its rows. A list of every mission shows them all.
 */
export function shownGroups(groups: MissionGroups, rows: readonly ConversationRow[], { project, agent }: { project: string | null; agent: string | null }): MissionGroupRow[] {
  const named = new Set(rows.flatMap((row) => groupsOf(row.id, groups).map((group) => group.id)));
  return groups.groups.filter((group) => group.closed_at == null
    && ((!project && !agent) || group.project == null || group.project === project || named.has(group.id)));
}

const waitsSince = (waits: readonly MissionWait[]): number => waits[0]?.since ?? 0;

/**
 * The sections of the list. Each conversation stands in one of them, except
 * that an open group shows all it holds, what waits or is pinned included: a
 * folder that hid part of its content would read as empty.
 */
export function buildMissionList({ rows, groups, contents, scope, routines = [], pinnedApart = true, groupsApart = true }: {
  rows: readonly ConversationRow[];
  groups: MissionGroups;
  /** What the groups hold, for those read so far. */
  contents: Readonly<Record<string, GroupContent>>;
  scope: { project: string | null; agent: string | null };
  /** The runs of the routines, read apart: they would bury the conversations. */
  routines?: readonly ConversationRow[];
  /** Off, the pinned missions stand where they would without their pin. */
  pinnedApart?: boolean;
  /** Off, no folder: the missions of a group stand with the others. What waits in one still heads the list. */
  groupsApart?: boolean;
}): MissionListView {
  const visible = shownGroups(groups, rows, scope);

  const waits = new Map(rows.filter((row) => row.conversation.waiting.length > 0).map((row) => [row.id, row]));
  const waitingWorks: { work: GroupWorkRow; group: MissionGroupRow }[] = [];
  const shownWaits = new Set(rows.flatMap((row) => row.conversation.waiting.map((wait) => wait.mission_id)));
  for (const group of visible) {
    const content = contents[group.id];
    if (!content) continue;
    for (const row of content.conversations) {
      if (row.conversation.waiting.length === 0 || waits.has(row.id)) continue;
      waits.set(row.id, row);
      for (const wait of row.conversation.waiting) shownWaits.add(wait.mission_id);
    }
    for (const work of content.works) {
      if (work.state !== 'waiting' || waits.has(work.conversation_id)) continue;
      if (work.waiting.some((wait) => shownWaits.has(wait.mission_id) && wait.mission_id !== null)) continue;
      if (!waitingWorks.some((item) => item.work.id === work.id)) waitingWorks.push({ work, group });
    }
  }
  const waiting: WaitingItem[] = [
    ...[...waits.values()].map((row): WaitingItem => ({ kind: 'conversation', row })),
    ...waitingWorks.map((item): WaitingItem => ({ kind: 'work', ...item })),
  ];
  const since = (item: WaitingItem) => waitsSince(item.kind === 'conversation' ? item.row.conversation.waiting : item.work.waiting);
  waiting.sort((a, b) => since(a) - since(b));

  const rest = rows.filter((row) => !waits.has(row.id));
  const apart = (row: ConversationRow) => pinnedApart && row.pinned_at != null;
  const pinned = rest.filter(apart).sort((a, b) => (b.pinned_at ?? 0) - (a.pinned_at ?? 0));
  const folders = groupsApart ? visible : [];
  const inFolder = new Set(folders.map((group) => group.id));
  const dated = rest
    .filter((row) => !apart(row) && row.origin !== 'routine' && !groupsOf(row.id, groups).some((group) => inFolder.has(group.id)))
    .sort(byActivity);

  return {
    waiting,
    pinned,
    groups: folders,
    days: byDay(dated, (row) => row.conversation.last_activity_at),
    routines: routineRows(mergeRows(rest.filter((row) => row.origin === 'routine'), routines).filter((row) => !waits.has(row.id) && !apart(row))),
  };
}

/** One row per routine, its latest run: the daemon names the run, not the routine, so its name is the key. */
function routineRows(runs: readonly ConversationRow[]): RoutineRow[] {
  const routines = new Map<string, RoutineRow>();
  for (const run of [...runs].sort(byActivity)) {
    const key = `${run.agent_name ?? ''}\n${missionDisplayTitle(run, '')}`;
    const routine = routines.get(key);
    if (routine) routine.earlier.push(run);
    else routines.set(key, { latest: run, earlier: [] });
  }
  return [...routines.values()];
}

/** Where the answer is given: the mission that waits, and its card. */
export function waitTarget(waits: readonly MissionWait[], fallback: string): { id: string; action: string | null } {
  const wait = waits.find((candidate) => candidate.mission_id !== null);
  return wait?.mission_id ? { id: wait.mission_id, action: wait.action_id } : { id: fallback, action: null };
}

/** What waits first, then what runs, then what failed: the order the daemon gives, kept after a local change. */
export function splitWorks<W extends WorkRow>(works: readonly W[]): { open: W[]; finished: W[] } {
  return { open: works.filter((work) => work.state !== 'done'), finished: works.filter((work) => work.state === 'done') };
}

/** A short list: no section, but what waits for a person still comes first, the oldest wait on top. */
export function waitingFirst(rows: readonly ConversationRow[]): ConversationRow[] {
  const waiting = rows.filter((row) => row.conversation.waiting.length > 0);
  return [
    ...waiting.sort((a, b) => waitsSince(a.conversation.waiting) - waitsSince(b.conversation.waiting)),
    ...rows.filter((row) => row.conversation.waiting.length === 0).sort(byActivity),
  ];
}
