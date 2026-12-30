/**
 * System area `kanban`: the board. Tasks, pipelines, series and the TO DO
 * notebook stay rules of the daemon, since a mission, a plugin or a workflow
 * creates and closes tasks too: the package holds the routes, the screens and
 * what starts the engine. Listed file by file; what goes through a forge is the
 * area `forge`.
 */
import type express from 'express';
import type { Request, Response } from 'express';
import type { ReadStream } from 'node:fs';
import type { z } from 'zod';
import type { ApiErrorBody } from '../src/contract/api-error.js';
import type { AutomationOrigin } from '../src/contract/automation.js';
import type { PluginStepJob, PluginStepRunContext } from '../src/contract/kanban-pipelines.js';
import type { MessageKind } from '../src/contract/messages.js';
import type { NotificationType } from '../src/contract/notifications.js';
import type { ProjectEventOrigin, WriteOrigin } from '../src/contract/origin.js';
import type { TaskRole } from '../src/contract/projects.js';
import type { TaskType } from '../src/contract/tasks.js';
import type { TodoProgress, TodoUrgency } from '../src/contract/todos.js';
import type { BackendName } from '../src/provider/types.js';
import type {
  ActiveMissionRow, AgentMessageRow, AskedBy, ChainApprovalRow, ChainHumanStepRow, IntegrationRow, LayoutProposalRow,
  MissionRow, MissionRunnerRow, NotificationRow, PipelineRunRow, ProjectRow, ProjectTodoCounts, ProjectTodoEditableStatus,
  ProjectTodoRow, ProjectTodoStatus, ProjectTodoUrgencyKey, SeriesFallbackRow, TaskDeleteOutcome, TaskRow, TaskStatus,
  TodoExternalRefRow, UserRow, WorkflowRow, WorkflowRunRow,
} from './rows.js';
import type {
  AgentConfig, AgentSummary, CatalogBackend, DaemonMessage, DbViewer, ForbiddenBody, OverrideAuthority, Pipeline,
  PipelineDefinition, PipelineRunResult, PreambleMode, ProjectAction, ProjectMeta, RawAutomationEvent, RegisteredProject,
  RemoteOrigin, TodoExtensionError,
} from './shared.js';

/** Partial spec of a project role (subset of RoleSpec from projects.ts). */
export type RoleSpecLike = {
  agent?: string | null;
  backend?: string | null;
  model?: string | null;
  permission_mode?: string | null;
};

/** Inputs shared by `previewRoleAgent` and `resolveRoleAgent`. */
export type RoleAgentOpts = {
  cwd?: string | null;
  spec?: RoleSpecLike;
  /** Agent the task is assigned to, honoured when it qualifies. */
  named?: string | null;
  /** Agents never honoured as `named`, on top of the main orchestrator (the task's creator, who assigns work to itself). */
  avoid?: ReadonlyArray<string | null | undefined>;
  /**
   * The task comes from a routine or is strict: when `named` is an orchestrator of the project it runs the task
   * itself, ahead of roles.json and the role's holder.
   */
  orchestratorRuns?: boolean;
  /** What a seed copies when no spec decides: the creator's backend + model. */
  inherit?: InheritedLlm | null;
};

/** The backend + model of whoever asked for the work. */
export type InheritedLlm = {
  backend: string;
  model: string | null;
};

export type RoleAgentPreview = {
  agent: string;
  source: 'pinned' | 'named' | 'role' | 'convention';
  exists: boolean;
  /** Set when the task named another agent: why that one does not run it. */
  refusal?: NamedAgentRefusal | 'pinned';
  /** The convention role the named agent holds, for `other_role`. */
  heldRole?: string;
};

/** Why the agent a task names was not honoured. */
export type NamedAgentRefusal = 'missing' | 'other_project' | 'orchestrator' | 'other_role';

export declare class AttachmentError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string);
}

export type StoredAttachment = StoredTaskAttachment | StoredTodoAttachment;

export type StoredTaskAttachment = TaskAttachment & StoredFields;

export type TaskAttachment = {
  id: string;
  /** Task the file belongs to: the verification root's for an inherited one. */
  task_id: string;
  name: string;
  size: number;
  mime: string;
  kind: AttachmentKind;
  created_at: number;
};

export type AttachmentKind = 'image' | 'document';

/** On-disk view, for the daemon only (prompt, serving). */
export type StoredFields = {
  path: string;
  inline: boolean;
};

export type StoredTodoAttachment = TodoAttachment & StoredFields;

export type TodoAttachment = {
  id: string;
  /** Idea of the TO DO notebook the file belongs to. */
  todo_id: number;
  name: string;
  size: number;
  mime: string;
  kind: AttachmentKind;
  created_at: number;
};

export type AttachmentUpload = { name: string; data: string; mime?: string | undefined; };

export type ApprovalDecision = 'approved' | 'changes_requested';

export type TaskState = Pick<TaskRow, 'status' | 'interrupted_reason' | 'requeue_count'>;

/** The fields of a task update that change what the next attempt runs on. */
export type RequeueCorrection = {
  agent_name?: string | null;
  backend_override?: string | null;
  model_override?: string | null;
};

export type DispatchWait = DispatchHold & {
  /** Since when the task waits for this same reason (ms). */
  since: number;
  /** Last tick that confirmed it (ms). */
  checked_at: number;
};

/** What a tick held a task for, before the store dates it. */
export type DispatchHold = {
  code: DispatchWaitCode;
  /** English sentence, the same one the journal prints. */
  reason: string;
  /** `load`: one-minute load average and the threshold it is above. */
  load1?: number;
  threshold?: number;
  /** `global_cap`: live missions and their cap; `max_parallel`: running tasks and theirs. */
  current?: number;
  max?: number;
};

export type DispatchWaitCode = 'load' | 'global_cap' | 'max_parallel' | 'disk';

export type TaskLlmCache = {
  cfg: Map<string, AgentConfig>;
  roles: Map<string, RoleSpec | undefined>;
  series?: Map<string, SeriesLlmChoice | undefined>;
  modelBackend?: Map<string, string | null>;
  defaultBackend?: BackendName;
  /** Memo of the user pipeline steps' LLM lookup (`userStepLlmOf`). */
  steps?: StepLlmCache;
};

export type RoleSpec = {
  agent: string;
  /** LLM backend (`claude` | `codex`). */
  backend?: BackendName | null;
  /** LLM model slug. Prefer an alias (`opus`/`sonnet` → follows the latest version) or a full slug (`gpt-5.5`). */
  model?: string | null;
  /** `default` | `acceptEdits` | `bypassPermissions` | etc. */
  permission_mode?: string | null;
  /** Explicit list of MCP server ids allowed for this role. */
  mcp_servers?: string[] | null;
};

/** What `readSeriesRole` resolves: the group's row over the series' one. */
export type SeriesLlmChoice = {
  backend: string | null;
  model: string | null;
};

/** Memo for a batch of tasks (the board): the user chain roots, read once. */
export type StepLlmCache = {
  userRoots?: ReadonlySet<string>;
};

/** Who runs a task, and why when it is not the agent it names. */
export type TaskRouting = {
  agent: string;
  /** `as_named`: no project or role rule applies, the task's agent runs it. */
  source: RoleAgentPreview['source'] | 'as_named';
  role?: string;
  refusal?: RoleAgentPreview['refusal'];
  heldRole?: string;
  /** Why a step of an agent type goes to another agent than the named one. */
  why?: string;
  /**
   * Set when nobody of the task's project can run it: the named agent works outside the project and the role's
   * agent neither exists nor can be seeded (the project has no folder).
   */
  unroutable?: string;
};

export type StepOutputIssue = {
  path: (string | number)[];
  message: string;
};

/** A person's step as its assignee reads it: what to do, and the form its output contract makes (one field each). */
export type HumanStepView = {
  id: string;
  task_id: string;
  root_task_id: string;
  step_id: string;
  iteration: number;
  status: ChainHumanStepRow['status'];
  /** The step's task can be closed now: the step waits, its task is PENDING and its deadline, if any, has not passed. */
  open: boolean;
  opened_at: number;
  deadline_at: number | null;
  closed_at: number | null;
  task_title: string | null;
  root_title: string | null;
  assignee_user_id: string | null;
  assignee_name: string | null;
  instructions: string;
  fields: Record<string, OutputField>;
  /** The field its `review_verdict` proof reads, and the value that passes. */
  verdict: {
    field: string;
    passes: string;
  } | null;
};

export type OutputField = {
  type: 'enum';
  values: string[];
  required: boolean;
} | { type: 'number' | 'boolean' | 'url' | 'text' | 'markdown' | 'list' | 'git_sha' | 'file_list' | 'link_list'; required: boolean; };

/** The adjustment, and how the pipeline reads in its project now. */
export type AdjustmentReport = KanbanPipelineAdjustment & {
  /** Why the patch no longer fits the pipeline; empty when it does. */
  issues: KanbanPipelineIssue[];
};

/** A project's adjustment as the operations return it. */
export type KanbanPipelineAdjustment = {
  project: string;
  pipeline_id: string;
  steps: AdjustmentSteps;
  updated_by: string | null;
  updated_at: number;
};

/** step id → field → value; `null` removes the pipeline's value for that project. */
export type AdjustmentSteps = Record<string, Partial<Record<AdjustableStepField, unknown>>>;

export type AdjustableStepField = 'output' | 'config' | 'instructions' | 'proof' | 'passWhen' | 'repository' | 'maxIterations' | 'maxVisits'
  | 'backend' | 'model' | 'fallbackBackend' | 'fallbackModel' | 'onFail' | 'assignee' | 'deadlineHours';

