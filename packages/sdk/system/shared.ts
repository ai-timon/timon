import type { ChildProcess, SpawnOptions, SpawnSyncOptionsWithStringEncoding } from 'node:child_process';
import type { PluginAccountLinkEndReason } from '../src/contract/account-links.js';
import type { AutomationOrigin } from '../src/contract/automation.js';
import type { BrowserAnnotationMetadata } from '../src/contract/browser-annotations.js';
import type { BrowserRecordingMetadata } from '../src/contract/browser-recordings.js';
import type { MissionTitleOrigin, MissionTitleSource, PluginTurnQuota } from '../src/contract/missions.js';
import type { ProjectEventOrigin } from '../src/contract/origin.js';
import type { TaskType } from '../src/contract/tasks.js';
import type { CatalogModel } from '../src/provider/catalog-model.js';
import type { UnverifiedSubject } from '../src/provider/provider-declarations.js';
import type { ReasoningControl } from '../src/provider/reasoning-control.js';
import type { BackendCapabilities, BackendName, PermissionModel, RateLimitReporting } from '../src/provider/types.js';
import type { RoutineRow, UserRow, WorkflowRunRow } from './rows.js';

/**
 * Stand-ins the daemon's tests hand a function in place of git, the forge or the clock.
 * A package passes them through and leaves them out in production.
 */
export type DaemonDeps = { readonly [name: string]: unknown };

/** The lane a reveal actually took — what the UI can tell a user when nothing opened. */
export type RevealVia = 'filemanager1' | 'xdg-open' | 'explorer' | 'finder';

export type AgentConfig = {
  /** The name a person reads instead of the agent's identifier: free text (capitals, spaces, emoji, any script), optional, not unique. */
  display_name?: string;
  /** Manager of this agent — the single source of the agents hierarchy (graph, Company chart). */
  reports_to?: string | null;
  /** Team id (`teams` table) for bots without a project. */
  team?: string | null;
  cwd?: string;
  /** undefined inherits; null disables browsing; a profile id is an explicit, owner-checked assignment frozen when each mission starts. */
  browser_profile_id?: string | null;
  /**
   * What the agent may do with the computer it drives, through the computer-use tools (`timon-computer`): nothing,
   * look, or look and act.
   */
  computer_use?: ComputerUseLevel;
  /**
   * Device id of the host (a machine of the fleet that shares its screen) this agent controls, or absent for the
   * machine the agent runs on.
   */
  computer_use_machine?: string | null;
  /**
   * DEFAULT LLM backend of the agent. 'claude' (default) = long-lived Claude CLI; 'codex' = one-shot OpenAI Codex
   * CLI on the ChatGPT subscription.
   */
  backend?: BackendName;
  /** DEFAULT LLM model. Prefer an alias (`opus`/`sonnet` → follows the latest version) or a full slug (`gpt-5.5`). */
  model?: string;
  /** Reasoning level ("low", "medium", "high", "xhigh"). */
  reasoningEffort?: string | null;
  permission_mode?: string;
  allowed_tools?: string[];
  /** Tool name patterns passed to claude via --disallowedTools. */
  disallowed_tools?: string[];
  skills?: string[];
  /** TIMON-managed MCP server ids attached to this agent (stdio/http only). */
  mcp_servers?: string[];
  /** External (claude.ai) MCP ids that the user has explicitly *disabled* for this agent. */
  excluded_mcp_servers?: string[];
  /**
   * Seals the whole claude.ai account-connector family for this agent, discovered or not yet discovered
   * (`excluded_mcp_servers` only names connectors Timon already knows).
   */
  no_account_connectors?: boolean;
  /** Project slug. If absent, we auto-derive it from `cwd` (first segment under /workspace/). */
  project?: string;
  /**
   * Memory persistence strategy for this agent: NONE – no memory dir injected (default) SESSION – per-mission dir,
   * created at spawn, deleted at mission_complete AGENT – per-agent persistent dir
   * (~/.timon/agents/<name>/memory/) GLOBAL – shared across all agents (~/.timon/memory/)
   */
  memory_scope?: 'NONE' | 'SESSION' | 'AGENT' | 'GLOBAL';
  /** Marker: this agent is ephemeral and will be destroyed at the end of its mission. */
  ephemeral?: boolean;
  /** Business role of the agent (coder, reviewer, librarian, ops, orchestrator). */
  role?: AgentRoleId;
  /** Free extra custom directives. */
  directives?: string;
  /**
   * Visual identity: emoji (1-4 chars) shown in the canvas, the chat header, and the active-agents strip instead
   * of the fallback based on the name's hash. @deprecated replaced by the role's pictogram (`role`).
   */
  emoji?: string;
  /** Accent colour (hex `#RRGGBB`, `hsl(...)`, or any valid CSS value). */
  color?: string;
  /** Mascot look drawn when the agent has no picture (`icon_url`). */
  look?: AgentLook;
  /** Which head the agent shows: `emoji`, `image` (`icon_url`) or `mascot` (`look`). */
  avatar?: AgentAvatarMode;
  /** Optional URL of a logo. */
  icon_url?: string;
  /** Role marker: this agent has the right to spawn ephemeral agents (or more generally, to use the orchestrator-only tools). */
  orchestrator?: boolean;
  /**
   * Whom this agent may delegate to (`mission_spawn`, `timon spawn`, Kanban tasks assigned to another agent): a
   * list of agent names, or `'*'` for everybody.
   */
  orchestrates?: string[] | '*';
  /** Injects the CROSS-PROJECT DIGEST (hot projects + objectives) into the system prompt at spawn. */
  global_context?: boolean;
  /** How much of Timon's own prompt the agent is sent. */
  prompt_mode?: 'full' | 'bare';
  /** Who created the agent when it was not a person: `plugin:<id>` for an agent made through `ctx.agents.create`. */
  created_by?: string;
  /** Stable identity of the agent, kept across renames: the folder (and this file) moves with the name, the id does not change. */
  uid?: string;
  /** Folders outside `cwd` the agent's missions may read (`read`) or read and write (`write`), set by a person. */
  extra_dirs?: Array<{
    path: string;
    mode: 'read' | 'write';
  }>;
};

