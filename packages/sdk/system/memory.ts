/**
 * System area `memory`: what the agents remember. The rules, the facts and the
 * files stay in the daemon, which writes them into the prompts of the missions
 * while the package runs (`MEMORY_MODULE_ID`); the package serves them, shows
 * them, and runs the jobs that gather them.
 */
import type { MemoryOverview, MemorySearchResult, PluginMemoryActor } from '../src/contract/memory.js';
import type { MemoryAuditRow, MemoryProposalRow, MemoryRuleRow } from './rows.js';
import type { DbViewer, SharedPlace } from './shared.js';

export type MemoryFile = {
  name: string;
  size: number;
  modified: number;
};

export type ProjectMemoryFile = {
  name: string;
  size: number;
  modified: number;
};

/** Error carrying an HTTP status, so the route relays it without guessing. */
export declare class MemoryRuleError extends Error {
  status: number;
  duplicate?: MemoryRuleRow;
  constructor(message: string, status: number, duplicate?: MemoryRuleRow);
}

export type AddRuleInput = {
  scope?: string;
  project?: string | null;
  agent?: string | null;
  role?: string | null;
  kind?: string;
  text?: string;
  tier?: string;
  /** Recalled only in the missions a person takes part in. */
  attended_only?: boolean;
  source?: string;
};

/** The writer of an addition, for the lifecycle event. */
export type AddRuleOptions = {
  /** Trusted origin mark (`plugin:<id>`), set by `ctx.memory` only. */
  pluginSource?: string;
  actor?: PluginMemoryActor;
};

export type ReviseOptions = {
  /** The new text says the same thing (a typo, a date): the sessions that hold the old wording stay resumable. */
  keepConversations?: boolean;
};

/** A test a row naming a project or an agent must pass to be shown. */
export type PlaceTest = (place: SharedPlace) => boolean;

export type BackfillResult = {
  runId: string;
  scopes: BackfillScopeResult[];
};

export type BackfillScopeResult = {
  scope: string;
  label: string;
  ruleCount: number;
  decisions: Array<BackfillDecision & {
    ruleText: string;
  }>;
  applied: boolean;
  stats: {
    updated: number;
    merged: number;
    archived: number;
    kept: number;
  };
};

export type BackfillDecision = {
  id: number;
  action: BackfillAction;
  tier?: 'core' | 'normal';
  scope?: 'project' | 'role' | 'global' | 'agent';
  project?: string | null;
  role?: string;
  intoId?: number;
  rationale?: string;
};

export type BackfillAction = 'update' | 'merge' | 'archive' | 'keep';

/** What `timon.memory` holds. */
export interface SystemMemory {
  /** The files of an agent: its memory, and the identity docs its prompt carries. */
  listMemory: (agent: string) => MemoryFile[];
  readMemory: (agent: string, file: string) => string | null;
  writeMemory: (agent: string, file: string, content: string) => MemoryFile;
  deleteMemory: (agent: string, file: string) => boolean;
  AGENT_DOC_MAX_BYTES: number;
  listDocs: (agent: string) => MemoryFile[];
  readDoc: (agent: string, file: string) => string | null;
  writeDoc: (agent: string, file: string, content: string) => MemoryFile;
  deleteDoc: (agent: string, file: string) => boolean;
  listProjectMemory: (slug: string) => ProjectMemoryFile[];
  readProjectMemory: (slug: string, file: string) => string | null;
  writeProjectMemory: (slug: string, file: string, content: string) => ProjectMemoryFile;
  deleteProjectMemory: (slug: string, file: string) => boolean;
  /** Error carrying an HTTP status, so the route relays it without guessing. */
  MemoryRuleError: typeof MemoryRuleError;
  RULE_KINDS: readonly ['pitfall', 'decision', 'preference'];
  RULE_SCOPES: readonly ['agent', 'project', 'role', 'global'];
  /** Validates, deduplicates and inserts. */
  addMemoryRule: (input: AddRuleInput, opts?: AddRuleOptions) => MemoryRuleRow;
  /** Manual edit of a rule, which keeps its id. */
  editMemoryRule: (id: number, patch: {
    scope?: string;
    project?: string | null;
    agent?: string | null;
    role?: string | null;
    kind?: string;
    text?: string;
    tier?: string;
    status?: string;
    supersedes?: number | null;
    attended_only?: boolean;
  }, opts?: ReviseOptions) => {
    rule: MemoryRuleRow;
    freshConversation: string[];
  } | undefined;
  /**
   * Deletes a rule, audits it, and fences the sessions of the agents it may have reached: `freshConversation`
   * names them, their next mission does not resume a session that still holds the rule.
   */
  removeMemoryRule: (id: number, actor?: PluginMemoryActor) => {
    rule: MemoryRuleRow;
    freshConversation: string[];
  } | undefined;
  /** What `removeMemoryRule` would answer, without writing anything: no deletion, no fence, no audit line, no event. */
  previewMemoryRuleRemoval: (id: number) => {
    rule: MemoryRuleRow;
    freshConversation: string[];
  } | undefined;
  getRule: (id: number) => MemoryRuleRow | undefined;
  listRules: (opts?: {
    scope?: string;
    project?: string | null;
    agent?: string | null;
    source?: string;
  }) => MemoryRuleRow[];
  groupedLearnings: (agent: string) => {
    hash: string;
    kind: string;
    text: string;
    count: number;
    lastTs: string;
  }[];
  listAudit: (opts?: {
    runId?: string;
    project?: string | null;
    limit?: number;
  }) => MemoryAuditRow[];
  memoryOverview: (viewer: DbViewer | null, team?: PlaceTest | null) => MemoryOverview;
  /** `onlySource` restricts the hits to the rules carrying that `source` (a plugin's own). */
  searchMemoryHits: (rawQuery: string, onlySource?: string, viewer?: DbViewer | null, team?: PlaceTest | null) => MemorySearchResult;
  /** A promotion waiting for a person, among those this caller may see. */
  getProposal: (viewer: DbViewer | null, id: number) => MemoryProposalRow | undefined;
  decideProposal: (id: number, status: 'accepted' | 'rejected') => MemoryRuleRow | undefined;
  /** Full or targeted backfill. */
  runBackfill: (opts?: {
    project?: string | null;
    onlyGlobal?: boolean;
    dryRun?: boolean;
  }) => Promise<BackfillResult>;
  /** Triggers an immediate pass (debug / manual test via endpoint). */
  runSynthesisNow: () => Promise<void>;
  /** Readies the memory, then captures and synthesizes until the package unloads. */
  start: () => void;
}