export type KanbanPipelineIssue = {
  path: (string | number)[];
  message: string;
};

export type KanbanPipelineWriteOptions = {
  /** Replaces the catalogue check (tests, or a caller with its own catalogue). */
  checkModels?: StepModelCheck;
  /** Replaces the check that the agents the steps name exist (tests). */
  agentKnown?: StepAgentCheck;
  /** Replaces the check that they work in their project's repository (tests). */
  agentRepository?: StepAgentCheck;
  /** Replaces the check that the account a person's step names exists (tests). */
  userKnown?: StepUserCheck;
  /** Clock, for the tests. */
  now?: () => number;
  /** How the steps' templates resolve (tests). */
  templates?: TemplateLookup;
  /** Whether the writer may select what the steps name (a backend, a fallback backend): a refusal text, or null. */
  authorize?: (definition: StoredPipelineDefinition) => string | null;
  /**
   * Whether this writer may decide that the pipeline writes on a remote (default: yes, a person through the
   * routes, the operator's CLI).
   */
  decidesRemoteWrites?: boolean;
  /**
   * Checks everything a write checks (the body, the rights on the stored pipeline, the version, the definition, an
   * id already taken) and answers the definition it would store, storing nothing: an agent's proposal.
   */
  dryRun?: boolean;
};

/** Judges the LLM ids of a step; returns the problems, empty when fine. */
export type StepModelCheck = (step: StoredPipelineStep) => KanbanPipelineIssue[];

export type StoredPipelineStep = {
  id: string;
  kind: `${string}:${string}` | 'code' | 'review' | 'merge' | 'doc' | 'chore' | 'human' | 'open_pr' | 'wait_checks' | 'wait_remote_review'
    | 'wait_remote_merge';
  instructions: string;
  output: Record<string, {
    type: 'enum';
    values: string[];
    required: boolean;
  } | { type: 'number' | 'boolean' | 'url' | 'text' | 'markdown' | 'list' | 'git_sha' | 'file_list' | 'link_list'; required: boolean; }>;
  proof: ({
    id: 'review_verdict';
    field: string;
    equals: string;
    passing?: string[] | undefined;
  } | {
    id: 'merged_sha';
    field: string;
  } | {
    id: 'approved_by_human';
  } | {
    id: 'checks_green';
  } | {
    id: 'pr_merged';
  } | { id: `${string}:${string}`; field: string; settings?: Record<string, string | number | boolean | string[]> | undefined; })[];
  on: { pass?: string | undefined; fail?: string | undefined; timeout?: string | undefined; };
  maxIterations: number;
  terminal: boolean;
  scope: 'part' | 'job';
  createdBy: 'pilot' | 'daemon';
  template?: string | undefined;
  capabilities?: ('none' | 'writes_worktree' | 'merges_branch' | 'opens_pr')[] | undefined;
  role?: string | undefined;
  agent?: string | undefined;
  agentType?: string | undefined;
  repository?: 'none' | 'writes_worktree' | 'merges_branch' | 'reads_worktree' | undefined;
  passWhen?: { rule: 'contract'; } | { rule: 'decision'; field: string; passing: string[]; } | { rule: 'approved_by_human'; } | undefined;
  maxVisits?: number | undefined;
  backend?: string | undefined;
  model?: string | undefined;
  fallbackBackend?: string | undefined;
  fallbackModel?: string | undefined;
  onFail?: 'ask' | 'repair' | undefined;
  config?: Record<string, string | number | boolean | string[]> | undefined;
  assignee?: 'owner' | { user: string; } | undefined;
  deadlineHours?: number | undefined;
};

/** Does the agent a step names exist? */
export type StepAgentCheck = (name: string) => boolean;

/** Does the account a person's step names exist? */
export type StepUserCheck = (id: string) => boolean;

/** A template by id and version (null = its latest version), or null when there is none the caller may use. */
export type TemplateLookup = (id: string, version: number | null) => StepTemplate | null;

export type StepTemplate = Omit<TemplateShape, 'capabilities'> & {
  capabilities: StepCapability[];
};

export type TemplateShape = {
  id: string;
  name: string;
  version: number;
  builtin: boolean;
  description: string;
  executor: 'agent' | 'human';
  instructions: string;
  output: Record<string, {
    type: 'enum';
    values: string[];
    required: boolean;
  } | { type: 'number' | 'boolean' | 'url' | 'text' | 'markdown' | 'list' | 'git_sha' | 'file_list' | 'link_list'; required: boolean; }>;
  proof: ({
    id: 'review_verdict';
    field: string;
    equals: string;
    passing?: string[] | undefined;
  } | {
    id: 'merged_sha';
    field: string;
  } | {
    id: 'approved_by_human';
  } | {
    id: 'checks_green';
  } | {
    id: 'pr_merged';
  } | { id: `${string}:${string}`; field: string; settings?: Record<string, string | number | boolean | string[]> | undefined; })[];
  icon?: string | undefined;
  agentType?: string | undefined;
  repository?: 'none' | 'writes_worktree' | 'merges_branch' | 'reads_worktree' | undefined;
  passWhen?: { rule: 'contract'; } | { rule: 'decision'; field: string; passing: string[]; } | { rule: 'approved_by_human'; } | undefined;
  kind?: 'code' | 'review' | 'merge' | 'doc' | 'chore' | undefined;
  runner?: { role: string; agent?: string | undefined; } | undefined;
  assignee?: 'owner' | { user: string; } | undefined;
  backend?: string | undefined;
  model?: string | undefined;
  fallbackBackend?: string | undefined;
  fallbackModel?: string | undefined;
  capabilities?: ('none' | 'writes_worktree' | 'merges_branch' | 'opens_pr')[] | undefined;
};

export type StepCapability = 'none' | 'writes_worktree' | 'merges_branch' | 'opens_pr';

/** A definition as stored and read: every default applied. */
export type StoredPipelineDefinition = {
  id: string;
  name: string;
  version: number;
  builtin: boolean;
  steps: {
    id: string;
    kind: `${string}:${string}` | 'code' | 'review' | 'merge' | 'doc' | 'chore' | 'human' | 'open_pr' | 'wait_checks' | 'wait_remote_review'
      | 'wait_remote_merge';
    instructions: string;
    output: Record<string, {
      type: 'enum';
      values: string[];
      required: boolean;
    } | { type: 'number' | 'boolean' | 'url' | 'text' | 'markdown' | 'list' | 'git_sha' | 'file_list' | 'link_list'; required: boolean; }>;
    proof: ({
      id: 'review_verdict';
      field: string;
      equals: string;
      passing?: string[] | undefined;
    } | {
      id: 'merged_sha';
      field: string;
    } | {
      id: 'approved_by_human';
    } | {
      id: 'checks_green';
    } | {
      id: 'pr_merged';
    } | { id: `${string}:${string}`; field: string; settings?: Record<string, string | number | boolean | string[]> | undefined; })[];
    on: { pass?: string | undefined; fail?: string | undefined; timeout?: string | undefined; };
    maxIterations: number;
    terminal: boolean;
    scope: 'part' | 'job';
    createdBy: 'pilot' | 'daemon';
    template?: string | undefined;
    capabilities?: ('none' | 'writes_worktree' | 'merges_branch' | 'opens_pr')[] | undefined;
    role?: string | undefined;
    agent?: string | undefined;
    agentType?: string | undefined;
    repository?: 'none' | 'writes_worktree' | 'merges_branch' | 'reads_worktree' | undefined;
    passWhen?: { rule: 'contract'; } | { rule: 'decision'; field: string; passing: string[]; } | { rule: 'approved_by_human'; } | undefined;
    maxVisits?: number | undefined;
    backend?: string | undefined;
    model?: string | undefined;
    fallbackBackend?: string | undefined;
    fallbackModel?: string | undefined;
    onFail?: 'ask' | 'repair' | undefined;
    config?: Record<string, string | number | boolean | string[]> | undefined;
    assignee?: 'owner' | { user: string; } | undefined;
    deadlineHours?: number | undefined;
  }[];
  remoteWrites?: { userId: string | null; name: string; at: number; steps?: string[] | undefined; } | undefined;
  plugins?: Record<string, { plugin: string; version: string; }> | undefined;
  landing?: { branch: 'target' | 'job'; finish?: 'merge' | 'keep' | undefined; } | undefined;
};

export type RawKanbanPipelineEvent = {
  kind: 'kanban_pipeline_created' | 'kanban_pipeline_updated' | 'kanban_pipeline_deleted';
  /** After the write; before it for a delete. */
  pipeline: KanbanPipeline;
  origin: WriteOrigin;
};

/** A pipeline as the operations return it. */
export type KanbanPipeline = {
  definition: StoredPipelineDefinition;
  builtin: boolean;
  /** Null for a built-in, and for a row an unscoped caller created. */
  owner_user_id: string | null;
  /** Null for a built-in. */
  created_at: number | null;
  updated_at: number | null;
};

/** `invalid` (400): the body or the definition is refused, `issues` names each faulty field by its path. */
export declare class KanbanPipelineError extends Error {
  readonly code: 'invalid' | 'not_found' | 'forbidden' | 'denied' | 'conflict';
  readonly issues: KanbanPipelineIssue[];
  constructor(code: 'invalid' | 'not_found' | 'forbidden' | 'denied' | 'conflict', message: string, issues?: KanbanPipelineIssue[]);
}