export type ComputerUseLevel = 'off' | 'read' | 'write';

/** A role id is a free string (built-in OR custom defined by the UI). */
export type AgentRoleId = string;

export type AgentLook = {
  shape: AgentLookShape | MascotPartId;
  color: AgentLookColor | AgentLookCustomColor | MascotPartId;
  eyes: AgentLookEyes | MascotPartId;
  acc: AgentLookAccessory | MascotPartId;
};

export type AgentLookShape = 'squircle' | 'tri' | 'gem' | 'round' | 'bean' | 'cloud' | 'hex';

/** A part a mascot pack adds: `<pluginId>:<part>`. */
export type MascotPartId = `${string}:${string}`;

export type AgentLookColor = '#d4a373' | '#b8743d' | '#e6c9a2' | '#8a5a3b' | '#c98e5a' | '#a8826a' | '#d9b48a' | '#7a4f35' | '#e0b07a'
  | '#ff5fbf' | '#3fa9ff' | '#7ed957' | '#ffc233' | '#ff8a2a' | '#a35bff';

/** A fur off the palette, `#rrggbb` (`AGENT_LOOK_CUSTOM_COLOR_RE`), stored lower case. */
export type AgentLookCustomColor = `#${HexDigit}${string}${HexDigit}`;

export type HexDigit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'A' | 'B' | 'C' | 'D'
  | 'E' | 'F';

export type AgentLookEyes = 'pill' | 'big' | 'happy' | 'wink' | 'surprised' | 'squint' | 'sleepy' | 'heart' | 'star' | 'code';

export type AgentLookAccessory = 'none' | 'loupe' | 'pen' | 'quill' | 'hammer' | 'wrench' | 'baton' | 'telescope' | 'envelope' | 'calendar'
  | 'clipboard' | 'hourglass' | 'teacher' | 'calculator' | 'chart' | 'brush' | 'globe' | 'megaphone' | 'shield' | 'coffee' | 'whip'
  | 'wizard' | 'chef' | 'crown' | 'idea' | 'rocket' | 'chemist' | 'gamer' | 'photographer' | 'gardener' | 'musician';

export type AgentAvatarMode = 'emoji' | 'image' | 'mascot';

export type AgentSummary = {
  browser_profile_id?: string | null;
  name: string;
  /** The name a person reads (`config.display_name`), null when the agent only has its identifier. */
  display_name: string | null;
  reports_to?: string | null;
  /** Team id, or null/undefined when the agent belongs to no team. */
  team?: string | null;
  /** Registry backend name; defaults to the first active provider (`implicitBackendName`). */
  backend: BackendName;
  cwd: string | null;
  model: string | null;
  permission_mode: string | null;
  /**
   * The mode the agent really runs in on `backend` (`resolvedPermissionModeFor`): `auto` stored on a provider
   * without a judge reads `acceptEdits` here.
   */
  effective_permission_mode: string | null;
  allowed_tools: string[];
  disallowed_tools: string[];
  skills: string[];
  mcp_servers: string[];
  /** Servers it receives because they are given to all of Timon, its exclusions applied; absent when none. */
  mcp_servers_global?: string[];
  excluded_mcp_servers: string[];
  /** The whole claude.ai connector family is sealed for this agent. */
  no_account_connectors: boolean;
  has_system_prompt: boolean;
  /** Explicit project from config, or inferred from cwd. */
  project: string | null;
  memory_scope: 'NONE' | 'SESSION' | 'AGENT' | 'GLOBAL';
  ephemeral: boolean;
  orchestrator: boolean;
  /** Raw `config.orchestrates` (explicit delegation list), null when derived. */
  orchestrates: string[] | '*' | null;
  /** Injects the cross-project digest (hot projects + goals) at spawn. */
  global_context: boolean;
  /** `bare` = the agent runs in local-LLM mode; `full` is the product's prompt. */
  prompt_mode: 'full' | 'bare';
  emoji: string | null;
  color: string | null;
  icon_url: string | null;
  /** Mascot look, null when none is set. */
  look: AgentLook | null;
  /** Avatar mode (`emoji` | `image` | `mascot`), null = the historical order. */
  avatar: AgentAvatarMode | null;
  /** Role ID (coder, reviewer, …), or null when the agent has none. */
  role: AgentRoleId | null;
  /** Role icon, resolved server-side so the UI does not need the mapping table. */
  role_emoji: string | null;
  /** Custom directives (free text, appended to the system prompt after the role's default directives). */
  directives: string | null;
  /** Thinking level the agent runs at by default (`--effort`, or the backend's own flag). null = the model's default. */
  reasoning_effort: string | null;
  /** `plugin:<id>` when a plugin created the agent, null otherwise. */
  created_by: string | null;
  /** Folders outside `cwd` its missions may read or write, as stored. */
  extra_dirs: AgentExtraDir[];
  /** What a person let this agent do with the computer it drives: nothing, look, or look and act. */
  computer_use: ComputerUseLevel;
  /** Device id of the machine whose screen this agent controls; null = the machine it runs on. */
  computer_use_machine: string | null;
};

export type AgentExtraDir = FenceExtraDir;

/** One extra folder of an agent, as the fence reads it. */
export type FenceExtraDir = {
  path: string;
  mode: 'read' | 'write';
};

export type DbViewer = {
  id: string;
  isSuperadmin: boolean;
  /** Flattened role grants. */
  permissions?: readonly string[];
  /**
   * `plugin:<id>` when the viewer is a mission of that plugin's job: it acts with the rights of the person who
   * allowed the plugin (`id`), and its own mission, its children and its task belong to the plugin.
   */
  pluginOwner?: string;
};

export type ProjectAction = 'view' | 'edit' | 'launch' | 'approve' | 'administer' | 'share';

