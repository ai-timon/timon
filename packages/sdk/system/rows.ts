import type { LayoutProposalStatus } from '../src/contract/layout.js';
import type { MessageKind, MessageStatus } from '../src/contract/messages.js';
import type { MissionTitleSource } from '../src/contract/missions.js';
import type { NotificationType } from '../src/contract/notifications.js';
import type { TaskType } from '../src/contract/tasks.js';
import type { TodoProgress, TodoUrgency } from '../src/contract/todos.js';
import type { UiDocumentBridge, UiDocumentOriginKind, UiDocumentStatus } from '../src/contract/ui-documents.js';
import type { SpanKind, SpanStatus } from '../src/provider/span-types.js';
import type { MissionOrigin } from './chrome.js';

export type RoutineRow = {
  id: string;
  name: string;
  agent_name: string;
  prompt: string;
  task_type: TaskType;
  cron_expr: string;
  enabled: number;
  project: string | null;
  /**
   * The account that created it: the tasks it opens belong to that account, and so do the missions of those tasks
   * (a remote backend picks its per-user connection from it).
   */
  owner_user_id: string | null;
  /**
   * JSON arrays copied onto every task the routine opens (`tasks.extra_*`), NULL = none: the task route's extras,
   * set once for every run.
   */
  extra_skills: string | null;
  extra_mcp_servers: string | null;
  extra_allowed_tools: string | null;
  /** 1 = every task it opens is `strict_agent`: it runs on `agent_name` or not at all, never rerouted to a role's holder. */
  strict_agent: number;
  last_run_at: number | null;
  next_run_at: number | null;
  created_at: number;
  updated_at: number;
};

export type WorkflowRunRow = {
  id: string;
  workflow_id: string;
  version: number;
  status: string;
  trigger: string;
  input: string | null;
  context: string;
  error: string | null;
  started_at: number;
  ended_at: number | null;
  owner_user_id: string | null;
  tokens_in: number | null;
  tokens_out: number | null;
  cost_usd: number | null;
};

export type MissionRow = {
  /** Frozen browser assignment. */
  browser_profile_id: string | null;
  browser_profile_resolved: number;
  id: string;
  agent_name: string;
  mission: string;
  status: string;
  started_at: number;
  ended_at: number | null;
  exit_code: number | null;
  source_channel: string | null;
  source_meta: string | null;
  total_cost_usd: number | null;
  tokens_in: number | null;
  tokens_out: number | null;
  session_id: string | null;
  summary: string | null;
  summary_at: number | null;
  summary_event_id: number | null;
  forked_from: string | null;
  backend_override: string | null;
  model_override: string | null;
  extra_skills: string | null;
  extra_mcp_servers: string | null;
  extra_allowed_tools: string | null;
  cwd_override: string | null;
  permission_mode_override: string | null;
  /** `minimal` or `none`: the preamble of every turn; null is the full one. */
  preamble: string | null;
  parent_mission_id: string | null;
  parent_agent: string | null;
  task_id: string | null;
  routine_id: string | null;
  documented_at: number | null;
  mcp_servers_override: string | null;
  /** Observed system death cause, NULL otherwise. */
  interrupted_reason: string | null;
  reasoning_effort: string | null;
  /** Display name, NULL when the mission has none. */
  title: string | null;
  /** Where `title` came from: manual > preset > native > generated. */
  title_source: MissionTitleSource | null;
  /** 1 while the one-shot title generation is claimed: for good, unless a failed call gives it back. */
  title_generation: number;
  /** Work return already delivered to the pilot for the current turn. */
  return_notified: number;
  /** Return owed for the delegated job, across turns: 1 owed, 0 none, -1 reported as broken, 2 as stuck. */
  return_owed: number;
  /** What the agent declared about its delegated job, NULL once its pilot was told. */
  outcome: MissionOutcome | null;
  outcome_summary: string | null;
  /** How the job stands by its last report, kept after the pilot was told. */
  last_outcome: MissionOutcome | 'no_conclusion' | null;
  last_outcome_summary: string | null;
  /** Last event stored when the current turn opened. */
  turn_opened_event: number | null;
  /** Whom the turn of the parent that asked for this job served, NULL = unknown. */
  asked_by: AskedBy | null;
  /** Owning account. */
  owner_user_id: string | null;
  /** Causal root. */
  trace_id: string | null;
  /** Workflow node that spawned the mission. */
  workflow_run_id: string | null;
  workflow_node_id: string | null;
  /** 1 once a person wrote in the mission or it carries on their conversation. */
  user_engaged: number;
  /** 1 while the mission sits idle after ignoring every closure question, 2 once the idle reap took it. */
  closure_ignored: number;
  /** Retention in days that deleted the history; NULL while nothing was deleted. */
  history_purged_days: number | null;
};

