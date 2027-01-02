/**
 * Missions as a person counts them: a CONVERSATION is a mission nothing
 * launched, with everything that descends from it; a WORK is one thing that
 * conversation started, however many missions it took.
 *
 * `GET /api/missions` lists runs, so two busy conversations fill a page of 300
 * and hide every other. Here the page is cut on the roots.
 *
 * Which missions make one work:
 *   - a Kanban task and its follow-ups (review, merge, doc, iterations, retries)
 *     are the work of the first task of the chain;
 *   - a mission without a task belongs to the work of the mission that launched
 *     it; launched by the conversation itself, it is a work of its own;
 *   - the conversation's agent woken to read a result carries the conversation
 *     on: that is no work. Neither are the follow-ups of the root's own task.
 *
 * Everything is read in the viewer's scope. A parent they may not read does not
 * exist for them: the mission under it heads a conversation of its own.
 */
import type Database from 'better-sqlite3';
import { notComparedSql } from './compare-missions.js';
import { db, dbApi, followedByDepSql, missionProjectsOfRows, missionScopeSql, taskScopeSql, type MissionArchivedFilter, type TaskType } from './db.js';
import { toInterruptionReason } from './interruption.js';
import { missionOriginSql, type MissionOrigin, type MissionOriginFilter } from './mission-origin.js';
import type { DbViewer } from './users/owned.js';

/** What stops a mission, or the chain of a task, on a person. */
export type PersonWait = {
  /** Null for an approval or a person's step whose task has no mission in the conversation. */
  mission_id: string | null;
  task_id: string | null;
  kind: 'permission' | 'question' | 'approval';
  since: number;
  /** The card to open, when there is one. */
  action_id: string | null;
};

/** What only the running daemon knows, handed in by the route. */
export type LiveMissions = {
  turnActive: (missionId: string) => boolean;
  /** The oldest card of each mission that waits for a person. */
  cards: ReadonlyMap<string, { kind: 'permission' | 'question'; since: number; action_id: string | null }>;
};

/** Which conversations a list shows. */
export type ConversationFilter = {
  /** Those one of whose missions, at any depth, runs one of these agents. */
  agents?: readonly string[];
  /** With `agents`: also those one of whose missions wrote into this project. */
  wroteInto?: string;
  /** Who started the conversation, read on its root. */
  origin?: MissionOriginFilter;
  /** The person whose archive applies to the root; without one nothing is archived. */
  archivedFor?: string;
  archived?: MissionArchivedFilter;
};

/** Place of a conversation in the list: its latest movement, and the mission that made it. */
export type ConversationCursor = { at: number; id: string };

export const WORK_STATES = ['waiting', 'working', 'failed', 'done'] as const;
export type WorkState = (typeof WORK_STATES)[number];

export type WorkMission = {
  id: string; agent_name: string; status: string; task_id: string | null; task_type: TaskType | null;
  title: string | null; started_at: number; last_activity_at: number;
};

export type ConversationWork = {
  /** The chain's first task, or the mission that was launched. */
  id: string;
  kind: 'task' | 'mission';
  title: string | null;
  project: string | null;
  state: WorkState;
  waiting: PersonWait[];
  last_activity_at: number;
  /** The mission to open: the one that waits, else the one that works, else the latest to move. */
  mission_id: string;
  /** Where its task chain is: the type and round of the task `mission_id` runs. */
  step: { task_id: string; type: TaskType; iteration: number } | null;
  /** Every run of the work, oldest first. */
  missions: WorkMission[];
};

export type ConversationSummary = {
  last_activity_at: number;
  project: string | null;
  /** The conversation itself, its works left out. */
  state: Exclude<WorkState, 'done'> | 'idle';
  works: { total: number; waiting: number; working: number; failed: number };
  /** The projects its works run in, its own included when one does. */
  work_projects: string[];
  /** Everything in it that waits for a person, at any depth, oldest first. */
  waiting: PersonWait[];
};

type Node = { id: string; parent: string | null; agent: string };
type Member = Node & {
  root: string; status: string; task_id: string | null; channel: string | null; title: string | null;
  interrupted_reason: string | null; last_outcome: string | null; return_notified: number | null; parent_agent: string | null;
  cwd_override: string | null; task_project: string | null; started_at: number; at: number;
};
type ChainTask = {
  id: string; follows: string | null; title: string; type: TaskType; status: string; iteration: number; mission_id: string | null;
};
type Group = { key: string; kind: 'own' | 'task' | 'mission'; members: Member[]; chain: string | null };

