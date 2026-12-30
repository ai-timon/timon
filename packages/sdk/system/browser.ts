/**
 * System area `browser`: the built-in browser as the daemon keeps it. The profiles, the sealed
 * passwords and the bridge to the desktop stay here, with the missions that hold them, so they
 * outlive the package that shows the browser and hands it to the agents.
 */
import type { Request } from 'express';
import type { ApiErrorBody } from '../src/contract/api-error.js';
import type { BrowserRecordingMetadata } from '../src/contract/browser-recordings.js';
import type { BuiltInBrowserReport } from '../src/contract/system.js';
import type { MissionRow } from './rows.js';
import type { BrowserProfile, BrowserProfileGrants, BrowserProfileScope, DaemonDeps, DbViewer, RegisteredProject } from './shared.js';

/** A trusted Cordis plugin can replace the choice of a navigation link. */
export interface BrowserNavigationExecutor {
  decide: (input: {
    target: string;
    candidates: {
      role: 'link' | 'tab';
      label: string;
    }[];
  }, ask: () => Promise<PickResult>, signal: AbortSignal) => Promise<PickResult>;
}

export type PickResult = {
  pick: number;
} | null;

export type DockerExec = (args: string[], timeoutMs: number) => DockerRun;

export type DockerRun = {
  ok: boolean;
  out: string;
  err: string;
};

export type CreateBrowserProfileInput = {
  name: string;
  owner_user_id?: string | null;
  scope_kind?: BrowserProfileScope;
  scope_ref?: string | null;
  grants?: BrowserProfileGrants;
};

export type BrowserProfileResolution = {
  ownerUserId: string | null;
  agentName?: string;
  project?: string | null;
  workflowSlug?: string;
  /** undefined = inherit; null = explicitly no browser. */
  selection?: string | null;
};

export type BrowserProjectInput = {
  /** `cfg.project` of the agent the browser belongs to. */
  agentProject?: string | null;
  workflowProject?: string | null;
  /** `task.project` of the task the mission runs. */
  taskProject?: string | null;
  /** The mission's own cwd (a task worktree); tried before the agent's. */
  cwdOverride?: string | null;
  agentCwd?: string | null;
  /** `?project=` of the panel: the project the user is looking at. */
  requested?: string | null;
};

/** A refusal the browser routes answer with. */
export declare class NativeBrowserError extends Error {
  readonly status: number;
  readonly body: ApiErrorBody;
  constructor(cause: string | ApiErrorBody, status?: number);
}

export type ChromeDetection = {
  found: true;
  binary: ChromeBinary;
} | {
  found: false;
  reason: 'none' | 'confined';
};

export type ChromeBinary = {
  path: string;
  flavour: ChromeFlavour;
  /** Name shown to the user. */
  name: string;
};

export type ChromeFlavour = 'chrome' | 'edge' | 'chromium';

export type NativeBrowserCapabilities = {
  available: boolean;
  /** The refusal in English; `refusal` is the same, coded for the webview to translate. */
  reason?: string;
  refusal?: ApiErrorBody;
  chrome: ChromeCapability;
  media?: {
    webrtc: boolean;
    encoded: boolean;
    iceServers: unknown[];
  };
};

/** What the sign-in flow can use on this machine. */
export type ChromeCapability = {
  available: true;
  name: string;
} | {
  available: false;
  reason: 'none' | 'confined';
  message: string;
};

/** A probe every caller shares: one read in flight, its answer kept for a while. */
export type SharedProbe<T> = {
  /** The answer still fresh, else the read in flight, else a new read. */
  get: () => Promise<T>;
  /** The last answer, however old, without waiting; a stale one starts a read in the background. */
  latest: () => T | undefined;
  /** The last answer, however old, and nothing else: no read starts. */
  peek: () => T | undefined;
  reset: () => void;
};

export type BuiltInBrowserRead = {
  report: BuiltInBrowserReport;
  /** A `systemctl` question timed out or could not run: the report is partial, keep it longer. */
  degraded: boolean;
};

export type BrowserCredentialMetadata = {
  id: string;
  profileId: string;
  origin: string;
  label: string;
  usernameHint: string;
  createdAt: number;
  updatedAt: number;
};

/** A value the mission's user typed for a page (`secret_request` with `origin`), as `list_credentials` shows it. */
export type RequestedCredentialMetadata = {
  id: string;
  origin: string;
  label: string;
  source: 'request';
  lifetime: string;
};

export type BrowserCredentialInput = {
  id?: string;
  origin: string;
  label?: string;
  username: string;
  password: string;
};

/** A conversion mission, its agent, and the recording it converts (null once that recording was deleted). */
export type ConversionMission = {
  missionId: string;
  agent: string | null;
  recording: BrowserRecordingMetadata | null;
};