export type MissionOutcome = 'done' | 'blocked' | 'needs_decision';

/** Whom a mission served when it started some work: a person who wrote to it, or its pilot. */
export type AskedBy = 'person' | 'pilot';

export type UserRow = {
  id: string;
  email: string;
  name: string;
  status: UserStatus;
  is_superadmin: boolean;
  created_at: number;
  last_login_at: number | null;
  /** Service URL of the picture the user uploaded. */
  avatar_url: string | null;
};

export type UserStatus = 'active' | 'invited' | 'disabled';

export type MissionListRow = MissionRow & {
  /** Who started it. */
  origin: MissionOrigin;
  task_title: string | null;
  task_type: TaskType | null;
  last_event_at: number | null;
  /** Event aggregates (`mission_stats`, or the events table while not backfilled). */
  event_count: number;
  last_result_id: number | null;
  last_user_id: number | null;
  /** 1 when `last_result_model` is authoritative; 0 = ask `getLastResultModel`. */
  stats_ready: number;
  last_result_model: string | null;
  span_tools: number;
  span_errors: number;
  duration_ms: number;
  owner_name: string | null;
  owner_avatar_url: string | null;
};

export type EventRow = {
  id: number;
  mission_id: string;
  type: string;
  timestamp: number;
  payload: string;
};

export type WorkspaceRow = {
  slug: string;
  name: string;
  color: string | null;
  lead_agent: string | null;
  created_at: number;
  updated_at: number;
};

export type UserPrefs = {
  theme: string;
  layout: string;
  scheme: ColorScheme;
};

export type ColorScheme = 'light' | 'dark';

export type AuditLogRow = {
  id: string;
  user_id: string | null;
  /** 'daemon' | 'api-token' | 'api-token:plugin:<id>' | null (a user session). */
  actor: string | null;
  action: string;
  target: string | null;
  at: number;
  ip: string | null;
  /** The gesture the line belongs to, shared by its other lines. */
  operation_id: string | null;
  /** `{ before?, after? }` as JSON, never a secret. */
  detail: string | null;
};

