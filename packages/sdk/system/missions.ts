/**
 * System area `missions`: the conversations, as the chat itself reads, feeds
 * and starts them. A read goes through a viewer: a package never sees a mission
 * the person or the token behind the request could not.
 */
import type { Request, Response } from 'express';
import type { BackendName, ImageAttachment } from '../src/provider/types.js';
import type { MissionOrigin } from './chrome.js';
import type { EventRow, MissionRow, Source } from './rows.js';
import type { DbViewer, PreambleMode, PromptPresentation, RemoteOrigin, UserEventOrigin } from './shared.js';

export type MissionsViewer = DbViewer | null;

/** A follow-up turn as the composer sends it (`POST /api/agents/:id/send`). */
export type MissionTurnBody = {
  input: string;
  images?: Array<{
    media_type: string;
    data: string;
  }>;
  /** Anything that is not an image: persisted on disk, announced by its path (chat-attachments.ts). */
  attachments?: unknown;
  /** Long clipboard pastes the composer pulled out of the input. */
  pasted?: unknown;
  /** Recent spoken exchanges, when GPT-Live delegated this turn. */
  voiceContext?: unknown;
  /** `{ event_id }` of the earlier message of this mission the turn answers. */
  reply_to?: unknown;
};

/**
 * A turn whose agent part is not what the human wrote: the thread keeps `text` and draws `presentation`; `input`
 * goes to the agent as it is, never expanded.
 */
export type ShownTurn = {
  text: string;
  presentation: PromptPresentation;
};

export type SpawnOptions = {
  /** One explicit request from the setup browser. */
  welcomeRetry?: boolean;
  /** Another machine causes the mission: set by the call path alone (a plugin's `remote`), never from a request body. */
  remoteOrigin?: RemoteOrigin | null;
  /** Causal root supplied by the caller, otherwise the mission is its own root. */
  traceId?: string | null;
  /** Workflow ownership is persisted on the mission for event routing. */
  workflow?: {
    runId: string;
    nodeId: string | null;
  } | null;
  parentMissionId?: string;
  /**
   * Session resume override: undefined → default — resume the agent's most recent session string → resume this
   * specific session_id null → don't pass --resume at all (fresh conversation)
   */
  explicitResume?: string | null;
  /** Inline images for the first user turn (pasted from clipboard or attached). */
  images?: ImageAttachment[];
  /** Per-mission LLM override. */
  backendOverride?: BackendName | null;
  modelOverride?: string | null;
  /** How much of Timon's preamble this mission gets. */
  preamble?: PreambleMode | null;
  /** Who wrote the first message when it is not the human. */
  origin?: UserEventOrigin | null;
  /** The mission carries on a conversation a person had (`missions.user_engaged`). */
  userEngaged?: boolean;
  /** Display-only sectioning of that first message (a slash expansion folds the inlined skill away). */
  presentation?: PromptPresentation | null;
  /**
   * What the thread and the mission row keep of that first message, when the agent reads more than the human
   * wrote: the agent's part never comes back on screen.
   */
  logMessage?: string;
  /**
   * What the mission row keeps (list preview, generated title, search) when `logMessage` is empty: a batch posted
   * without a message is still named by the user's own words, never by the agent's part.
   */
  missionLabel?: string;
  /** Mission id decided by the caller. */
  missionId?: string;
  /** Override of `cfg.permission_mode` (e.g. */
  permissionModeOverride?: string | null;
  /** Extra skills injected for this spawn only — merged on top of the agent's config.json skills. */
  extraSkills?: string[];
  /** Extra MCP server IDs injected for this spawn only (merged with cfg.mcp_servers). */
  extraMcpServers?: string[];
  /** Full replacement of cfg.mcp_servers for this mission. */
  mcpServersOverride?: string[];
  /** Tool patterns to pre-allow for this spawn (merged with cfg.allowed_tools and the allowed_tools declared by skills). */
  extraAllowedTools?: string[];
  /** Override of `cwd` for this mission. */
  cwdOverride?: string;
  /** Reasoning level for this mission ("low", "medium", "high", "xhigh"). */
  reasoningEffort?: string | null;
  /** Account the mission runs as. */
  ownerUserId?: string | null;
  /** Frozen browser selection; null disables and undefined inherits. */
  browserProfileId?: string | null;
  /**
   * Display name the launcher gives the mission: a task title, a workflow node, the `title` of `mission_spawn` or
   * `timon spawn --title`.
   */
  title?: string | null;
  /** What the thread opens on, before its first turn: an exchange Timon held itself. */
  openingEvents?: ReadonlyArray<{
    type: string;
    payload: object;
  }>;
};