export type RegisteredProof = ProofDeclaration & {
  proof: PluginProofId;
  pluginId: string;
  pluginVersion: string;
  check: (value: unknown, settings: Record<string, PluginConfigValue>) => unknown;
};

export type ProofDeclaration = {
  id: string;
  label: string;
  fieldType: 'number' | 'boolean' | 'url' | 'text' | 'enum' | 'markdown' | 'list' | 'git_sha' | 'file_list' | 'link_list';
  settingsFields: Record<string, {
    type: 'number' | 'boolean' | 'url' | 'text' | 'enum' | 'markdown' | 'list' | 'git_sha' | 'file_list' | 'link_list';
    required: boolean;
    label?: string | undefined;
    values?: string[] | undefined;
  }>;
  timeoutMs: number;
  description?: string | undefined;
};

/** A plugin proof (`<plugin-id>:<proof>`); it reads one output field of a plugin step. */
export type PluginProofId = `${string}:${string}`;

export type PluginConfigValue = string | number | boolean | string[];

export type RegisteredStepKind = StepKindDeclaration & {
  kind: PluginStepKind;
  pluginId: string;
  pluginVersion: string;
  /** `ownerUserId`: whose job it is; the plugin host runs the step in that account's identity when it may use the plugin. */
  run: (ctx: PluginStepRunContext, job: PluginStepJob, ownerUserId: string | null) => unknown;
};

export type StepKindDeclaration = {
  id: string;
  label: string;
  scope: 'job';
  configFields: Record<string, {
    type: 'number' | 'boolean' | 'url' | 'text' | 'enum' | 'markdown' | 'list' | 'git_sha' | 'file_list' | 'link_list';
    required: boolean;
    label?: string | undefined;
    values?: string[] | undefined;
  }>;
  outputFields: Record<string, {
    type: 'number' | 'boolean' | 'url' | 'text' | 'enum' | 'markdown' | 'list' | 'git_sha' | 'file_list' | 'link_list';
    required: boolean;
    label?: string | undefined;
    values?: string[] | undefined;
  }>;
  proofs: { id: string; field: string; }[];
  writesRemote: boolean;
  timeoutMs: number;
  description?: string | undefined;
};

/**
 * A step kind a plugin contributes, named `<plugin-id>:<kind>` so two plugins never claim the same word and no
 * plugin shadows a built-in.
 */
export type PluginStepKind = `${string}:${string}`;

export type KanbanStepTemplateWriteOptions = {
  checkModels?: StepModelCheck;
  agentKnown?: StepAgentCheck;
  agentRepository?: StepAgentCheck;
  /** Is there an agent role of this id? */
  roleKnown?: (id: string) => boolean;
  /** Does an account of this id exist? */
  userKnown?: (id: string) => boolean;
  now?: () => number;
  /** As for a pipeline: whether the writer may select the models it names. */
  authorize?: (template: StepTemplate) => string | null;
  /**
   * Checks everything a write checks (an id already taken included) and answers the template it would store,
   * storing nothing: an agent's proposal.
   */
  dryRun?: boolean;
};

/** A template as the operations return it. */
export type KanbanStepTemplate = {
  template: StepTemplate;
  builtin: boolean;
  /** Null for a built-in, and for a row an unscoped caller created. */
  owner_user_id: string | null;
  created_at: number | null;
  updated_at: number | null;
};

export type ScopedTaskReader = (id: string) => TaskRow | undefined;

export type TaskCreateBody = {
  title?: string | undefined;
  description?: string | undefined;
  agent_name?: string | undefined;
  priority?: number | undefined;
  deps?: string[] | undefined;
  scheduled_at?: unknown;
  extra_skills?: string[] | undefined;
  extra_mcp_servers?: string[] | undefined;
  extra_allowed_tools?: string[] | undefined;
  type?: string | undefined;
  backend_override?: string | null | undefined;
  model_override?: string | null | undefined;
  fallback_backend_override?: string | null | undefined;
  fallback_model_override?: string | null | undefined;
  reasoning_effort?: string | null | undefined;
  permission_mode_override?: string | null | undefined;
  preamble?: NonNullable<'none' | 'full' | 'minimal'> | undefined;
  group_id?: string | null | undefined;
  plan_group?: unknown;
  pipeline?: string | null | undefined;
  landing?: string | null | undefined;
  project?: string | null | undefined;
  creator_mission_id?: string | null | undefined;
  base?: string | null | undefined;
  trace_id?: string | undefined;
  strict_agent?: boolean | undefined;
  todo_id?: unknown;
};

export type TaskUpdateOverrides = TaskOverrides & {
  clear_fallback?: boolean;
  clear_permission_mode?: boolean;
  preamble?: PreambleMode | null;
};

export type TaskOverrides = {
  permission_mode_override?: unknown;
  backend_override?: unknown;
  model_override?: unknown;
  extra_allowed_tools?: unknown;
  extra_mcp_servers?: unknown;
  /** Judged by `spawnWideningDenied` only: a skill's tools are the widening, not its id. */
  extra_skills?: unknown;
  fallback_backend_override?: unknown;
  fallback_model_override?: unknown;
};

export type RouteIssue = KanbanPipelineIssue & {
  step?: string;
};

export type CrossProjectRefusal = {
  agent: string;
  agentProject: string;
  taskProject: string | null;
};

export type ProjectRoleRefusal = {
  status: 403 | 404;
  json: ApiErrorBody | ForbiddenBody;
};

export type KanbanProposalOutcome = 'pending' | 'accepted' | 'dismissed' | 'expired';

export type ProposeReply = {
  status: number;
  body: unknown;
};

export type StepCloseCheck = {
  ok: true;
  /** Set when the contract was checked: what to store and what it proves. */
  accepted: {
    stepId: string;
    output: Record<string, unknown>;
    verdict: 'pass' | 'changes_requested' | null;
    mergedSha: string | null;
  } | null;
} | {
  ok: false;
  error: {
    code: 'step_output_invalid' | 'step_output_unexpected' | 'human_step_form_only';
    message: string;
    issues: StepOutputIssue[];
    step?: string;
    /** 403 for a person's step closed here, 400 otherwise. */
    status: 400 | 403;
  };
};

/** What `withDependents` reads of every task. */
export type LinkRow = Pick<TaskRow, 'id' | 'deps' | 'verification_root_id'>;

/** What scopes the whole list: the viewer's rights, then the query's filters. */
export type TaskListScope = {
  viewer: DbViewer | null;
  /** The stored status, as `listTasks(status)` reads it. */
  status?: TaskStatus;
  todoId?: number | null;
  project?: ProjectMatch | null;
};

/** A project as the board files a task: its own `project`, else its agent's. */
export type ProjectMatch = {
  slug: string;
  agents: readonly string[];
};

/** What the task form offers as dependencies: every task of the scope, in the list order, three short columns. */
export type TaskHead = Pick<TaskRow, 'id' | 'title' | 'status'>;

/** The DONE window's own filters (`done_agent`, `done_project`, `done_q`). */
export type DoneWindowFilter = {
  agent: string | null;
  project: ProjectMatch | null;
  /**
   * The keyword, applied in JS: it must match exactly what the board matches on its side (Unicode case folding,
   * the description's preview), which SQLite's `LIKE` does not.
   */
  query: ((task: QueryRow) => boolean) | null;
  /** How much of the description `query` reads (the preview's length). */
  descriptionChars: number;
};

/** The columns the keyword reads, the description cut past its preview. */
export type QueryRow = Pick<TaskRow, 'id' | 'title' | 'agent_name' | 'project' | 'description'>;

export type TaskUpdateBody = {
  title?: string | null | undefined;
  description?: string | null | undefined;
  agent_name?: string | null | undefined;
  base?: string | undefined;
  status?: 'PENDING' | 'IN_PROGRESS' | 'DONE' | 'BLOCKED' | 'TODO' | undefined;
  priority?: number | undefined;
  deps?: string[] | undefined;
  scheduled_at?: unknown;
  clear_scheduled_at?: boolean | undefined;
  blocked_reason?: string | null | undefined;
  done_comment?: string | null | undefined;
  extra_skills?: string[] | null | undefined;
  extra_mcp_servers?: string[] | null | undefined;
  extra_allowed_tools?: string[] | null | undefined;
  type?: string | undefined;
  backend_override?: string | null | undefined;
  model_override?: string | null | undefined;
  fallback_backend_override?: string | null | undefined;
  fallback_model_override?: string | null | undefined;
  permission_mode_override?: string | null | undefined;
  preamble?: 'none' | 'full' | 'minimal' | null | undefined;
  clear_fallback?: boolean | undefined;
  clear_permission_mode?: boolean | undefined;
  merged_commit_sha?: string | undefined;
  todo_id?: unknown;
  done_summary?: string | null | undefined;
  output?: unknown;
};

export type TodoCoreFields = {
  text?: string;
  project?: string | null;
  notes?: string | null;
  author?: string | null;
  status?: ProjectTodoEditableStatus;
  urgency?: TodoUrgency | null;
  progress?: TodoProgress;
};

/** What the routes and the plugin facade add to an idea row. */
export type TodoExtras = {
  links: TodoLink[];
  attachment_count: number;
  landing: TodoLanding | null;
};

/** A link as it is read, on the API and on the items the routes return. */
export type TodoLink = Pick<TodoExternalRefRow, 'provider' | 'ref' | 'url' | 'label' | 'plugin_id' | 'created_at'>;