export type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  agent_name: string;
  status: TaskStatus;
  priority: number;
  deps: string;
  mission_id: string | null;
  created_at: number;
  updated_at: number;
  scheduled_at: number | null;
  blocked_reason: string | null;
  /** JSON `{ code, params }` of a reason the daemon wrote; null otherwise. */
  blocked_reason_code: string | null;
  done_comment: string | null;
  extra_skills: string | null;
  extra_mcp_servers: string | null;
  extra_allowed_tools: string | null;
  type: TaskType;
  worktree_path: string | null;
  branch_name: string | null;
  base_branch: string | null;
  merged_commit_sha: string | null;
  backend_override: string | null;
  model_override: string | null;
  fallback_backend_override: string | null;
  fallback_model_override: string | null;
  permission_mode_override: string | null;
  /** `minimal` or `none`: the preamble the task's mission is launched with; null is the full one. */
  preamble: string | null;
  routine_id: string | null;
  /** Native trigger that created the task, null otherwise. */
  trigger_id: string | null;
  iteration: number;
  verification_root_id: string | null;
  group_id: string | null;
  plan_group: string | null;
  group_notified: number;
  /** see migration: work return already delivered to the pilot for the current execution (anti-double-wake). */
  return_notified: number;
  /** see migration: 1 = the work return never goes up to the pilot. */
  silent_return: number;
  /** see migration: 1 = runs on the agent it names or not at all. */
  strict_agent: number;
  /** see migration: 1 = inert image of an external ticket, never dispatched. */
  mirror: number;
  /** see migration: follow-up chaining state for the current execution (anti-double-chain AND detection of chains dead in flight). */
  chain_ran: TaskChainState;
  /** see migration: instant of the transition to `CHAIN_RUNNING`. */
  chain_started_at: number | null;
  /** Chaining attempts consumed. */
  chain_attempts: number;
  /** Orchestrator mission that drives the task NOW (may change). */
  creator_mission_id: string | null;
  /** Whom the turn that created the task served, NULL = unknown. */
  asked_by: AskedBy | null;
  /** STABLE identity of the project (= the first pilot mission). */
  series_id: string | null;
  /** cf. migration ci-dessus: null | 'full' | 'code-self' | 'code-group'. */
  pipeline: string | null;
  /** Explicit project slug; NULL → derived from the agent. see taskProjectSlug. */
  project: string | null;
  /** System death cause. */
  interrupted_reason: string | null;
  /** Automatic requeues already consumed after a system death. */
  requeue_count: number;
  /** Reopening the provider announced for the quota that blocked this task, in epoch ms. */
  quota_resets_at?: number | null;
  /** Deaths requalified as `rate_limit` with no quota word in their own stream, see `MAX_BLIND_QUOTA_DEATHS`. */
  blind_quota_deaths?: number;
  /** Accepted retries of the blocked task (`POST /api/tasks/:id/retry`), never the automatic requeues. */
  manual_retry_count?: number | null;
  /** Last accepted retry, in epoch ms. */
  last_manual_retry_at?: number | null;
  reasoning_effort: string | null;
  /** Owning account. */
  owner_user_id: string | null;
  /** Causal root, from the creator mission. */
  trace_id: string | null;
  todo_id: number | null;
  /** Human-facing summary given at close. */
  done_summary: string | null;
  /** First dispatch. */
  started_at: number | null;
  /** Last status change. */
  status_changed_at: number | null;
  /** Task this one follows, when the orchestrator created it. */
  parent_task_id: string | null;
  /** Step of its chain's pipeline the daemon created it for. */
  chain_step_id?: string | null;
  /** How the chain lands: null | 'local' | 'branch' | 'pr'. */
  integration_mode?: string | null;
  /** Remote-tracking ref the integration branch was cut from (`origin/main`). */
  base_ref?: string | null;
  /** see migration: 'pr' = the `merge` task that opens the job's pull request. */
  landing?: string | null;
  /** see migration: JSON `{ machine }` when another machine placed the task. */
  remote_origin?: string | null;
  /** see migration: JSON `{ account_link, plugin }` on a task an account link opened. */
  source_meta?: string | null;
};

export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'DONE' | 'BLOCKED';

export type TaskChainState = 0 | 1 | 2 | 3;

export interface ComputerJournalInput {
  at?: number;
  agent: string;
  mission_id?: string | null;
  command: string;
  args: Record<string, unknown>;
  result: string;
  duration_ms: number;
  /** The fleet machine (its name here) the command was relayed from; absent for a local agent. */
  origin?: string | null;
  /** File name of the capture saved for this command (computer-thumbs.ts). */
  thumb?: string | null;
  /** The tool call that ran this command, as the computer MCP numbered it; absent when unknown. */
  call_key?: string | null;
}

export interface ComputerJournalRow {
  id: number;
  at: number;
  agent: string;
  origin: string | null;
  mission_id: string | null;
  command: string;
  args: Record<string, unknown>;
  result: string;
  duration_ms: number;
  thumb: string | null;
  call_key: string | null;
}

export type UiDocumentRow = {
  id: string;
  mission_id: string;
  /** The mission's owner: the only one who may answer. */
  owner_user_id: string;
  origin_kind: UiDocumentOriginKind;
  /** Agent name, user id or plugin id. */
  origin_id: string | null;
  title: string;
  /** Masked at write time. */
  html: string;
  bridge: UiDocumentBridge;
  height: number | null;
  expects_reply: number;
  status: UiDocumentStatus;
  /** JSON, masked. Read only through `projectUiDocument` (ADR-MCPUI D8). */
  reply: string | null;
  resolved_by_kind: string | null;
  resolved_by_id: string | null;
  resolved_at: number | null;
  ref_provider: string | null;
  ref: string | null;
  project: string | null;
  mission_title: string;
  task_id: string | null;
  created_at: number;
};

