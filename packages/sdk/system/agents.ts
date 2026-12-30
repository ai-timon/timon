import type { IRouter, NextFunction, Request, Response } from 'express';
import type { AgentConfig, AgentSummary, DbViewer, ProjectAction, RevealVia } from './shared.js';

export type RevealResult = {
  kind: 'revealed';
  path: string;
  /**
   * Channel actually used, reported by the host adapter — useful on the UI side to say why nothing opened when the
   * desktop is not reachable.
   */
  via: RevealVia;
} | {
  /** Nothing was launched: the daemon has no desktop session (Windows service in session 0, macOS LaunchDaemon). */
  kind: 'client';
  path: string;
  absolutePath: string;
  isDir: boolean;
};

/** The file is on the daemon's machine and nothing could show it: no desktop session here, and the caller cannot open it on its own. */
export declare class RevealUnavailableError extends Error {
  readonly code: any;
  constructor();
}

export type AgentDetails = AgentSummary & {
  system_prompt: string;
};

export type ProjectAccess = {
  /** `null` when the account may not even see the project. */
  role: ProjectRole | null;
  via: ProjectAccessVia | null;
  actions: readonly ProjectAction[];
};

export type ProjectRole = 'reader' | 'contributor' | 'manager';

/** Where an access comes from; `null` when there is none. */
export type ProjectAccessVia = 'open' | 'operator' | 'all' | 'owner' | 'member';

/** What `timon.agents` holds. */
export interface SystemAgents {
  /** Resolves an agent name to the EXACT name of its on-disk folder, CASE-INSENSITIVELY and whatever its Unicode normalisation. */
  canonicalAgentName: (name: string) => string;
  /** True for a name already in NFC that follows the rule. */
  isValidAgentName: (name: string) => boolean;
  /** Every name is stored and compared in NFC: macOS input may arrive decomposed. */
  normalizeAgentName: (raw: string) => string;
  normalizeAgentNameParam: (router: Pick<IRouter, 'param'>) => void;
  /** Opens the location in the host desktop's file manager. */
  revealAgentPath: (agentName: string, relPath: string, opts?: {
    clientCanOpen?: boolean;
  }) => Promise<RevealResult>;
  /** The file is on the daemon's machine and nothing could show it: no desktop session here, and the caller cannot open it on its own. */
  RevealUnavailableError: typeof RevealUnavailableError;
  loadConfig: (agentName: string) => AgentConfig;
  /** Writes some fields of an agent's configuration, with the checks and the respawn of its own route. */
  patchConfig: (name: string, patch: Partial<AgentConfig>) => AgentDetails;
  exists: (name: string) => boolean;
  names: () => string[];
  /** The cross-project orchestrator, whatever the person called it. */
  mainAgentName: () => string | null;
  /** What project sharing leaves a caller on an agent; `null` when nothing restricts it. */
  projectAccess: (viewer: DbViewer | null | undefined, name: string) => {
    project: string;
    access: ProjectAccess;
  } | null;
  /** The tools these skills pre-authorise for the agent that holds them. */
  readSkillsAllowedTools: (ids: string[]) => string[];
  getAgent: (name: string) => AgentDetails | null;
  /** Who writes, kept for the events the write causes. */
  recordWriteOrigin: (req: Request, _res: Response, next: NextFunction) => void;
  /** The agent whose mission calls, `null` for a person. */
  delegatingAgent: (req: Request, claimedMission?: string | null) => string | null;
  /** Whether a mission may rewrite the prompt of this agent, and the refusal with its trace. */
  promptRewriteRefusal: (req: Request, target: string) => string | null;
  /**
   * 403 + audit trail. Every refusal is recorded: an employee probing which overrides are accepted is exactly the
   * signal an operator wants to see, and the 403 alone leaves no trace.
   */
  rejectOverride: (req: Request, res: Response, action: string, target: string | null, reason: string) => true;
}