export type RawAutomationEvent = ({
  kind: 'routine_created' | 'routine_updated' | 'routine_deleted';
  row: RoutineRow;
} | {
  kind: 'trigger_created' | 'trigger_updated' | 'trigger_removed';
  row: TriggerRow;
} | {
  kind: 'pipeline_created' | 'pipeline_updated' | 'pipeline_deleted';
  pipeline: Pipeline;
} | {
  kind: 'pipeline_run_started';
  pipeline: Pipeline;
  run: PipelineRunResult;
  ownerUserId: string | null;
} | {
  kind: 'workflow_run_started' | 'workflow_run_cancelled';
  run: WorkflowRunRow;
}) & {
  origin: AutomationOrigin;
};

export type TriggerRow = {
  id: string;
  name: string;
  slug: string | null;
  source: TriggerSource;
  enabled: number;
  config: string;
  filter: string | null;
  actions: string;
  /** Sealed envelope; open it with `parseTrigger`. */
  secret: string | null;
  /** Signs the calls of its `webhook` actions (`whsec_…`); never returned but once. */
  outbound_secret: string | null;
  owner_user_id: string | null;
  /** `user` (session or operator), `agent` (mission token), `routine` (legacy), `workflow` (façade of a workflow entry node). */
  created_by: 'user' | 'agent' | 'routine' | 'workflow';
  creator_agent: string | null;
  /**
   * The agent whose delegation list (`orchestrates`) bounds the task actions, re-checked at every run: the last
   * agent that saved the trigger, NULL once a human saves it — flipping only its switch keeps it.
   */
  acting_agent: string | null;
  /** When a person last switched it on; NULL while off, or on without anyone having looked. */
  approved_at: number | null;
  /** What each script action runs, fingerprinted when a person approved it (`ScriptPin[]`, JSON); NULL = none. */
  script_pins: string | null;
  /** Frozen permissions, JSON array; NULL = system row (routines), unrestricted. */
  grants: string | null;
  last_run_at: number | null;
  next_run_at: number | null;
  created_at: number;
  updated_at: number;
};

export type TriggerSource = 'schedule' | 'webhook' | 'event';

export type Pipeline = {
  id: string;
  name: string;
  description: string | null;
  definition: PipelineDefinition;
  /** Who created it; `null` = a system row. */
  owner_user_id: string | null;
  /** The plugin that created it for a person; `null` otherwise (a plugin's own row is owned by `plugin:<id>`). */
  plugin_id: string | null;
  created_at: number;
  updated_at: number;
};

export type PipelineDefinition = {
  steps: PipelineStep[];
};

export type PipelineStep = {
  id: string;
  agent: string;
  type?: TaskType;
  /** Prompt that becomes the task's `description`. */
  prompt: string;
  /** IDs (step.id) that must be DONE before this step starts. */
  deps_on?: string[];
  priority?: number;
  extra_skills?: string[];
  extra_mcp_servers?: string[];
  extra_allowed_tools?: string[];
  model_override?: string;
  permission_mode_override?: string;
};

export type PipelineRunResult = {
  run_id: string;
  pipeline_id: string;
  started_at: number;
  steps: Array<{
    step_id: string;
    task_id: string;
  }>;
};

export type ScriptPin = {
  command: string;
  args: string[];
  cwd: string;
  root: string;
  real_cwd: string;
  state: string;
  files: { path: string; state: string; }[];
  approved_at: number;
};

export type CatalogBackend = {
  /** Backend identifier = REGISTRY key for a native backend. */
  id: string;
  /** Label of the backend in the selectors. */
  label: string;
  /** Provider name (left column of the LLM selector). */
  vendor?: string;
  /** Logo key resolved on the UI side. */
  brand?: string;
  /** Pictogram chosen by the user. */
  icon?: string;
  models: CatalogModel[];
  /** Model preselected on backend switch. */
  defaultModel: string | null;
  /** Backend served by a custom provider profile rather than by a first-party CLI. */
  custom?: boolean;
  /** Net AFTER the exact lookup, for the full versioned slugs the catalogue does not list (`claude-sonnet-4-6` vs the alias `sonnet`). */
  slugPrefixes?: string[];
  /** How the CLI arbitrates tool uses. */
  permissionModel: PermissionModel;
  /** What its stream says about a usage limit. */
  rateLimitReporting: RateLimitReporting;
  /** Can the backend report the ACCOUNT's usage? */
  accountUsage: boolean;
  /** Does the session survive the death of the process? */
  sessionResumable: boolean;
  /**
   * The agent arbitrates its tools itself and never asks Timon (opencode): the UI says "permissions managed by the
   * agent" instead of waiting for a card that will not come.
   */
  selfManagedPermissions?: boolean;
  /**
   * The provider applies the agent's permission mode itself before it asks (Pi's gate,
   * `PermissionStrategy.appliesMode`): the UI says the mode holds.
   */
  permissionModeApplied?: boolean;
  /**
   * The only permission modes the provider honours (`PermissionStrategy.supportedModes`): the selectors offer only
   * these, `auto` left out (or an unset mode) runs in `acceptEdits` when listed, and any other mode runs in
   * `plan`.
   */
  supportedPermissionModes?: string[];
  /**
   * Modes this machine leaves out of `supportedPermissionModes`, and why: `fenced` = the fence turns off the CLI's
   * own sandbox, where their judge lives.
   */
  modeUnavailable?: {
    [mode: string]: 'fenced';
  };
  /** The agent is served by a remote session: Timon starts no process on this machine for it (`isRemoteDialect`). */
  remote?: boolean;
  /** What the backend declared it can do (cf. */
  capabilities: BackendCapabilities;
  /** The agent compacts its own session (`SessionStrategy.compact`): a compaction stays in the mission instead of forking. */
  nativeCompact?: boolean;
  /** Billing/auth wording specific to the provider. */
  subscription?: {
    note: string;
    planMaxToggle?: boolean;
  };
  /** Set on a subscription account instance (`claude@<id>`): the backend it belongs to, and the account's display name. */
  instanceOf?: string;
  account?: {
    id: string;
    name: string;
  };
  /** Kinds of thinking control the dialect can send for this custom provider (cf. */
  thinkingControls?: ReasoningControl['type'][];
  /**
   * What a person types in a terminal to sign in to this provider's CLI (`grok login`), so the screens that say
   * "not signed in" can name it.
   */
  signInCommand?: string;
  /** What to do once that command runs, when the CLI does not sign in by itself. */
  signInThen?: string;
  /** What the provider says it has not seen work on the real program (`declares.unverified`): the screens show it with the backend. */
  unverified?: {
    subject: UnverifiedSubject;
    note: string;
  }[];
};

