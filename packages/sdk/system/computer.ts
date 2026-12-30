import type { Request } from 'express';
import type { z } from 'zod';
import type { ApiErrorBody } from '../src/contract/api-error.js';
import type { ApprovalScope } from '../src/provider/types.js';
import type { ComputerJournalInput, ComputerJournalRow, MissionRow } from './rows.js';
import type { ComputerUseLevel, ComputerUseMode, DbViewer } from './shared.js';

export type ComputerCommand = 'status' | 'scroll' | 'wait_for' | 'type' | 'screenshot' | 'click' | 'key' | 'wait' | 'cursor_position'
  | 'move' | 'double_click' | 'drag' | 'list_windows' | 'focus_window' | 'open_app' | 'a11y_tree' | 'a11y_action' | 'stop' | 'resume'
  | 'request_permissions' | 'reset_permission' | 'repair_permissions' | 'cua_install' | 'cua_update' | 'cua_grant' | 'cursor_settings'
  | 'restart_app' | 'minimize_timon' | 'restore_timon';

export type ComputerActor = 'agent' | 'human';

/** A refusal the computer-use routes answer with. */
export declare class NativeComputerError extends Error {
  readonly status: number;
  readonly body: ApiErrorBody;
  constructor(cause: string | ApiErrorBody, status?: number);
}

export type HostView = {
  id: string;
  name: string;
  platform: string;
  status: unknown;
  pendingAgents: string[];
  online: boolean;
  lastSeen: number;
};

export type HostOutcome = {
  ok: true;
  result: unknown;
} | {
  ok: false;
  status: number;
  code: string;
  message: string;
  params?: Record<string, string | number>;
};

export type HostCommand = {
  id: string;
  agent: string;
  missionId: string;
  command: string;
  args: Record<string, unknown>;
  allowedApps: ComputerUseApp[];
  /** What this side asks for: every application but the password managers. */
  allApps?: true;
  excludedApps?: string[];
  mode?: ComputerUseApp['mode'];
};

/** An allowed application with the mode it is driven in. */
export type ComputerUseApp = {
  app: string;
  mode: ComputerUseMode;
};

/** What an agent may touch, handed to the desktop with every command: the whole computer, minus the applications that hold secrets. */
export type AgentScope = {
  allowedApps: ComputerUseApp[];
  mode: 'foreground';
  allApps: true;
  excludedApps: string[];
};

export type TimonAccess = 'off' | 'protected' | 'full';

export type RequestInput = {
  mission_id: string;
  agent: string;
  tool_name: string;
  input: unknown;
  tool_use_id: string;
  /** Cf. `PermissionRequest.scopes`: shown as extra buttons, validated on answer. */
  scopes?: readonly ApprovalScope[];
  /** Timon keeps session / always approvals for this request. */
  timonScopes?: boolean;
  /**
   * The request comes from an ACP agent, which names a call after its kind or its title: only its shell calls
   * (kind `execute`) and its edits (kind `edit`, with the files it names) can be remembered.
   */
  acp?: ApprovalCall['acp'];
  /** Called once, with the command, when the owner answers "Paste into a terminal". */
  onPaste?: (command: string) => void;
  /** Aborted when the caller stops waiting for the answer (the shim's HTTP socket closed). */
  signal?: AbortSignal;
  /**
   * The waiter never re-asks the same call (a session driver, not the claude shim): an abort retires the card at
   * once, without the grace delay that waits for a reconnecting shim.
   */
  retireAtOnce?: boolean;
  /** The waiter gives the agent the text of a refusal, word for word (the MCP shim, whose tool result it is). */
  relaysDeny?: boolean;
  /** Requires an authenticated person and expires with the original call. */
  personOnly?: {
    expiresAt: number;
  };
  /**
   * The call writes into another project's folder: the card says which, offers no remembered approval and no paste
   * button, since only a person's explicit answer to THIS write may let it through.
   */
  crossProject?: readonly {
    project: string;
    path: string;
  }[];
};

/** A tool call as a permission request names it. */
export type ApprovalCall = {
  readonly tool_name: string;
  readonly input: unknown;
  /** Set for an ACP agent's request: the call's kind and the files it names. */
  readonly acp?: {
    readonly kind: string | null;
    readonly paths: readonly string[];
  };
};

export type PermissionDecision = AllowDecision | DenyDecision;

export type AllowDecision = {
  behavior: 'allow';
  updatedInput?: unknown;
  /** A wider Allow than "this once" (cf. */
  scope?: ApprovalScope;
};

export type DenyDecision = {
  behavior: 'deny';
  message: string;
};

