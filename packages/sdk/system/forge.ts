/**
 * System area `forge`: the work of a task on its way to its repository. The
 * integration branch of a series, its landing, the pull request that carries
 * it, and what a person publishes on the forge. Listed file by file.
 */
import type { z } from 'zod';
import type { IntegrationRow, LandingRepairRow, TaskRow } from './rows.js';
import type { DaemonDeps, DbViewer, ExecOpts, ExecResult } from './shared.js';

export type LandingTask = Pick<TaskRow, 'agent_name' | 'base_branch' | 'project'> & Partial<Pick<TaskRow, 'integration_mode'>>;

/**
 * - `local`: the chain lands in its base; integration is landing. - `integrated`: in its integration branch, not
 * in the target yet. - `landed`: the integration branch was merged into the target. - `closed`: its pull request
 * was closed without a merge; nothing landed.
 */
export type ChainLanding = 'local' | 'integrated' | 'landed' | 'closed';

/** See `DaemonDeps`. */
export type ExternalPrDeps = DaemonDeps;

export type ListOutcome = {
  ok: true;
  repo: string;
  pulls: PullRequestListItem[];
} | ExternalPrRefusal;

export type PullRequestListItem = PullRequestSummary & {
  /** Opened from another repository, or by another account than the project's. */
  external: boolean;
  review: ReviewView | null;
};

/** One open pull request of a repository, as a list shows it. */
export type PullRequestSummary = {
  number: number;
  title: string;
  /** Login of the author, null for a deleted account. */
  author: string | null;
  url: string;
  isDraft: boolean;
  /** ISO date of the last change GitHub saw. */
  updatedAt: string;
  /** Owner of the repository the branch comes from: another one is a fork. */
  headOwner: string | null;
  /** `owner/name` of the repository the branch comes from, null when the fork was deleted. */
  headRepository: string | null;
  /** Whether the maintainers may push to the contributor's branch. */
  maintainerCanModify: boolean;
  mergeStateStatus: MergeStateStatus;
  labels: ForgeLabel[];
  /**
   * The issues the forge will close when the pull request is merged: it reads them from the description, so they
   * are the author's claim.
   */
  closingIssues: IssueReference[];
};

export type MergeStateStatus = 'blocked' | 'draft' | 'unknown' | 'behind' | 'clean' | 'dirty' | 'has_hooks' | 'unstable';

/** A label as the forge shows it. */
export type ForgeLabel = {
  name: string;
  color: string | null;
};

/** An issue named by its repository and number. */
export type IssueReference = {
  repo: string | null;
  number: number;
  url: string | null;
};

/** What the routes show of a review: never the path of the diff file. */
export type ReviewView = {
  id: string;
  number: number;
  state: ReviewState;
  agent: string;
  verdict: ReviewVerdict | null;
  report: string | null;
  mission_id: string | null;
  /** The pull request's last change when the review was prepared: a later change makes the verdict outdated. */
  pr_updated_at: string | null;
  updated_at: number;
};

export type ReviewState = 'draft' | 'running' | 'done' | 'failed';

export type ReviewVerdict = 'mergeable' | 'changes_requested' | 'reject' | 'product_decision';

export type ExternalPrRefusal = {
  ok: false;
  status: number;
  code: ExternalPrRefusalCode;
  reason: string;
};

export type ExternalPrRefusalCode = 'project_not_found' | 'integration_invalid' | 'integration_not_pr' | 'pr_repository_unknown'
  | 'forge_read_failed' | 'forge_account_mismatch' | 'pr_review_running';

export type PrepareOutcome = {
  ok: true;
  review: ReviewView;
  brief: string;
} | ExternalPrRefusal;

export type ProjectRepository = {
  slug: string;
  cwd: string | null;
  repo: string;
  integration: ProjectIntegration;
};

export type ProjectIntegration = {
  mode: 'local' | 'pr';
  remote: string;
  target: string;
  forge: 'github';
  account: string | null;
  gh_config_dir: string | null;
  branch_prefix: string;
  remote_url: string | null;
  contributor_conflicts: 'ask' | 'resolve';
};

export type DiffOutcome = {
  ok: true;
  diff: string;
  truncated: boolean;
} | ExternalPrRefusal;

/** See `DaemonDeps`. */
export type AvatarDeps = DaemonDeps;

export type AvatarOutcome = {
  ok: true;
  avatar: ForgeAvatar;
  cached: boolean;
} | {
  ok: false;
  status: 400;
  code: 'avatar_url_refused';
  reason: string;
} | {
  ok: false;
  status: 502;
  code: 'avatar_unavailable';
  reason: string;
};

export type ForgeAvatar = {
  bytes: Buffer;
  mime: string;
};

/** What the person may do about a pull request's branch, as its list shows it. */
export type BranchGestures = {
  /** GitHub sees the branch behind its base: "Update the branch". */
  update_branch: boolean;
  /** The branch conflicts with its base: "Ask the contributor" (a comment). */
  ask_contributor: boolean;
  /** …and Timon may merge it itself: a fork whose author lets the maintainers push, on a project that allows it. */
  resolve_conflict: boolean;
  /**
   * Why no one here may write the branch, whatever its state: its author does not let the maintainers modify it,
   * or its fork was deleted.
   */
  locked: 'not_allowed' | 'fork_deleted' | null;
};

/** See `DaemonDeps`. */
export type ForgeProposalDeps = DaemonDeps;

export type ProposeOutcome = {
  ok: true;
  proposal: ForgeProposalRow;
  created: boolean;
} | ForgeProposalRefusal;