export type DreamProposalRow = {
  id: number;
  kind: string;
  project: string | null;
  title: string;
  body: string;
  rationale: string | null;
  effort: string | null;
  conviction: number | null;
  sources: string | null;
  status: string;
  run_id: string | null;
  created_at: number;
  decided_at: number | null;
  snooze_until: number | null;
  owner_user_id: string | null;
};

/** One integration branch. */
export type IntegrationRow = {
  id: string;
  repo: string;
  branch: string;
  remote: string;
  target: string;
  mode: string;
  project: string | null;
  series_id: string | null;
  state: 'branch' | 'open' | 'merged' | 'closed';
  base_sha: string | null;
  head_sha: string | null;
  merge_sha: string | null;
  pr_number: number | null;
  pr_url: string | null;
  checks: string | null;
  last_polled_at: number | null;
  /** Landing replayed on the chains. */
  landed_at: number | null;
  /** Outcome the series pilot was told about. */
  notified_state?: string | null;
  /** Leftovers dealt with after the landing. */
  cleaned_at?: number | null;
  /** The cleanup's reservation. */
  cleanup_started_at?: number | null;
  /** When the pilot and owner were told its pipeline ran out of automatic repairs. */
  auto_repairs_exhausted_at?: number | null;
  created_at: number;
  updated_at: number;
};

/** One repair of a job's pull request. */
export type LandingRepairRow = {
  id: string;
  integration_id: string;
  kind: 'checks' | 'comments' | 'conflict';
  task_id: string;
  state: 'running' | 'pushed' | 'unchanged' | 'failed';
  head_before: string | null;
  head_after: string | null;
  error: string | null;
  attempts: number;
  created_by: string | null;
  created_at: number;
  updated_at: number;
};

/** A person's approval a chain waits for (`chain_approvals`). */
export type ChainApprovalRow = {
  id: string;
  root_task_id: string;
  task_id: string;
  step_id: string;
  iteration: number;
  status: 'pending' | 'approved' | 'changes_requested';
  requested_at: number;
  resolved_by: string | null;
  resolved_at: number | null;
  comment: string | null;
  /** 'step' (a closed chain step) or 'publish' (a job's pull request); see the `kind` migration. */
  kind?: 'step' | 'publish';
};

/** A person's step of a chain (`chain_human_steps`). */
export type ChainHumanStepRow = {
  id: string;
  root_task_id: string;
  task_id: string;
  step_id: string;
  iteration: number;
  assignee_user_id: string | null;
  status: 'pending' | 'done' | 'timed_out';
  opened_at: number;
  deadline_at: number | null;
  closed_by: string | null;
  closed_at: number | null;
};

export type LayoutProposalRow = {
  id: string;
  /** What the payload arranges: `widgets` today, island layouts next. */
  kind: string;
  mission_id: string;
  owner_user_id: string;
  agent: string;
  /** JSON, validated by the kind's schema before it was stored. */
  payload: string;
  note: string | null;
  project: string | null;
  mission_title: string;
  task_id: string | null;
  /** `agent` (the mission's) or `plugin` (`origin_id` = its id). */
  origin_kind: CardOriginKind;
  origin_id: string | null;
  status: LayoutProposalStatus;
  created_at: number;
  resolved_at: number | null;
};

/** Who raised a card (layout proposal, command request) in a conversation. */
export type CardOriginKind = 'agent' | 'plugin';

export type ProjectTodoRow = {
  id: number;
  text: string;
  project: string | null;
  /** Agent name, or `user` when the idea comes from the cockpit. */
  author: string | null;
  status: string;
  notes: string | null;
  created_at: number;
  updated_at: number;
  done_at: number | null;
  /** Task born from this idea, `null` if the idea was never promoted. */
  promoted_task_id: string | null;
  /** Urgency / nature tag, `null` = unclassified. */
  urgency: TodoUrgency | null;
  progress: TodoProgress | null;
  owner_user_id: string | null;
};