/** What `timon.browser` holds. */
export interface SystemBrowser {
  navigationExecutor: () => BrowserNavigationExecutor | undefined;
  /** What the former engine, one container per project, left on the host. */
  leftoverLegacyNetwork: (exec?: DockerExec) => string | null;
  /** Removes the old engine's containers. */
  removeLegacyBrowserContainers: (exec?: DockerExec) => string[];
  userBrowserPilotGet: (userId: string) => string | null;
  userBrowserPilotSet: (userId: string, value: string | null) => void;
  createBrowserProfile: (input: CreateBrowserProfileInput, viewer?: DbViewer | null) => BrowserProfile;
  getBrowserProfile: (id: string, viewer?: DbViewer | null) => BrowserProfile | null;
  listBrowserProfiles: (viewer?: DbViewer | null) => BrowserProfile[];
  resolveBrowserProfile: (context: BrowserProfileResolution) => BrowserProfile | null;
  /**
   * Precedence: agent project → workflow project → task project → the `…/projects/<slug>` marker of the mission
   * cwd, then of the agent cwd → the registered project that contains one of those cwds → `requested`.
   */
  resolveBrowserProject: (input: BrowserProjectInput, registered?: () => RegisteredProject[]) => string | null;
  /** The profile a mission is still allowed now, `null` when its access was taken away. */
  missionProfile: (mission: MissionRow) => BrowserProfile | null;
  callNativeBrowser: (profileId: string, command: Record<string, unknown>, options?: {
    home?: string;
    timeoutMs?: number;
    deadlineMs?: number;
    signal?: AbortSignal;
  }) => Promise<unknown>;
  /** The body a browser route answers an unexpected failure with: a coded refusal, or the error's text as detail. */
  browserErrorBody: (error: unknown) => ApiErrorBody;
  /** A refusal the browser routes answer with. */
  NativeBrowserError: typeof NativeBrowserError;
  browserCommandTimeout: () => ApiErrorBody;
  browserResultUnknown: () => ApiErrorBody;
  /** The coded refusal of a sign-in with no usable Chrome: the webview shows it in the reader's language. */
  chromeMissingError: (reason: 'none' | 'confined') => ApiErrorBody;
  isBrowserGesture: (command: Record<string, unknown>) => boolean;
  nativeBrowserCapabilities: (detect?: () => ChromeDetection) => Promise<NativeBrowserCapabilities>;
  NATIVE_BROWSER_COMMAND_TIMEOUT_MS: number;
  /** Why no provider answers: the server's browser host, or the desktop app. */
  browserUnavailableRefusal: (source?: SharedProbe<BuiltInBrowserRead | null>) => Promise<ApiErrorBody>;
  /** The Chrome a person signs in with. */
  detectChrome: () => ChromeDetection;
  /** The sealed passwords. */
  deleteBrowserCredential: (profile: BrowserProfile, id: string) => boolean;
  /** Must run under the same controller lease/queue as ordinary browser input. */
  fillBrowserCredential: (profile: BrowserProfile, credentialId: string, call?: (profileId: string, command: Record<string, unknown>, options?: {
    home?: string;
    timeoutMs?: number;
    deadlineMs?: number;
    signal?: AbortSignal;
  }) => Promise<unknown>, commandActor?: 'human' | 'agent') => Promise<{
    filled: true;
  }>;
  /**
   * Fill a value the user typed for THIS mission (`secret_request` with `origin`) into the current page: its
   * password field, or its one-time-code field — never a username, never a submit.
   */
  fillRequestedCredential: (profile: BrowserProfile, missionId: string | null | undefined, credentialId: unknown, call?: (profileId: string,
    command: Record<string, unknown>, options?: {
    home?: string;
    timeoutMs?: number;
    deadlineMs?: number;
    signal?: AbortSignal;
  }) => Promise<unknown>, deps?: DaemonDeps) => Promise<{
    filled: true;
  }>;
  isRequestedCredentialId: (id: unknown) => boolean;
  /** The caller must resolve/authorize the profile first. */
  listBrowserCredentials: (profile: BrowserProfile) => BrowserCredentialMetadata[];
  /** The mission's requested page values, for `list_credentials`. */
  listRequestedCredentials: (missionId: string | null | undefined) => RequestedCredentialMetadata[];
  /**
   * User action only. This is a dedicated provider command, never arbitrary evaluation supplied by a page or
   * caller; capture results stay in the daemon.
   */
  saveBrowserCredentialFromPage: (profile: BrowserProfile, label?: string, call?: (profileId: string, command: Record<string, unknown>, options?: {
    home?: string;
    timeoutMs?: number;
    deadlineMs?: number;
    signal?: AbortSignal;
  }) => Promise<unknown>, commandActor?: 'human' | 'agent') => Promise<{
    credential: BrowserCredentialMetadata;
  }>;
  /** Internal write primitive; the HTTP facade admits signed-in owners only. */
  upsertBrowserCredential: (profile: BrowserProfile, input: BrowserCredentialInput) => BrowserCredentialMetadata;
  /** What a mission that turns a recording into a skill may do in the browser. */
  conversionBrowserCommand: <T>(body: T) => T;
  /** Refusal reason for a browser command of the conversion mission, or null. */
  conversionBrowserRefusal: (conversion: ConversionMission, body: unknown) => string | null;
  /** The conversion mission of a browser recording carrying this request, or null. */
  conversionMissionOf: (req: Request) => ConversionMission | null;
}