const statements = new Map<string, Database.Statement>();
/** Keyed by its text: the scope of a viewer only has a few shapes. */
function prepared(sql: string): Database.Statement {
  let stmt = statements.get(sql);
  if (!stmt) { stmt = db.prepare(sql); statements.set(sql, stmt); }
  return stmt;
}

// A mission that never wrote an event moved when it started. While the stats of
// an old install are still being filled, a mission not reached yet counts so too.
const ACTIVITY = 'COALESCE(st.last_event_at, m.started_at)';
const NODE = 'm.id, m.parent_mission_id AS parent, m.agent_name AS agent';

/** Every mission in scope, the latest to move first. Exported for the test that reads its query plan. */
export function missionsByActivitySql(scope: string): string {
  // CROSS JOIN: the stats lead, or the order would take a sort of every mission.
  const from = (at: string, where: string) => `SELECT ${NODE}, ${at} AS at FROM mission_stats st
    CROSS JOIN missions m ON m.id = st.mission_id WHERE ${where} AND ${scope}`;
  return `${from('st.last_event_at', 'st.last_event_at IS NOT NULL')}
    UNION ALL ${from('m.started_at', 'st.last_event_at IS NULL')}
    ORDER BY at DESC, id DESC`;
}

/** Interruptions somebody decided, or the normal end of an idle process: nothing failed. */
const NOT_A_FAILURE = new Set(['stopped', 'killed']);

function failed(m: Member): boolean {
  if (m.last_outcome === 'blocked') return true;
  const reason = toInterruptionReason(m.interrupted_reason);
  // A process that dies at rest (a restart of the daemon, a signal) is recorded
  // as a crash too, but the turn it had finished cost the person nothing.
  if (reason === 'crash' && dbApi.lastTurnSucceeded(m.id)) return false;
  return m.status === 'failed' || (reason !== null && !NOT_A_FAILURE.has(reason));
}

/** A delegation whose result has not gone back to the mission that asked for it. */
function delegationOpen(m: Member): boolean {
  return m.status === 'running' && m.return_notified === 0 && !m.task_id && m.parent_agent !== null && m.parent_agent !== m.agent;
}

/** What waits, what runs, what failed, then the rest; the latest to move first in each. */
const byState = (a: ConversationWork, b: ConversationWork): number => WORK_STATES.indexOf(a.state) - WORK_STATES.indexOf(b.state)
  || later({ at: a.last_activity_at, id: a.id }, { at: b.last_activity_at, id: b.id });

const later = (a: { at: number; id: string }, b: { at: number; id: string }): number => b.at - a.at || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

