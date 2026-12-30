import type { RateLimitHit } from '../src/provider/rate-limit.js';
import type { TaskStatus } from './rows.js';
import type { PluginPublic, UsageKind } from './shared.js';

export type BuildChannel = 'beta' | 'stable' | 'dev';

/** Who started this daemon. */
export type DaemonMode = 'embedded' | 'service' | 'process';

export type ParsedReview = {
  verdict: Verdict;
  feedback: string | null;
};

/** Parsing of the verdict of a `review` task (done_comment → pass / changes_requested / unknown). */
export type Verdict = 'pass' | 'changes_requested' | 'unknown';

export type RequestListener = (request: FinishedRequest) => void;

export type FinishedRequest = {
  method: string;
  /** `baseUrl` + matched route path, `null` when no route answered (404, static file). */
  template: string | null;
  status: number;
  /** The `error` field of a JSON error body, bounded; `null` otherwise. */
  errorCode: string | null;
  /** Raw failure text (error body, thrown message), bounded. */
  errorText: string | null;
  /** A thrown error's `code` (`ECONNREFUSED`, `SQLITE_BUSY`), when it had one. */
  errorSystemCode: string | null;
  /** The account behind the request, when a person or their device made it. */
  userId: string | null;
  /** `person`: a session or a paired device; `mission`: an agent's token; `daemon`: the CLI and MCP token. */
  actor: 'person' | 'mission' | 'daemon' | 'other';
};

/** What `timon.telemetry` holds. */
export interface SystemTelemetry {
  /** Where the installation's analytics identity is kept. */
  home: string;
  /** The release version, shared by the three package.json files. */
  version: () => string;
  /** Whether an installed app runs, from which release channel, and how the daemon is run. */
  isPackaged: (env?: NodeJS.ProcessEnv) => boolean;
  buildChannel: () => BuildChannel;
  daemonMode: (env: NodeJS.ProcessEnv) => DaemonMode;
  /** Whether the whole daemon is stopping, rather than the package alone. */
  daemonStopping: () => boolean;
  /** Whether the daemon serves the web app itself. */
  servesApp: () => boolean;
  edition: () => 'expert' | 'lite';
  /** `telemetry.enabled` of the configuration file, as written; `undefined` when it says nothing. */
  configuredPreference: () => unknown;
  /** The person's own choice; `null` when none was made. */
  storedPreference: () => string | null;
  storePreference: (enabled: boolean) => void;
  /** Status, reason and plan of the licence. */
  license: () => {
    status: 'valid' | 'unlicensed';
    reason: string | null;
    planId: string | undefined;
    localFree: boolean | undefined;
  };
  hasAccounts: () => boolean;
  /** The account's rank among every account ever created (1 = the first), never its id. */
  accountRank: (userId: string) => number | null;
  /** Who the installation's first account uses Timon for. */
  usageKind: () => UsageKind | null;
  /** The closed lists the onboarding speaks with. */
  onboarding: {
    ONBOARDING_ACCOUNT_VIA: readonly ['code', 'operator', 'no_code'];
    ONBOARDING_CODE_FAILURES: readonly ['email_connection_required', 'email_service_unavailable', 'email_rate_limited', 'email_rejected',
      'email_code_too_soon', 'email_code_origin_limited', 'email_code_busy', 'email_code_send_limit', 'email_code_expired',
      'install_id_unavailable'];
    ONBOARDING_LLM_CHOICES: readonly ['plan', 'local'];
    ONBOARDING_LLM_CONNECTIONS: readonly ['ok', 'failed', 'unknown'];
    ONBOARDING_LLM_FAILURES: readonly ['not_installed', 'signed_out', 'unreachable'];
    ONBOARDING_SCREEN_ACTIONS: readonly ['viewed', 'completed', 'skipped', 'back'];
    ONBOARDING_SCREENS: readonly ['splash', 'account', 'llm', 'profile', 'agent', 'signin', 'mascot'];
    ONBOARDING_STEP_ACTIONS: readonly ['completed', 'skipped', 'failed', 'code_sent', 'code_failed'];
    ONBOARDING_STEPS: readonly ['account', 'configuration', 'resume', 'install_service', 'install_binary', 'main_agent', 'agent_chat',
      'restart', 'team'];
    USAGE_KINDS: readonly ['solo', 'team', 'agency'];
  };
  /** A mission's origin columns, and the backend and model it runs on, as they are stored. */
  mission: (missionId: string) => {
    origin: {
      source_channel: string | null;
      task_id: string | null;
      routine_id: string | null;
      parent_mission_id: string | null;
      workflow_run_id: string | null;
    };
    backend: string | null;
    model: string | null;
  } | null;
  /** What a task is and how it ended, without its title or its text beyond the closing comment. */
  task: (taskId: string) => {
    type: 'code' | 'doc' | 'review' | 'merge' | 'chore' | 'research';
    pipeline: string | null;
    status: TaskStatus;
    createdAt: number;
    doneComment: string | null;
    merged: boolean;
  } | null;
  count: (what: 'projects' | 'routines' | 'routines_enabled' | 'workflows' | 'mcp_servers' | 'skills' | 'accounts' | 'teams') => number;
  /** The backend each agent is set to, one entry per agent. */
  agentBackends: () => string[];
  /** The providers the product ships, and the one behind a subscription account. */
  builtinProviderIds: () => string[];
  baseBackendId: {
    (id: string): string;
    (id: string | null | undefined): string | null;
  };
  /** Whether the product's catalogue lists `model` for `backend`; one a person added does not count. */
  isCatalogModel: (backend: string, model: string) => boolean;
  /** The plugins as the gallery shows them, and whether the marketplace signed one. */
  plugins: () => PluginPublic[];
  signedByMarketplace: (plugin: PluginPublic) => boolean;
  /** Best hit of a list of events, or null. */
  rateLimitOf: (events: Iterable<{
    type: string;
    payload: unknown;
    timestamp?: number;
  }>, opts?: {
    includePending?: boolean;
  }) => RateLimitHit | null;
  /** Extracts the verdict from a review done_comment. */
  reviewVerdictOf: (comment: string | null) => ParsedReview;
  /** Hears how each request ended, until the package unloads or the returned function is called. */
  onRequestFinished: (listener: RequestListener) => () => void;
  /** Whether `key` is claimed for the first time since the daemon started: a package loaded again is not a new start. */
  claimOnce: (key: string) => boolean;
}
