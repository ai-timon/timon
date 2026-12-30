import type { Router } from 'express';
import type { z } from 'zod';
import type { Filter, TriggerAction, TriggerTestResult } from '../src/contract/automation.js';
import type { PluginBusinessEvent } from '../src/contract/integration.js';
import type { BusEvent, DbViewer, ScriptPin, TriggerRow, TriggerSource } from './shared.js';

export type NewTrigger = {
  name: string;
  slug: string | null;
  source: TriggerSource;
  enabled: boolean;
  config: unknown;
  filter: Filter | null;
  actions: TriggerAction[];
  secret: string | null;
  ownerUserId: string | null;
  createdBy: 'user' | 'agent' | 'workflow';
  creatorAgent: string | null;
  actingAgent: string | null;
  grants: string[];
  nextRunAt: number | null;
  /** A person's consent, or what stands for it (an agent in no-safeguard mode). */
  approvedAt?: number | null;
};

export type DeliveryRow = {
  id: number;
  trigger_id: string;
  at: number;
  status: DeliveryStatus;
  reason: string | null;
  delivery_key: string | null;
  excerpt: string | null;
  result: string | null;
};

export type DeliveryStatus = 'received' | 'ignored' | 'duplicate' | 'coalesced' | 'error' | 'rejected' | 'test';

export type Trigger = (Common & {
  source: 'schedule';
  slug: null;
  config: ScheduleConfig;
}) | (Common & {
  source: 'webhook';
  slug: string;
  config: WebhookConfig;
}) | (Common & {
  source: 'event';
  slug: null;
  config: EventConfig;
});

export type Common = {
  id: string;
  name: string;
  enabled: boolean;
  filter: Filter | null;
  actions: TriggerAction[];
  secret: string | null;
  outboundSecret: string | null;
  ownerUserId: string | null;
  createdBy: TriggerRow['created_by'];
  creatorAgent: string | null;
  actingAgent: string | null;
  grants: string[] | null;
  lastRunAt: number | null;
  nextRunAt: number | null;
  createdAt: number;
  updatedAt: number;
};

export type ScheduleConfig = { cron: string; tz?: string | undefined; };

export type WebhookConfig = {
  auth: 'none' | 'github' | 'standard' | 'gitlab' | 'generic';
  rate_limit?: number | undefined;
  coalesce?: { key: string; quiet_ms: number; max_ms?: number | undefined; } | undefined;
};

export type EventConfig = {
  event: 'todo_resolved' | 'notification' | 'task_done' | `${string}:${string}@${number}` | 'mission_complete' | 'task_blocked'
    | 'agent_message' | 'todo_done';
  rate_limit?: number | undefined;
  coalesce?: { key: string; quiet_ms: number; max_ms?: number | undefined; } | undefined;
};

export type UnapprovedTrigger = Pick<TriggerRow, 'id' | 'name' | 'source' | 'owner_user_id' | 'creator_agent'>;

export type ProvidedActionType = WorkflowAction['type'];

export type WorkflowAction = Extract<TriggerAction, {
  type: 'workflow';
}>;

export type ActionProvider = {
  /** null when `owner` may launch this, else why not. */
  check: (action: WorkflowAction, owner: ActionOwner) => string | null;
  /** Starts the run; null = skipped by the workflow's own overlap policy (not a failure). */
  run: (trigger: Trigger, action: WorkflowAction, input: TriggerInput) => string | null;
  /** The trigger whose action started the run this mission belongs to. */
  originOfMission: (missionId: string) => string | null;
};

/** Who a check is made for: the trigger's owner at run time, the caller at save time. */
export type ActionOwner = {
  ownerUserId: string | null;
  seesAll: boolean;
};

/** What a trigger reads: the payload of its source plus, for a webhook, the request headers. */
export type TriggerInput = {
  body: unknown;
  /** Lower-cased names, auth headers already stripped. */
  headers: Record<string, string>;
};

export type AuthScheme = 'none' | 'github' | 'standard' | 'gitlab' | 'generic';

export type TriggerTestRefusal = {
  status: number;
  error: string;
};

export type TriggerTestBody = { payload?: unknown; headers?: Record<string, string> | undefined; execute?: boolean | undefined; };

/** The refusal this module makes itself, beside whatever `mayExecute` answers. */
export type TriggerTestTooLarge = {
  status: 413;
  error: string;
};