export type ProjectTodoEditableStatus = 'open' | 'done';

export type TodoExternalRefRow = {
  id: number;
  todo_id: number;
  /** System the ticket lives in (`github`, `discord`, `jira`…). */
  provider: string;
  /** The ticket's id in that system; `(provider, ref)` points at one idea. */
  ref: string;
  url: string | null;
  label: string | null;
  /** Plugin that wrote the link, `null` when not said. */
  plugin_id: string | null;
  created_at: number;
};

export type PipelineRunRow = {
  id: string;
  pipeline_id: string;
  input_payload: string | null;
  /** Whose tasks the run opened. */
  owner_user_id?: string | null;
  /** The plugin that started it (`ctx.pipelines.run`); null from the app, the CLI or an agent. */
  plugin_id?: string | null;
  started_at: number;
};

export type SeriesFallbackRow = {
  series_id: string;
  scope: string;
  backend: string | null;
  model: string | null;
  updated_at: number;
};

/**
 * MissionRow + joins for UI listings: title/type of the Kanban task that spawned the mission, and timestamp of
 * the last event (max on events.timestamp).
 */
export type ActiveMissionRow = Pick<MissionRow, 'id' | 'agent_name' | 'status' | 'started_at' | 'ended_at' | 'source_channel' | 'task_id'>;

export type NotificationRow = {
  id: string;
  type: NotificationType;
  urgent: number;
  title: string;
  body: string | null;
  task_id: string | null;
  mission_id: string | null;
  anchor: string | null;
  /** `plugin:<id>` if the notification comes from a third-party plugin, otherwise null. */
  source: string | null;
  /** JSON list of `NotificationDismissOn`: what closes the card by itself. */
  dismiss_on: string | null;
  /** Epoch ms after which the card is dismissed by the sweep; null = never. */
  expires_at: number | null;
  /** JSON `{ code, params }` of a title and body the daemon wrote; null otherwise. */
  message_code: string | null;
  created_at: number;
  read_at: number | null;
  dismissed_at: number | null;
  owner_user_id: string | null;
};

/**
 * Statuses of an idea. `promoted` CANNOT be set by hand: an idea only becomes it through the promotion, which
 * creates the task in the same move.
 */
export type ProjectTodoStatus = 'open' | 'done' | 'promoted';

/** An urgency, or `none` for the untagged ideas. */
export type ProjectTodoUrgencyKey = TodoUrgency | 'none';

export interface ProjectTodoCounts {
  byStatus: Record<ProjectTodoStatus, number>;
  byUrgency: Record<ProjectTodoStatus, Record<ProjectTodoUrgencyKey, number>>;
}

export type AgentMessageRow = {
  id: string;
  from_mission: string;
  from_agent: string;
  to_agent: string;
  to_mission: string | null;
  kind: MessageKind;
  payload: string;
  in_reply_to: string | null;
  created_at: number;
  picked_at: number | null;
  status: MessageStatus;
  owner_user_id: string | null;
  /** Causal root, from `from_mission`. */
  trace_id: string | null;
  remote_origin: string | null;
  /** Whom the sender's turn served, or on a return the work it reports. */
  asked_by: AskedBy | null;
  /** Last time the wake loop put this request off because its recipient was busy. */
  deferred_at: number | null;
};

export type WorkflowRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  project: string | null;
  owner_user_id: string | null;
  draft: string;
  published_version: number | null;
  enabled: number;
  created_at: number;
  updated_at: number;
  agent_name: string | null;
};

export type TaskDeleteOutcome = {
  result: TaskDeleteResult;
  /** The task the refusal is about: the one asked for, or the chain member holding the chain back. */
  taskId: string;
  /** What keeps the task alive: its explicit dependents, or the rest of its chain. */
  blockers: TaskRow[];
  /** Every task a chain deletion covers, root included (just the task when it heads no chain). */
  chain: string[];
};

/** Why `deleteTask` kept a task. */
export type TaskDeleteResult = 'deleted' | 'not_found' | 'forbidden' | 'state' | 'dependents' | 'chain' | 'mission' | 'worktree' | 'pipeline';

