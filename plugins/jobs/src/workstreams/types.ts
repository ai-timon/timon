/**
 * What the data, the tools and the screen of the workstreams share. Both halves
 * of the plugin import this file: no Node.js and no React here.
 *
 * A workstream stores what a person decided. What the work itself tells
 * (blocked, running, last movement, progress) is computed at each read: stored,
 * it would soon be wrong.
 *
 * Dates are milliseconds since the epoch.
 */

export const WORKSTREAM_STATES = ['queued', 'active', 'delivered', 'dropped'] as const;
export type WorkstreamState = typeof WORKSTREAM_STATES[number];

export const LINK_KINDS = ['task', 'mission', 'series', 'todo', 'pull_request'] as const;
export type LinkKind = typeof LINK_KINDS[number];

/** Live update topic, published to the owner after each write. Its payload is `{ id }`. */
export const WORKSTREAM_CHANGED = 'workstream.changed';

export type Workstream = {
  id: string;
  ownerUserId: string;
  /** Slug of the main project. The linked work may belong to others. */
  project: string | null;
  title: string;
  /** What has to be true for the workstream to be finished. */
  doneWhen: string;
  state: WorkstreamState;
  /** Lower comes first. */
  rank: number;
  nextAction: string | null;
  /** Something outside Timon, such as a customer's answer. */
  waitingOn: string | null;
  pilotAgent: string | null;
  /** The pilot's latest conversation. It changes during the work, the agent does not. */
  lastMissionId: string | null;
  /** An agent proposed the delivery. The state stays as it is until a person confirms or an agent closes it. */
  deliveryProposedAt: number | null;
  deliveryNote: string | null;
  createdAt: number;
  updatedAt: number;
  /** When it was delivered or dropped. */
  closedAt: number | null;
  /** Set when an agent closed it, `null` when a person confirmed the delivery. */
  closedBy: ClosedBy | null;
};

export type ClosedBy = {
  agent: string;
  /** The conversation it was closed from. */
  missionId: string;
  /** The person's words. `null`: closed because every milestone was validated. */
  request: string | null;
};

export type MilestoneWeight = 1 | 2 | 3;

export type Milestone = {
  id: string;
  workstreamId: string;
  title: string;
  weight: MilestoneWeight;
  position: number;
  validatedAt: number | null;
  /** Set together with `validatedAt`. */
  proof: string | null;
};

export type WorkLink = {
  id: string;
  workstreamId: string;
  milestoneId: string | null;
  kind: LinkKind;
  /**
   * A task or mission id, the id of a series (its first pilot mission), the
   * number of a TO DO idea, or the `https://` address of a pull request. The
   * root task is enough: its reviews and merges follow by lineage.
   */
  ref: string;
  /** Shown when the plugin cannot read a title, as for a pull request. */
  label: string | null;
  createdAt: number;
};

/** Something a person has to do. `source` is `task:<id>` or `mission:<id>`, as in `job_status`. */
export type WaitingItem = {
  source: string;
  title: string;
  kind: 'decision' | 'person' | 'step' | 'publish' | 'question' | 'series_plan';
  id?: string;
  /** Since when it waits. Lists of these come oldest first. */
  at: number;
};

export type Blocker = { source: string; title: string; reason: string | null; at: number };

/**
 * `unknown`: nothing tells. Gone, out of the account's view, a pull request, an
 * idea nobody works on, or a conversation left without a conclusion.
 */
export type WorkState = 'waiting' | 'blocked' | 'working' | 'done' | 'unknown';

/** A link with what its work tells right now. */
export type LinkedWork = {
  link: WorkLink;
  title: string;
  state: WorkState;
  running: { tasks: number; missions: number };
  waitingFor: WaitingItem[];
  blockers: Blocker[];
  lastMovementAt: number | null;
};

export type WorkstreamProgress = {
  /** Whole number from 0 to 100, by weight. */
  percent: number;
  /** Always shown beside the percentage: "5 of 8 milestones". */
  validated: number;
  total: number;
  /** Not validated yet, though all their linked work is done. An agent still has to validate them with a proof. */
  readyMilestoneIds: string[];
};

/**
 * A task in progress, or a mission of no task with a turn open. Its title names
 * it. Its brief stays out: it is written for an agent, not for the person who
 * reads the card, and often in another language.
 */
export type RunningWork = {
  /** `task:<id>` or `mission:<id>`. */
  source: string;
  title: string;
  agent: string;
  /** The mission at work: the one that runs the task, or itself. */
  missionId: string | null;
  /**
   * Whether it moves right now: a turn is open and no question holds it. A task
   * stays in progress while its mission rests between two turns.
   */
  live: boolean;
};

export type WorkstreamActivity = {
  /** First that applies: `waiting`, `blocked`, `working`, else `idle`. */
  state: 'waiting' | 'blocked' | 'working' | 'idle';
  running: { tasks: number; missions: number };
  /** What `running` counts, live work first. */
  runningWork: RunningWork[];
  waitingFor: WaitingItem[];
  blockers: Blocker[];
  lastMovementAt: number | null;
};

export type WorkstreamSummary = Workstream & { progress: WorkstreamProgress; activity: WorkstreamActivity };
export type WorkstreamDetail = WorkstreamSummary & { milestones: Milestone[]; work: LinkedWork[] };

/** Recent work that no workstream of the account links to, one entry per job of `job_status`. */
export type UnlinkedWork = { id: string; title: string; projects: string[]; state: string };

export type WorkstreamOverview = {
  /** By state in the order of `WORKSTREAM_STATES`, then by rank, or latest closed first. */
  workstreams: WorkstreamSummary[];
  /** Every active workstream of the account, whatever the filter of the call. */
  active: { count: number };
  unlinked: UnlinkedWork[];
};

export type WorkstreamSaved = { workstream: WorkstreamDetail };

export type WorkstreamErrorCode = 'invalid' | 'not_found' | 'forbidden' | 'conflict';

/** Another account's workstream answers `not_found`, like one that does not exist. */
export class WorkstreamError extends Error {
  constructor(readonly code: WorkstreamErrorCode, message: string) {
    super(message);
    this.name = 'WorkstreamError';
  }
}