export type ForgeProposalRow = {
  id: string;
  project: string;
  repo: string;
  kind: ForgeProposalKind;
  target_type: ForgeProposalTarget;
  target_number: number;
  body: string;
  state: ForgeProposalState;
  trigger: ForgeProposalTrigger;
  idem_key: string;
  source_ref: string | null;
  /** JSON the daemon wrote for a write other than a comment, else null. */
  payload: string | null;
  created_by: string | null;
  edited_by: string | null;
  published_by: string | null;
  account: string | null;
  result_url: string | null;
  error_code: string | null;
  error: string | null;
  attempts: number;
  created_at: number;
  updated_at: number;
  published_at: number | null;
};

export type ForgeProposalKind = 'comment' | 'update_branch' | 'conflict_push' | 'close_issue' | 'delete_branch';

export type ForgeProposalTarget = 'issue' | 'pull';

export type ForgeProposalState = 'draft' | 'failed' | 'publishing' | 'published' | 'discarded';

export type ForgeProposalTrigger = 'person' | 'plugin' | 'landing' | 'todo_resolved';

export type ForgeProposalRefusal = {
  ok: false;
  status: number;
  code: ForgeProposalRefusalCode;
  reason: string;
  /** The row as it stands after the refusal, when there is one. */
  proposal?: ForgeProposalView;
};

export type ForgeProposalRefusalCode = 'project_not_found' | 'integration_invalid' | 'integration_not_pr' | 'pr_repository_unknown'
  | 'forge_proposal_not_found' | 'forge_proposal_invalid' | 'forge_proposal_closed' | 'forge_proposal_busy'
  | 'forge_proposal_repository_changed' | 'forge_account_unset' | 'forge_account_unknown' | 'forge_account_mismatch'
  | 'forge_publish_failed' | 'forge_proposal_not_editable' | 'forge_read_failed' | 'forge_pull_closed' | 'forge_pull_not_behind'
  | 'forge_pull_not_conflicting' | 'forge_pull_not_fork' | 'forge_head_unknown' | 'forge_head_moved' | 'forge_branch_not_modifiable'
  | 'forge_branch_conflict' | 'forge_branch_forbidden' | 'forge_push_rejected' | 'forge_conflict_changed' | 'conflict_resolution_disabled'
  | 'conflict_not_found' | 'conflict_closed' | 'conflict_invalid' | 'conflict_git_unavailable' | 'conflict_fetch_failed'
  | 'conflict_fetch_too_large' | 'conflict_none' | 'conflict_unsupported' | 'conflict_markers_left' | 'conflict_unresolved'
  | 'conflict_outside_files' | 'conflict_suggest_unavailable' | 'conflict_suggest_failed';

/** What the routes show of a proposal. */
export type ForgeProposalView = {
  id: string;
  project: string;
  repo: string;
  kind: ForgeProposalKind;
  target: {
    type: ForgeProposalTarget;
    number: number;
    url: string;
  };
  body: string;
  state: ForgeProposalState;
  trigger: ForgeProposalTrigger;
  /** The plugin that proposed it (`trigger: 'plugin'`), else null. */
  plugin: string | null;
  key: string;
  source_ref: string | null;
  /** What a branch update or a conflict push runs with (`payload`), else null. */
  details: Record<string, unknown> | null;
  /** Whether a person may change the text before publishing. */
  editable: boolean;
  /** The account that published it, once published. */
  account: string | null;
  url: string | null;
  error: {
    code: string;
    reason: string | null;
  } | null;
  created_at: number;
  updated_at: number;
  published_at: number | null;
};

export type ForgeConflictRow = {
  id: string;
  project: string;
  repo: string;
  pr_number: number;
  head_repo: string;
  head_ref: string;
  head_sha: string;
  base_ref: string;
  base_sha: string;
  merged_tree: string;
  files: string;
  state: ConflictState;
  scratch_dir: string | null;
  proposal_id: string | null;
  resolved_tree: string | null;
  commit_sha: string | null;
  commit_time: number | null;
  created_by: string | null;
  created_at: number;
  updated_at: number;
};

export type ConflictState = 'open' | 'proposed' | 'published' | 'discarded';

export type ConflictView = {
  id: string;
  project: string;
  repo: string;
  number: number;
  url: string;
  head: {
    repository: string;
    ref: string;
    sha: string;
  };
  base: {
    ref: string;
    sha: string;
  };
  state: ConflictState;
  proposal_id: string | null;
  commit_sha: string | null;
  files: ConflictFileView[];
  created_at: number;
  updated_at: number;
};

/** A file of a resolution as the dialog shows it. */
export type ConflictFileView = {
  path: string;
  mode: string;
  sensitive: boolean;
  base: string | null;
  contributor: string | null;
  target: string | null;
  merged: string | null;
  resolution: {
    choice: ConflictChoice;
    text: string | null;
  } | null;
};

export type ConflictChoice = 'contributor' | 'target' | 'text';

export type ForgeConflictsRefusal = ForgeProposalRefusal;

export type Resolved = {
  ok: true;
  row: ForgeConflictRow;
  created: boolean;
} | ForgeConflictsRefusal;

export type ProposedResolution = {
  ok: true;
  row: ForgeConflictRow;
  proposal: ForgeProposalRow;
  diff: {
    text: string;
    truncated: boolean;
  };
};

/** See `DaemonDeps`. */
export type ConflictDeps = DaemonDeps;

export type PullRequestLinks = JobLinks & {
  /** Our job whose pull request this is, when the caller sees it. */
  job_id: string | null;
};

