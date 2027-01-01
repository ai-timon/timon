/**
 * System area `routines`: the recurring tasks and the nightly backup, which is
 * one of them. The rows, the clock and the archives stay in the daemon: plugins
 * schedule through them too (`ctx.routines`, `ctx.backup`).
 */
import type { BackupArchive } from '../src/contract/backup.js';
import type { TaskType } from '../src/contract/tasks.js';
import type { RoutineExtras, RoutineRow } from './rows.js';

export type CreateRoutineInput = {
  name: string;
  agent_name: string;
  prompt: string;
  task_type?: TaskType;
  cron_expr: string;
  enabled?: boolean;
  project?: string | null;
  /** The account creating it; its tasks and missions run on its behalf. */
  ownerUserId?: string | null;
  /** Its tasks run on `agent_name` or not at all (`tasks.strict_agent`). */
  strict_agent?: boolean;
} & RoutineExtras;

export type BackupStatus = {
  enabled: boolean;
  cron: string;
  keep: number;
  /** 0 = no age limit. */
  max_age_days: number;
  dir: string;
  last_run_at: number | null;
  next_run_at: number | null;
  archives: BackupArchive[];
  routine: RoutineRow | null;
};

/** What `timon.routines` holds. */
export interface SystemRoutines {
  list: () => RoutineRow[];
  get: (id: string) => RoutineRow | null;
  delete: (id: string) => void;
  setStrictAgent: (id: string, strict: boolean) => void;
  createRoutine: (input: CreateRoutineInput) => RoutineRow;
  updateRoutine: (id: string, fields: Partial<Omit<CreateRoutineInput, 'cron_expr'>> & {
    cron_expr?: string;
  }) => RoutineRow;
  isTaskType: (v: unknown) => v is TaskType;
  /** Why the tasks of a strict routine would be blocked at dispatch, or null. */
  routineStrictRefusal: (r: {
    agent_name: string;
    task_type?: TaskType;
    project?: string | null;
  }) => string | null;
  /** What a routine copies onto each task it opens. */
  routineTaskExtras: (r: Pick<RoutineRow, keyof RoutineExtras>) => {
    extraSkills: string[];
    extraMcpServers: string[];
    extraAllowedTools: string[];
  };
  /** Runs the clock; what it returns stops it. */
  startRoutines: () => () => void;
  backupStatus: () => BackupStatus;
  /** Idempotent: creates or re-enables the canonical 03:30 routine. */
  enableBackupRoutine: () => BackupStatus;
}