export type BrowserProfileScope = 'general' | 'project' | 'agent' | 'custom';

export type BrowserProfileGrants = {
  agent_names?: string[];
  workflow_slugs?: string[];
};

export type BrowserProfile = {
  id: string;
  owner_user_id: string | null;
  name: string;
  scope_kind: BrowserProfileScope;
  scope_ref: string | null;
  grants: BrowserProfileGrants;
  created_at: number;
  updated_at: number;
};

/** A project as the registry knows it: its slug and the root it was registered with. */
export type RegisteredProject = {
  slug: string;
  cwd: string | null;
};

export type UserEventOrigin = {
  kind: UserEventOriginKind;
  /** Runtime-authored display sections, persisted for live chat and history. */
  presentation?: PromptPresentation;
  /** Agent that produced the text — real agent name or daemon pseudo-sender. */
  from: string;
  /** Mission the text came out of, when there is exactly one. */
  mission_id?: string | null;
  /** Inbox ids supplied by the runtime, never inferred from the model's text. */
  message_ids?: string[];
  /** Timon's replay `n` of a turn the provider dropped: the same turn going on, not a new input. */
  turn_retry?: number;
  /** `chrome` turns: the browser window whose side panel the person typed in (the agent's tabs open there). */
  window_id?: number;
  /** `channel` turns: the receipt of the message, which tells a turn already sent from one to send. */
  receipt_id?: string;
};

/** `chrome`: typed by the person in the Chrome extension's side panel (`chrome-extension/`). */
export type UserEventOriginKind = MessageOrigin | 'dispatcher' | 'fork' | 'system' | 'workflow' | 'chrome' | 'channel';

/** Origin of an inbox message, derived from what the daemon already stores. */
export type MessageOrigin = 'agent' | 'workflow' | 'routine' | 'cockpit' | 'wake' | 'system_alert' | 'task_return' | 'mission_return';

/**
 * `segments` and `attachments` are optional and additive: a client that does not know them keeps rendering
 * `parts`, which still cover the whole text.
 */
export type PromptPresentation = {
  version: 1;
  parts: PromptPart[];
  segments?: PromptSegment[];
  attachments?: PresentationAttachment[];
};

/** Presentation accompanies the original prompt; it never replaces agent input. */
export type PromptPart = {
  kind: 'text' | 'instruction';
  text: string;
  label?: string;
  labelVars?: Record<string, string>;
  segment?: number;
};

/** One message of a digest, shown as its own bubble under its real sender. */
export type PromptSegment = {
  from: string;
  /** Epoch ms the message was posted. */
  at: number;
  mission_id?: string | null;
  card?: ReturnCard;
};

/** What a work return says, as data: the chat draws it as a card instead of showing the text written for the pilot. */
export type ReturnCard = {
  task_id: string | null;
  title: string | null;
  type: string | null;
  status: string | null;
  /** Mission status, for a mission that ran without a task. */
  mission_status?: string;
  /** How such a mission's job stands. */
  outcome?: ReportedOutcome;
  verdict?: 'pass' | 'changes_requested' | 'unknown';
  merged_sha?: string;
  todo_closed?: number[];
  todo_progress?: {
    id: number;
    progress: string;
    landed?: number;
    total?: number;
  }[];
  summary?: string;
  blocked_reason?: string;
  /** The code of `blocked_reason`, for the screen to read it in the reader's language. */
  blocked_reason_code?: {
    code: string;
    params: Record<string, string | number>;
  };
  /** Review findings, only when the verdict is not `pass`: they call a decision. */
  findings?: string;
  /** Final report of a mission without a task: it IS the deliverable. */
  report?: string;
};

/** How the job of a mission without a task stands, as its return says it. */
export type ReportedOutcome = 'done' | 'blocked' | 'needs_decision' | 'no_conclusion';

export type PresentationAttachment = AnnotationAttachment | ReplyAttachment;

/** A batch of browser annotations the user posted to the agent: the thread draws it as a card. */
export type AnnotationAttachment = {
  type: 'annotation';
  batch_id: string;
  profile_id: string;
  items: AnnotationCardItem[];
};

/** One annotation of a posted batch, as the thread shows it. */
export type AnnotationCardItem = {
  id: string;
  /** The user's own words about the element. */
  comment: string;
  url: string;
  /** Empty for a page that is not the user's own development: its words stay out. */
  title: string;
  selector: string | null;
  /** Index of its thumbnail among the images of the same `user` event, or null. */
  image: number | null;
};

/** The earlier message of the same conversation a turn answers: the thread draws a quote, and a click goes back to it. */
export type ReplyAttachment = {
  type: 'reply';
  /** The `events` row of the bubble replied to. */
  event_id: number;
  role: 'agent' | 'user';
  /** Its opening words, on one line. */
  excerpt: string;
};

export type ThrottleVerdict = {
  allowed: true;
} | {
  allowed: false;
  retryAfterMs: number;
};

export interface ReconcileRule {
  /** Short identifier, shown in the logs. */
  name: string;
  /** The invariant checked, phrased as a true statement about the healthy system. */
  invariant: string;
  cadence: ReconcileCadence;
  /** Checks AND corrects. Must be idempotent and log its own actions. */
  run: () => void | Promise<void>;
}

/** When a rule runs. */
export type ReconcileCadence = 'boot' | 'interval' | 'both';

/** How an application of a shared computer is driven, as the person of that computer set it in its policy. */
export type ComputerUseMode = 'foreground' | 'virtual' | 'background';