/** The badge of an idea: its worst job on top, every job in `jobs` (oldest first) so that a reader can still tell them apart. */
export type TodoLanding = TodoLandingJob & {
  jobs: TodoLandingJob[];
};

/** One job (integration branch) of an idea. */
export type TodoLandingJob = {
  /** The job's id: `GET /api/kanban/landings/:id` reads it with its links. */
  jobId: string;
  state: TodoLandingState;
  branch: string;
  prNumber: number | null;
  prUrl: string | null;
};

export type TodoLandingState = 'open' | 'pending' | 'closed' | 'merged' | 'branch';

export type PromotionRefusal = {
  status: number;
  json: Record<string, unknown>;
};

export type PromotionTaskSpec = {
  title: string;
  description: string;
  /** Project the task is attached to; `null` when neither idea nor caller names one. */
  project: string | null;
  /** The idea the task carries: that is what closes it once the chain lands. */
  todoId: number;
};

export type PromotionOutcome = {
  ok: true;
  task: {
    id: string;
  };
  item: ProjectTodoRow & TodoExtras | undefined;
} | ({
  ok: false;
} & PromotionRefusal);

export type DepTask = Pick<TaskRow, 'id' | 'type' | 'status' | 'done_comment'> & Partial<Pick<TaskRow, 'iteration' | 'verification_root_id'
  | 'parent_task_id' | 'pipeline' | 'branch_name' | 'worktree_path' | 'deps' | 'updated_at' | 'merged_commit_sha' | 'base_branch'
  | 'integration_mode' | 'chain_step_id'>>;

/** All the tasks of a verification chain (same `verification_root_id`). */
export type ChainLookup = (rootId: string) => DepTask[];

/** The definition a `code` dependency's chain follows. */
export type DefinitionLookup = (dep: DepTask) => StoredPipelineDefinition;

/**
 * What a task or mission detail says of the card its mission waits on: these routes are listed and polled, so
 * they carry the tool and the clock only.
 */
export type PendingPermissionSummary = {
  kind: 'permission' | 'question';
  tool_name: string;
  /** When the oldest card was raised (ms). */
  since: number;
  /** When it is auto-denied (ms), or null when it never is. */
  expires_at: number | null;
  /** Time left before that deny, as of the response; null with `expires_at`. */
  remaining_ms: number | null;
  /** Cards of the mission waiting, the oldest one included. */
  count: number;
};

/** One step of the crew, in the pipeline's order. */
export type StepCrew = {
  step: string;
  kind: string;
  /** The agents that may run it: one, or every usable agent of its agent type (the least busy takes it). */
  agents: string[];
  /** Set for a person's step: who it waits for. */
  person?: StepAssignee;
  /** Run by an agent type: several agents may share the step. */
  agentType?: string;
};

export type StepAssignee = 'owner' | { user: string; };

/** A person a step waits for, as a card draws them: never their email. */
export type CrewPerson = {
  name: string | null;
  avatar_url: string | null;
  you: boolean;
};

/** Why a pipeline cannot run in a project: the first step an agent runs that resolves to no agent there. */
export type PipelineUnavailable = {
  step: string;
  kind: string;
  reason: 'no_agent';
}
/** The step's agent type has no agent in the project (or there is no
 *  project to look in). `agentType` is the pipeline's, never the caller's. */
| {
  step: string;
  kind: string;
  reason: 'no_agent_type';
  agentType: string;
} | {
  step: string;
  kind: string;
  reason: 'agent_elsewhere';
  agent: string;
} | {
  step: string;
  kind: string;
  reason: 'agent_other_repo';
  agent: string;
}
/** An agent the step falls to (its post's, or the task's own when the post
 *  is vacant) works outside the project's repository: never named, since it
 *  may be the request's own value. */
| {
  step: string;
  kind: string;
  reason: 'runner_other_repo';
}
/** The step template the step was made from no longer resolves for the
 *  pipeline's owner (`unresolvedTemplateStep`), whatever the project. */
| {
  step: string;
  kind: string;
  reason: 'template_unresolved';
};

export type PipelineRunStatus = {
  run: {
    run_id: string;
    pipeline_id: string;
    pipeline_name: string;
    started_at: number;
    input: unknown;
  };
  steps: Array<{
    step_id: string;
    task_id: string;
    title: string;
    agent: string;
    type: string;
    status: string;
    mission_id: string | null;
  }>;
};

/** A pipeline as the account the work is for sees it, null when it does not. */
export type PipelineLookup = (id: string) => StoredPipelineDefinition | null;

/** The project's default as it applies: `pipeline` when usable, else the refusal (both null when the project names none). */
export type ProjectDefaultPipeline = {
  pipeline: string | null;
  refusal: ProjectDefaultRefusal | null;
};

/**
 * Why the project's default cannot be used: gone or not seen by the account, the grouped merge (which gathers a
 * whole job, never a default), or a step no agent of the project can run.
 */
export type ProjectDefaultRefusal = {
  pipeline: string;
  reason: 'not_found';
} | {
  pipeline: string;
  reason: 'grouped';
} | {
  pipeline: string;
  reason: 'unavailable';
  unavailable: PipelineUnavailable;
};

export type ProjectRoles = Partial<Record<TaskRole, RoleSpec>>;

export declare class SeriesServiceError extends Error {
  readonly code: SeriesErrorCode;
  constructor(code: SeriesErrorCode, message: string);
}

/** `invalid` (400) or `not_found` (404). */
export type SeriesErrorCode = 'invalid' | 'not_found';

/**
 * A rule of a series as the routes, the CLI and the plugin facade list it: `plan_group` is `null` for a
 * series-wide rule, the group's name otherwise.
 */
export type SeriesRuleRow = SeriesFallbackRow & {
  plan_group: string | null;
};

export type FallbackRuleInput = {
  scope?: string;
  backend?: string | null;
  model?: string | null;
  apply?: boolean;
  group?: string | null;
};

/** Input validation guards of the tasks/roles routes. */
export type ScheduledAtCheck = {
  ok: true;
  value: number | null | undefined;
} | {
  ok: false;
  error: string;
};

export type Lineage = {
  id?: string;
  deps?: string | string[];
};

export type ReadTask = (id: string) => TaskRow | undefined;

/** `osTest`: the idea is closed but its coder reported an OS test still owed. */
export type TodoClosure = {
  todoId: number;
  progress: TodoClosureProgress;
  osTest?: true;
  landed?: number;
  total?: number;
  integrating?: string;
};

export type TodoClosureProgress = 'done' | 'analyzed' | 'partial';

/** Where a chain stopped on the iteration cap: its root and the root's block. */
export interface ChainCapHold {
  rootId: string;
  reason: string;
  /** What a person can do about it, for a caller that words its own reason. */
  wayOut: string;
  code: DaemonMessage;
}

export type CapContinuation = {
  ok: true;
  reviewId: string;
  repairId: string;
  iteration: number;
} | {
  ok: false;
  reason: string;
};