/** What `timon.computer` holds. */
export interface SystemComputer {
  /** The closed list of commands, which of them only look, and what the journal keeps of each. */
  SCHEMAS: {
    readonly status: z.ZodType<{ [x: string]: never; }>;
    readonly screenshot: z.ZodType<{
      maxWidth?: number | undefined;
      windowId?: string | undefined;
      marks?: boolean | undefined;
      maxMarks?: number | undefined;
    }>;
    readonly cursor_position: z.ZodType<{ [x: string]: never; }>;
    readonly move: z.ZodType<{ x?: number | undefined; y?: number | undefined; mark?: number | undefined; }>;
    readonly click: z.ZodType<{
      button?: 'left' | 'right' | 'middle' | undefined;
      x?: number | undefined;
      y?: number | undefined;
      mark?: number | undefined;
    }>;
    readonly double_click: z.ZodType<{ x?: number | undefined; y?: number | undefined; mark?: number | undefined; }>;
    readonly drag: z.ZodType<{ fromX: number; fromY: number; toX: number; toY: number; }>;
    readonly type: z.ZodType<{ text: string; }>;
    readonly key: z.ZodType<{ keys: string; }>;
    readonly scroll: z.ZodType<{
      deltaY: number;
      deltaX?: number | undefined;
      x?: number | undefined;
      y?: number | undefined;
      mark?: number | undefined;
    }>;
    readonly list_windows: z.ZodType<{ [x: string]: never; }>;
    readonly focus_window: z.ZodType<{ id: string; }>;
    readonly open_app: z.ZodType<{ app: string; }>;
    readonly a11y_tree: z.ZodType<{
      windowId?: string | undefined;
      maxDepth?: number | undefined;
      maxNodes?: number | undefined;
      query?: string | undefined;
    }>;
    readonly a11y_action: z.ZodType<{
      action: 'press' | 'focus' | 'set_value' | 'select' | 'expand' | 'collapse' | 'show_menu' | 'scroll_into_view';
      id?: string | undefined;
      mark?: number | undefined;
      value?: string | undefined;
    }>;
    readonly wait: z.ZodType<{ ms: number; }>;
    readonly wait_for: z.ZodType<{
      condition: 'element' | 'window' | 'stable' | 'foreground';
      match?: string | undefined;
      gone?: boolean | undefined;
      app?: string | undefined;
      query?: string | undefined;
      windowId?: string | undefined;
      quietMs?: number | undefined;
      timeoutMs?: number | undefined;
    }>;
    readonly stop: z.ZodType<{ [x: string]: never; }>;
    readonly resume: z.ZodType<{ [x: string]: never; }>;
    readonly request_permissions: z.ZodType<{ [x: string]: never; }>;
    readonly reset_permission: z.ZodType<{ kind: 'screen' | 'accessibility'; }>;
    readonly repair_permissions: z.ZodType<{ [x: string]: never; }>;
    readonly cua_install: z.ZodType<{ [x: string]: never; }>;
    readonly cua_update: z.ZodType<{ [x: string]: never; }>;
    readonly cua_grant: z.ZodType<{ [x: string]: never; }>;
    readonly cursor_settings: z.ZodType<{
      enabled?: boolean | undefined;
      style?: 'adaptive' | 'signature_arc' | undefined;
      timing?: 'native' | 'fixed' | 'steady' | 'relaxed' | 'calm' | 'fitts' | 'deliberate' | undefined;
      glideMs?: number | undefined;
      virtualDisplay?: boolean | undefined;
      displayWidth?: number | undefined;
      displayHeight?: number | undefined;
    }>;
    readonly restart_app: z.ZodType<{ [x: string]: never; }>;
    readonly minimize_timon: z.ZodType<{ [x: string]: never; }>;
    readonly restore_timon: z.ZodType<{ [x: string]: never; }>;
  };
  /**
   * A launch waits for the application (10 s at most) then for its first window (4 s), and a `wait_for` for up to
   * 15 s plus the reads around it: longer than the 20 s default leaves for the rest.
   */
  commandTimeout: (command: string) => {
    timeoutMs?: number;
  };
  isComputerCommand: (value: string) => value is ComputerCommand;
  /** These verbs are private to the paired host transport and the local desktop IPC. */
  isGuardedComputerCommand: (name: string) => name is 'prepare_action' | 'confirmed_action';
  isReadingCommand: (command: string) => boolean;
  /** What the journal keeps of the arguments: coordinates and keys yes, typed text and a set value never (only their length). */
  journalArgs: (command: ComputerCommand, body: unknown, machine?: string) => Record<string, unknown>;
  parseGuardedComputerCommand: (name: 'prepare_action' | 'confirmed_action', input: unknown) => {
    args: {
      x?: number | undefined;
      y?: number | undefined;
      mark?: number | undefined;
    } | {
      action: 'press' | 'focus' | 'set_value' | 'select' | 'expand' | 'collapse' | 'show_menu' | 'scroll_into_view';
      id?: string | undefined;
      mark?: number | undefined;
      value?: string | undefined;
    } | {
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
    } | {
      text: string;
    } | {
      keys: string;
    } | {
      id: string;
    } | {
      app: string;
    };
    command: 'type' | 'click' | 'double_click' | 'move' | 'drag' | 'scroll' | 'key' | 'a11y_action' | 'focus_window' | 'open_app';
  } | null;
  preparedAction: z.ZodType<{ approval: string; application: string; window?: string | undefined; windowId?: string | undefined; }>;
  reducedArgs: (command: ComputerCommand, body: unknown) => Record<string, unknown>;
  /** The desktop of this machine. */
  callNativeComputer: (command: string, args: Record<string, unknown>, actor: ComputerActor, options?: {
    home?: string;
    timeoutMs?: number;
    allowedApps?: readonly {
      app: string;
      mode: ComputerUseMode;
    }[];
    mode?: ComputerUseMode;
    /** Every application but `excludedApps`, the unlisted ones in `mode`. */
    allApps?: boolean;
    excludedApps?: readonly string[];
    /** The agent behind the command, shown beside the pointer the desktop draws; never a permission. */
    agent?: string;
  }) => Promise<unknown>;
  /** The body a computer route answers an unexpected failure with. */
  computerErrorBody: (error: unknown) => ApiErrorBody;
  /** True for the refusal of a command that found no desktop app at all (not one that found it not ready). */
  isDesktopMissing: (error: unknown) => boolean;
  /** A refusal the computer-use routes answer with. */
  NativeComputerError: typeof NativeComputerError;
  /** What an agent reads when a window showing Timon is in front of the one it needs. */
  timonPageMessage: (situation: {
    watched: boolean;
    machine?: string;
  }) => string;
  /** The paired machines that share theirs, and the commands waiting for each. */
  API_ERROR_CODE: RegExp;
  HOST_POLL_MAX_S: number;
  /** The host announces itself: registers it, or refreshes its name, platform and status. */
  announceHost: (input: {
    id: string;
    ownerUserId: string | null;
    name: string;
    platform: string;
    status: unknown;
    pending?: string[];
  }, now?: number) => HostView | null;
  /** The host's answer to the command it was given; false when the id is unknown, already answered or someone else's. */
  completeCommand: (hostId: string, id: string, outcome: HostOutcome) => boolean;
  /** Queues a command for a host and waits for its answer; rejects with the host's own refusal, or a timeout. */
  dispatchToHost: (hostId: string, command: Omit<HostCommand, 'id'>) => Promise<unknown>;
  getHost: (id: string, now?: number) => HostView | undefined;
  /** What a person sees: their own hosts (every host for a superadmin). */
  listHosts: (viewer: {
    userId: string | null;
    isSuperadmin: boolean;
  }, now?: number) => HostView[];
  /** The name a person knows a machine by: what its host announced, else its device's name, else the id. */
  machineDisplayName: (machineId: string) => string;
  /** Long poll: the next command for this host, or null after `waitSeconds`. */
  nextCommand: (hostId: string, waitSeconds: number, onAbort: (cancel: () => void) => void) => Promise<HostCommand | null>;
  /**
   * What a mission's agent may do with a screen, and which computer it drives; `null` when it may not, or when its
   * config cannot be read.
   */
  accessOf: (mission: MissionRow) => {
    level: Exclude<ComputerUseLevel, 'off'>;
    scope: AgentScope;
    machine: string | null;
  } | null;
  isAutonomousMission: (m: {
    source_channel: string | null;
    task_id: string | null;
  }) => boolean;
  /** The mission as this viewer sees it. */
  mission: (viewer: DbViewer | null, id: string) => MissionRow | undefined;
  /** The rules a person wrote for sensitive actions, read at each command. */
  actionRules: () => {
    command: 'type' | 'click' | 'double_click' | 'move' | 'drag' | 'scroll' | 'key' | 'a11y_action' | 'focus_window' | 'open_app' | 'minimize_timon';
    decision: 'deny' | 'allow' | 'confirm';
    shortcut?: string | undefined;
    action?: 'press' | 'focus' | 'set_value' | 'select' | 'expand' | 'collapse' | 'show_menu' | 'scroll_into_view' | undefined;
  }[];
  /** How far Timon's own windows are open to an agent. */
  timonAccess: () => TimonAccess;
  timonAccessBody: z.ZodType<{ level: 'off' | 'protected' | 'full'; }>;
  setTimonAccess: (level: TimonAccess) => void;
  /** A card in the conversation, answered by a person. */
  requestPermission: (input: RequestInput) => Promise<PermissionDecision>;
  /** What an agent asks for, and a person grants: the card is served while the package is there. */
  registerProposalKind: () => void;
  /** `POST /api/computer/proposals`: a mission's token only. */
  proposeComputerUse: (req: Request, raw: unknown) => {
    status: number;
    body: unknown;
  };
  /** The journal, and the captures its lines point to. */
  recordJournal: (entry: ComputerJournalInput) => void;
  journalOfMission: (missionId: string) => ComputerJournalRow[];
  journalOfAgent: (agent: string, limit: number) => ComputerJournalRow[];
  /** The application an answer says it acted on, for the card's title; null when it names none. */
  appOfResult: (command: string, result: unknown) => string | null;
  /** The capture a file name designates, read back; null when the name is not one we wrote or the file is gone. */
  readThumbnail: (missionId: string, name: string) => {
    bytes: Buffer;
    mimeType: string;
  } | null;
  /**
   * Saves the capture an answer carries (`data`, base64) and returns its file name; null when the answer has no
   * picture, an unexpected one, or one too big.
   */
  saveThumbnail: (missionId: string, result: unknown) => string | null;
  /** The answer as the agent reads it: without the reduced copy that only the thumbnail needs. */
  withoutThumbData: (result: unknown) => unknown;
}