export type BusEvent = {
  kind: 'plugin_realtime';
  pluginId: string;
  topic: string;
  ownerUserId: string;
  payload: unknown;
} | {
  kind: 'event';
  missionId: string;
  type: string;
  timestamp: number;
  payload: unknown;
  id?: number;
} | {
  kind: 'event_delta';
  missionId: string;
  type: string;
  payload: unknown;
} | {
  kind: 'mission_complete';
  missionId: string;
  status: 'completed' | 'failed' | 'terminated';
  exitCode: number | null;
  reason?: InterruptionReason | null;
  /** Only the process was released, between two turns or for a relaunch: nobody stopped the job. */
  idle?: boolean;
} | {
  kind: 'turn_complete';
  missionId: string;
  outcome?: 'completed' | 'failed' | 'cancelled';
  /** The turn stopped on an exhausted quota, whatever `outcome` says. */
  quota?: PluginTurnQuota;
} | {
  /** A turn announced as going on elsewhere (`quota.continues`) does not: the move failed. */
  kind: 'turn_stranded';
  missionId: string;
  quota: PluginTurnQuota;
} | {
  kind: 'turn_started';
  missionId: string;
  at: number;
} | ({
  kind: 'onboarding_step';
  step: OnboardingStepName;
  action: OnboardingStepAction;
} & OnboardingStepDetail) | {
  kind: 'usage_kind_set';
  usageKind: UsageKind;
  userId: string;
} | {
  kind: 'account_limit_reached';
  userId: string | null;
} | {
  kind: 'compact_progress';
  missionId: string;
  operationId: string;
  mode: 'native' | 'fork';
  phase: 'started' | 'summarizing' | 'forking' | 'compacting' | 'done' | 'error';
  targetMissionId: string | null;
  error: string | null;
  at: number;
} | {
  kind: 'mission_started';
  missionId: string;
  agent: string;
  channel: string | null;
  ownerUserId: string | null;
  at: number;
} | {
  kind: 'task_blocked';
  taskId: string;
  reason: string | null;
  byPerson?: boolean;
} | {
  kind: 'agent_message';
  missionId: string;
  messageId: string;
  toAgent: string;
  fromAgent: string;
  fromMission: string;
} | {
  kind: 'mission_child_started';
  missionId: string;
  parentMissionId: string;
  agent: string;
}
/** The agent of a delegated mission said how its job stands.
 *  Never its summary: that is its own text. */
| {
  kind: 'mission_outcome';
  missionId: string;
  outcome: 'done' | 'blocked' | 'needs_decision';
  at: number;
}
/** A delegated job stopped without a conclusion: its pilot was told `no_conclusion`. */
| {
  kind: 'mission_quiet';
  missionId: string;
  at: number;
}
/** A whole job is over, stuck, or waits for a person: once per
 *  job, where `task_done` tells each step. `missionId` is the mission that started
 *  it. For the plugins: the live stream never carries it, its words are a task's. */
| {
  kind: 'job_settled';
  missionId: string;
  job: {
    kind: 'task' | 'mission';
    id: string;
  };
  agent: string;
  title: string | null;
  outcome: 'done' | 'blocked' | 'failed' | 'needs_decision' | 'needs_person';
  merged: boolean;
  summary: string | null;
  at: number;
} | {
  kind: 'task_done';
  taskId: string;
} | {
  kind: 'approval_pending';
  approvalId: string;
  taskId: string;
  rootId: string;
  stepId: string;
  missionId: string | null;
} | {
  kind: 'approval_resolved';
  approvalId: string;
  taskId: string;
  rootId: string;
  stepId: string;
  missionId: string | null;
  status: 'approved' | 'changes_requested';
} | {
  kind: 'task_started';
  taskId: string;
  followUp: boolean;
}
/** A TO DO idea whose progress just became `done` (checkbox, tag or chain closure). */
| {
  kind: 'todo_done';
  todoId: number;
  previousProgress: string | null;
}
/**
 * A mission's title was written: renamed by hand, named by its
 * launcher at spawn, read from the CLI's session or generated as the
 * first turn starts. `title` null = cleared. Carries `missionId`, so the browser
 * stream relays it under the mission's own visibility, and plugins receive
 * it translated under `missions:read`.
 */
| {
  kind: 'mission_title_changed';
  missionId: string;
  title: string | null;
  source: MissionTitleSource | null;
  origin: MissionTitleOrigin;
}
/**
 * A TO DO idea given a new outcome (`resolution`), closing or not. `todo` is
 * the idea as it stood right after this write: listeners run deferred, and
 * a re-read would show a later write instead (two outcomes in a row would
 * both go out as the second one).
 */
| {
  kind: 'todo_resolved';
  todoId: number;
  previousResolution: string | null;
  todo: TodoResolvedSnapshot;
}
/**
 * A TO DO idea deleted. `todo` is taken BEFORE the delete: the cascade
 * removes its links with it, and a connector needs them to know which
 * ticket to close.
 */
| {
  kind: 'todo_deleted';
  todoId: number;
  todo: TodoDeletedSnapshot;
}
/**
 * A persistent agent written, whoever wrote it (page, CLI, MCP, plugin, boot).
 * No `missionId`: the browser stream drops them. `agent` is the agent as that
 * write left it. `changed` names what the write touched (config keys,
 * `system_prompt`, `doc:<file>`, `name` for a rename, whose old name rides in
 * `previousName`). The writer is `currentWriteOrigin()`, read synchronously.
 */
| {
  kind: 'agent_created';
  agent: AgentEventSnapshot;
} | {
  kind: 'agent_updated';
  agent: AgentEventSnapshot;
  changed: readonly string[];
  previousName: string | null;
}
/** `agent` is taken BEFORE the delete: the directory no longer exists. */
| {
  kind: 'agent_deleted';
  agent: AgentEventSnapshot;
} | {
  kind: 'task_unblocked';
  taskId: string;
}
/**
 * A job's integration row moved (`integrations`, the landing of a Kanban
 * job): created, its state, its pull request, its stored checks or its
 * landing. Ids and the state only: a screen reads the job again through its
 * scoped route. No `missionId`: the browser stream relays it on its own
 * rule, the job's visibility (`integrationVisibleTo`).
 */
