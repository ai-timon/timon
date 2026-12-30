/**
 * System area `terminal`: the shells of this machine. The daemon keeps them:
 * they need a native module, and a process of their own to outlive it. The
 * package that asks is their screen, and its unloading ends them.
 */
import type { IncomingMessage } from 'node:http';
import type { ApiErrorBody } from '../src/contract/api-error.js';
import type { UserRow } from './rows.js';
import type { RequestAuth } from './shared.js';

export type TerminalDenial = 'unauthorized' | 'session_required' | 'forbidden' | 'disabled';

export interface SessionStore {
  list: (ownerId: string) => Promise<TerminalSessionInfo[]>;
  get: (ownerId: string, id: string) => Promise<TerminalSessionInfo | null>;
  create: (ownerId: string, input: StoreCreateInput) => Promise<TerminalSessionInfo>;
  kill: (ownerId: string, id: string) => Promise<boolean>;
  attach: (ownerId: string, id: string, client: TerminalClient) => Promise<AttachHandle | null>;
  /** Where the shells run. */
  persistence: () => Promise<Persistence>;
  /** Kills every shell, wherever it runs — the module was disabled. */
  dispose: () => Promise<void>;
  /** Lets go without killing: what a daemon restart amounts to. */
  disconnect: () => void;
}

export type TerminalSessionInfo = {
  id: string;
  /** What the shell belongs to — `project:<slug>`, `agent:<name>`, or null (no context). */
  scope: string | null;
  cwd: string;
  shell: string;
  createdAt: number;
  lastActivityAt: number;
  clients: number;
  cols: number;
  rows: number;
  exited: boolean;
  exitCode: number | null;
};

export type StoreCreateInput = Omit<PtySpawnOptions, 'cols' | 'rows'> & {
  cols?: unknown;
  rows?: unknown;
  scope?: string | null;
};

export type PtySpawnOptions = {
  shell: string;
  args: string[];
  cwd: string;
  cols: number;
  rows: number;
  env: Record<string, string>;
};

/** A connected viewer: a WebSocket in production, a recorder in tests. */
export type TerminalClient = {
  send: (message: ServerMessage) => void;
  close: () => void;
};

export type ServerMessage = {
  type: 'output';
  data: string;
} | {
  type: 'exit';
  code: number | null;
};

export type AttachHandle = {
  input: (data: string) => void;
  resize: (cols: unknown, rows: unknown) => void;
  detach: () => void;
};

/** `host`: shells survive a daemon restart. */
export type Persistence = {
  mode: 'host' | 'in-process' | 'not-started';
  reason?: string;
  via?: string;
};

export declare class TerminalLimitError extends Error {

}

/** Whose shells these are: a project's, or an agent's without one. */
export type TerminalScope = {
  kind: 'project';
  slug: string;
} | {
  kind: 'agent';
  name: string;
};

/** What `timon.terminal` holds. */
export interface SystemTerminal {
  /** Who may open one; every route and every upgrade asks. */
  decideAccess: (auth: RequestAuth | undefined) => {
    user: UserRow;
  } | {
    denied: TerminalDenial;
  };
  /** The body of a refusal: a 401 stays bare, the proxy sends the browser to sign in. */
  denialBody: (denied: TerminalDenial) => ApiErrorBody | {
    error: 'unauthorized';
  };
  denialStatus: (denied: TerminalDenial) => number;
  /** Cross-site WebSocket hijacking guard. */
  isSameOriginUpgrade: (req: IncomingMessage) => boolean;
  /** The sessions, wherever they run. */
  openSessions: () => SessionStore;
  /** Whether this machine can start one at all. */
  available: () => boolean;
  LimitError: typeof TerminalLimitError;
  /** The user's own shell, in an environment without the daemon's variables. */
  shell: () => {
    env: Record<string, string>;
    shell: string;
    args: string[];
  };
  /** Only the folders Timon already knows: the path comes from a browser. */
  isKnownCwd: (cwd: string) => boolean;
  defaultCwd: () => string;
  /** The folder of a scope, unchecked: it may be gone. */
  scopeCwd: (scope: TerminalScope) => string | null;
  /** Who attached to which shell, in the audit trail. */
  auditAttach: (userId: string, sessionId: string, ip: string | null) => void;
}
