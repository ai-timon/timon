/** System area `projects`: the registered projects, their folder, what is recorded of each, whether work already happens in a folder, and which of them a caller may see. */
import type { ActiveMissionRow, ProjectRow } from './rows.js';
import type { AgentSummary, CwdReport, DbViewer, ProjectMeta } from './shared.js';

export type Workspace = {
  slug: string;
  name: string;
  color: string | null;
  lead_agent: string | null;
  /** Project slugs in this pole. */
  projects: string[];
};

export type ProjectUsage = {
  project: string;
  since: number;
  until: number;
  rows: ProjectUsageRow[];
  total: UsageTokens;
};

export type ProjectUsageRow = UsageTokens & {
  /** Base backend id (`claude`, `codex`…). */
  backend: string;
  /** Account id, null for the backend's default sign-in. */
  account: string | null;
  account_name: string | null;
};

export type UsageTokens = {
  input_tokens: number;
  output_tokens: number;
  /** Prompt tokens served from the cache. */
  cache_read_tokens: number;
  cache_creation_tokens: number;
  /** Turns (results) counted. */
  turns: number;
};

export type ProjectCwd = CwdReport & {
  /** The registered cwd when the daemon can use it, null otherwise. */
  cwd: string | null;
};

/** What `timon.projects` holds. */
export interface SystemProjects {
  listAgents: () => AgentSummary[];
  listWorkspaceRecords: () => Workspace[];
  /** Is the mission working right now, as every activity view reads it? */
  missionTurnActive: (missionId: string) => boolean;
  /** What the missions of one consumed since a date, and the reading of that date (`7d`, an ISO date, an epoch). */
  parseTimeBound: (input: string | undefined | null, now?: number) => number | null;
  /** Token usage of a project over `[since, until]` (epoch milliseconds). */
  projectUsage: (project: string, since: number, until?: number) => ProjectUsage;
  listActiveMissions: (endedSince: number, viewer?: DbViewer | null) => ActiveMissionRow[];
  missionStartsByDay: (dayStarts: readonly number[], viewer?: DbViewer | null) => Array<{
    agent_name: string;
    day: number;
    n: number;
  }>;
  lastActivityByAgent: () => Array<{
    agent_name: string;
    at: number;
  }>;
  listProjectRows: () => ProjectRow[];
  /** Hex colour derived from a text (slug or name). */
  autoColorFor: (input: string) => string;
  /** Does the path match an agent's cwd or a task's worktree? */
  isKnownCwd: (cwd: string) => boolean;
  /**
   * Project slugs: union of the DB (source of truth for meta) ∪ the folders ~/.timon/projects/ (transition safety
   * + projects that only have roles/memory).
   */
  listProjects: () => string[];
  projectDir: (slug: string) => string;
  /** Project meta (DB). Transition fallback: if not migrated yet, reads the meta.json, persists it in the DB, and returns the result. */
  readMeta: (slug: string) => ProjectMeta;
  reportOf: (resolved: ProjectCwd) => CwdReport;
  /** A project's cwd, only if the daemon can really reach it as a directory. */
  resolveProjectCwd: (slug: string) => ProjectCwd;
  /** The projects `viewer` may see, for a list to filter: `null` means every one (nothing to filter), a set means only these slugs. */
  visibleProjectSlugs: (viewer: DbViewer | null | undefined) => ReadonlySet<string> | null;
  /** Upserts meta into the DB. */
  writeMeta: (slug: string, meta: ProjectMeta) => ProjectMeta;
}