export type JobLinks = {
  todos: LinkedTodo[];
  issues: LinkedIssue[];
  series_id: string | null;
  /** The mission that pilots the series now, when the caller may open it. */
  pilot_mission_id: string | null;
};

export type LinkedTodo = {
  id: number;
  text: string;
  /** `open`, `done` or `promoted`. */
  status: string;
  progress: string | null;
  project: string | null;
};

export type LinkedIssue = {
  repo: string;
  number: number;
  url: string | null;
  /** The idea tied to the issue, among those the caller sees. */
  todo_id: number | null;
  /** The pull request's description closes it: the author's claim, not ours. */
  closes: boolean;
};

/** One job's landing, without the repository's path. */
export type IntegrationView = {
  id: string;
  project: string | null;
  series_id: string | null;
  branch: string;
  remote: string;
  target: string;
  mode: string;
  state: IntegrationRow['state'];
  pr_number: number | null;
  pr_url: string | null;
  head_sha: string | null;
  merge_sha: string | null;
  landed: boolean;
  created_at: number;
  updated_at: number;
  checks: IntegrationChecksView | null;
  /** From the forge's mergeability; null while unknown or before a PR. */
  conflict: boolean | null;
  /** A check still runs: the island keeps asking while this is true. */
  checks_running: boolean;
  /** Title of the pull request, as the forge last answered it. */
  pr_title: string | null;
};

export type IntegrationChecksView = {
  read_at: number;
  draft: boolean;
  mergeable: StoredChecks['mergeable'];
  review: StoredChecks['review'];
  counts: ChecksCounts;
  items: StoredChecks['items'];
  /** `behind` asks for a branch update, `dirty` is a conflict. */
  merge_state: StoredChecks['merge_state'];
  labels: StoredChecks['labels'];
  /** The issues the forge will close at the merge, as the description says. */
  closing_issues: StoredChecks['closing_issues'];
  unresolved_threads: StoredChecks['unresolved_threads'];
  /** `statusCheckRollup` here: the account cannot read the checks, `items` is not "none". */
  unreadable: StoredChecks['unreadable'];
};

export type StoredChecks = {
  read_at: number;
  state: 'open' | 'closed' | 'merged';
  draft: boolean;
  mergeable: 'unknown' | 'mergeable' | 'conflicting';
  review: 'changes_requested' | 'approved' | 'review_required' | null;
  title: string;
  body: string;
  items: { name: string; status: 'pending' | 'skipped' | 'pass' | 'fail'; url: string | null; }[];
  merge_state: 'blocked' | 'draft' | 'unknown' | 'behind' | 'clean' | 'dirty' | 'has_hooks' | 'unstable';
  labels: { name: string; color: string | null; }[];
  closing_issues: { repo: string | null; number: number; url: string | null; }[];
  unresolved_threads: number | null;
  pr_number: number | null;
  head_sha: string | null;
  unreadable: string[];
};

export type ChecksCounts = {
  pass: number;
  fail: number;
  pending: number;
  skipped: number;
};

export type LinkedIntegrationView = IntegrationView & {
  links: JobLinks;
};

export type Change = {
  ok: true;
  proposal: ForgeProposalRow;
} | ForgeProposalRefusal;

export type ProposeInput = {
  project: string;
  kind: ForgeProposalKind;
  target: {
    type: ForgeProposalTarget;
    number: number;
  };
  body: string;
  trigger: ForgeProposalTrigger;
  key?: string;
  sourceRef?: string | null;
  /** What a write other than a comment runs with: written by the daemon only. */
  payload?: Readonly<Record<string, unknown>>;
  /** The person's user id, `pluginAuthor(id)` for a plugin, or null for the daemon. */
  createdBy: string | null;
};

export type PublishOutcome = {
  ok: true;
  proposal: ForgeProposalRow;
  already: boolean;
} | ForgeProposalRefusal;

export type GhRunner = (args: string[], opts: ExecOpts) => Promise<ExecResult>;

export type GhLoginOutcome = {
  ok: true;
  login: string;
} | {
  ok: false;
  code: 'gh_missing' | 'gh_failed' | 'timed_out' | 'unexpected_answer';
  reason: string;
};

export type IntegrationLandRefusal = Extract<LandOutcome, {
  ok: false;
  code: LandRefusalCode;
}>;

export type LandOutcome = {
  ok: true;
  outcome: 'merged';
  /** True when the job had landed already: nothing moved. */
  already: boolean;
  /** The commit of the target that carries the branch. */
  merge_sha: string | null;
  /** How the target moved: `none` when it already held the branch. */
  move: 'none' | 'fast_forward' | 'merge_commit' | 'already';
} | {
  ok: true;
  outcome: 'pull_request';
  already: boolean;
  pr_url: string | null;
  pr_number: number | null;
  /** The opening's own answer, when this call opened it. */
  opened: PrSuccess | null;
  /** The branch's new tip, when this call pushed it forward to the open pull request. */
  updated: {
    head_sha: string;
  } | null;
} | {
  ok: false;
  status: number;
  code: LandRefusalCode;
  reason: string;
  files?: string[];
} | {
  ok: false;
  status: number;
  code: PrOpenRefusalCode;
  reason: string;
  checks?: Extract<PrOpenOutcome, {
    ok: false;
  }>['checks'];
};

export type PrSuccess = Extract<PrOpenOutcome, {
  ok: true;
}>;