/** This mission's backend has no more quota: the turn is refused before being launched. */
export declare class BackendExhaustedError extends Error {
  readonly backend: string;
  /** The model refused: the exclusion may cover its quota group alone. */
  readonly model: string | null;
  constructor(backend: string, model?: string | null);
}

export type PromptResult = {
  text: string;
  usage: {
    input_tokens: number | null;
    output_tokens: number | null;
    cache_read_input_tokens: number | null;
    cache_creation_input_tokens: number | null;
  };
};

/** What `timon.missions` holds. */
export interface SystemMissions {
  get: (viewer: MissionsViewer, id: string) => MissionRow | null;
  /** Its history, or `null` for a mission this viewer may not read. */
  events: (viewer: MissionsViewer, id: string) => EventRow[] | null;
  exists: (id: string) => boolean;
  /** Whether a person is in front of the mission; `null` for an unknown one. */
  attended: (id: string) => boolean | null;
  /** Who started the mission (`routine`: a schedule or a trigger); `null` for an unknown one. */
  originOf: (id: string) => MissionOrigin | null;
  /** Whether the mission's provider can carry a tool's question to that person. */
  answersElicitations: (id: string) => boolean;
  /**
   * A turn with no origin, or from the browser extension, is a person's: it sets aside the form the agent waits
   * on, like a message typed in the chat.
   */
  sendTurn: (mission: MissionRow, body: MissionTurnBody, origin: UserEventOrigin | null, shown: ShownTurn | undefined,
    viewer: DbViewer | null) => Promise<{
    status: number;
    body: Record<string, unknown>;
  }>;
  /** The live stream of the events a request may see, narrowed to one mission by its `id` parameter. */
  stream: (req: Request, res: Response) => void;
  /** The backend a mission runs on: its override, else its agent's, else the default. */
  backendOf: (mission: {
    backend_override: string | null;
    agent_name: string;
  }) => string;
  /** The folder the mission works in, `null` when it has none here. */
  cwdOf: (id: string) => string | null;
  /** What drives the mission besides a person: its Kanban task or its workflow. */
  runnerOf: (id: string) => 'task' | 'workflow' | null;
  turnActive: (id: string) => boolean;
  /** What will open another turn by itself: work handed over, an answer awaited, a card in front of a person. Empty: nothing. */
  waitsFor: (id: string) => Array<'task' | 'mission' | 'request' | 'return' | 'person'>;
  /**
   * Cuts the turn under way, as the chat's Stop button does; `false` when there is none. An agent that ignores it
   * loses its process 30 seconds later. `source` names the caller in the daemon's log.
   */
  stopTurn: (id: string, source: string) => boolean;
  spawn: (agentName: string, mission: string, source?: Source, opts?: SpawnOptions) => Promise<string>;
  /** This mission's backend has no more quota: the turn is refused before being launched. */
  BackendExhaustedError: typeof BackendExhaustedError;
  /** The mission behind a request that may ask another model a short question, and asking it. */
  authorizeSubagent: (req: Request) => {
    key: string;
    ownerId: string | null;
    stillAllowed: () => boolean;
    missionId?: undefined;
    seriesFallback?: undefined;
  } | {
    key: string;
    ownerId: string;
    missionId: string;
    stillAllowed: () => boolean;
    seriesFallback: (backend: string, fromModel: string) => {
      backend: string;
      model: string;
    } | null;
  } | null;
  runSubagent: (caller: {
    key: string;
    ownerId: string | null;
    missionId?: string;
    stillAllowed: () => boolean;
    seriesFallback?: (backend: string, fromModel: string) => {
      backend: string;
      model: string;
    } | null;
  }, raw: unknown, disconnected: AbortSignal) => Promise<{
    kind: 'untrusted_data';
    backend: string;
    model: string;
    data: unknown;
    usage: PromptResult['usage'];
    duration_ms: number;
  }>;
  /** Tells the live missions of a scope why one of their processes was killed. */
  notifyResourceKill: (missionPrefix: string, text: string) => Promise<number>;
  /** Keeps an event in the mission's thread and shows it live. */
  record: (missionId: string, type: string, payload: Record<string, unknown>) => {
    id: number;
    timestamp: number;
  };
}