/**
 * Where a trigger's scripts stand, as the Triggers page shows it: `approved` when every script would pass
 * `scriptApprovalProblem` now, `unapproved` when one has no approval recorded, `changed` when one no longer
 * matches it (files rewritten, folder moved or gone, unreadable).
 */
export type ScriptApprovalState = 'approved' | 'unapproved' | 'changed';

export type ScriptPlace = {
  cwd: string;
  project: string;
  root: string;
};

/**
 * Why an event trigger on a plugin event cannot fire right now, or null: `event_not_registered` (its plugin is
 * off, missing, or no longer publishes it), `owner_not_an_account` (a plugin's own trigger: publications are
 * made for accounts) or `owner_cannot_use_plugin`.
 */
export type EventTriggerUnavailable = 'event_not_registered' | 'owner_not_an_account' | 'owner_cannot_use_plugin';

export type TriggersViewer = DbViewer | null | undefined;

export type BusinessEventInfo = {
  /** Full name, what an event trigger's `config.event` holds. */
  event: string;
  plugin: string;
  name: string;
  version: number;
  /** Top-level payload fields (`payload.<field>`), when the publisher's schema tells them; else null. */
  fields: string[] | null;
};

export type LimitKey = {
  key: string;
  max: number;
};

export type EventDispatcher = (ev: BusEvent) => void;

export type BusinessEventDelivery = (event: PluginBusinessEvent, publisherId: string, origin: BusinessEventOrigin) => void;

/** What the host knows of a publication beyond the event itself. */
export type BusinessEventOrigin = {
  /** The native trigger whose actions led to this publication, when known: the loop guard of the trigger source. */
  readonly triggerId: string | null;
};

