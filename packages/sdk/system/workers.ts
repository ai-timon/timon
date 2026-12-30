/**
 * System area `workers`: keeping a process of the app alive beside the daemon.
 * Where the app is, the Node it runs on and how its entry points start are the
 * web server's own answers (`web-app`), so a worker follows it on every install.
 */
import type { PluginConnectionInput, PluginJsonObject, PluginMessagePlace } from '../src/contract/integration.js';
import type { DaemonMessage, Host, SpawnOpts } from './shared.js';

export type ChannelImport = {
  connection: PluginConnectionInput;
  /** Whom the channel answered: a direct chat, or a whole group. */
  places: readonly PluginMessagePlace[];
  /** The variable that holds the API token the channel acted with. */
  tokenEnv?: string;
  /** The one host its worker already called. */
  host: string;
  /** Recognises a connection already made for the same bot, whoever made it. */
  same: (config: PluginJsonObject) => boolean;
};

export type TimonConfig = {
  daemon: {
    listen: { host: string; port: number; extraHosts: string[]; };
    installDir: string;
    supervisor: 'none' | 'windows' | 'systemd-user' | 'launchd';
    heapMb: number;
    auth: 'off' | 'required' | 'auto';
    trustedProxies: string[];
    behindTlsProxy: boolean;
  };
  app: { enabled: boolean; listen: { host: string; port: number; }; publicUrl: string; };
};

export type AppEntry = 'server' | 'mission-watcher';

export type NodeRuntime = {
  command: string;
  env: Record<string, string>;
};

export type SuperviseOpts = {
  /** Log prefix, without brackets (`web-app`, `telegram/mission-watcher`…). */
  label: string;
  /** Return a reason to wait instead of spawning; checked before every attempt. */
  beforeStart?: () => string | undefined | Promise<string | undefined>;
  /** Long-running services may explicitly stop on an unsignalled successful exit. */
  cleanExit?: 'stop' | 'restart';
  /** Retries before cleanExit: 'stop' (a child that held `CLEAN_EXIT_RESET_MS` starts the count over). */
  cleanExitRetries?: number;
  command: string;
  args: string[];
  /** Options passed as is to `host.spawn` (cwd, env, stdio). */
  spawn: SpawnOpts;
  /** Alert raised when giving up. */
  alert?: {
    title: string;
    body: (why: string) => string;
    message?: (why: string) => DaemonMessage;
  } | null;
  /** Path where to publish the pid of the current child. */
  pidFile?: string;
  /** Keep the last N stderr lines and join them to a failed exit's message. */
  outputTail?: number;
  /** A second command line for a child whose first one may not load at all. */
  fallback?: {
    args: string[];
    ready: string;
    reason: string;
  };
};

/** What `timon.workers` holds. */
export interface SystemWorkers {
  /** What the app's own channel worker left, for the package that takes its bots over. */
  channelCursor: (channel: string, offset?: number) => number;
  /** The chats a channel really talks with, the latest first. */
  channelChats: (channel: string) => string[];
  /** Says in Timon that a channel stayed behind, and takes it back once it follows. */
  channelImported: (channel: string, done: boolean) => void;
  importChannel: (channel: ChannelImport) => Promise<boolean>;
  /** Effective configuration of the process (loaded on first request). */
  config: () => TimonConfig;
  home: string;
  channelsDir: string;
  /** Location of the app, relative to the daemon's installation folder (`<installDir>/../app`), as `orchestrator-self` already does. */
  appDirOf: (cfg: TimonConfig) => string;
  /** The arguments that start an app entry point under `node`. */
  appEntryArgs: (appDir: string, entry: AppEntry, direct?: boolean) => string[];
  /** Can `appEntryArgs` start anything at all? */
  appEntryRunnable: (appDir: string, entry: AppEntry) => boolean;
  nodeRuntime: (cfg: TimonConfig, runtime?: {
    execPath: string;
    electron?: string | undefined;
    platform?: NodeJS.Platform;
  }) => NodeRuntime;
  /** Restarts the child when it falls, and alerts when it keeps falling. */
  supervise: (host: Host, opts: SuperviseOpts) => () => void;
  MAX_RESTARTS: number;
  RESTART_WINDOW_MS: number;
  /** `daemonMessage('task_interrupted', { reason })`. */
  daemonMessage: (code: string, params?: Record<string, unknown>) => DaemonMessage;
  /** The one secret of the daemon a channel worker needs; the others stay closed. */
  botSecretEnv: () => Record<string, string>;
}