| {
  kind: 'integration_changed';
  integrationId: string;
  project: string | null;
  seriesId: string | null;
  state: string;
  changed: readonly IntegrationChange[];
}
/**
 * Kanban lifecycle, for the plugins that mirror the board elsewhere
 *. None of them carries a `missionId`, so the
 * SSE stream drops them: ids and field names only, the row is re-read by
 * the listener inside the write that caused the event.
 *
 *  - `task_created`: a row was inserted (by anyone: user, agent, chain);
 *  - `task_updated`: watched columns changed (`changed`), with the values
 *    they had before (`previous`) — status moves included, whichever path
 *    wrote them, and a `updated_at`-only touch emits nothing;
 *  - `task_assigned`: the task's `agent_name` changed (a mission attaching
 *    at dispatch is a status move, not an assignment);
 *  - `task_deleted`: `task` is the snapshot taken before the delete.
 */
| {
  kind: 'task_created';
  taskId: string;
} | {
  kind: 'task_updated';
  taskId: string;
  changed: readonly string[];
  previous: Readonly<Record<string, unknown>>;
} | {
  kind: 'task_assigned';
  taskId: string;
  previousAgent: string;
} | {
  kind: 'task_deleted';
  taskId: string;
  task: TaskDeletedSnapshot;
} | {
  kind: 'ui_navigate';
  ownerUserId: string;
  path: string;
  params: Record<string, string>;
} | {
  kind: 'workflow_run';
  runId: string;
  nodeId?: string;
  status: string;
} | {
  kind: 'workflow_proposal';
  workflowId: string;
  missionId: string;
} | {
  kind: 'notifications_changed';
  ownerUserId?: string | null;
  notificationId?: string;
} | {
  kind: 'forge_proposals_changed';
  project: string;
  proposalId: string;
} | {
  kind: 'plugins_changed';
  plugins: PluginPublic[];
}
/**
 * A project registered (route, MCP tool, CLI or plugin). `origin` is the
 * writer, so a connector mirroring projects can drop the echo of its own
 * writes. Carries no `missionId`: the browser stream never relays it.
 */
| {
  kind: 'project_created';
  slug: string;
  origin: ProjectEventOrigin;
}
/** A project's metadata or roles changed; `changed` names the fields (`roles` for a role pin). */
| {
  kind: 'project_updated';
  slug: string;
  changed: readonly string[];
  origin: ProjectEventOrigin;
}
/**
 * A browser recording's life, relayed to plugins as
 * `browser_recording_*`. Carries metadata only, never a step; no `missionId`,
 * so the browser stream never relays it.
 */
| {
  kind: 'browser_recording';
  event: BrowserRecordingEventName;
  profileId: string;
  recordingId: string | null;
  ownerUserId: string | null;
  recording: BrowserRecordingMetadata | null;
  reason?: string;
  origin: ProjectEventOrigin;
}
/**
 * A browser annotation's life, relayed to plugins as `browser_annotation_*`.
 * Metadata only, never the comment nor anything of the page; no top-level `missionId`, so
 * the browser stream never relays it.
 */
| {
  kind: 'browser_annotation';
  event: BrowserAnnotationEventName;
  profileId: string;
  annotationId: string;
  ownerUserId: string | null;
  annotation: BrowserAnnotationMetadata;
  reason?: string;
  origin: ProjectEventOrigin;
}
/**
 * A standalone app's life: installed, renamed
 * or given another logo (`changed` names which), uninstalled. `origin` is the
 * writer. Ids only, never the logo; no `missionId`: the global stream relays
 * it to the app's owner alone, as `standalone_apps_changed`.
 */
| {
  kind: 'standalone_app';
  event: 'installed' | 'updated' | 'uninstalled';
  appId: string;
  pluginId: string;
  ownerUserId: string;
  changed: readonly ('name' | 'logo')[];
  origin: ProjectEventOrigin;
}
/**
 * A plugin's link to act for an account moved:
 * requested, accepted, declined, revoked, suspended or resumed. The plugin
 * that holds it hears of it; the global stream
 * relays ids and the change to the holder and to a superadmin, never the
 * subject.
 */
| {
  kind: 'account_link';
  event: AccountLinkBusEventName;
  linkId: string;
  pluginId: string;
  userId: string;
  subject: string;
  reasonCode: PluginAccountLinkEndReason | null;
} | {
  kind: 'plugin_connection';
  event: 'created' | 'updated' | 'removed' | 'approved' | 'rejected';
  connectionId: string;
  pluginId: string;
  ownerUserId: string;
  origin: ProjectEventOrigin;
} /** What the missions are for moved: a plugin's groups changed, came or went. `ownerUserId` null: for every account. */
| {
  kind: 'mission_groups_changed';
  ownerUserId: string | null;
} | {
  kind: 'backends_changed';
}
/**
 * An actor actually moved to its fallback backend: a
 * spawn redirected off a sidelined backend, or a series' pilot or task type
 * switched over. Raw backend ids, account instances included (`claude@<id>`),
 * so a listener that sends them anywhere maps them first. No `missionId`:
 * the browser stream never relays it.
 */
| {
  kind: 'backend_fallback';
  fromBackend: string | null;
  toBackend: string;
} | {
  kind: 'license_changed';
  status: 'valid' | 'unlicensed';
  reason: string | null;
  offlineSince: string | null;
}
/**
 * `@timon/updates` verified a signed manifest that offers a newer version
 * than the installed one, for the first time since the daemon started.
 * Global stream only: the UI reads `GET /api/updates` again.
 */
| {
  kind: 'update_available';
  version: string;
  channel: 'beta' | 'stable';
}
/**
 * `@timon/marketplace` accepted a newer signed catalog index. Global stream
 * only, the index's public sequence number and nothing more: the gallery
 * reads `GET /api/marketplace/plugins` again.
 */
| {
  kind: 'marketplace_changed';
  seq: number;
};

export type InterruptionReason = 'timeout' | 'rate_limit' | 'exhausted' | 'backend_unavailable' | 'overloaded' | 'request_refused'
  | 'permission_denied' | 'killed' | 'stopped' | 'turn_budget' | 'tool_loop' | 'step_limit' | 'token_budget' | 'crash' | 'unknown';