export type PrOpenOutcome = {
  ok: true;
  pr: PullRequestRef;
  /** True when the forge already had this pull request open. */
  existing: boolean;
  /**
   * True when the job's pull request was already open and this call pushed new commits to it; its title and
   * description are left as they are.
   */
  updated: boolean;
  branch: string;
  target: string;
  repository: string;
  head_sha: string;
  checks: PrCheck[];
  /** `Fixes owner/repo#n` / `Refs owner/repo#n` the daemon added to the description. */
  issues: string[];
} | {
  ok: false;
  status: number;
  code: PrOpenRefusalCode;
  reason: string;
  checks?: PrCheck[];
};

export type PullRequestRef = {
  number: number;
  url: string;
};

/** One pre-check: `ok` false refuses the pull request; `skipped` says a check that does not apply here, and why, without refusing. */
export type PrCheck = {
  name: PrCheckName;
  ok: boolean;
  skipped?: boolean;
  detail: string;
};

export type PrCheckName = 'target' | 'account' | 'remote_url' | 'branch_name' | 'commits' | 'commit_identity' | 'commit_messages'
  | 'pr_text' | 'private_paths' | 'public_tree' | 'remote_branch';

export type PrOpenRefusalCode = 'pr_target_not_found' | 'pr_refused' | 'pr_open_busy' | 'pr_precheck_failed' | 'pr_push_failed' | 'pr_create_failed';

export type LandRefusalCode = 'landing_refused' | 'landing_busy' | 'landing_job_running' | 'landing_conflict' | 'landing_target_dirty'
  | 'landing_move_failed';

export type PrRefusal = Extract<LandOutcome, {
  ok: false;
  code: PrOpenRefusalCode;
}>;

export type LandRequest = {
  title?: string;
  body?: string;
};

/** See `DaemonDeps`. */
export type LandDeps = DaemonDeps;

export type JobRef = Pick<IntegrationRow, 'branch' | 'project' | 'series_id'>;

/**
 * What the Jobs widget needs to offer the landing gesture on a job's row: whether the planner kept the job on
 * its branch, what still runs in it, and the last task merged into the branch.
 */
export type KeptState = {
  /** The planner's choice for the end of the job; null when it chose nothing. */
  finish: 'merge' | 'keep' | null;
  /**
   * The job waits on its branch for a person to land it: never landed yet, or its pull request was closed without
   * a merge (the gesture opens a new one).
   */
  kept: boolean;
  /** Tasks of a kept job still waiting or running: landing is refused meanwhile. */
  under_way: number;
  /** The latest task of a kept job merged into its branch. */
  last_merge: {
    sha: string;
    at: number;
  } | null;
  /**
   * Commits the job's branch holds beyond its open pull request, which the landing gesture pushes to it; 0 when it
   * holds none, null when unknown.
   */
  ahead: number | null;
};

export type Notify = (integrationId: string, outcome: 'merged' | 'closed', lines: readonly string[]) => boolean;

export type IntegrationFilter = {
  project?: string;
  series?: string;
  todo?: number;
};

export type PreviewRequest = {
  title?: string;
  body?: string;
  prechecks: boolean;
};

/** See `DaemonDeps`. */
export type PreviewDeps = DaemonDeps;

export type IntegrationPreview = {
  integration: IntegrationView;
  head_sha: string | null;
  target_sha: string | null;
  /** Why the branch could not be compared, when it could not. */
  problem: string | null;
  commit_count: number;
  commits: PreviewCommit[];
  commits_truncated: boolean;
  files: PreviewFile[];
  files_truncated: boolean;
  patch_truncated: boolean;
  totals: {
    files: number;
    additions: number;
    deletions: number;
  };
  conflict: {
    state: 'clean' | 'conflicting' | 'unknown';
    files: string[];
  };
  /** The text the pull request carries, or would: the caller's draft, else what the forge last answered. */
  pull_request: {
    title: string;
    body: string;
  } | null;
  prechecks: PreviewPrechecks;
};

export type PreviewCommit = {
  sha: string;
  short: string;
  author: string;
  subject: string;
};

export type PreviewFile = {
  path: string;
  /** null for a binary file. */
  additions: number | null;
  deletions: number | null;
  binary: boolean;
  /** null when the budget was spent before this file, or the diff unreadable. */
  patch: string | null;
  patch_truncated: boolean;
};

export type PreviewPrechecks = {
  ran: true;
  ready: boolean;
  checks: PrCheck[];
} | {
  ran: false;
  reason: string;
};

export type ChecksRefreshOutcome = {
  ok: true;
  integration: IntegrationView;
  fresh: boolean;
} | {
  ok: false;
  code: 'checks_not_applicable' | 'checks_unavailable';
  reason: string;
};

export type RepairKind = 'checks' | 'comments' | 'conflict';

/** See `DaemonDeps`. */
export type RepairDeps = DaemonDeps;

export type RepairOutcome = {
  ok: true;
  repair: RepairView;
  task_id: string;
} | {
  ok: false;
  status: number;
  code: RepairRefusalCode;
  reason: string;
};

export type RepairView = {
  id: string;
  kind: RepairKind;
  state: LandingRepairRow['state'];
  task_id: string;
  head_after: string | null;
  error: string | null;
  created_at: number;
  updated_at: number;
};

export type RepairRefusalCode = 'landing_repair_refused' | 'landing_repair_cap' | 'landing_repair_busy' | 'landing_repair_unavailable';

export type RepairsSummary = {
  used: number;
  max: number;
  /** The repair still under way, if any: no other one starts meanwhile. */
  running: RepairView | null;
  last: RepairView | null;
  /** What the forge last said needs a repair, from the stored checks. */
  needs: RepairKind[];
};

