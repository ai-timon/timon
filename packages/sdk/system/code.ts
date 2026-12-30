/**
 * System area `code`: the chain of a code task, for the package that runs it.
 * Its worktree, the watchers that start with it, and the invariants the
 * reconcile sweep holds while it is there.
 */
import type { TaskRow } from './rows.js';
import type { ReconcileRule } from './shared.js';

export type WorktreeInfo = {
  taskId: string;
  path: string;
  branch: string;
  base: string;
  sourceRepo: string;
};

export declare class WorktreeServiceError extends Error {
  readonly code: WorktreeErrorCode;
  constructor(code: WorktreeErrorCode, message: string);
}

/** `invalid` (400: no cwd, not a repo, bad base), `busy` (409: the task is running), `failed` (500: git refused). */
export type WorktreeErrorCode = 'invalid' | 'busy' | 'failed';

/** What `timon.code` holds. */
export interface SystemCode {
  createTaskWorktree: (task: TaskRow, base?: string, read?: (id: string) => TaskRow | undefined) => Promise<WorktreeInfo>;
  /**
   * Detaches a task from its worktree: the folder goes, the branch and its commits stay, and the next dispatch
   * reattaches to the branch.
   */
  detachTaskWorktree: (task: TaskRow, input?: {
    discard?: boolean;
    canDetach?: (owner: TaskRow) => boolean;
  }) => Promise<{
    detached: boolean;
  }>;
  /** Idempotent: a task with no worktree answers `disposed: false`. */
  disposeTaskWorktree: (task: TaskRow) => Promise<{
    disposed: boolean;
  }>;
  WorktreeServiceError: typeof WorktreeServiceError;
  parseMergedShaBody: (raw: unknown) => {
    ok: false;
    error: string;
  } | {
    ok: true;
    value: {
      sha?: unknown;
    };
  };
  parseWorktreeCreateBody: (raw: unknown) => {
    ok: false;
    error: string;
  } | {
    ok: true;
    value: {
      base?: string | undefined;
    };
  };
  parseWorktreeDetachBody: (raw: unknown) => {
    ok: false;
    error: string;
  } | {
    ok: true;
    value: {
      discard?: boolean | undefined;
    };
  };
  /** Resolves once the providers shipped as plugins are registered, and those being restored are back; at once when none is expected. */
  whenProvidersLoaded: () => Promise<void>;
  /** Reconciles the on-disk config of an already seeded librarian with what the code requires today. */
  reconcileLibrarianConfig: () => void;
  seedLibrarianAgent: () => void;
  startLibrarian: () => () => void;
  startDeployHook: () => () => void;
  startMergeIntegrityCheck: () => () => void;
  registerReconcileRule: (rule: ReconcileRule) => () => void;
  /** Safety net: catches `changes_requested` reviews that produced no iteration. */
  reconcileMissingChangesRequested: () => Promise<void>;
  /** Safety net: catches broken review→merge chains. */
  reconcileMissingMerges: () => Promise<void>;
  /** Safety net: catches broken code→review chains. */
  reconcileMissingReviews: () => Promise<void>;
  /** Safety net of the chains that follow a user pipeline: the next step the definition names is missing. */
  reconcileMissingUserSteps: () => Promise<void>;
}