export type OnboardingStepName = 'resume' | 'account' | 'configuration' | 'install_service' | 'install_binary' | 'main_agent' | 'agent_chat'
  | 'restart' | 'team';

export type OnboardingStepAction = 'failed' | 'completed' | 'skipped' | 'code_sent' | 'code_failed';

/** What a step may add to its outcome, each from a closed list. */
export type OnboardingStepDetail = {
  /** `code_sent`: a resend rather than the first code. */
  resend?: boolean;
  /** `code_failed`: why. */
  reason?: OnboardingCodeFailure;
  /** `account / completed`: how the account was made. */
  via?: OnboardingAccountVia;
};

export type OnboardingCodeFailure = 'email_connection_required' | 'email_service_unavailable' | 'email_rate_limited' | 'email_rejected'
  | 'email_code_too_soon' | 'email_code_origin_limited' | 'email_code_busy' | 'email_code_send_limit' | 'email_code_expired'
  | 'install_id_unavailable';

export type OnboardingAccountVia = 'code' | 'operator' | 'no_code';

export type UsageKind = 'team' | 'solo' | 'agency';

export type TodoResolvedSnapshot = Readonly<{
  id: number;
  text: string;
  project: string | null;
  resolution: string;
  public_note: string | null;
  duplicate_of: string | null;
  owner_user_id: string | null;
}>;

export type TodoDeletedSnapshot = Readonly<{
  id: number;
  text: string;
  project: string | null;
  owner_user_id: string | null;
  links: readonly TodoDeletedLink[];
}>;

/** A link of a deleted idea, as it stood before the cascade removed it. */
export type TodoDeletedLink = Readonly<{
  provider: string;
  ref: string;
  url: string | null;
  label: string | null;
  plugin_id: string | null;
  created_at: number;
}>;

/** What the agent events keep of an agent: who it is, never how it runs — no working directory, prompt, tools or MCP servers. */
export type AgentEventSnapshot = Readonly<{
  name: string;
  backend: string;
  model: string | null;
  project: string | null;
  role: string | null;
  has_system_prompt: boolean;
  created_by: string | null;
}>;

/** What an `integration_changed` write touched. */
export type IntegrationChange = 'created' | 'state' | 'pull_request' | 'checks' | 'landed' | 'scope';

/**
 * What `task_deleted` keeps of a task that no longer exists: the identity a board needs to drop its card (never
 * the description, comments or prompts).
 */
export type TaskDeletedSnapshot = Readonly<{
  id: string;
  title: string;
  agent_name: string;
  status: string;
  type: string;
  project: string | null;
  owner_user_id: string | null;
  mirror: boolean;
  links: readonly TaskDeletedLink[];
}>;

/** A task link, as it stood before the cascade of a delete removed it. */
export type TaskDeletedLink = Readonly<{
  provider: string;
  ref: string;
  url: string | null;
  label: string | null;
  plugin_id: string | null;
  created_at: number;
}>;

export type PluginPublic = {
  id: string;
  /** Empty for a bundled module: it ships with the product, it has no version of its own. */
  version: string;
  /** Where the plugin comes from. */
  source: 'bundled' | 'third-party';
  /** A third-party package shipped with the product: it can be disabled, never uninstalled. */
  builtin: boolean;
  state: PluginState;
};

export type PluginState = 'active' | 'failed' | 'disabled' | 'skipped';

export type BrowserRecordingEventName = 'started' | 'stopped' | 'reviewed' | 'learned' | 'purged';

export type BrowserAnnotationEventName = 'created' | 'updated' | 'sent' | 'resolved' | 'dismissed' | 'purged';

/** The daemon's bus, read by the screens and by the plugin holding the link. */
export type AccountLinkBusEventName = 'requested' | 'accepted' | 'declined' | 'revoked' | 'suspended' | 'resumed';

export type ExecOpts = Omit<SpawnSyncOptionsWithStringEncoding, 'encoding'>;

export type ExecResult = {
  code: number;
  stdout: string;
  stderr: string;
  /** `execAsync` only: the `timeout` stopped the command, so `code` is not its answer. */
  timedOut?: boolean;
};

/** The cwd fields every project status carries next to its own `cwd`. */
export type CwdReport = {
  cwd_path: string | null;
  cwd_error: CwdError | null;
  /** The raw errno (`EPERM`, `ENOENT`…), `NOT_A_DIRECTORY` when the path is a file. */
  cwd_code: string | null;
};

/** Why a registered cwd cannot be used. */
export type CwdError = 'missing' | 'denied' | 'not-a-directory';

/** What a server's file holds: the account (opaque id) and the service. */
export type GoogleMcpBinding = {
  account: string;
  service: GoogleMcpService;
};

export type GoogleMcpService = 'calendar' | 'gmail' | 'drive';

/**
 * `v1` lists the tools that act for the person (send a mail, delete an event, share a file) and asks Google's
 * confirmation through MCP elicitation; `v1self` leaves them out.
 */
export type GoogleMcpVariant = 'v1' | 'v1self';

export interface Host {
  platform: 'linux' | 'darwin' | 'win32';
  capabilities: () => Capability[];
  bin: (name: string) => string;
  exec: (name: string, args: string[], opts?: ExecOpts) => ExecResult;
  execAsync: (name: string, args: string[], opts?: ExecOpts) => Promise<ExecResult>;
  spawn: (name: string, args: string[], opts?: SpawnOpts) => ChildProcess;
  services: {
    start: (unit: string, cmd: string, args: string[], cwd: string) => void;
    stop: (unit: string) => void;
    status: (unit: string) => 'running' | 'stopped';
    /** The live pid of a unit this host started, null when none. */
    pid?: (unit: string) => number | null;
    self: () => {
      status: string;
      since?: number;
    };
    selfRestart: () => void;
  };
  containers?: {
    cli: (args: string[], timeoutMs?: number) => ExecResult;
  };
  /**
   * `openTerminal` is absent where the OS can show a file manager but this adapter cannot open a terminal
   * (Windows, macOS): `terminalStatus()` then answers `no_gui` instead of offering an action that can only fail.
   */
  gui?: {
    openTerminal?: (cwd: string) => void;
    reveal: (path: string) => Promise<RevealVia>;
    /** Absent where `gui` exists only because a display was probed (Linux): the session is then known to be graphical. */
    desktopSession?: () => Promise<DesktopSession>;
  };
}