export type PlanBranchCheckOptions = {
  /** `existing`: a branch the repository has, taken as named. */
  kind?: PlanBranchKind;
  /**
   * A new branch also skips the names the repository already has (the answer named the kind); the earlier bare
   * name only skipped recorded jobs.
   */
  strict?: boolean;
  /** The project merges locally: the job merges into `target`, no pull request. */
  local?: boolean;
};

export type PlanBranchKind = 'new' | 'existing';

export type PlanBranchCheck = {
  ok: true;
  branch: string;
} | {
  ok: false;
  branch: string;
  refusal: string;
};

export type PrOpenRequest = {
  /** What `id` names: a task of the job, its series, or its integration row. */
  target: 'task' | 'series' | 'integration';
  id: string;
  title: string;
  body: string;
  /** The landing gesture of a person: a job whose pull request was closed without a merge gets a new one. */
  reopen?: boolean;
};

/** See `DaemonDeps`. */
export type PrOpenDeps = DaemonDeps;

export type PrReconcileRequest = {
  /** What `id` names: a task of the job, its series, or its integration row. */
  target: 'task' | 'series' | 'integration';
  id: string;
};

export type PrReconcileOutcome = {
  ok: true;
  state: 'open' | 'merged';
  /** True when the row had already recorded this state. */
  existing: boolean;
  pr: PullRequestRef;
  branch: string;
  target: string;
  repository: string;
  head_sha: string | null;
  merge_sha: string | null;
} | {
  ok: false;
  status: number;
  code: PrOpenRefusalCode;
  reason: string;
};

export declare class ProjectIntegrationError extends Error {
  readonly code: 'not_found' | 'invalid';
  constructor(code: 'not_found' | 'invalid', message: string);
}

export type GhConfigDirOptions = {
  /** Stands in for the user's home in tests. */
  home?: string;
  /** Folders missions write on top of the fence's list: the projects' own. */
  projectFolders?: readonly string[];
};

export type ProjectIntegrationRead = {
  integration: ProjectIntegration;
  /** False when the project never set one: `integration` is the default. */
  configured: boolean;
  /** Set when the stored value no longer validates. */
  invalid?: string;
};

/** See `DaemonDeps`. */
export type PageDeps = DaemonDeps;

export type CheckLogOutcome = {
  ok: true;
  log: FailedCheckLog;
} | ExternalPrRefusal | {
  ok: false;
  status: 422;
  code: 'check_log_unavailable';
  reason: string;
};

/** The end of the log of a failed check, as the forge's CI printed it. */
export type FailedCheckLog = {
  /** The last lines, at most `CHECK_LOG_TAIL_LINES` and `CHECK_LOG_TAIL_CHARS`. */
  tail: string;
  /** Lines were dropped before the tail. */
  truncated: boolean;
};

export type PageOutcome = {
  ok: true;
  view: PullRequestPageView;
  cached: boolean;
} | ExternalPrRefusal;

export type PullRequestPageView = PullRequestPage & {
  threads: ReviewThreadsPage['threads'];
  threadsMore: number;
  /** Why the review threads could not be read; the rest of the page still shows. */
  threadsError: string | null;
  /**
   * Login → address of their GitHub picture, served to the app by `/api/forge/avatar`; empty when the events could
   * not be read, and the window shows initials.
   */
  avatars: Record<string, string>;
};

export type PullRequestPage = {
  number: number;
  title: string;
  url: string;
  state: PullRequestState;
  isDraft: boolean;
  author: string | null;
  createdAt: string;
  updatedAt: string;
  mergedAt: string | null;
  closedAt: string | null;
  baseRef: string;
  headRef: string;
  headSha: string | null;
  headOwner: string | null;
  /** `owner/name` of the branch's repository, null for a deleted fork. */
  headRepository: string | null;
  isCrossRepository: boolean;
  maintainerCanModify: boolean;
  mergeable: 'mergeable' | 'conflicting' | 'unknown';
  mergeStateStatus: MergeStateStatus;
  reviewDecision: 'approved' | 'changes_requested' | 'review_required' | null;
  additions: number;
  deletions: number;
  changedFiles: number;
  body: string;
  bodyTruncated: boolean;
  /** The reactions to the description. */
  reactions: ViewReaction[];
  labels: ForgeLabel[];
  milestone: ViewMilestone | null;
  assignees: string[];
  assigneesMore: number;
  /** Logins, and `org/team` for a team. */
  reviewRequests: string[];
  reviewRequestsMore: number;
  closingIssues: IssueReference[];
  timeline: ViewTimelineItem[];
  /** The earliest entries left out: the latest ones are kept. */
  timelineMore: number;
  commits: ViewCommit[];
  commitsMore: number;
  files: ViewFile[];
  filesMore: number;
  checks: ViewCheck[];
  checksMore: number;
  /** The fields the account or `gh` could not read, left empty above. */
  unreadable?: OptionalPullField[];
};

export type PullRequestState = 'open' | 'closed' | 'merged';

/** How many people reacted with one emoji; a reaction nobody gave is left out. */
export type ViewReaction = {
  content: ViewReactionContent;
  count: number;
};

export type ViewReactionContent = 'heart' | 'rocket' | 'thumbs_up' | 'thumbs_down' | 'laugh' | 'hooray' | 'confused' | 'eyes';

export type ViewMilestone = {
  title: string;
  url: string | null;
};

export type ViewTimelineItem = ViewComment | ViewReview | ViewEvent;

export type ViewComment = {
  kind: 'comment';
  author: string | null;
  body: string;
  bodyTruncated: boolean;
  createdAt: string;
  url: string | null;
  /** Hidden by a maintainer on the forge (spam, off topic): its text is not kept. */
  hidden: boolean;
  reactions: ViewReaction[];
};