/** The conversations `viewer` may read. One reader per request: it remembers what it read. */
export function readConversations(viewer: DbViewer | null, live: LiveMissions) {
  const readable = missionScopeSql(viewer, 'm.');
  // A compared answer belongs to the conversation it was asked from, never to a list.
  const scope = { sql: `${readable.sql} AND ${notComparedSql('m.')}`, params: readable.params };
  const taskScope = taskScopeSql(viewer);

  const nodes = new Map<string, Node | null>();
  const nodeOf = (id: string): Node | null => {
    let node = nodes.get(id);
    if (node === undefined) {
      node = (prepared(`SELECT ${NODE} FROM missions m WHERE m.id = ? AND ${scope.sql}`).get(id, ...scope.params) as Node | undefined) ?? null;
      nodes.set(id, node);
    }
    return node;
  };

  const roots = new Map<string, string>();
  const rootOf = (start: Node): string => {
    const path: string[] = [];
    let root: string | undefined;
    for (let top: Node = start; root === undefined;) {
      const loop = path.indexOf(top.id);
      // A cycle (corrupt data) has no top: its smallest id stands for it, whoever asks.
      if (loop >= 0) { root = path.slice(loop).sort()[0]!; break; }
      root = roots.get(top.id);
      if (root !== undefined) break;
      path.push(top.id);
      const up = top.parent ? nodeOf(top.parent) : null;
      if (up) top = up; else root = top.id;
    }
    for (const id of path) roots.set(id, root!);
    return root!;
  };

  const members = new Map<string, Member[]>();
  const loadMembers = (rootIds: readonly string[]): void => {
    const wanted = rootIds.filter((id) => !members.has(id));
    if (!wanted.length) return;
    for (const id of wanted) members.set(id, []);
    // CROSS JOIN: the tree leads, or SQLite walks every mission at each level.
    const rows = prepared(`WITH RECURSIVE tree(root, id) AS (
        SELECT value, value FROM json_each(?)
        UNION SELECT tree.root, m.id FROM tree CROSS JOIN missions m ON m.parent_mission_id = tree.id WHERE ${scope.sql})
      SELECT tree.root, ${NODE}, m.status, m.task_id, m.source_channel AS channel, m.title, m.interrupted_reason, m.last_outcome,
             m.return_notified, m.parent_agent, m.cwd_override, m.started_at, ${ACTIVITY} AS at,
             (SELECT project FROM tasks WHERE id = m.task_id) AS task_project
        FROM tree CROSS JOIN missions m ON m.id = tree.id
        LEFT JOIN mission_stats st ON st.mission_id = m.id
       WHERE ${scope.sql}
       ORDER BY m.started_at, m.id`)
      .all(JSON.stringify(wanted), ...scope.params, ...scope.params) as Member[];
    for (const row of rows) members.get(row.root)!.push(row);
  };
  const membersOf = (root: string): Member[] => { loadMembers([root]); return members.get(root)!; };

  // ── Task chains ───────────────────────────────────────────────────────────
  const tasks = new Map<string, ChainTask | null>();
  const loose = followedByDepSql();
  // The one merge of a group waits for every code task of it: it follows none of
  // them more than another, so it is a work of its own rather than the first's.
  const TASK = `SELECT id, title, type, status, iteration, mission_id,
      COALESCE(parent_task_id, verification_root_id, CASE WHEN ${loose.applies}
        AND CASE WHEN json_valid(deps) THEN json_array_length(deps) END = 1 THEN ${loose.dep} END) AS follows FROM tasks`;
  /** Reads `rows` and every task they follow, one query per step up the chains. */
  const climbChains = (rows: readonly ChainTask[]): void => {
    for (const row of rows) tasks.set(row.id, row);
    const up = rows.flatMap((row) => (row.follows && !tasks.has(row.follows) ? [row.follows] : []));
    if (up.length) loadTasks(up);
  };
  const loadTasks = (ids: readonly string[]): void => {
    const wanted = [...new Set(ids)].filter((id) => !tasks.has(id));
    if (!wanted.length) return;
    for (const id of wanted) tasks.set(id, null);
    climbChains(prepared(`${TASK} WHERE id IN (SELECT value FROM json_each(?)) AND ${taskScope.sql}`)
      .all(JSON.stringify(wanted), ...taskScope.params) as ChainTask[]);
  };
  const chainOf = (taskId: string): string => {
    const seen = new Set<string>();
    let id = taskId;
    for (let up = tasks.get(id)?.follows; up && tasks.get(up) && !seen.has(up); up = tasks.get(up)!.follows) { seen.add(up); id = up; }
    return id;
  };

  let openChains: Map<string, Set<string>> | undefined;
  /** The statuses of the tasks still open, by chain: a follow-up waiting for its turn has no mission to show it. */
  const openStatuses = (chain: string): Set<string> | undefined => {
    if (!openChains) {
      const open = prepared(`${TASK} WHERE status IN ('PENDING', 'IN_PROGRESS', 'BLOCKED') AND ${taskScope.sql}`)
        .all(...taskScope.params) as ChainTask[];
      climbChains(open);
      openChains = new Map();
      for (const task of open) {
        const key = chainOf(task.id);
        const statuses = openChains.get(key);
        if (statuses) statuses.add(task.status); else openChains.set(key, new Set([task.status]));
      }
    }
    return openChains.get(chain);
  };

  type Approval = { task_id: string; since: number };
  let approvals: Approval[] | undefined;
  /** What a user pipeline asks of a person: an approval of a step, or a step that is theirs. */
  const pendingApprovals = (): Approval[] => {
    if (!approvals) {
      approvals = prepared(`SELECT task_id, requested_at AS since FROM chain_approvals WHERE status = 'pending'
        UNION ALL SELECT task_id, opened_at FROM chain_human_steps WHERE status = 'pending'`).all() as Approval[];
      loadTasks(approvals.map((a) => a.task_id));
      approvals = approvals.filter((a) => tasks.get(a.task_id));
    }
    return approvals;
  };

  // ── Works ─────────────────────────────────────────────────────────────────
  /** The conversation's own missions first, then one group per work. */
  const groupsOf = (root: string): { own: Group; works: Group[] } => {
    const all = membersOf(root);
    loadTasks(all.flatMap((m) => (m.task_id ? [m.task_id] : [])));
    const byId = new Map(all.map((m) => [m.id, m]));
    const head = byId.get(root);
    const own: Group = { key: root, kind: 'own', members: [], chain: head?.task_id ? chainOf(head.task_id) : null };
    const groups = new Map<string, Group>();
    const placed = new Map<string, Group>([[root, own]]);
    const placeOf = (m: Member): Group => {
      const known = placed.get(m.id);
      if (known) return known;
      // Stands until the parent is placed: a cycle of parents ends on the conversation.
      placed.set(m.id, own);
      let group: Group;
      if (m.task_id) {
        const chain = chainOf(m.task_id);
        group = chain === own.chain ? own : groups.get(chain) ?? { key: chain, kind: 'task', members: [], chain };
      } else if (m.channel === 'wake' && m.agent === head?.agent) {
        group = own;
      } else {
        const parent = m.parent ? byId.get(m.parent) : undefined;
        const above = parent ? placeOf(parent) : own;
        group = above === own ? { key: m.id, kind: 'mission', members: [], chain: null } : above;
      }
      if (group !== own) groups.set(group.key, group);
      placed.set(m.id, group);
      return group;
    };
    for (const m of all) placeOf(m).members.push(m);
    return { own, works: [...groups.values()] };
  };

  const waitsOf = (group: Group): PersonWait[] => {
    const waits: PersonWait[] = group.members.flatMap((m) => {
      const card = live.cards.get(m.id);
      return card ? [{ mission_id: m.id, task_id: m.task_id, kind: card.kind, since: card.since, action_id: card.action_id }] : [];
    });
    if (group.chain) {
      for (const { task_id, since } of pendingApprovals()) {
        if (chainOf(task_id) !== group.chain) continue;
        const runs = group.members.filter((m) => m.task_id === task_id);
        waits.push({ mission_id: runs.at(-1)?.id ?? null, task_id, kind: 'approval', since, action_id: null });
      }
    }
    return waits.sort((a, b) => a.since - b.since);
  };

  const stateOf = (group: Group, waits: readonly PersonWait[]): WorkState => {
    if (waits.length) return 'waiting';
    const open = group.chain ? openStatuses(group.chain) : undefined;
    if (group.members.some((m) => live.turnActive(m.id) || delegationOpen(m)) || open?.has('IN_PROGRESS')) return 'working';
    // Before PENDING: a follow-up waiting behind a blocked task will not start.
    if (open?.has('BLOCKED')) return 'failed';
    if (open?.has('PENDING')) return 'working';
    // A task says how it went; its first runs may have failed before the one that succeeded.
    if (group.chain && tasks.get(group.chain)) return 'done';
    // The conversation is where its last run left it, a delegation where its own mission did.
    const verdict = group.kind === 'mission' ? group.members.find((m) => m.id === group.key) : [...group.members].sort(later)[0];
    return verdict && failed(verdict) ? 'failed' : 'done';
  };

  const projects = new Map<string, string | null>();
  const projectOf = (m: Member | undefined): string | null => {
    if (!m) return null;
    const place = JSON.stringify([m.task_project, m.cwd_override, m.agent]);
    if (!projects.has(place)) projects.set(place, missionProjectsOfRows([{ ...m, agent_name: m.agent }]).get(m.id) ?? null);
    return projects.get(place)!;
  };

  /** The mission that started a group: the one it is named after and whose project it runs in. */
  const firstOf = (group: Group): Member | undefined => group.members.find((m) => m.id === group.key) ?? group.members[0];

  const workOf = (group: Group): ConversationWork => {
    const waiting = waitsOf(group);
    const recent = [...group.members].sort(later);
    const asks = waiting.find((w) => w.mission_id)?.mission_id;
    const shown = recent.find((m) => m.id === asks) ?? recent.find((m) => live.turnActive(m.id)) ?? recent[0]!;
    const task = shown.task_id ? tasks.get(shown.task_id) : null;
    return {
      id: group.key,
      kind: group.kind === 'task' ? 'task' : 'mission',
      title: (group.chain ? tasks.get(group.chain)?.title : null) ?? firstOf(group)?.title ?? null,
      project: projectOf(firstOf(group)),
      state: stateOf(group, waiting),
      waiting,
      last_activity_at: recent[0]!.at,
      mission_id: shown.id,
      step: task ? { task_id: task.id, type: task.type, iteration: task.iteration } : null,
      missions: group.members.map((m) => ({
        id: m.id, agent_name: m.agent, status: m.status, task_id: m.task_id, task_type: (m.task_id && tasks.get(m.task_id)?.type) || null,
        title: m.title, started_at: m.started_at, last_activity_at: m.at,
      })),
    };
  };

  // ── Which conversations ───────────────────────────────────────────────────
  /** Whether a conversation has one of the missions the filter asks for. `seen`: one of its missions, already read. */
  const selection = (filter: ConversationFilter): ((root: string, seen?: Node) => boolean) => {
    if (!filter.agents) return () => true;
    const agents = new Set(filter.agents);
    const wrote = new Set(filter.wroteInto
      ? prepared('SELECT mission_id FROM mission_project_writes WHERE project = ?').pluck().all(filter.wroteInto) as string[] : []);
    const asked = (node: Node | null | undefined): boolean => !!node && (agents.has(node.agent) || wrote.has(node.id));
    return (root, seen) => asked(seen) || asked(nodeOf(root)) || membersOf(root).some(asked);
  };

  /** What is asked of the root alone: whose conversation it is, and the person's archive. */
  const headPasses = (root: string, filter: ConversationFilter): boolean => {
    const archived = filter.archived ?? 'hide';
    if (archived !== 'include' && filter.archivedFor) {
      const row = prepared('SELECT archived_at FROM mission_user_state WHERE user_id = ? AND mission_id = ?')
        .get(filter.archivedFor, root) as { archived_at: number | null } | undefined;
      if ((row?.archived_at != null) !== (archived === 'only')) return false;
    }
    if (!filter.origin) return true;
    const { origin } = prepared(`SELECT ${missionOriginSql('m', 't')} AS origin FROM missions m LEFT JOIN tasks t ON t.id = m.task_id WHERE m.id = ?`)
      .get(root) as { origin: MissionOrigin };
    return filter.origin === 'automated' ? origin !== 'user' : origin === filter.origin;
  };

  const rootsOfMissions = (ids: readonly string[]): string[] => [...new Set(ids.flatMap((id) => {
    const node = nodeOf(id);
    return node ? [rootOf(node)] : [];
  }))];
  const placeInList = (root: string): ConversationCursor => {
    const [latest] = [...membersOf(root)].sort(later);
    return { at: latest!.at, id: latest!.id };
  };
  const byPlace = (rootIds: readonly string[]): string[] => {
    loadMembers(rootIds);
    return rootIds.map((root) => ({ root, ...placeInList(root) })).sort(later).map(({ root }) => root);
  };

  return {
    /**
     * One page of roots, the latest to move first. The missions are walked in
     * that order and each is taken up to its root, so a conversation is met
     * first at its latest movement: the walk ends with the page, whatever the
     * size of the base. It restarts from the top at every page, which is how a
     * conversation that moved since is known to have been served.
     */
    page(filter: ConversationFilter, limit: number, before?: ConversationCursor): { roots: string[]; next: ConversationCursor | null } {
      if (filter.archived === 'only' && !filter.archivedFor) return { roots: [], next: null };
      const selected = selection(filter);
      const found: { root: string; place: ConversationCursor }[] = [];
      const take = (root: string, place: ConversationCursor, seen?: Node): boolean => {
        if (before && later(before, place) >= 0) return false;
        if (!headPasses(root, filter) || !selected(root, seen)) return false;
        found.push({ root, place });
        return found.length > limit;
      };
      if (filter.archived === 'only') {
        // A person archives little: start from there rather than walk past everything else.
        const ids = prepared('SELECT mission_id FROM mission_user_state WHERE user_id = ? AND archived_at IS NOT NULL').pluck()
          .all(filter.archivedFor) as string[];
        const heads = ids.filter((id) => { const node = nodeOf(id); return node !== null && rootOf(node) === id; });
        for (const root of byPlace(heads)) if (take(root, placeInList(root))) break;
      } else {
        const met = new Set<string>();
        for (const row of prepared(missionsByActivitySql(scope.sql)).iterate(...scope.params, ...scope.params) as Iterable<Node & { at: number }>) {
          const root = rootOf(row);
          if (met.has(root)) continue;
          met.add(root);
          if (take(root, { at: row.at, id: row.id }, row)) break;
        }
      }
      const page = found.slice(0, limit);
      return { roots: page.map(({ root }) => root), next: found.length > limit ? page.at(-1)!.place : null };
    },

    /**
     * The conversations where something waits for a person, wherever they stand
     * in the list, archived or not: an agent is stopped until they answer.
     */
    waiting(filter: ConversationFilter): string[] {
      const runs = pendingApprovals().flatMap(({ task_id }) => [task_id, chainOf(task_id)].flatMap((id) => tasks.get(id)?.mission_id ?? []));
      const selected = selection(filter);
      const heads = rootsOfMissions([...live.cards.keys(), ...runs]).filter((root) => selected(root));
      return byPlace(heads);
    },

    /** The conversations the person pinned, the latest pin first. */
    pinned(filter: ConversationFilter, max: number): string[] {
      if (!filter.archivedFor) return [];
      const selected = selection(filter);
      const ids = prepared('SELECT mission_id FROM mission_user_state WHERE user_id = ? AND pinned_at IS NOT NULL ORDER BY pinned_at DESC').pluck()
        .all(filter.archivedFor) as string[];
      return ids.filter((id) => {
        const node = nodeOf(id);
        return node !== null && rootOf(node) === id && headPasses(id, filter) && selected(id);
      }).slice(0, max);
    },

    /** What the head of each conversation says of everything under it. */
    summaries(rootIds: readonly string[]): Map<string, ConversationSummary> {
      loadMembers(rootIds);
      return new Map(rootIds.map((root) => {
        const { own, works } = groupsOf(root);
        const ownWaits = waitsOf(own);
        const shown = works.map(workOf);
        const count = (state: WorkState): number => shown.filter((w) => w.state === state).length;
        const state = stateOf(own, ownWaits);
        return [root, {
          last_activity_at: placeInList(root).at,
          project: projectOf(firstOf(own)),
          state: state === 'done' ? 'idle' : state,
          works: { total: shown.length, waiting: count('waiting'), working: count('working'), failed: count('failed') },
          work_projects: [...new Set(shown.flatMap((w) => (w.project ? [w.project] : [])))].sort(),
          waiting: [...ownWaits, ...shown.flatMap((w) => w.waiting)].sort((a, b) => a.since - b.since),
        }];
      }));
    },

    /** The works of a conversation: what waits, what runs, what failed, then the rest; the latest to move first in each. */
    works(root: string): ConversationWork[] {
      return groupsOf(root).works.map(workOf).sort(byState);
    },

    /**
     * What a group of missions (`mission-groups/`) is made of, as the list shows
     * it: the conversations that are its own, whole, and the works of the group
     * that a conversation outside it started. `archivedFor` hides the
     * conversations that person archived, never one that waits for them.
     */
    gathered(ids: readonly string[], archivedFor?: string): { roots: string[]; works: (ConversationWork & { conversation_id: string })[] } {
      const wanted = new Set(ids);
      const heads = rootsOfMissions(ids);
      loadMembers(heads);
      const roots: string[] = [];
      const found: (ConversationWork & { conversation_id: string })[] = [];
      for (const root of heads) {
        const { own, works } = groupsOf(root);
        if (own.members.some((m) => wanted.has(m.id))) {
          const waits = () => waitsOf(own).length > 0 || works.some((work) => waitsOf(work).length > 0);
          if (headPasses(root, { archivedFor }) || waits()) roots.push(root);
        } else {
          for (const work of works) {
            if (work.members.some((m) => wanted.has(m.id))) found.push({ ...workOf(work), conversation_id: root });
          }
        }
      }
      return { roots: byPlace(roots), works: found.sort(byState) };
    },
  };
}