export type Capability = 'systemd' | 'containers' | 'gui' | 'git' | 'grepai' | 'uvx' | 'keyring';

export type SpawnOpts = SpawnOptions & {
  /** Linux with a user systemd manager: the name of a transient scope (`systemd-run --user --scope`) to start the command in. */
  scope?: string;
  /** Windows: the job launcher to start the command through. */
  jobRun?: string;
  /**
   * With `jobRun`: the name of a job already held open (`holdMissionJob`) that the program joins instead of
   * getting a job of its own, so it outlives the launcher (a mission's turn, the next turn finds what this one
   * started).
   */
  jobJoin?: string;
};

/** Whether the process runs in a session that has a desktop a window can appear on. */
export type DesktopSession = 'graphical' | 'none' | 'unknown';

export type RequestAuth = {
  kind: 'daemon-token' | 'session' | 'api-token' | 'device' | 'chrome-extension';
  user: UserRow | null;
  isSuperadmin: boolean;
  /** Viewer id when it is not a user account (plugin job `plugin:<id>`, or the unowned-mission system actor). */
  actorId?: string;
  /** Grant snapshot. Set on every mission-bound `api-token` (secu-3 cap) and on plugin/system tokens. */
  permissions?: readonly string[];
  /** Present only for a token issued to one running mission. */
  missionId?: string | null;
  /** Present only for a mission of a plugin's job: `plugin:<id>`, which owns the mission and those it starts. */
  pluginOwner?: string;
  /** Present only for `kind: 'device'`. */
  deviceId?: string;
  /** Present only for `kind: 'chrome-extension'`: the token's row id. */
  extensionTokenId?: string;
};

export type ForbiddenBody = {
  error: 'forbidden';
  code: string;
  permission: string | readonly string[] | null;
  reason: string;
  hint: string | null;
  caller: ForbiddenCaller;
};

/** Who was refused. Derived from the auth kind, never an identity. */
export type ForbiddenCaller = 'mission' | 'session' | 'operator';

/**
 * What a row that names a project or an agent is about: a memory rule, a proposal, an audit line, a learning, a
 * skill attachment, a routine.
 */
export type SharedPlace = {
  project?: string | null;
  agent?: string | null;
};

/** What a caller who is NOT unrestricted may put in a payload. */
export type OverrideAuthority = {
  relaxed: boolean;
  ceiling: string | null;
  /**
   * Whose subscription accounts a `claude@<id>` instance may name: the caller's account id, `null` for a caller
   * nobody owns (a plugin, a mission without owner: instance accounts only, as at launch).
   */
  accountUser?: string | null;
};

export type PreambleMode = 'none' | 'full' | 'minimal';

/** A refusal the route turns into `status` with `message` as the error. */
export declare class TodoExtensionError extends Error {
  readonly status: number;
  constructor(message: string, status?: number);
}

/** Project visuals and identity, persisted in `~/.timon/projects/<slug>/meta.json`. */
export type ProjectMeta = {
  /** Human display name. Falls back on the slug if absent. */
  name?: string | null;
  /** Signature colour (hex `#RRGGBB`). */
  color?: string | null;
  /** Emoji or short code (e.g. */
  icon?: string | null;
  workspace?: string | null;
  /** Root working directory of the project (absolute host path). */
  cwd?: string | null;
  /** Short description / explanatory speech. */
  speech?: string | null;
  /** Project type (manual): 'client' | 'perso'. */
  kind?: string | null;
  /** Status (manual): 'active' | 'paused' | 'done' | 'archived'. */
  status?: string | null;
  /** Last activity (epoch ms). */
  last_activity?: number | null;
  /**
   * Supervision intent of the grepai index: 'auto' (default, null included) → reconciliation relaunches the dead
   * watcher; 'off' → deliberate stop, it is not relaunched any more.
   */
  grepai_watch?: string | null;
};

/** The remote origin of a mission or a task: work another machine caused. */
export type RemoteOrigin = {
  readonly machine: string;
};

export interface DaemonMessage {
  /** snake_case, a key segment under `daemonMessages`. */
  code: string;
  params: DaemonMessageParams;
  /**
   * A notification whose body is another stored sentence (the blocked reason of a task): read under that message's
   * own key, one level deep.
   */
  body?: DaemonMessage;
}

export type DaemonMessageParams = Readonly<Record<string, string | number>>;

/** Outcome of a Web Push fan-out, returned to the caller so that it can REASON on it. */
export type PushFanoutResult = {
  /** VAPID configured: otherwise nothing was even attempted. */
  configured: boolean;
  /** Subscriptions targeted by this fan-out. */
  targeted: number;
  /** Sends accepted by the browser's push service. */
  delivered: number;
  /** Transient failures (the subscription stays in the database). */
  failed: number;
  /** Subscriptions purged along the way (404/410). */
  gone: number;
  /** Already served for this notification (idempotency of the tuple). */
  skipped: number;
};

export type ComputerActionRule = {
  command: 'scroll' | 'type' | 'click' | 'key' | 'move' | 'double_click' | 'drag' | 'focus_window' | 'open_app' | 'a11y_action' | 'minimize_timon';
  decision: 'allow' | 'deny' | 'confirm';
  shortcut?: string | undefined;
  action?: 'press' | 'focus' | 'set_value' | 'select' | 'expand' | 'collapse' | 'show_menu' | 'scroll_into_view' | undefined;
};

export type PreparedAction = { approval: string; application: string; window?: string | undefined; windowId?: string | undefined; };

export type OnboardingScreen = 'mascot' | 'agent' | 'account' | 'profile' | 'splash' | 'llm' | 'signin';

export type OnboardingScreenAction = 'completed' | 'skipped' | 'viewed' | 'back';