export type ViewReview = {
  kind: 'review';
  author: string | null;
  state: ViewReviewState;
  body: string;
  bodyTruncated: boolean;
  createdAt: string;
  reactions: ViewReaction[];
};

export type ViewReviewState = 'pending' | 'dismissed' | 'changes_requested' | 'approved' | 'commented';

export type ViewEvent = ViewLabelEvent | ViewForcePushEvent;

/** A label added to or removed from the pull request. */
export type ViewLabelEvent = {
  kind: 'labeled' | 'unlabeled';
  actor: string | null;
  createdAt: string;
  label: ForgeLabel;
};

/** Its branch rewritten: the head before and after, and GitHub's comparison of the two. */
export type ViewForcePushEvent = {
  kind: 'force_pushed';
  actor: string | null;
  createdAt: string;
  before: string | null;
  after: string | null;
  url: string | null;
};

export type ViewCommit = {
  sha: string;
  headline: string;
  author: string | null;
  date: string;
  url: string | null;
};

export type ViewFile = {
  path: string;
  additions: number;
  deletions: number;
};

export type ViewCheck = PullRequestCheck & {
  workflow: string | null;
  startedAt: string | null;
  completedAt: string | null;
};

export type PullRequestCheck = {
  name: string;
  status: PullRequestCheckStatus;
  url: string | null;
};

/** One check of a pull request, as the forge reports it. */
export type PullRequestCheckStatus = 'pass' | 'fail' | 'pending' | 'skipped';

export type OptionalPullField = 'statusCheckRollup' | 'closingIssuesReferences';

export type ReviewThreadsPage = {
  threads: ViewThread[];
  threadsMore: number;
};

export type ViewThread = {
  path: string | null;
  line: number | null;
  resolved: boolean;
  outdated: boolean;
  comments: ViewThreadComment[];
  commentsMore: number;
};

export type ViewThreadComment = {
  author: string | null;
  body: string;
  bodyTruncated: boolean;
  createdAt: string;
  url: string | null;
  reactions: ViewReaction[];
};

/** See `DaemonDeps`. */
export type SeriesBranchDeps = DaemonDeps;

export type SeriesBranchOutcome = {
  ok: true;
  branch: string;
  /** `origin/main`: what the branch was cut from and the pull request targets. */
  base_ref: string;
  /** The branch's tip when the call answered. */
  sha: string;
  /** False when the branch was already there (a job being resumed). */
  created: boolean;
  project: string;
  /** The pilot's worktree, detached on the branch's tip. */
  worktree: string;
} | {
  ok: false;
  status: number;
  code: SeriesBranchRefusalCode;
  reason: string;
  detail?: IntegrationRefusalCode;
};

export type SeriesBranchRefusalCode = 'series_not_found' | 'series_branch_not_pr' | 'series_branch_refused' | 'series_branch_unavailable'
  | 'series_worktree_failed';

/** Why an integration branch could not be made ready. */
export type IntegrationRefusalCode = 'invalid_branch' | 'invalid_base_ref' | 'no_remote' | 'remote_unreachable' | 'target_missing'
  | 'branch_missing' | 'create_failed';