/** Who ran a task's mission and on what: the board's read. */
export type MissionRunnerRow = Pick<MissionRow, 'agent_name' | 'source_meta' | 'backend_override' | 'model_override'>;

export type ProjectRow = {
  slug: string;
  name: string | null;
  color: string | null;
  icon: string | null;
  workspace: string | null;
  cwd: string | null;
  speech: string | null;
  kind: string | null;
  status: string;
  last_activity: number | null;
  revenue_potential: number | null;
  revenue_locked: number;
  progress: number | null;
  score_rationale: string | null;
  score_updated_at: number | null;
  grepai_watch: string | null;
  created_by: string | null;
  integration: string | null;
  extra_dirs: string | null;
  default_pipeline: string | null;
  card_timeout_ms: number | null;
  owner_user_id: string | null;
  created_at: number;
  updated_at: number;
};

export type MemoryRuleRow = {
  id: number;
  scope: string;
  project: string | null;
  agent: string | null;
  role: string | null;
  kind: string;
  text: string;
  source: string;
  created_at: number;
  status: string;
  tier: string;
  supersedes: number | null;
  support: number;
  attended_only: number;
};

export type MemoryAuditRow = {
  id: number;
  ts: number;
  run_id: string | null;
  scope: string | null;
  project: string | null;
  agent: string | null;
  action: string;
  rule_id: number | null;
  target_rule_id: number | null;
  candidate_text: string | null;
  rationale: string | null;
  reverted: number;
  /** 1 when the rule this row speaks of no longer exists (`listMemoryAudit`). */
  rule_deleted?: number;
};

export type MemoryProposalRow = {
  id: number;
  scope: string;
  project: string | null;
  agent: string | null;
  kind: string;
  text: string;
  rationale: string | null;
  cluster_size: number;
  source: string;
  status: string;
  created_at: number;
  decided_at: number | null;
  owner_user_id: string | null;
};

export type Source = {
  channel: string;
  meta?: unknown;
};

/** What closes an agent's card: the human answering in its mission (`reply`), or its task reaching DONE (`task_done`). */
export type NotificationDismissOn = 'reply' | 'task_done';

/** Web Push subscription of a device. */
export type PushSubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device_label: string | null;
  created_at: number;
  last_seen_at: number;
  last_error: string | null;
};

/** The extras of a routine as stored: a list, or NULL when there is none. */
export type RoutineExtras = {
  extra_skills?: string[] | null;
  extra_mcp_servers?: string[] | null;
  extra_allowed_tools?: string[] | null;
};

export type SpanSummary = Omit<SpanRow, 'input' | 'output' | 'error'>;

export type SpanRow = {
  /** Backend tool_use_id when there is one, otherwise a uuid. */
  id: string;
  trace_id: string;
  mission_id: string;
  /** Enclosing turn, or the workflow node. */
  parent_span_id: string | null;
  workflow_run_id: string | null;
  workflow_node_id: string | null;
  /** Order inside the mission (starting events.id). */
  seq: number;
  kind: SpanKind;
  /** 'Read', 'Bash', 'mcp__notes__search', 'turn', 'ask_user'… */
  name: string;
  status: SpanStatus;
  started_at: number;
  ended_at: number | null;
  duration_ms: number | null;
  /** Truncated JSON. */
  input: string | null;
  output: string | null;
  error: string | null;
  tokens_in: number | null;
  tokens_out: number | null;
  cost_usd: number | null;
  /** Bridge to the raw events. */
  event_id_start: number | null;
  event_id_end: number | null;
};

export type WorkflowVersionRow = {
  workflow_id: string;
  version: number;
  definition: string;
  published_at: number;
  published_by: string | null;
};

export type WorkflowRunNodeRow = {
  run_id: string;
  node_id: string;
  attempt: number;
  status: string;
  mission_id: string | null;
  input: string | null;
  output: string | null;
  error: string | null;
  taken_port: string | null;
  started_at: number | null;
  ended_at: number | null;
  tokens_in: number | null;
  tokens_out: number | null;
};
