/**
 * System area `workflows`: the engine that runs a workflow, and what is stored
 * of each. They stay in the daemon: stopping an agent cancels its runs, and
 * plugins start and follow runs too (`ctx.workflows`). A read made for somebody
 * goes through `visibleTo`: a workflow they may not see answers like a missing one.
 */
import type { z } from 'zod';
import type { ApiErrorBody } from '../src/contract/api-error.js';
import type { EntryNode } from '../src/contract/automation.js';
import type { SpanRow, SpanSummary, WorkflowRow, WorkflowRunNodeRow, WorkflowRunRow, WorkflowVersionRow } from './rows.js';
import type { DbViewer, ScriptPin, TriggerRow } from './shared.js';

export type WorkflowsViewer = DbViewer | null;

export type WorkflowDefinition = {
  schemaVersion: 1;
  nodes: {
    id: string;
    type: string;
    config: Record<string, unknown>;
    label?: string | undefined;
    position?: { x: number; y: number; } | undefined;
  }[];
  edges: {
    id: string;
    from: string;
    fromPort: string;
    to: string;
    toPort: string;
    condition?: string | null | undefined;
    loop?: boolean | undefined;
    maxIterations?: number | undefined;
  }[];
  variables: { name: string; type: 'string' | 'number' | 'boolean' | 'json'; default?: unknown; }[];
  settings: {
    maxParallel: number;
    onError: 'fail' | 'continue';
    overlap: 'skip' | 'parallel' | 'queue';
    browserProfileId?: string | null | undefined;
    timeoutMs?: number | undefined;
    maxCostUsd?: number | undefined;
  };
};

export type WorkflowNodeTrigger = {
  node_id: string;
  trigger_id: string;
  name: string;
  source: TriggerRow['source'];
  enabled: boolean;
  slug: string | null;
  /** The native webhook route, for the sender to call. */
  url: string | null;
  has_secret: boolean;
  next_run_at: number | null;
  last_run_at: number | null;
};

export type NativeBinding = {
  trigger_id: string;
  name: string;
  source: string;
  slug: string | null;
  enabled: boolean;
  node_id: string;
};

export type WorkflowIssue = {
  message: string;
  nodeId?: string;
  edgeId?: string;
};

export type NodeSpec = {
  type: string;
  ports: {
    in?: string[];
    out: string[];
  };
  configSchema: z.ZodType<unknown>;
};

export type NodeLike = {
  id: string;
  type: string;
  config: Record<string, unknown>;
};

export type ScriptWorkflow = Pick<WorkflowRow, 'id' | 'slug' | 'project'>;

/**
 * How each group of nodes is approved: - `strict`: as its files are now, or with the approval it already had
 * when they cannot be read today; otherwise the save is refused, naming the node; - `loose`: the same, but a
 * node that cannot be read is left unapproved (a draft is work in progress: its runs are refused until it can
 * be); - `keep`: only the approval it already had (a published node the person did not touch keeps running as
 * approved, and is not re-approved).
 */
export type ScriptPinning = {
  strict?: ReadonlyArray<NodeLike>;
  loose?: ReadonlyArray<NodeLike>;
  keep?: ReadonlyArray<NodeLike>;
};

export type WorkflowProposal = {
  id: string;
  workflow_id: string;
  mission_id: string;
  definition: WorkflowDefinition;
  rationale: string;
  created_at: number;
};