/** What `timon.forge` holds. */
export interface SystemForge {
  /** Where the chain of `task` stands. */
  chainLanding: (task: LandingTask, repo?: string | null) => ChainLanding;
  /** The integration row the task's chain merges into. */
  integrationOfTask: (task: LandingTask, repo?: string | null) => IntegrationRow | undefined;
  listPullRequests: (slug: string, deps?: ExternalPrDeps) => Promise<ListOutcome>;
  /** Reads the pull request and its diff, and writes the brief its relecture would start with. */
  prepareReview: (slug: string, number: number, deps?: ExternalPrDeps) => Promise<PrepareOutcome>;
  /** The GitHub repository a project's pull requests live in, from its integration setting. */
  projectRepository: (slug: string) => {
    ok: true;
    value: ProjectRepository;
  } | ExternalPrRefusal;
  readPullRequestDiff: (slug: string, number: number, deps?: ExternalPrDeps) => Promise<DiffOutcome>;
  /** Listens for the end of the reviewers' turns. */
  watchReviewMissions: () => () => void;
  AVATAR_CACHE_MS: number;
  readForgeAvatar: (raw: string, deps?: AvatarDeps) => Promise<AvatarOutcome>;
  /** Read from the list's summary: no call to the forge. */
  branchGestures: (repo: string, pull: Pick<PullRequestSummary, 'headRepository' | 'maintainerCanModify' | 'mergeStateStatus'>,
    setting: Pick<ProjectIntegration, 'contributor_conflicts'>) => BranchGestures;
  /** Prepares the update of a pull request's branch for a person to publish. */
  proposeBranchUpdate: (project: string, number: number, by: string, deps?: ForgeProposalDeps) => Promise<ProposeOutcome>;
  MAX_CONFLICT_FILE_BYTES: number;
  /** The resolution as the dialog shows it, the texts read from its scratch repository. */
  conflictView: (row: ForgeConflictRow, deps?: ForgeProposalDeps) => Promise<ConflictView>;
  /** Drops a resolution, its objects and its waiting publication. */
  discardConflict: (project: string, id: string, by: string, deps?: ForgeProposalDeps) => {
    ok: true;
    row: ForgeConflictRow;
  } | ForgeConflictsRefusal;
  getForgeConflict: (project: string, id: string) => ForgeConflictRow | undefined;
  /** Merges a contributor's pull request with its target, objects only, and keeps what conflicts for a person to resolve. */
  prepareConflict: (project: string, number: number, by: string, deps?: ForgeProposalDeps) => Promise<Resolved>;
  /** Prepares the templated comment that asks the contributor to resolve their conflict. */
  proposeAskContributor: (project: string, number: number, by: string, deps?: ForgeProposalDeps) => Promise<ProposeOutcome>;
  /**
   * Commits the resolution and prepares its publication: the person sees the diff of the resolution alone
   * (resolved tree against the merged one) and the comment, then publishes or discards it.
   */
  proposeConflictResolution: (project: string, id: string, by: string, deps?: ForgeProposalDeps) => Promise<ProposedResolution | ForgeConflictsRefusal>;
  /** The diff of a proposed resolution, read again for the dialog. */
  resolutionDiff: (row: ForgeConflictRow, deps?: ForgeProposalDeps) => Promise<{
    text: string;
    truncated: boolean;
  } | null>;
  /** Sets the resolution of one file: the contributor's version, the target's, or a text. */
  resolveConflictFile: (project: string, id: string, input: {
    path: string;
    choice: ConflictChoice;
    text?: string;
  }, deps?: ForgeProposalDeps) => Promise<{
    ok: true;
    row: ForgeConflictRow;
  } | ForgeConflictsRefusal>;
  /** Asks an agent with no tool for a resolution of one file. */
  suggestConflictResolution: (project: string, id: string, path: string, deps?: ConflictDeps) => Promise<{
    ok: true;
    text: string;
  } | ForgeConflictsRefusal>;
  /**
   * Drops what was never published: resolutions older than `CONFLICT_MAX_AGE_MS`, and the folders of the scratch
   * root no live resolution holds (a stop in the middle of a preparation leaves one).
   */
  sweepConflictScratch: (deps?: ForgeProposalDeps) => number;
  /**
   * The links of a project's open pull requests: the job behind one of ours, and for any of them the ideas that
   * imported an issue it closes.
   */
  pullRequestLinks: (project: string, repo: string, pulls: ReadonlyArray<{
    number: number;
    closingIssues: readonly IssueReference[];
  }>, viewer: DbViewer | null) => Map<number, PullRequestLinks>;
  /** The views with their links. */
  withJobLinks: (views: readonly IntegrationView[], viewer: DbViewer | null) => LinkedIntegrationView[];
  FORGE_PROPOSAL_BODY_LIMIT: number;
  FORGE_PROPOSAL_STATES: readonly ['draft', 'publishing', 'published', 'failed', 'discarded'];
  FORGE_PROPOSAL_TARGETS: readonly ['issue', 'pull'];
  /** "Do not publish": the proposal stays, closed, and its card goes away. */
  discardForgeProposal: (project: string, id: string, by: string, deps?: ForgeProposalDeps) => Change;
  /** Replaces the text of a proposal still waiting (or whose publication failed). */
  editForgeProposal: (project: string, id: string, body: string, by: string, deps?: ForgeProposalDeps) => Change;
  getForgeProposal: (project: string, id: string) => ForgeProposalRow | undefined;
  listForgeProposals: (project: string, state?: ForgeProposalState) => ForgeProposalRow[];
  /** Prepares a write on the forge and tells the people who validate it. */
  proposeForgeWrite: (input: ProposeInput, deps?: ForgeProposalDeps) => ProposeOutcome;
  /** Publishes a proposal a signed-in person validated: claims it, checks the account `gh` answers for, then writes once. */
  publishForgeProposal: (project: string, id: string, by: string, body: string | undefined, deps?: ForgeProposalDeps) => Promise<PublishOutcome>;
  /**
   * A daemon stopped while `gh` ran leaves rows 'publishing': they become 'failed' ("interrupted"), and their next
   * publication looks for the comment on the forge before writing it again.
   */
  recoverInterruptedPublications: (now?: number) => number;
  viewOf: (row: ForgeProposalRow) => ForgeProposalView;
  /**
   * Where an integration row lands, as a person reads it: `origin/main`, or `main` for a job of a project that
   * merges locally (no remote).
   */
  integrationTargetLabel: (row: {
    remote: string;
    target: string;
  }) => string;
  /** True when the chain's base is an integration branch the daemon creates. */
  usesIntegrationBranch: (mode: string | null | undefined) => boolean;
  /** The login `gh` answers for with `configDir` (`gh api user`): one network call to the forge, which the caller asks for explicitly. */
  ghLogin: (configDir: string | null, run?: GhRunner) => Promise<GhLoginOutcome>;
  /** True for a refusal of the pull request's own action (`pr_*` codes). */
  isPrRefusal: (out: IntegrationLandRefusal | PrRefusal) => out is PrRefusal;
  /** Lands `row`: see the head of this file. */
  landIntegrationBranch: (row: IntegrationRow, request?: LandRequest, deps?: LandDeps) => Promise<LandOutcome>;
  /** Adds `KeptState` to each job; the tasks are read only for a kept one. */
  withKeptState: <T extends JobRef & Pick<IntegrationRow, 'id' | 'state' | 'remote'>>(views: readonly T[]) => Array<T & KeptState>;
  /** The integration `id` was merged into its target. */
  concludeMerged: (id: string, mergeSha: string | null, notify?: Notify) => Promise<void>;
  /** Arms the poller; returns its stop. */
  startIntegrationPoller: (intervalMs?: number, deps?: DaemonDeps) => () => void;
  integrationView: (row: IntegrationRow) => IntegrationView;
  /**
   * Whether a caller may read a job's landing: the same rule as its series (the pilot mission, or one of its
   * tasks), else one of the tasks based on the branch.
   */
  integrationVisibleTo: (viewer: DbViewer | null, row: IntegrationRow) => boolean;
  listIntegrationViews: (filter: IntegrationFilter, viewer: DbViewer | null) => IntegrationView[];
  /** Commits, diff, conflict and dry pre-checks of a job's integration branch. */
  previewIntegration: (row: IntegrationRow, request: PreviewRequest, deps?: PreviewDeps) => Promise<IntegrationPreview>;
  /**
   * Reads the checks of the job's open pull request from the forge, at most once per `CHECKS_MIN_INTERVAL_MS`;
   * concurrent askers share one call.
   */
  refreshIntegrationChecks: (row: IntegrationRow, deps?: PreviewDeps) => Promise<ChecksRefreshOutcome>;
  /** Listens for resolved ideas. */
  watchIssueOutcomes: (deps?: ForgeProposalDeps) => () => void;
  /** Runs `fn` alone for `branch`: every other holder of the same name waits. */
  withLandingBranchLock: <T>(branch: string, fn: () => Promise<T> | T) => Promise<T>;
  REPAIR_KINDS: readonly ['checks', 'comments', 'conflict'];
  /** Asks for a repair of `kind` on the job's open pull request, on behalf of the signed-in person `userId`. */
  requestRepair: (row: IntegrationRow, kind: RepairKind, userId: string | null, deps?: RepairDeps) => Promise<RepairOutcome>;
  /** Each job with its repairs: the counter and the gestures the board offers. */
  withRepairs: <V extends IntegrationView>(views: V[]) => Array<V & {
    repairs: RepairsSummary;
  }>;
  /** Lands a job as soon as its `--landing local` task is DONE; returns its stop. */
  watchLocalLandings: () => () => void;
  MAX_PLAN_BRANCH_CHARS: number;
  /** Whether `proposed` can name the branch of a new job, and the name it will really get (`-2` when an earlier job holds a new one). */
  checkPlanBranch: (proposed: string, setting: {
    target: string;
    remote: string;
    branch_prefix: string;
  }, repo: string | null, opts?: PlanBranchCheckOptions) => PlanBranchCheck;
  /** The project's setting, whatever its mode, with its repository. */
  landingSetting: (slug: string, cwd?: string | null) => {
    setting: ProjectIntegration;
    repo: string | null;
  } | null;
  /** Checks, pushes the job's integration branch and opens its pull request, or pushes the branch forward to the one already open. */
  openPullRequest: (request: PrOpenRequest, deps?: PrOpenDeps) => Promise<PrOpenOutcome>;
  /** Reconciles a `pr`-mode integration row against the configured forge when its pull request was opened or merged outside `pr_open`. */
  reconcilePullRequest: (request: PrReconcileRequest, deps?: PrOpenDeps) => Promise<PrReconcileOutcome>;
  ProjectIntegrationError: typeof ProjectIntegrationError;
  ProjectIntegrationPatchSchema: z.ZodObject<{
    mode: z.ZodOptional<z.ZodType<'local' | 'pr'>>;
    remote: z.ZodOptional<z.ZodType<string>>;
    target: z.ZodOptional<z.ZodType<string>>;
    forge: z.ZodOptional<z.ZodType<'github'>>;
    account: z.ZodOptional<z.ZodType<string | null>>;
    gh_config_dir: z.ZodOptional<z.ZodType<string | null>>;
    branch_prefix: z.ZodOptional<z.ZodType<string>>;
    remote_url: z.ZodOptional<z.ZodType<string | null>>;
    contributor_conflicts: z.ZodOptional<z.ZodType<'ask' | 'resolve'>>;
  }, z.core.$strict>;
  /** The push-target fields `next` changes from `current`. */
  changedPushTargetFields: (current: ProjectIntegration, next: ProjectIntegration) => string[];
  /** Checks what zod cannot: the folder against the machine, and an account in `pr` mode. */
  checkProjectIntegration: (value: ProjectIntegration, opts?: GhConfigDirOptions) => ProjectIntegration;
  /** Back to the local merge. */
  clearProjectIntegration: (slug: string) => void;
  readProjectIntegration: (slug: string) => ProjectIntegrationRead;
  /**
   * Applies `body` (a patch, validated here) over the current setting, or over the default when there is none or
   * it no longer validates, checks the result as a whole and stores it.
   */
  updateProjectIntegration: (slug: string, body: unknown, opts?: GhConfigDirOptions & {
    /** Sees the setting as it is and as it would be stored; throws to refuse the write. */
    guard?: (current: ProjectIntegration, next: ProjectIntegration) => void;
  }) => ProjectIntegration;
  /** The end of a failed check's log, when it is a job of the repository's own CI (`failedCheckLog` refuses any other address). */
  readCheckLog: (slug: string, checkUrl: string, deps?: PageDeps) => Promise<CheckLogOutcome>;
  readPullRequestPage: (slug: string, number: number, deps?: PageDeps, opts?: {
    fresh?: boolean;
    updatedAt?: string | null;
  }) => Promise<PageOutcome>;
  /** Drops a project's pages when one of its jobs moves: its pull request was opened, merged, closed or got new checks. */
  watchPullRequestPages: () => () => void;
  /**
   * Cuts (or finds) the integration branch `proposed` of the sequential job piloted by `seriesId`, records it for
   * the series, and gives the pilot its worktree.
   */
  prepareSeriesBranch: (seriesId: string, proposed: string, deps?: SeriesBranchDeps) => Promise<SeriesBranchOutcome>;
}