/** What `timon.kanban` holds. */
export interface SystemKanban {
  loadConfig: (agentName: string) => AgentConfig;
  /** Who would hold the role, WITHOUT creating anything. */
  previewRoleAgent: (slug: string, role: string, spec?: RoleSpecLike, opts?: Pick<RoleAgentOpts,
    'named' | 'avoid' | 'orchestratorRuns'>) => RoleAgentPreview | null;
  /** Task type → role the agent running it must hold. */
  roleForTaskType: (type: string) => string;
  /** True for a name already in NFC that follows the rule. */
  isValidAgentName: (name: string) => boolean;
  isRunning: (missionId: string) => boolean;
  listAgents: () => AgentSummary[];
  AttachmentError: typeof AttachmentError;
  AttachmentIdSchema: z.ZodType<string>;
  AttachmentUploadSchema: z.ZodType<{ name: string; data: string; mime?: string | undefined; }>;
  TaskIdSchema: z.ZodType<string>;
  TodoIdParamSchema: z.ZodType<number>;
  /** Response headers for a served file. */
  attachmentHeaders: (a: StoredAttachment, download: boolean) => Record<string, string>;
  attachmentStream: (a: StoredAttachment) => ReadStream;
  /**
   * Number of files per task for a whole board, inherited ones included, in one read of the root: a list of 2,500
   * tasks must not cost 2,500 `readdir`.
   */
  countTaskAttachments: (tasks: readonly {
    id: string;
    verification_root_id?: string | null;
  }[]) => Map<string, number>;
  /** True when the file existed. */
  deleteTaskAttachment: (taskId: string, attachmentId: string) => boolean;
  deleteTodoAttachment: (todoId: number, attachmentId: string) => boolean;
  getTaskAttachment: (taskId: string, attachmentId: string) => StoredTaskAttachment | null;
  getTodoAttachment: (todoId: number, attachmentId: string) => StoredTodoAttachment | null;
  /** The idea's files, oldest first. */
  listTodoAttachments: (todoId: number) => StoredTodoAttachment[];
  /** The public shape: no path. */
  publicTaskAttachment: (a: StoredTaskAttachment) => TaskAttachment;
  publicTodoAttachment: (a: StoredTodoAttachment) => TodoAttachment;
  /** Folders whose task no longer exists (deleted while the module was off, or an upload that raced a deletion). */
  purgeOrphanTaskAttachments: (taskExists: (taskId: string) => boolean) => string[];
  /** Same sweep for the ideas. */
  purgeOrphanTodoAttachments: (todoExists: (todoId: number) => boolean) => number[];
  /** Writes one file for `taskId`. */
  saveTaskAttachment: (taskId: string, input: AttachmentUpload) => StoredTaskAttachment;
  /** Same as `saveTaskAttachment`, for an idea the caller already checked it may see. */
  saveTodoAttachment: (todoId: number, input: AttachmentUpload) => StoredTodoAttachment;
  stageTodoAttachments: (todoId: number, missionId: string) => StoredTodoAttachment[];
  /**
   * What the agent of `task` works with: its own files, then those of its verification root (an iteration or a
   * review is a new task, the mockup was attached to the original).
   */
  taskAttachmentsWithInherited: (task: {
    id: string;
    verification_root_id?: string | null;
  }) => StoredTaskAttachment[];
  /** Drops a task's files when it is deleted. */
  watchTaskDeletions: () => () => void;
  watchTodoDeletions: () => () => void;
  /** Current view of the catalogue. */
  backendCatalog: () => CatalogBackend[];
  /** Records a person's decision on a pending approval, and re-arms the step's chain in the same transaction. */
  recordApprovalDecision: (approval: ChainApprovalRow, decision: ApprovalDecision, userId: string, comment: string | null) => boolean;
  APPROVAL_COMMENT_MAX: number;
  /** Whether a `full` code task may go DONE. */
  codeCloseRefusal: (task: TaskRow) => string | null;
  /**
   * The sha a `merge` task's DONE will carry: the one sent, else the stored one, else the full sha the merge guard
   * reads from the comment.
   */
  effectiveMergeSha: (task: TaskRow, sha: string | null | undefined, comment: string | null | undefined) => string | null;
  /** Whether a `merge` task may go DONE with `sha`. */
  mergeCloseRefusal: (task: TaskRow, sha: string | null) => string | null;
  /** Whether the task that opens a job's pull request (`landing = 'pr'`) may go DONE. */
  pullRequestCloseRefusal: (task: TaskRow) => string | null;
  /** Whether `sha` is in `baseBranch` of the repository at `repoPath`. */
  shaInBase: (repoPath: string | null, baseBranch: string | null, sha: string) => 'contained' | 'not_contained' | 'unknown';
  /** Where git can tell whether a task's sha landed: its worktree, else its repository (`taskRepoCwdOf`). */
  taskRepo: (task: TaskRow) => string | null;
  /** How long an agent's requeue of this task waits before dispatch. */
  agentRequeueDelayMs: (task: TaskState) => number;
  /** Why an AGENT may not set this task back to PENDING, or `null` when it may. */
  agentRequeueRefusal: (task: TaskState, correction: boolean) => string | null;
  /** The update changes the agent, the backend or the model of the task. */
  isCorrection: (task: Pick<TaskRow, 'agent_name' | 'backend_override' | 'model_override'>, body: RequeueCorrection) => boolean;
  PROJECT_TODO_LIST_DEFAULT_LIMIT: number;
  isTaskType: (v: unknown) => v is TaskType;
  normalizeTaskStatusInput: <T extends string | undefined>(status: T) => T;
  taskProjectOf: (task: Pick<TaskRow, 'project' | 'agent_name'>) => string | null;
  /**
   * The agent a request delegates AS, or `null` for a human or an operator (a session, a terminal without a
   * mission): no list applies to them.
   */
  delegatingAgent: (req: Request, claimedMission?: string | null) => string | null;
  /** The reason a PENDING task waits for, or null once it started or nothing holds it. */
  dispatchWaitOf: (task: Pick<TaskRow, 'id' | 'status'>, now?: number) => DispatchWait | null;
  /**
   * Backend + model a mission ran on: what the dispatcher froze on it (or a quota switch, a model change, the
   * account check wrote since), else its own agent's config.
   */
  missionLlm: (mission: Pick<MissionRow, 'agent_name' | 'backend_override' | 'model_override'>, cache?: TaskLlmCache) => {
    backend: BackendName;
    model: string | null;
  };
  /**
   * Who the dispatcher WILL hand the task to, read without seeding anything: the board and the creation warning
   * ask it of tasks no mission ran yet.
   */
  previewTaskRouting: (task: TaskRow) => TaskRouting;
  /** Backend + model ACTUALLY assigned to a task, for display (UI badge). */
  resolveTaskLlm: (task: TaskRow, cache?: TaskLlmCache, runner?: string) => {
    backend: BackendName;
    model: string | null;
  };
  startDispatcher: (intervalMs?: number) => () => void;
  /** Closes a person's step with what they handed over, checked against its output contract. */
  closeHumanStepWith: (row: ChainHumanStepRow, userId: string, output: unknown, now?: number) => {
    ok: true;
  } | {
    ok: false;
    reason: 'not_open';
  } | {
    ok: false;
    reason: 'invalid';
    issues: StepOutputIssue[];
  };
  /** The view of `row`, or null when its task or step can no longer be read. */
  humanStepView: (row: ChainHumanStepRow) => HumanStepView | null;
  /** May this person close the step? */
  mayCloseHumanStep: (user: {
    id: string;
    isSuperadmin: boolean;
  }, row: Pick<ChainHumanStepRow, 'assignee_user_id'>) => boolean;
  /**
   * What a person reads to judge their step: the last code task its chain closed before the step opened, and the
   * review that followed that code.
   */
  workBeforeHumanStep: (row: Pick<ChainHumanStepRow, 'task_id' | 'root_task_id'>) => {
    code: TaskRow | null;
    review: TaskRow | null;
  };
  /** Removes `project`'s adjustment of `pipelineId`: the project follows the pipeline again. */
  deleteProjectAdjustment: (project: string, pipelineId: string, viewer: DbViewer | null | undefined) => boolean;
  /** Every adjustment of `project` whose pipeline the viewer sees, each with its issues. */
  listProjectAdjustments: (project: string, viewer: DbViewer | null | undefined) => AdjustmentReport[];
  /**
   * Stores `input` as `project`'s whole adjustment of `pipelineId`, replacing the one before; only the fields that
   * differ from the pipeline are kept, and an adjustment left with none is removed.
   */
  putProjectAdjustment: (project: string, pipelineId: string, input: unknown, viewer: DbViewer | null | undefined,
    opts?: KanbanPipelineWriteOptions) => AdjustmentReport & {
    effective: StoredPipelineDefinition;
  };
  /** The adjustment of `pipelineId` in `project` (empty when none) and its issues. */
  readProjectAdjustment: (project: string, pipelineId: string, viewer: DbViewer | null | undefined) => AdjustmentReport & {
    effective: StoredPipelineDefinition | null;
  };
  /** The projects whose adjustment of `def` no longer fits it, each with why: what a pipeline's change reports. */
  unfitAdjustments: (def: StoredPipelineDefinition) => {
    project: string;
    issues: KanbanPipelineIssue[];
  }[];
  emitKanbanPipelineEvent: (event: RawKanbanPipelineEvent) => void;
  /** `invalid` (400): the body or the definition is refused, `issues` names each faulty field by its path. */
  KanbanPipelineError: typeof KanbanPipelineError;
  /** Creates a user pipeline owned by the viewer, at version 1. */
  createKanbanPipeline: (input: unknown, viewer: DbViewer | null | undefined, opts?: KanbanPipelineWriteOptions) => KanbanPipeline;
  /** Deletes a user pipeline. */
  deleteKanbanPipeline: (id: string, viewer: DbViewer | null | undefined) => void;
  /** A new user pipeline, owned by the viewer, from a built-in or from a user pipeline the viewer sees: same steps, a new id, version 1. */
  duplicateKanbanPipeline: (sourceId: string, input: unknown, viewer: DbViewer | null
    | undefined, opts?: KanbanPipelineWriteOptions) => KanbanPipeline;
  /** A pipeline by id, null when unknown or not visible to the viewer. */
  getKanbanPipeline: (id: string, viewer: DbViewer | null | undefined) => KanbanPipeline | null;
  /** Built-ins first (in their usual order), then the user pipelines the viewer sees, oldest first. */
  listKanbanPipelines: (viewer: DbViewer | null | undefined) => KanbanPipeline[];
  /** Changes the name and/or the steps of a user pipeline and increments its version. */
  updateKanbanPipeline: (id: string, input: unknown, viewer: DbViewer | null | undefined, opts?: KanbanPipelineWriteOptions) => KanbanPipeline;
  listRegisteredProofs: () => RegisteredProof[];
  listRegisteredStepKinds: () => RegisteredStepKind[];
  /** Creates a step template owned by the viewer, at version 1. */
  createStepTemplate: (input: unknown, viewer: DbViewer | null | undefined, opts?: KanbanStepTemplateWriteOptions) => KanbanStepTemplate;
  /** Deletes every version of a step template, refused while a stored pipeline uses one: the pipeline would no longer resolve. */
  deleteStepTemplate: (id: string, viewer: DbViewer | null | undefined) => void;
  /** A new template owned by the viewer, copied from a built-in or a template the viewer sees (its latest version): a new id, version 1. */
  duplicateStepTemplate: (sourceId: string, input: unknown, viewer: DbViewer | null
    | undefined, opts?: KanbanStepTemplateWriteOptions) => KanbanStepTemplate;
  /** A template by id (its latest version, or `version`), null when unknown or not visible to the viewer. */
  getStepTemplate: (id: string, viewer: DbViewer | null | undefined, version?: number | null) => KanbanStepTemplate | null;
  /** Built-ins first, then the latest version of every template the viewer sees. */
  listStepTemplates: (viewer: DbViewer | null | undefined) => KanbanStepTemplate[];
  /**
   * Writes a new version of a step template: the fields sent replace the current version's, the fields named in
   * `reset` go back to their default, the others are kept.
   */
  updateStepTemplate: (id: string, input: unknown, viewer: DbViewer | null | undefined, opts?: KanbanStepTemplateWriteOptions) => KanbanStepTemplate;
  /** Closing of a task: code gate, status transition, process stop. */
  closeTask: (getTask: ScopedTaskReader, task: TaskRow, status: 'DONE' | 'BLOCKED', opts: {
    doneComment?: string;
    blockedReason?: string;
    summary?: string;
    byPerson?: boolean;
  }) => void;
  /** A sha on a full-pipeline `code` task skips its review, releases its dependents and closes its idea. */
  mergedShaRefusal: (task: TaskRow, sha: string) => string | null;
  TodoIdSchema: z.ZodType<number>;
  /** The agent's working directory, `null` when it has none or cannot be read. */
  agentCwd: (agentName: string) => string | null;
  createTaskFromBody: (req: express.Request, body: TaskCreateBody, opts?: {
    silentReturn?: boolean;
  }) => {
    status: number;
    json: Record<string, unknown>;
  };
  parseTodoLink: (req: express.Request, raw: unknown) => {
    ok: true;
    value: number | null | undefined;
  } | {
    ok: false;
    status: number;
    body: ApiErrorBody | ForbiddenBody;
  };
  /**
   * A task carries the overrides a spawn would (permission level, backend, model, extra tools/MCP): it is a spawn
   * deferred to the dispatcher, so it takes the same guard.
   */
  taskOverrideDenied: (req: express.Request, body: TaskUpdateOverrides, agentName: string, reassigned?: TaskRow | null,
    current?: TaskRow | null) => string | null;
  isOwnMissionTask: (req: Request, taskId: string) => boolean;
  /** The task the caller's own mission runs, if its token is bound to one. */
  ownMissionTaskId: (req: Request) => string | null;
  KANBAN_PIPELINES_MANAGE: string;
  describeIssues: (issues: RouteIssue[]) => string;
  locatedIssues: (issues: KanbanPipelineIssue[], steps: unknown) => RouteIssue[];
  /** What a write judges beyond the shape: the backends the steps select, under the writer's own override grid (`pipelineLlmRefusal`). */
  writeOptions: (req: Request) => KanbanPipelineWriteOptions;
  /**
   * The project an agent belongs to: `cfg.project`, else its cwd's `…/projects/<slug>` marker, else the registered
   * project whose root holds that cwd (a folder outside the marker layout, macOS `~/Documents/<name>`).
   */
  agentProject: (agent: string, registry?: readonly RegisteredProject[]) => string | null;
  /** Why the caller may not write `task`, or null when it may. */
  crossProjectRefusal: (req: Request, task: TaskRow) => CrossProjectRefusal | null;
  /** Gives the database layer the agent's project of a task, so project sharing covers tasks with no `project` of their own. */
  installTaskProjectResolver: () => void;
  /** Sends the 403 and audits it when the caller may not write `task`. */
  rejectCrossProject: (req: Request, res: Response, task: TaskRow) => boolean;
  /** Why the caller may not do `action` on project `slug`, or null when it may. */
  projectRoleRefusal: (req: Request, slug: string | null, action: ProjectAction) => ProjectRoleRefusal | null;
  /** Sends the refusal of `projectRoleRefusal`; true when the request stops there. */
  rejectProjectRole: (req: Request, res: Response, slug: string | null, action: ProjectAction) => boolean;
  /** Sends the refusal of `taskLaunchRefusal`; true when the request stops there. */
  rejectTaskLaunch: (req: Request, res: Response, project: string | null | undefined, agentName: string | null | undefined) => boolean;
  /** The same, for a card: its own project, else its agent's. */
  rejectTaskProjectRole: (req: Request, res: Response, task: Pick<TaskRow, 'project' | 'agent_name'>, action: ProjectAction) => boolean;
  /** The proposal's outcome as the agent reads it; null when it is not a Kanban proposal. */
  kanbanProposalOutcome: (row: LayoutProposalRow, now?: number) => {
    id: string;
    kind: string;
    mission_id: string;
    status: KanbanProposalOutcome;
    target: 'pipeline' | 'step' | null;
    op: 'update' | 'create' | null;
    target_id: string | null;
    base_version: number | null;
    created_at: number;
    expires_at: number | null;
    decided_at: number | null;
    result: null;
  } | null;
  /** `POST /api/kanban/pipeline-proposals`: a mission's token only. */
  proposePipeline: (req: Request, raw: unknown) => ProposeReply;
  /** `POST /api/kanban/step-proposals`: a mission's token only. */
  proposeStepTemplate: (req: Request, raw: unknown) => ProposeReply;
  registerKanbanProposalKinds: () => void;
  /** Checks a DONE closing of `task` against its user pipeline step, if it has one. */
  checkStepClose: (req: Pick<express.Request, 'auth'>, task: TaskRow, input: {
    output: unknown;
    comment: string | null | undefined;
    verdict: string | null | undefined;
    mergedSha: string | null | undefined;
  }) => StepCloseCheck;
  /** The 400 body of a refused closing: `issues` beside the translated body, since `params` carries scalars only. */
  stepCloseErrorBody: (error: Extract<StepCloseCheck, {
    ok: false;
  }>['error']) => Record<string, unknown>;
  /**
   * The comment a checked review closing is stored with: its first line says the verdict the step's proof read, in
   * the plain form every reader of a review parses (`parseReviewVerdict`), whatever enum values the pipeline
   * chose.
   */
  withVerdictLine: (comment: string, verdict: 'pass' | 'changes_requested' | null) => string;
  /** The writer's own override grid judges the models a template selects. */
  stepTemplateWriteOptions: (req: Request) => KanbanStepTemplateWriteOptions;
  /** The creation body, or the 400 text. */
  parseTaskCreateBody: (raw: unknown) => {
    ok: true;
    value: TaskCreateBody;
  } | {
    ok: false;
    error: string;
  };
  /**
   * An unknown backend would be silently dropped at dispatch (`asBackendName` returns null) and the task would
   * start on the agent's config.
   */
  backendRefusal: (body: {
    backend_override?: string | null;
    fallback_backend_override?: string | null;
  }) => string | null;
  /**
   * The tasks that may link to one of `ids`, through `deps` or a verification chain, in the list order: what
   * `withDependents` needs instead of the whole table.
   */
  listLinkRows: (viewer: DbViewer | null, status: TaskStatus | undefined, ids: readonly string[]) => LinkRow[];
  /** The queue rail's tasks: those waiting or running, in the list order. */
  listQueuedTasks: (scope: TaskListScope) => TaskRow[];
  listScopedTaskHeads: (scope: TaskListScope) => TaskHead[];
  /** Every task of the scope, in the list order. */
  listScopedTasks: (scope: TaskListScope) => TaskRow[];
  /**
   * The board's window: every unfinished task, the closed ones whose chain still waits for a person's approval
   * (whatever their age: the board asks for it), the `limit` most recently closed ones the filter keeps, and every
   * closed task of a series one of those belongs to (a series graph opened from a card must see all its nodes).
   */
  listTaskWindow: (scope: TaskListScope, limit: number, filter: DoneWindowFilter) => {
    tasks: TaskRow[];
    doneTotal: number;
  };
  /** The `limit` cut of the list: every unfinished task first, in the list order, then the most recently closed ones. */
  listTasksCut: (scope: TaskListScope, limit: number) => {
    tasks: TaskRow[];
    total: number;
  };
  /** A body that only closes the task (DONE or BLOCKED, with its note). */
  isClosingOnly: (body: TaskUpdateBody) => boolean;
  /**
   * A strict body, or the 400 text: unknown fields named first (with the accepted ones, or the nested path they
   * sit in), then the first type error.
   */
  parseStrictBody: <S extends z.ZodType<unknown>>(schema: S, accepted: readonly string[], raw: unknown) => {
    ok: true;
    value: z.output<S>;
  } | {
    ok: false;
    error: string;
  };
  /** The update body, or the 400 text. */
  parseTaskUpdateBody: (raw: unknown) => {
    ok: true;
    value: TaskUpdateBody;
  } | {
    ok: false;
    error: string;
  };
  parseAttachSeriesBody: (raw: unknown) => {
    ok: false;
    error: string;
  } | {
    ok: true;
    value: {
      series?: string | undefined;
    };
  };
  parseMarkMergedBody: (raw: unknown) => {
    ok: false;
    error: string;
  } | {
    ok: true;
    value: {
      sha?: unknown;
      comment?: string | undefined;
    };
  };
  parseTaskCloseBody: (raw: unknown) => {
    ok: false;
    error: string;
  } | {
    ok: true;
    value: {
      id?: string | undefined;
      mission_id?: string | undefined;
      outcome?: unknown;
      comment?: string | undefined;
      reason?: string | undefined;
      blocked_reason?: string | undefined;
      verdict?: unknown;
      merged_sha?: unknown;
      summary?: unknown;
      output?: unknown;
    };
  };
  parseTaskContinueBody: (raw: unknown) => {
    ok: false;
    error: string;
  } | {
    ok: true;
    value: Record<string, never>;
  };
  parseTaskRetryBody: (raw: unknown) => {
    ok: false;
    error: string;
  } | {
    ok: true;
    value: {
      agent_name?: string | undefined;
      backend_override?: string | undefined;
      model_override?: string | undefined;
    };
  };
  CORE_FIELDS: ReadonlySet<string>;
  /** One PATCH of an idea: its core `fields`, plus whatever of `body` the registered extensions own. */
  patchTodo: (existing: ProjectTodoRow, fields: TodoCoreFields, body: Readonly<Record<string, unknown>>) => ProjectTodoRow | undefined;
  publishTodoChanged: (row: ProjectTodoRow) => void;
  /**
   * The ideas with their links, their number of attached files and their landing: one query each and one read of
   * the attachments root, whatever the length of the list.
   */
  withLinks: <T extends ProjectTodoRow>(rows: readonly T[], viewer: DbViewer | null | undefined) => Array<T & TodoExtras>;
  withLinksOne: <T extends ProjectTodoRow>(row: T, viewer: DbViewer | null | undefined) => T & TodoExtras;
  /**
   * The link is authoritative, not the status: an idea set back to `open` by a PATCH would stay promoted, and a
   * second promotion would orphan the first task.
   */
  alreadyPromoted: (item: ProjectTodoRow) => PromotionRefusal | null;
  /** `createTask` returns the status and body of the creation (201 = made). */
  promoteTodoItem: (item: ProjectTodoRow, viewer: DbViewer | null | undefined, requestedProject: string
    | undefined, createTask: (spec: PromotionTaskSpec) => PromotionRefusal & {
    json: {
      task?: unknown;
    };
  }) => PromotionOutcome;
  /** Who answers for a project: its own orchestrator, else the cross-project one. */
  orchestratorForProject: (slug: string | null | undefined) => string | null;
  /** A DONE `code` task whose chain has not landed: a `code` task depending on it still waits. */
  codeAwaitsMerge: (dep: DepTask, listChain: ChainLookup, definitionOf?: DefinitionLookup) => boolean;
  /**
   * Whether the mission, or one it was delegated or forked from, runs or ran a Kanban task: a task must not gain
   * through a child of its own what it is refused itself.
   */
  missionComesFromTask: (missionId: string) => boolean;
  /** "System" mission used as the source of the messages emitted by the orchestrator itself (not by an agent). */
  systemMissionId: () => string;
  /**
   * Every waiting mission's summary, in one pass over the cards: the task list looks up each running task here
   * instead of scanning every card per task.
   */
  pendingPermissionSummaries: (now?: number) => Map<string, PendingPermissionSummary>;
  /**
   * The crew as the account `owner` reads it (the planner card, a project's default pipeline): a person's step
   * names who it waits for, `owner` itself as "you"; a disabled or unknown account is nobody in particular.
   */
  accountCrew: (definition: StoredPipelineDefinition, project: string | null, owner: string | null) => Array<Omit<StepCrew, 'person'> & {
    person?: CrewPerson;
  }>;
  /** One line per issue, `output.<field>: <message>`, for an error text. */
  describeStepOutputIssues: (issues: readonly StepOutputIssue[]) => string;
  /**
   * The project a pipeline is judged against when the caller names none: the project of the entry step's named
   * agent, since the root runs there.
   */
  pipelineProjectFor: (definition: StoredPipelineDefinition, project: string | null) => string | null;
  /** Why `definition` cannot run in `project`, or null when it can. */
  pipelineUnavailable: (definition: StoredPipelineDefinition, project: string | null, launcher?: string | null) => PipelineUnavailable | null;
  /**
   * Whether a task created on `agentName`, in `project` when the request names one, can run `definition`, and the
   * project it runs it in: the rule POST /api/tasks applies, and the one the task form's list asks for (`GET
   * /api/kanban/pipelines?agent=`), so what the form offers is what the creation accepts.
   */
  taskPipelineAvailability: (definition: StoredPipelineDefinition, project: string | null, agentName: string | null) => {
    project: string | null;
    unavailable: PipelineUnavailable | null;
  };
  createPipeline: (input: {
    name: string;
    description?: string | null;
    definition: PipelineDefinition;
    ownerUserId?: string | null;
    pluginId?: string | null;
  }) => Pipeline;
  deletePipeline: (id: string) => void;
  getPipeline: (id: string) => Pipeline | null;
  /** `viewer`: whose status it is. */
  getRunStatus: (runId: string, viewer?: DbViewer | null) => PipelineRunStatus | null;
  listPipelines: () => Pipeline[];
  /** The registered projects a pipeline works on: its steps' agents' projects. */
  pipelineProjects: (p: Pick<Pipeline, 'definition'>) => {
    projects: string[];
    unscoped: boolean;
  };
  pipelineRunVisibleTo: (run: Pick<PipelineRunRow, 'id' | 'owner_user_id'>, viewer: DbViewer | null | undefined) => boolean;
  /**
   * Who sees a pipeline: its owner, every account for a shared system row (owner NULL, the seeded `feature-flow`),
   * and a `pipelines:read:all` holder.
   */
  pipelineVisibleTo: (p: Pick<Pipeline, 'owner_user_id' | 'definition'>, viewer: DbViewer | null | undefined) => boolean;
  /** Who may change or delete it: its owner. */
  pipelineWritableBy: (p: Pick<Pipeline, 'owner_user_id' | 'definition'>, viewer: DbViewer | null | undefined) => boolean;
  /** `ownerUserId`: whose tasks the run opens; absent = they inherit an owner as any task does. */
  runPipeline: (id: string, input?: Record<string, unknown>, opts?: {
    ownerUserId?: string | null;
    pluginId?: string;
  }) => PipelineRunResult;
  /** Seeds a standard `feature-flow` pipeline if the table is empty. */
  seedBundledPipelines: () => void;
  updatePipeline: (id: string, fields: {
    name?: string;
    description?: string | null;
    definition?: PipelineDefinition;
  }) => Pipeline;
  /** Starts the sweeps; returns their stop. */
  startPluginJobSteps: (intervalMs?: number) => () => void;
  automationOriginOf: (req: Request) => AutomationOrigin;
  emitAutomationEvent: (event: RawAutomationEvent) => void;
  /** `null` when the stored value is the default, so a row only carries a deviation. */
  preambleToStore: (mode: PreambleMode | null | undefined) => PreambleMode | null;
  /** The project's default for the account `see` reads as: usable, refused, or none. */
  projectDefaultPipeline: (project: string | null | undefined, see: PipelineLookup) => ProjectDefaultPipeline;
  /** The projects whose stored default is each pipeline, by pipeline id, slugs sorted: told on the Pipelines page and before a deletion. */
  projectsByDefaultPipeline: () => Map<string, string[]>;
  /** The lookup of a request's viewer: what the person or agent writing the setting sees. */
  viewerPipelineLookup: (viewer: DbViewer | null | undefined) => PipelineLookup;
  announceProjectUpdated: (slug: string, changed: readonly string[], origin: ProjectEventOrigin) => void;
  /** A refusal the route turns into `status` with `message` as the error. */
  TodoExtensionError: typeof TodoExtensionError;
  /** PATCH keys some extension owns right now: what a write may carry beyond the core. */
  todoExtensionFields: () => Set<string>;
  TODO_PROGRESSES: readonly ['todo', 'analyzed', 'partial', 'to_test', 'done'];
  TODO_URGENCIES: readonly ['critical', 'bug', 'minor', 'idea'];
  parseTodoProgress: (v: unknown) => TodoProgress | undefined;
  parseTodoUrgency: (v: unknown) => TodoUrgency | undefined;
  /** Project meta (DB). Transition fallback: if not migrated yet, reads the meta.json, persists it in the DB, and returns the result. */
  readMeta: (slug: string) => ProjectMeta;
  readRoles: (slug: string) => ProjectRoles;
  SeriesParamSchema: z.ZodType<{ id: string; }>;
  SeriesServiceError: typeof SeriesServiceError;
  clearSeriesFallbackRule: (seriesId: string, scope: string, rawGroup?: unknown) => SeriesRuleRow[];
  clearSeriesRoleChoice: (seriesId: string, rawScope: string, rawGroup?: unknown) => SeriesRuleRow[];
  listSeriesFallbackRules: (seriesId: string) => SeriesRuleRow[];
  /** Backend/model per task type FOR THIS SERIES — the planner's per-role picks. */
  listSeriesRoleChoices: (seriesId: string) => SeriesRuleRow[];
  /**
   * `:id` accepts the id of the series, the one of the mission that pilots it, or `current` (resolved from the
   * caller's `X-TIMON-Mission`).
   */
  resolveSeriesId: (param: string, currentMission: string | undefined) => string | null;
  /** Whether a caller may read or steer a series. */
  seriesVisibleTo: (viewer: DbViewer | null, seriesId: string) => boolean;
  /** Sets a fallback rule — and APPLIES it, unless `apply: false`. */
  setSeriesFallbackRule: (seriesId: string, body: FallbackRuleInput) => Promise<{
    series_id: string;
    fallbacks: SeriesRuleRow[];
    applied: {
      backend: string;
      model: string | null;
    } | null;
    apply_error?: string;
  }>;
  setSeriesRoleChoice: (seriesId: string, raw: unknown) => SeriesRuleRow[];
  settingInt: (key: string) => number;
  /** Runs the follow-up chain of a closed task: review/merge/iteration, then doc, then end-of-batch recap. */
  runTaskChain: (taskId: string) => Promise<void>;
  startTaskChain: () => () => void;
  /** Acceptable shape for a worktree base. */
  isPlausibleGitRef: (ref: string) => boolean;
  /** Flags a suspicious scheduling WITHOUT refusing it. */
  checkScheduledAtPlausibility: (value: number | null | undefined, now: number) => string | null;
  /** Validates `body.scheduled_at`. */
  validateScheduledAt: (raw: unknown) => ScheduledAtCheck;
  taskBaseInUse: (id: string) => boolean;
  /** Validate a named base before it reaches a checkout or a follow-up task. */
  taskIntegrationBaseRefusal: (task: Lineage & Pick<TaskRow, 'project' | 'agent_name' | 'title'> & Partial<Pick<TaskRow,
    'integration_mode' | 'base_ref' | 'landing' | 'series_id'>>, base: string, read?: ReadTask) => string | null;
  /** The origin of an HTTP write. */
  taskOriginFromRequest: (req: Request) => WriteOrigin;
  withTaskOrigin: <T>(origin: WriteOrigin, fn: () => T) => T;
  /** Project slug of a task, in order of precedence: 1. */
  taskProjectSlug: (task: {
    project?: string | null;
  }, cfg: {
    project?: string | null;
    cwd?: string | null;
  } | null | undefined) => string | null;
  /** A registered project must agree with the checkout before its roles can use it. */
  taskWorkspaceRefusal: (task: Pick<TaskRow, 'project' | 'agent_name'>, cwd: string | null, source?: 'agent' | 'worktree') => string | null;
  applyTodoClosure: (task: TaskRow) => TodoClosure[];
  TODO_LANDING_STATES: readonly ['branch', 'pending', 'open', 'merged', 'closed'];
  /** The origin of an HTTP write. */
  todoOriginFromRequest: (req: Request) => WriteOrigin;
  withTodoOrigin: <T>(origin: WriteOrigin, fn: () => T) => T;
  /** The project a mission works for: its task's, else the registered project holding its own working directory, else its agent's. */
  missionProjectOf: (mission: MissionRow) => string | null;
  /** A caller who is exempt from these checks. */
  isPrivilegedCaller: (req: Request) => boolean;
  /**
   * A backend picked now for the dispatcher to run LATER, with nobody asked at that moment: a task's own fallback,
   * a series' role or fallback rule.
   */
  llmChoiceRefusal: (choice: {
    backend?: unknown;
    model?: unknown;
  }, authority: OverrideAuthority, label: string) => string | null;
  /** Who is calling, for the refusal functions below. */
  overrideAuthority: (req: Request) => OverrideAuthority;
  scopedDb: (viewer: DbViewer | null) => {
    listActiveMissions: (endedSince: number) => ActiveMissionRow[];
    getMission: (id: string) => MissionRow | undefined;
    readableMissionIds: (ids: readonly string[]) => Set<string>;
    getTask: (id: string) => TaskRow | undefined;
    findTasksByIdPrefix: (prefix: string) => TaskRow[];
    listNotifications: (opts?: {}) => NotificationRow[];
    getNotification: (id: string) => NotificationRow | undefined;
    listActiveNotifications: (type?: NotificationType) => NotificationRow[];
    dismissAllNotifications: (type?: NotificationType) => number;
    countActiveNotificationsSummary: () => {
      total: number;
    };
    listProjectTodo: (opts?: {
      project?: string | undefined;
      status?: ProjectTodoStatus | undefined;
      limit?: number | undefined;
      landing?: TodoLandingState | undefined;
      urgency?: TodoUrgency | undefined;
      urgencies?: readonly ProjectTodoUrgencyKey[] | undefined;
      progress?: TodoProgress | undefined;
      ids?: readonly number[] | undefined;
    }) => ProjectTodoRow[];
    getProjectTodo: (id: number) => ProjectTodoRow | undefined;
    countOpenProjectTodo: () => number;
    countProjectTodo: (opts?: {
      project?: string | undefined;
      landing?: TodoLandingState | undefined;
      urgency?: TodoUrgency | undefined;
      urgencies?: readonly ProjectTodoUrgencyKey[] | undefined;
      progress?: TodoProgress | undefined;
      ids?: readonly number[] | undefined;
    }) => ProjectTodoCounts;
    insertProjectTodo: (t: {
      text: string;
      project?: string | null;
      notes?: string | null;
      author?: string | null;
      ownerUserId?: string | null;
      urgency?: TodoUrgency | null;
      progress?: TodoProgress;
    }) => ProjectTodoRow;
    enqueueMessage: (m: {
      id: string;
      fromMission: string;
      fromAgent: string;
      toAgent: string;
      toMission?: string | null;
      kind?: MessageKind;
      payload: string;
      inReplyTo?: string | null;
      ownerUserId?: string | null;
      traceId?: string | null;
      remoteOrigin?: RemoteOrigin | null;
      askedBy?: AskedBy | null;
    }) => AgentMessageRow;
    getWorkflow: (id: string) => WorkflowRow | undefined;
    listWorkflowRuns: (workflowId: string) => WorkflowRunRow[];
    getWorkflowRun: (id: string) => WorkflowRunRow | undefined;
  };
  /**
   * The cap hold of the chain `task` belongs to: its root sits BLOCKED on `verification_cap_reached`, or on a loop
   * of a user pipeline past its bound (`chain_loop_bound_reached`).
   */
  chainCapHold: (task: Pick<TaskRow, 'id' | 'type' | 'verification_root_id' | 'status' | 'blocked_reason'
    | 'blocked_reason_code'>, getTask?: (id: string) => TaskRow | undefined) => ChainCapHold | null;
  /**
   * One more round for a chain held on its review cap, granted by a person: the repair the latest refused review
   * asks for, on the chain's branch and with that review's feedback, as if the cap had been one higher.
   */
  continueCappedChain: (rootId: string) => CapContinuation;
  /** Run by the board when it starts: an install without it has no task to hand back. */
  sweepBlockedTasksAtBoot: () => void;
  /** The origin of an HTTP write. */
  writeOriginFromRequest: (req: Request) => WriteOrigin;
  /** Whether the board itself runs: the package may be off or uninstalled, the rules above stay. */
  boardOn: () => boolean;
  /** The rows the board reads and writes itself, by name: never the whole store. */
  db: {
    getTask: (id: string, viewer?: DbViewer | null) => TaskRow | undefined;
    updateTaskStatus: (id: string, status: TaskStatus, opts?: {
      blockedReason?: string | null;
      blockedReasonCode?: DaemonMessage | null;
      doneComment?: string | null;
      byPerson?: boolean;
    }) => void;
    setTaskStepOutput: (taskId: string, stepId: string, output: Record<string, unknown>) => void;
    getTaskStepOutput: (taskId: string) => {
      step_id: string;
      output: Record<string, unknown>;
    } | undefined;
    getChainApproval: (id: string) => ChainApprovalRow | undefined;
    chainApprovalOfTask: (taskId: string) => ChainApprovalRow | undefined;
    publicationApprovalOfTask: (taskId: string) => ChainApprovalRow | undefined;
    listPendingChainApprovals: () => ChainApprovalRow[];
    getHumanStep: (id: string) => ChainHumanStepRow | undefined;
    humanStepOfTask: (taskId: string) => ChainHumanStepRow | undefined;
    listPendingHumanSteps: () => ChainHumanStepRow[];
    listChainSteps: (rootId: string) => TaskRow[];
    gateDefinitionOf: (dep: {
      id: string;
      pipeline?: string | null;
    }) => StoredPipelineDefinition;
    updateTask: (id: string, fields: {
      title?: string | null;
      description?: string | null;
      agentName?: string | null;
      priority?: number | null;
      deps?: string[] | null;
      scheduledAt?: number | null;
      clearScheduledAt?: boolean;
      extraSkills?: string[] | null;
      extraMcpServers?: string[] | null;
      extraAllowedTools?: string[] | null;
      type?: TaskType | null;
      backendOverride?: string | null;
      modelOverride?: string | null;
      fallbackBackendOverride?: string | null;
      fallbackModelOverride?: string | null;
      clearFallback?: boolean;
      reasoningEffort?: string | null;
      permissionModeOverride?: string | null;
      clearPermissionMode?: boolean;
      preamble?: string | null;
    }) => void;
    getTaskByMission: (missionId: string) => TaskRow | undefined;
    deleteTask: (id: string, opts?: {
      chain?: boolean;
      canDelete?: (task: TaskRow) => boolean;
    }) => TaskDeleteOutcome;
    setTaskMergedSha: (id: string, sha: string | null) => void;
    appendTaskDoneComment: (id: string, text: string) => void;
    resetTaskRequeues: (id: string) => void;
    recordManualRetry: (id: string) => void;
    deferTask: (id: string, until: number) => void;
    setTaskBaseBranch: (id: string, base: string) => void;
    getIntegrationById: (id: string) => IntegrationRow | undefined;
    listIntegrationsBySeries: (seriesId: string) => IntegrationRow[];
    setTaskTodoId: (id: string, todoId: number | null) => void;
    verificationChainLookup: () => (rootId: string) => TaskRow[];
    seriesIdForMission: (missionId: string) => string | null;
    seriesPilotMission: (seriesId: string) => string | null;
    listTaskLineage: (taskId: string) => TaskRow[] | undefined;
    attachTasksToSeries: (taskIds: readonly string[], seriesId: string, pilotMissionId: string) => number;
    getMissionRunner: (id: string) => MissionRunnerRow | undefined;
    getLayoutProposal: (id: string) => LayoutProposalRow | undefined;
    getPipelineRun: (runId: string) => PipelineRunRow | undefined;
    getProjectRow: (slug: string) => ProjectRow | undefined;
    getProjectTodo: (id: number, viewer?: DbViewer | null) => ProjectTodoRow | undefined;
    deleteProjectTodo: (id: number) => boolean;
    getUserById: (id: string) => UserRow | undefined;
  };
}