/** What `timon.workflows` holds. */
export interface SystemWorkflows {
  /** The workflows and the runs this caller may see. */
  visibleTo: (viewer: WorkflowsViewer) => {
    listWorkflows: () => WorkflowRow[];
    getWorkflow: (id: string) => WorkflowRow | undefined;
    listWorkflowRuns: (id: string) => WorkflowRunRow[];
    getWorkflowRun: (id: string) => WorkflowRunRow | undefined;
  };
  /** The rows themselves, for a caller already checked and for the jobs. */
  store: {
    listSpanSummariesByRun: (runId: string, limit: number) => {
      spans: SpanSummary[];
      total: number;
      truncated: boolean;
    };
    getRunSpan: (runId: string, spanId: string) => SpanRow | undefined;
    insertWorkflow: (row: WorkflowRow) => void;
    getWorkflow: (id: string, viewer?: DbViewer | null) => WorkflowRow | undefined;
    updateWorkflow: (id: string, fields: Partial<Pick<WorkflowRow, 'name' | 'description' | 'project' | 'draft' | 'enabled'
      | 'agent_name'>>, viewer?: DbViewer | null) => WorkflowRow | undefined;
    deleteWorkflow: (id: string, viewer?: DbViewer | null) => boolean;
    insertWorkflowVersion: (row: WorkflowVersionRow) => void;
    nextWorkflowVersion: (workflowId: string) => number;
    getWorkflowVersion: (workflowId: string, version: number) => WorkflowVersionRow | undefined;
    getWorkflowRun: (id: string, viewer?: DbViewer | null) => WorkflowRunRow | undefined;
    listWorkflowRuns: (workflowId: string, viewer?: DbViewer | null) => WorkflowRunRow[];
    listWorkflowRunNodes: (runId: string) => WorkflowRunNodeRow[];
  };
  /** Serves the triggers' `workflow` action until the package unloads; without it, a trigger says the action is unavailable. */
  serveTriggerAction: () => void;
  /** Product entry point: all manual and automatic runs have their own pilot. */
  startRun: (workflowId: string, opts: {
    trigger: unknown;
    input?: unknown;
    draft?: boolean;
    ownerUserId?: string | null;
    queued?: boolean;
    supervised?: boolean;
    reservedRunId?: string;
  }) => WorkflowRunRow;
  /** `kill` lets a caller that stops the missions itself record each outcome instead of signalling a process twice. */
  cancelRun: (runId: string, kill?: (missionId: string) => unknown) => boolean;
  answerWorkflowHuman: (runId: string, nodeId: string, answer: string) => boolean;
  completeWorkflowNode: (runId: string, nodeId: string, output: unknown, route?: string) => boolean;
  completeWorkflowTurn: (missionId: string, payload: unknown) => void;
  failWorkflowMission: (missionId: string, error: string) => void;
  reconcile: () => Promise<void>;
  /**
   * One check at a time, run after the current event tick: a burst of task events (a chain creating its next step)
   * asks for one more pass, not ten.
   */
  scheduleKanbanPipelineCheck: () => void;
  provisionInlineWorkflowAgents: (slug: string, definition: WorkflowDefinition) => void;
  removeInlineWorkflowAgents: (slug: string, definitions: WorkflowDefinition[]) => void;
  abortPluginExecutors: (runId?: string) => void;
  /** Resolves once the providers shipped as plugins are registered, and those being restored are back; at once when none is expected. */
  whenProvidersLoaded: () => Promise<void>;
  /** Seeds the architect from the main agent's resolved configuration. */
  seedWorkflowArchitect: () => void;
  /** The assigned agent, or an explicit refusal: a run or a chat can only start on a piloted workflow. */
  ensureWorkflowCoordinator: (workflow: WorkflowRow) => string;
  /** Deleting a workflow stops its pilot missions and drops their pending reports; the agent itself stays. */
  removeWorkflowCoordinator: (workflowId: string) => void;
  /** Agents created per workflow before 20/10/2026; their missions end with them. */
  purgeLegacyWorkflowCoordinators: () => number;
  /** Delivery belongs to workflows even when Kanban and its wake loop are disabled. */
  flushWorkflowReports: () => Promise<void>;
  armWorkflowTriggers: (workflowId: string) => void;
  /** The workflow is switched off: plugin rows go, façade triggers stand down (they return with the switch). */
  disarmWorkflowTriggers: (workflowId: string) => void;
  /** The workflow is deleted: nothing of it may fire again. */
  dropWorkflowTriggers: (workflowId: string) => void;
  /** Validation only, before a version is frozen: the same refusals as the sync, nothing written. */
  checkWorkflowTriggers: (workflow: WorkflowRow, definition: WorkflowDefinition) => void;
  /**
   * Boot: every published workflow re-syncs its façade triggers (idempotent) and the rows the retired engine kept
   * for schedule, webhook and event nodes go.
   */
  migrateLegacyWorkflowTriggers: () => void;
  /** Plugin trigger rows are reconciled and queued runs started; the native schedules tick on their own. */
  tickWorkflowTriggers: (_now?: number, _supervised?: boolean) => void;
  /** One lifecycle owned by the bundled workflows module. */
  startPluginWorkflowTriggers: (supervised?: boolean) => () => Promise<void>;
  /** The façade triggers of a workflow, one per published entry node. */
  workflowNodeTriggers: (workflowId: string) => WorkflowNodeTrigger[];
  nativeBindings: (workflowId: string) => NativeBinding[];
  /** Entry nodes of the PUBLISHED version — the one a trigger launches. */
  entryNodes: (workflowId: string) => EntryNode[];
  /**
   * The API body of a refused publish or run: one readable sentence, never a raw zod dump, plus the per-node list
   * when validation is the cause.
   */
  describeWorkflowError: (error: unknown) => ApiErrorBody & {
    issues?: WorkflowIssue[];
  };
  parseWorkflowDefinition: (value: unknown) => WorkflowDefinition;
  parseWorkflowDraft: (value: unknown) => WorkflowDefinition;
  /** Only for immutable versions previously admitted at publication/run creation. */
  parseStoredWorkflowDefinition: (value: unknown) => WorkflowDefinition;
  /** A stored draft, read back without the expression check: a workflow saved before a pattern became refused must stay deletable. */
  parseStoredWorkflowDraft: (value: unknown) => WorkflowDefinition;
  /**
   * A node type's config as a JSON schema, for an agent writing a workflow (`workflow_node_types`): the shape the
   * daemon validates against.
   */
  nodeConfigJsonSchema: (spec: NodeSpec) => Record<string, unknown> | undefined;
  /** Syntax remains recognisable after unload, so saved drafts can still be edited. */
  pluginNodeReference: (type: string) => {
    kind: 'trigger' | 'executor';
    id: string;
    pluginId: string;
  } | undefined;
  workflowNodeSpecs: () => NodeSpec[];
  /** The whole of a third-party package: its host API (`ctx.router`), and every surface it declares. */
  thirdPartyPluginVisible: (viewer: DbViewer | null | undefined, id: string) => boolean;
  /**
   * Publish refuses what the run would refuse, naming the node (a `ZodError` so `describeWorkflowError` hands the
   * builder its per-node issues).
   */
  assertHttpNodesAllowed: (nodes: ReadonlyArray<{
    id: string;
    type: string;
    config: Record<string, unknown>;
  }>, ownerUserId: string | null) => void;
  /**
   * Publish refuses what the run would refuse, naming the node (a `ZodError` so `describeWorkflowError` hands the
   * builder its per-node issues).
   */
  assertScriptNodesAllowed: (nodes: ReadonlyArray<NodeLike>, ownerUserId: string | null) => void;
  /** Ids of the script nodes of `next` that `previous` does not hold as they are (added, or config changed). */
  changedScriptNodes: (next: ReadonlyArray<NodeLike>, previous: ReadonlyArray<NodeLike> | null | undefined) => string[];
  /** Records the approvals a person gives by saving, publishing or re-approving the workflow; what no group names is dropped. */
  pinWorkflowScripts: (workflow: ScriptWorkflow, groups: ScriptPinning, now?: number) => ScriptPin[];
  deleteWorkflowScriptPins: (workflowId: string) => void;
  /** Why `ownerUserId` may not run a script node, or `null`. */
  scriptNodeDenied: (ownerUserId: string | null) => string | null;
  SCRIPT_NODE_AGENT_REFUSAL: string;
  importAgent: (name: string, ownerUserId?: string | null) => WorkflowRow;
  /** The pilot is the caller's choice, else the first step's agent that exists. */
  importPipeline: (id: string, ownerUserId?: string | null, agentName?: string, viewer?: DbViewer | null) => WorkflowRow;
  convertRoutine: (id: string, ownerUserId?: string | null) => WorkflowRow;
  /** A card route's body split into its `message` and the rest, which the route's own schema then checks as before. */
  splitCardMessage: (raw: unknown) => {
    ok: true;
    message: string | null;
    rest: Record<string, unknown>;
  } | {
    ok: false;
    defect: string;
  };
  /** Validates a complete definition, stores it under `proposal:<workflow_id>:<mission_id>`, and publishes on the bus. */
  proposeWorkflow: (workflowId: string, missionId: string, definition: unknown, rationale: unknown, message?: string | null) => WorkflowProposal;
  listWorkflowProposals: (workflowId: string) => WorkflowProposal[];
  /** Replaces the draft only. */
  acceptWorkflowProposal: (workflowId: string, pid: string, check?: (definition: WorkflowDefinition, workflow: WorkflowRow) => void) => WorkflowRow;
  rejectWorkflowProposal: (workflowId: string, pid: string) => void;
}