/** What `timon.triggers` holds. */
export interface SystemTriggers {
  ACTION_PERMISSION: Record<'workflow' | 'script' | 'notify' | 'task' | 'todo' | 'webhook', string>;
  TRIGGER_SOURCES: readonly ['schedule', 'webhook', 'event'];
  actionSchema: z.ZodType<{
    type: 'todo';
    text: string;
    notes?: string | undefined;
    project?: string | undefined;
    urgency?: string | undefined;
  } | {
    type: 'task';
    agent: string;
    prompt: string;
    title?: string | undefined;
    task_type?: 'code' | 'review' | 'merge' | 'research' | 'doc' | 'chore' | undefined;
    project?: string | null | undefined;
    priority?: number | undefined;
    raw?: boolean | undefined;
    silent_return?: boolean | undefined;
    strict_agent?: boolean | undefined;
  } | {
    type: 'notify';
    title: string;
    body?: string | undefined;
    level?: 'alert' | 'report' | undefined;
    urgent?: boolean | undefined;
  } | {
    type: 'workflow';
    workflow: string;
    node: string;
  } | {
    type: 'webhook';
    url: string;
  } | {
    type: 'script';
    command: string;
    cwd: string;
    args?: string[] | undefined;
    env?: string[] | undefined;
    timeout_s?: number | undefined;
    overlap?: 'allow' | 'skip' | undefined;
    notify_on_failure?: boolean | undefined;
  }>;
  providedSecretSchema: z.ZodType<string>;
  /**
   * Why a cron expression ticks more often than once a minute, or null — the floor of every schedule (a plugin's
   * routine has its own, five minutes: `MIN_ROUTINE_INTERVAL_MS`), since each tick may open a task that burns a
   * subscription.
   */
  scheduleCadenceProblem: (cron: string, tz?: string) => string | null;
  testTriggerSchema: z.ZodType<{ payload?: unknown; headers?: Record<string, string> | undefined; execute?: boolean | undefined; }>;
  triggerDefinitionSchema: z.ZodType<{
    source: 'schedule';
    name: string;
    actions: ({
      type: 'todo';
      text: string;
      notes?: string | undefined;
      project?: string | undefined;
      urgency?: string | undefined;
    } | {
      type: 'task';
      agent: string;
      prompt: string;
      title?: string | undefined;
      task_type?: 'code' | 'review' | 'merge' | 'research' | 'doc' | 'chore' | undefined;
      project?: string | null | undefined;
      priority?: number | undefined;
      raw?: boolean | undefined;
      silent_return?: boolean | undefined;
      strict_agent?: boolean | undefined;
    } | {
      type: 'notify';
      title: string;
      body?: string | undefined;
      level?: 'alert' | 'report' | undefined;
      urgent?: boolean | undefined;
    } | {
      type: 'workflow';
      workflow: string;
      node: string;
    } | {
      type: 'webhook';
      url: string;
    } | {
      type: 'script';
      command: string;
      cwd: string;
      args?: string[] | undefined;
      env?: string[] | undefined;
      timeout_s?: number | undefined;
      overlap?: 'allow' | 'skip' | undefined;
      notify_on_failure?: boolean | undefined;
    })[];
    config: { cron: string; tz?: string | undefined; };
    enabled?: boolean | undefined;
  } | {
    source: 'webhook';
    name: string;
    actions: ({
      type: 'todo';
      text: string;
      notes?: string | undefined;
      project?: string | undefined;
      urgency?: string | undefined;
    } | {
      type: 'task';
      agent: string;
      prompt: string;
      title?: string | undefined;
      task_type?: 'code' | 'review' | 'merge' | 'research' | 'doc' | 'chore' | undefined;
      project?: string | null | undefined;
      priority?: number | undefined;
      raw?: boolean | undefined;
      silent_return?: boolean | undefined;
      strict_agent?: boolean | undefined;
    } | {
      type: 'notify';
      title: string;
      body?: string | undefined;
      level?: 'alert' | 'report' | undefined;
      urgent?: boolean | undefined;
    } | {
      type: 'workflow';
      workflow: string;
      node: string;
    } | {
      type: 'webhook';
      url: string;
    } | {
      type: 'script';
      command: string;
      cwd: string;
      args?: string[] | undefined;
      env?: string[] | undefined;
      timeout_s?: number | undefined;
      overlap?: 'allow' | 'skip' | undefined;
      notify_on_failure?: boolean | undefined;
    })[];
    slug: string;
    config: {
      auth: 'none' | 'github' | 'standard' | 'gitlab' | 'generic';
      rate_limit?: number | undefined;
      coalesce?: { key: string; quiet_ms: number; max_ms?: number | undefined; } | undefined;
    };
    enabled?: boolean | undefined;
    filter?: Filter | null | undefined;
  } | {
    source: 'event';
    name: string;
    actions: ({
      type: 'todo';
      text: string;
      notes?: string | undefined;
      project?: string | undefined;
      urgency?: string | undefined;
    } | {
      type: 'task';
      agent: string;
      prompt: string;
      title?: string | undefined;
      task_type?: 'code' | 'review' | 'merge' | 'research' | 'doc' | 'chore' | undefined;
      project?: string | null | undefined;
      priority?: number | undefined;
      raw?: boolean | undefined;
      silent_return?: boolean | undefined;
      strict_agent?: boolean | undefined;
    } | {
      type: 'notify';
      title: string;
      body?: string | undefined;
      level?: 'alert' | 'report' | undefined;
      urgent?: boolean | undefined;
    } | {
      type: 'workflow';
      workflow: string;
      node: string;
    } | {
      type: 'webhook';
      url: string;
    } | {
      type: 'script';
      command: string;
      cwd: string;
      args?: string[] | undefined;
      env?: string[] | undefined;
      timeout_s?: number | undefined;
      overlap?: 'allow' | 'skip' | undefined;
      notify_on_failure?: boolean | undefined;
    })[];
    config: {
      event: 'todo_resolved' | 'notification' | 'task_done' | `${string}:${string}@${number}` | 'mission_complete' | 'task_blocked'
        | 'agent_message' | 'todo_done';
      rate_limit?: number | undefined;
      coalesce?: { key: string; quiet_ms: number; max_ms?: number | undefined; } | undefined;
    };
    enabled?: boolean | undefined;
    filter?: Filter | null | undefined;
  }>;
  updateTriggerSchema: z.ZodType<{
    name?: unknown;
    enabled?: unknown;
    slug?: unknown;
    config?: unknown;
    filter?: unknown;
    actions?: unknown;
  }>;
  deleteTrigger: (id: string) => void;
  /** The approved fingerprints of a trigger's scripts; none when unreadable, so nothing runs. */
  getScriptPins: (id: string) => ScriptPin[];
  getTriggerRow: (id: string) => TriggerRow | undefined;
  insertTrigger: (t: NewTrigger) => TriggerRow;
  listDeliveries: (triggerId: string, limit?: number) => DeliveryRow[];
  /** `ownerId` undefined = every row (superadmin view). */
  listTriggerRows: (opts?: {
    source?: TriggerSource;
    ownerId?: string | null;
  }) => TriggerRow[];
  parseTrigger: (row: TriggerRow) => Trigger | null;
  /** Replaces them all. Only a person's save or re-approval calls this. */
  setScriptPins: (id: string, pins: readonly ScriptPin[]) => void;
  setTriggerOutboundSecret: (id: string, secret: string) => void;
  setTriggerSecret: (id: string, secret: string) => void;
  updateTriggerRow: (id: string, fields: {
    name: string;
    slug: string | null;
    enabled: boolean;
    config: unknown;
    filter: Filter | null;
    actions: TriggerAction[];
    grants: string[] | null;
    actingAgent: string | null;
    nextRunAt: number | null;
    /** Absent: unchanged. */
    approvedAt?: number | null;
  }) => TriggerRow;
  /** Rows written before a rule: their secrets sealed, an agent's own that nobody switched on put off. */
  sealLegacyTriggerSecrets: () => number;
  /**
   * Switches off every agent's trigger that runs without a person having switched it on: those made by a mission
   * token before an agent's trigger was born off.
   */
  disableUnapprovedAgentTriggers: () => UnapprovedTrigger[];
  ACTION_UNAVAILABLE: string;
  actionProvider: (type: ProvidedActionType) => ActionProvider | null;
  grantsAllow: (grants: readonly string[] | null, permission: string) => boolean;
  /** Fresh secret in the format the scheme expects. */
  generateSecret: (scheme: AuthScheme) => string;
  nextScheduleAt: (config: ScheduleConfig, from: number) => number;
  /** The fingerprint of every script action, taken now: what a person's save or re-approval records. */
  pinScripts: (actions: readonly TriggerAction[], stored?: {
    actions: readonly TriggerAction[];
    pins: readonly ScriptPin[];
  }, now?: number) => {
    pins: ScriptPin[];
  } | {
    error: string;
  };
  /** Generic over the caller's refusal: a route answers a coded body, a plugin facade a plain message. */
  runTriggerTest: <R extends {
    status: number;
  } = TriggerTestRefusal>(trigger: Trigger, body: TriggerTestBody, mayExecute: () => R | null) => {
    refused: R | TriggerTestTooLarge;
  } | {
    result: TriggerTestResult;
  };
  scriptApprovalState: (actions: readonly TriggerAction[], pins: readonly ScriptPin[]) => ScriptApprovalState | null;
  /** Real path of `cwd`, the project that contains it and that project's real root, or why not. */
  scriptCwd: (cwd: string) => ScriptPlace | {
    error: string;
  };
  /** Whether an `auth: "none"` webhook can be reached at all on this daemon. */
  unauthenticatedHooksPossible: () => boolean;
  /** What can be refused without DNS: a host that is an IP literal outside the public ranges, or a `localhost` name. */
  webhookUrlRefusal: (raw: string) => string | null;
  eventTriggerUnavailable: (row: Pick<TriggerRow, 'source' | 'config' | 'owner_user_id'>) => EventTriggerUnavailable | null;
  /** The plugin events this viewer may name in a trigger: those of the plugins they may use. */
  businessEventsFor: (viewer: TriggersViewer) => BusinessEventInfo[];
  ownedByPlugin: (row: {
    owner_user_id: string | null;
  }) => boolean;
  /** Whether the triggers run: the package may be off or uninstalled. */
  triggersOn: () => boolean;
  /** The public entry of the webhooks, which checks each call itself. */
  registerTriggerWebhook: (router: Router, options?: {
    now?: () => number;
    listensOnLoopback?: () => boolean;
    behindTlsProxy?: () => boolean;
  }) => void;
  /** The sources and what they leave running; each `start` returns its stop. */
  armSchedules: (now?: number) => void;
  /** Native schedule triggers due now. */
  tickSchedules: (now?: number) => void;
  createEventDispatcher: (allow?: (keys: readonly LimitKey[]) => boolean) => EventDispatcher;
  /** Listens to every business event for the triggers; returns the function that stops. */
  startBusinessEventSource: (deliver?: BusinessEventDelivery) => () => void;
  startWebhookOutbox: () => () => void;
  /** Plugin dispose: open bursts are dropped, and the journal says so. */
  stopCoalescing: () => void;
  /** Plugin dispose: what still runs is stopped, and journaled by its own `close`. */
  stopScripts: () => void;
}
