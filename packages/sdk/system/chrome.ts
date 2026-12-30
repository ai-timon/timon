import type { Request, Response } from 'express';
import type { IncomingMessage } from 'node:http';
import type { z } from 'zod';
import type { ApiErrorBody } from '../src/contract/api-error.js';
import type { ImageAttachment } from '../src/provider/types.js';
import type { AuditLogRow, EventRow, MissionListRow, UserPrefs, UserRow, WorkspaceRow } from './rows.js';
import type { AgentSummary, DbViewer, PromptPart, PromptPresentation, ThrottleVerdict, UserEventOrigin } from './shared.js';

export type AnnotationsInput = {
  url: string;
  items: {
    n: number;
    kind: 'pin' | 'box' | 'arrow' | 'stroke';
    comment?: string | undefined;
    selector?: string | undefined;
    tag?: string | undefined;
    text?: string | undefined;
    rect?: { x: number; y: number; width: number; height: number; } | undefined;
  }[];
  title?: string | undefined;
  viewport?: { width: number; height: number; } | undefined;
  scroll?: { x: number; y: number; } | undefined;
};

export type HistoryRow = {
  type: string;
  payload: string;
};

/**
 * A conversation's history as the side panel draws it: the person's words and the agent's answers, nothing else
 * (no tool calls, no thinking, no runtime preamble, and not the page block appended to a turn: the panel shows a
 * chip).
 */
export type HistoryMessage = {
  role: 'user' | 'assistant';
  text: string;
  page_attached?: boolean;
};

export type TurnOriginRow = {
  type: string;
  payload: string;
};

export type PageContext = {
  url: string;
  title?: string | undefined;
  text?: string | undefined;
  selection?: string | undefined;
  truncated?: boolean | undefined;
};

export type TurnPlan = {
  ok: false;
  status: number;
  body: ApiErrorBody;
} | {
  ok: true;
  /** A page or a picture rides with the message. */
  attached: boolean;
  pagesAttached: number;
  truncated: boolean;
  /** The turn for one mission once its backend is known (it decides what the agent can read). */
  turnFor: (missionId: string, backend: string, extra?: string) => Turn;
};

export type Turn = {
  input: string;
  shown: {
    text: string;
    presentation: PromptPresentation;
  };
  images?: PreparedImage['inline'];
};

export type PreparedImage = {
  /** For the backend's inline image channel. */
  inline: ImageAttachment[];
  /** The file written for a backend that reads Timon's disk. */
  file: PersistedAttachment | null;
  /** The framed mention appended to the agent's input (an instruction part, never drawn in the thread). */
  part: PromptPart;
};

export type PersistedAttachment = {
  name: string;
  path: string;
  size: number;
  mime: string;
};

export type ExtensionGrant = {
  token: ExtensionTokenRow;
  user: UserRow;
};

export type ExtensionTokenRow = {
  id: string;
  user_id: string;
  extension_id: string;
  name: string;
  created_at: number;
  last_seen_at: number;
  revoked_at: number | null;
  /** The HTTPS origin the extension was paired through when its Chrome is on another computer than this daemon, else null. */
  remote_origin: string | null;
};

export type AddOptions = {
  installWaitMs?: number;
  pollMs?: number;
  openWaitMs?: number;
  /**
   * `false`: the browser was already offered the extension (external extension entry), so no install page is
   * opened; the profile is only watched.
   */
  openInstallPage?: boolean;
};

export type PresenceInput = {
  /** The random key the extension keeps in its own storage: how the daemon finds this profile's folder on disk. */
  profileKey?: string | null;
  label: string;
  account: string | null;
  enabled: boolean;
  paused: boolean;
  javascript: boolean;
  agents: AutonomousAgent[];
};

export type AutonomousAgent = {
  agent: string;
  windowId: number | null;
  site: string | null;
  tabs: number;
  since: number;
};

export declare class AutonomousError extends Error {
  readonly code: AutonomousErrorCode;
  constructor(code: AutonomousErrorCode, message: string);
}

export type AutonomousErrorCode = 'not_connected' | 'profile_not_connected' | 'profile_not_paired' | 'profile_open_failed'
  | 'profile_open_timeout' | 'autonomous_off' | 'paused' | 'javascript_off' | 'upload_remote' | 'timeout' | 'disconnected'
  | 'unknown_profile' | 'ambiguous_profile';

export type AutonomousResult = {
  ok: boolean;
  error?: string;
  data?: unknown;
};

export declare class ConsentRequiredError extends Error {

}

export type ExtensionTool = 'tabs_context' | 'tabs_create' | 'tabs_close' | 'navigate' | 'get_page_text' | 'read_page' | 'find' | 'computer'
  | 'form_input' | 'upload_file' | 'handle_dialog' | 'wait_for' | 'downloads' | 'console_messages' | 'network_requests' | 'javascript_exec';

export type SharedState = {
  rev: number;
  settings: SharedSettings;
  updated_at: number;
};

export type SharedSettings = {
  enabled: boolean;
  ask: boolean;
  javascript: boolean;
  blocked: SharedBlocked;
};

export type SharedBlocked = Record<string, {
  agent?: string;
  at?: string;
}>;

export type SetupProfile = {
  /** `<browser key>|<profile folder>`: what the app sends back to say which profile. */
  id: string;
  browser: string;
  name: string;
  email: string;
  state: SetupState;
  /** Paired once, but the extension is no longer in this profile (the state is `not_installed`). */
  removed: boolean;
  /** Timon is waiting for the extension of this profile (the person is adding it) or pairing it. */
  adding: boolean;
  /** The last attempt ended without the extension connecting. */
  failed: 'open' | 'timeout' | null;
  /** Whether autonomous agents are on in this profile, as the connected extension reports it; null when not connected. */
  autonomy: boolean | null;
  /** The HTTPS address a Chrome on ANOTHER computer pairs through; null for a profile of this machine. */
  remote: string | null;
};

/** `connected`: the extension is paired and answering. */
export type SetupState = 'connected' | 'paired' | 'installed' | 'not_installed';

export type Push = (command: AutonomousCommand) => void;

/** `panel_window_id`: set when the turn behind the command was typed in the side panel of that browser window. */
export type AutonomousCommand = {
  id: string;
  agent: string;
  tool: ExtensionTool;
  args: Record<string, unknown>;
  deadline: number;
  panel_window_id?: number;
};

export type ClaimResult = {
  status: 'pending';
} | {
  status: 'denied';
} | {
  status: 'approved';
  token: string;
  row: ExtensionTokenRow;
} | {
  status: 'gone';
};

export type PairRequestView = {
  id: string;
  label: string;
  extension_id: string;
  created_at: number;
  expires_at: number;
};

export declare class PairRequestLimitError extends Error {
  constructor();
}

/** The folder a profile key lives in, as the daemon finds it on disk. */
export type FolderOfKey = {
  browserKey: string;
  profileDir: string;
};

export type AutopairOutcome = {
  ok: true;
  row: ExtensionTokenRow;
  token: string;
  browserKey: string;
  profileDir: string;
}
/** `retry`: the profile key is not on disk yet; the same code may be tried again. */
| {
  ok: false;
  reason: 'invalid' | 'retry';
};

export declare class ExtensionCodeLimitError extends Error {
  constructor();
}

/** What a listing shows: never the hash. */
export type PublicExtensionToken = ExtensionTokenRow;

export type Env = {
  ctx?: ChromeEnv;
  io?: ExternalExtensionsIo;
};

export type ChromeEnv = {
  platform: NodeJS.Platform;
  home: string;
  env: NodeJS.ProcessEnv;
};

/** Test and tooling seam: the disk and the registry. */
export type ExternalExtensionsIo = {
  /** The browser is installed and has been run: its `Local State` exists. */
  detected: (browser: ChromeBrowser) => boolean;
  readFile: (path: string) => string | null;
  writeFile: (path: string, content: string) => void;
  removeFile: (path: string) => void;
  /** The `update_url` of a registry key, or `null` when the key or value is absent. */
  regGet: (key: string) => Promise<string | null>;
  regSet: (key: string, value: string) => Promise<void>;
  regDelete: (key: string) => Promise<void>;
};

export type ChromeBrowser = {
  key: ChromeFlavourKey;
  /** Shown to the person and to the agent. */
  name: string;
  /** The folder holding `Local State` and the profile folders. */
  userDataDir: string;
  /** macOS application name for `open -a`; Linux executable; Windows App Paths name. */
  launcher: string;
  /** Flags every launch needs: a user-data folder that is not the browser's default, a test extension. */
  extraArgs?: string[];
};

export type ChromeFlavourKey = 'chrome' | 'chrome-beta' | 'chrome-dev' | 'chrome-canary' | 'chrome-for-testing' | 'chromium' | 'brave'
  | 'edge' | 'vivaldi' | 'arc';

export type EverywhereStatus = {
  /** A store id is configured: the entry can be written. */
  available: boolean;
  /** The entry is in place for every browser that can take it (and there is at least one). */
  placed: boolean;
  browsers: ExternalBrowserState[];
};

export type ExternalBrowserState = {
  key: ChromeFlavourKey;
  name: string;
  placed: boolean;
};

export declare class EverywhereError extends Error {
  readonly code: 'no_store_id' | 'no_browser';
  constructor(code: 'no_store_id' | 'no_browser', message: string);
}

export type GroupMember = {
  agent: string;
  mission: string;
};

export type Answer = {
  decision: 'deny';
} | {
  decision: 'allow';
  answers?: Record<string, AnswerValue>;
};

export type AnswerValue = string | string[] | {
  choice?: string;
  choices?: string[];
  text: string;
};

export type AnswerOutcome = {
  ok: true;
} | {
  ok: false;
  status: number;
  code: string;
  message: string;
};

export type ControlMission = {
  id: string;
  agent: string;
  title: string | null;
  /** `conversation` (typed by the person), `task` (Kanban), `delegated` (another agent's) or `routine`. */
  kind: 'conversation' | 'task' | 'delegated' | 'routine';
  started_at: number;
  /** A card of this mission waits for an answer. */
  waiting: boolean;
};

export type ControlTask = {
  id: string;
  title: string;
  agent: string;
  project: string | null;
  status: 'IN_PROGRESS' | 'BLOCKED';
  blocked_reason: string | null;
  updated_at: number;
};

export type ControlNotification = {
  id: string;
  type: string;
  urgent: boolean;
  title: string;
  body: string | null;
  mission_id: string | null;
  created_at: number;
};

export type PendingCard = {
  /** The id to answer with. */
  id: string;
  /** `question`: answered with `answers`; `permission` and `command`: allowed or denied; `plan`: only the app can answer. */
  kind: 'question' | 'permission' | 'command' | 'plan';
  mission_id: string;
  agent: string;
  created_at: number;
  /** Auto-deny deadline (epoch ms), when the card has one. */
  expires_at: number | null;
  message?: string;
  questions?: QuestionItem[];
  tool_name?: string;
  /** One line saying what the tool would do: its command, file or address. */
  detail?: string;
  choices?: Array<'allow' | 'deny'>;
  note?: string | null;
  project?: string | null;
};

export type QuestionItem = {
  question: string;
  header: string | null;
  multi: boolean;
  placeholder: string | null;
  options: Array<{
    label: string;
    description: string | null;
  }>;
};

export type NewClip = {
  project?: string | null;
  title: string;
  url: string;
  excerpt?: string;
  note?: string;
};

export type ClipRow = {
  id: string;
  user_id: string;
  project: string | null;
  title: string;
  url: string;
  excerpt: string;
  note: string;
  created_at: number;
};

export declare class ClipLimitError extends Error {
  constructor();
}

export type TaskCaptureInput = {
  project: string;
  title: string;
  type: 'code' | 'research' | 'chore';
  idea_only: boolean;
  note?: string | undefined;
  page?: { url: string; title?: string | undefined; selection?: string | undefined; } | undefined;
  annotations?: {
    url: string;
    items: {
      n: number;
      kind: 'pin' | 'box' | 'arrow' | 'stroke';
      comment?: string | undefined;
      selector?: string | undefined;
      tag?: string | undefined;
      text?: string | undefined;
      rect?: { x: number; y: number; width: number; height: number; } | undefined;
    }[];
    title?: string | undefined;
    viewport?: { width: number; height: number; } | undefined;
    scroll?: { x: number; y: number; } | undefined;
  } | undefined;
  screenshot?: string | undefined;
};

export type TeachInput = {
  name: string;
  start_url: string;
  agent: string;
  steps: ({
    kind: 'navigate';
    url: string;
    label?: string | undefined;
  } | {
    kind: 'click';
    target: { role?: string | undefined; name?: string | undefined; tag?: string | undefined; selector?: string | undefined; };
    label?: string | undefined;
  } | {
    kind: 'type';
    target: { role?: string | undefined; name?: string | undefined; tag?: string | undefined; selector?: string | undefined; };
    value?: string | undefined;
    variable?: string | undefined;
    label?: string | undefined;
  } | {
    kind: 'key';
    key: string;
    label?: string | undefined;
  } | {
    kind: 'scroll';
    direction: 'up' | 'down';
    label?: string | undefined;
  } | { kind: 'wait'; seconds: number; label?: string | undefined; })[];
  description?: string | undefined;
  variables?: { name: string; hint?: string | undefined; }[] | undefined;
  routine?: { every: 'day' | 'weekday' | 'week'; at: string; tz?: string | undefined; } | undefined;
};

export type TaughtStep = {
  kind: 'navigate';
  url: string;
  label?: string | undefined;
} | {
  kind: 'click';
  target: { role?: string | undefined; name?: string | undefined; tag?: string | undefined; selector?: string | undefined; };
  label?: string | undefined;
} | {
  kind: 'type';
  target: { role?: string | undefined; name?: string | undefined; tag?: string | undefined; selector?: string | undefined; };
  value?: string | undefined;
  variable?: string | undefined;
  label?: string | undefined;
} | {
  kind: 'key';
  key: string;
  label?: string | undefined;
} | {
  kind: 'scroll';
  direction: 'up' | 'down';
  label?: string | undefined;
} | { kind: 'wait'; seconds: number; label?: string | undefined; };

export declare class UploadPathError extends Error {

}

export type UploadFiles = {
  paths: string[];
  sizes: number[];
};

export declare class SynthesisError extends Error {
  readonly code: 'unavailable' | 'failed';
  constructor(code: 'unavailable' | 'failed', message: string);
}

export type Synthesizer = (text: string) => Promise<Buffer>;

export type WatchRow = {
  id: string;
  user_id: string;
  name: string;
  url: string;
  mode: WatchMode;
  target: WatchTarget;
  selector: string | null;
  condition: WatchCondition;
  cond_value: string | null;
  interval_min: number;
  /** The agent told when the watch fires; null: a notification only. */
  agent: string | null;
  paused: number;
  created_at: number;
  next_check_at: number;
  last_check_at: number | null;
  last_excerpt: string | null;
  last_fp: string | null;
  last_number: number | null;
  last_met: number | null;
  last_error: string | null;
  errors: number;
  /** The last alert, and the last one the extension showed as a Chrome notification. */
  alert_seq: number;
  alert_acked: number;
  alert_text: string | null;
  alert_at: number | null;
};

export type WatchMode = 'daemon' | 'browser';

export type WatchTarget = 'page' | 'element' | 'price';

export type WatchCondition = 'change' | 'below' | 'contains' | 'not_contains';

export type NewWatch = {
  userId: string;
  name: string;
  url: string;
  mode: WatchMode;
  target: WatchTarget;
  selector: string | null;
  condition: WatchCondition;
  condValue: string | null;
  intervalMin: number;
  agent: string | null;
};

export type ReadingRow = {
  id: number;
  watch_id: string;
  at: number;
  excerpt: string | null;
  number: number | null;
  triggered: number;
  error: string | null;
};

export type Step = {
  compound: Compound;
  combinator: ' ' | '>';
};

export type Compound = {
  tag?: string;
  id?: string;
  classes: string[];
  attrs: Array<{
    name: string;
    value?: string;
  }>;
  nth?: number;
};

export type PageFetcher = (url: string) => Promise<Fetched>;

export type Fetched = {
  status: number;
  contentType: string;
  html: string;
  tooLarge: boolean;
};

/** What reading the page gave: the watched text, or why there is none. */
export type ReadResult = {
  ok: true;
  text: string;
} | {
  ok: false;
  error: WatchErrorCode;
};

/** Reasons a check can fail: codes, so the extension can say them in the person's language. */
export type WatchErrorCode = 'blocked_destination' | 'login_required' | 'http_error' | 'not_html' | 'too_large' | 'fetch_failed'
  | 'element_not_found' | 'selector_unsupported';

export type Notifiers = {
  notify: (row: WatchRow, title: string, body: string, kind: 'report' | 'alert') => void;
  agent: (row: WatchRow, prompt: string) => Promise<void>;
};

export type Outcome = {
  at: number;
  excerpt: string | null;
  fingerprint: string | null;
  number: number | null;
  met: boolean | null;
  error: string | null;
  triggered: boolean;
  /** What the alert says, when `triggered`. */
  alertText: string | null;
};

export declare class WatchLimitError extends Error {
  constructor();
}

export declare class TabLeaseError extends Error {
  readonly code: 'tab_not_lent' | 'tab_unreachable' | 'timeout' | 'revoked';
  constructor(code: 'tab_not_lent' | 'tab_unreachable' | 'timeout' | 'revoked', message: string);
}

export type LentTab = {
  tabId: number;
  url: string;
  title: string;
};

export type TabResult = {
  ok: boolean;
  error?: string;
  data?: unknown;
};

export type TabAction = 'scroll' | 'navigate' | 'wait_for' | 'type' | 'screenshot' | 'click' | 'snapshot' | 'press' | 'close_tab';

export type Listener = (command: TabCommand) => void;

export type TabCommand = {
  id: string;
  tab: number;
  action: TabAction;
  args: Record<string, unknown>;
  deadline: number;
};

export type MissionOrigin = 'agent' | 'routine' | 'system' | 'user' | 'task';

/**
 * What the address is read from: an Express request, or a bare upgrade request (a WebSocket never goes through
 * Express, its audit rows must not differ).
 */
export type AuditSource = Pick<IncomingMessage, 'headers' | 'socket'>;

export type SkillDetails = SkillSummary & {
  content: string;
};

export type SkillSummary = {
  id: string;
  title: string;
  size: number;
  updated_at: number;
};

export type SkillAttachmentScope = 'project' | 'agent' | 'role' | 'global';

export type SkillAttachment = {
  id: number;
  skill: string;
  scope: SkillAttachmentScope;
  /** '' for global, else the project slug, role id or agent name. */
  target: string;
  mode: SkillMode;
  exclude: boolean;
  created_at: number;
  updated_at: number;
};

export type SkillMode = 'include' | 'import';

/** A create-only write found the skill already there: the route answers 409. */
export declare class SkillExistsError extends Error {
  readonly skillId: string;
  constructor(skillId: string);
}

/** What `timon.chrome` holds. */
export interface SystemChrome {
  /** What a message of the panel carries: marked points, a picture, pages, and the turn they make. */
  AnnotationsSchema: z.ZodType<{
    url: string;
    items: {
      n: number;
      kind: 'pin' | 'box' | 'arrow' | 'stroke';
      comment?: string | undefined;
      selector?: string | undefined;
      tag?: string | undefined;
      text?: string | undefined;
      rect?: { x: number; y: number; width: number; height: number; } | undefined;
    }[];
    title?: string | undefined;
    viewport?: { width: number; height: number; } | undefined;
    scroll?: { x: number; y: number; } | undefined;
  }>;
  /** The origin of a turn typed in the panel of browser window `windowId` (absent or invalid: the window is unknown). */
  chromeOrigin: (windowId?: number | null) => UserEventOrigin;
  /** The block an agent reads: the person's points first, then what the page said about each element, fenced. */
  formatAnnotations: (input: AnnotationsInput) => string;
  /** The last `limit` messages of a conversation, oldest first. */
  historyOf: (rows: HistoryRow[], limit?: number) => HistoryMessage[];
  imageSchema: z.ZodType<{ media_type: 'image/png' | 'image/jpeg'; data: string; source_url?: string | undefined; }>;
  /** Rows oldest first, as `listChatEvents` returns them. */
  latestTurnIsChrome: (rows: readonly TurnOriginRow[]) => boolean;
  /** The window of the panel the current turn was typed in, when it is a Chrome turn that said which one. */
  latestTurnWindow: (rows: readonly TurnOriginRow[]) => number | null;
  pageContextsSchema: z.ZodType<{
    url: string;
    title?: string | undefined;
    text?: string | undefined;
    selection?: string | undefined;
    truncated?: boolean | undefined;
  } | {
    url: string;
    title?: string | undefined;
    text?: string | undefined;
    selection?: string | undefined;
    truncated?: boolean | undefined;
  }[]>;
  planTurn: (message: string, page: PageContext | PageContext[] | undefined, imageBody: {
    media_type: 'image/png' | 'image/jpeg';
    data: string;
    source_url?: string | undefined;
  } | undefined, marked?: string | null) => TurnPlan;
  /** The account and the token behind a request, as the gate read them, and a stream that ends with them. */
  extensionGrant: (req: Request) => ExtensionGrant | undefined;
  /** Registers an open stream of the extension: it closes when the token is revoked, the account disabled or no longer served. */
  trackExtensionStream: (req: Request, res: Response) => () => void;
  /** The agents' own window in Chrome, and the profiles it can use. */
  addExtensionToProfile: (userId: string, id: string, opts?: AddOptions) => {
    started: boolean;
    done: Promise<void>;
  } | null;
  /** The extension says who it is and how its settings stand. */
  announceConnection: (tokenId: string, userId: string, reported: PresenceInput, now?: number) => void;
  AUTONOMOUS_TIMEOUT_MS: number;
  AUTONOMOUS_TOOLS: readonly ['list_profiles', 'switch_profile', 'tabs_context', 'tabs_create', 'tabs_close', 'navigate', 'get_page_text',
    'read_page', 'find', 'computer', 'form_input', 'upload_file', 'handle_dialog', 'wait_for', 'downloads', 'console_messages',
    'network_requests', 'javascript_exec'];
  AutonomousError: typeof AutonomousError;
  /** When the person explicitly accepted what autonomous agents may do, or null: they have not. */
  autonomyConsent: (userId: string) => number | null;
  /** The extension's answer. */
  completeCommand: (tokenId: string, commandId: string, result: AutonomousResult) => boolean;
  ConsentRequiredError: typeof ConsentRequiredError;
  /** Sends one command to the Chrome profile of the agent and waits for its answer. */
  dispatchAgentCommand: (userId: string, agent: string, tool: ExtensionTool, args: Record<string, unknown>, opts?: {
    now?: number;
    timeoutMs?: number;
    openWaitMs?: number;
    panelWindowId?: number | null;
  }) => Promise<AutonomousResult>;
  /** A revoked extension token ends its connection. */
  endTokenConnection: (tokenId: string) => void;
  /**
   * The folder an extension key lives in, as the daemon finds it on disk: how the automatic pairing checks WHICH
   * profile redeems a code.
   */
  folderOfProfileKey: (key: string) => {
    browserKey: string;
    profileDir: string;
  } | null;
  /** `null`: nobody ever shared anything, so a new profile keeps its own defaults. */
  getSharedSettings: (userId: string) => SharedState | null;
  /** Where "Add to this profile" sends the person: the Chrome Web Store once the extension is listed, else the developer-mode help. */
  installPageUrl: () => {
    url: string;
    store: boolean;
  };
  /** The refusal of `chrome_tabs` / `chrome_tab_act` outside a turn typed in the Chrome side panel. */
  lentTabRefusal: (state?: 'off' | 'none' | 'ready' | 'closed') => string;
  /** The profiles of the person, with the one the agent uses marked. */
  listProfilesText: (userId: string, agent: string, now?: number) => string;
  /**
   * Opens each profile where Timon is not paired on the pairing page (it pairs the extension where it is
   * installed, and shows how to install it where it is not).
   */
  openPairingPages: (userId: string) => Promise<{
    opened: string[];
    failed: string[];
    skipped: number;
  }>;
  /** Every browser profile on the machine, with where its Timon extension stands. */
  profileSetupList: (userId: string, now?: number) => SetupProfile[];
  /** Merges the fields the extension sent (the others stay) and bumps the revision. */
  putSharedSettings: (userId: string, patch: Partial<SharedSettings>, now?: number) => SharedState;
  /**
   * A token was just granted to the extension of a known profile folder (automatic pairing): remember the folder
   * and the key at once, so the daemon can open this profile again without waiting for the extension's first
   * presence.
   */
  rememberPairedProfile: (tokenId: string, browserKey: string, profileDir: string, profileKey: string, label: string, now?: number) => void;
  /** The person's single switch for every profile that shares its settings. */
  setAutonomyByPerson: (userId: string, enabled: boolean, consent: boolean, now?: number) => SharedState;
  SHARED_BLOCKED_MAX: number;
  /** The extension's stream registers here to receive its commands. */
  subscribeConnection: (tokenId: string, push: Push) => () => void;
  /** Chooses the profile an agent works in from now on, remembered across its conversations. */
  switchProfile: (userId: string, agent: string, query: string, opts?: {
    browser?: string;
    now?: number;
    openWaitMs?: number;
    installWaitMs?: number;
  }) => Promise<string>;
  /** The automatic pairing: its pages, its codes, the requests a person answers. */
  autopairHtml: () => string;
  /** The page's script. Strings are embedded as JSON, never interpolated into code. */
  autopairScript: () => string;
  /** The asking extension collects the answer. */
  claimPairRequest: (id: string, secret: string, extensionId: string, now?: number) => ClaimResult;
  /** A request from an extension. */
  createPairRequest: (extensionId: string, profileKey: string, label: string, now?: number) => {
    id: string;
    secret: string;
    expiresAt: number;
  };
  daemonReachableUrl: () => string;
  /** Approve (the token is made for the approver) or refuse. */
  decidePairRequest: (id: string, userId: string, approve: boolean, name: string, now?: number) => boolean;
  installHtml: () => string;
  isKnownExtensionId: (id: string, env?: NodeJS.ProcessEnv) => boolean;
  /** The requests a person may decide, oldest first. */
  listPairRequests: (now?: number) => PairRequestView[];
  /** The page found no extension to hand the code to. */
  markAutopairAbsent: (rawCode: string, now?: number) => boolean;
  PairRequestLimitError: typeof PairRequestLimitError;
  /** Redeems a code. `folderOf(key)` tells where the extension's key lives on disk. */
  redeemAutopairCode: (rawCode: string, extensionId: string, name: string, profileKey: string,
    folderOf: (key: string) => FolderOfKey | null, now?: number) => AutopairOutcome;
  /** The tokens and the one-time codes. */
  EXTENSION_NAME_MAX: number;
  ExtensionCodeLimitError: typeof ExtensionCodeLimitError;
  /** The extension id of an `Origin` header, `null` when it is not an extension's. */
  extensionIdOfOrigin: (origin: string | undefined) => string | null;
  /** `XXXXX-XXXXX`, the form shown to the person who types it. */
  formatExtensionCode: (code: string) => string;
  getExtensionToken: (id: string) => ExtensionTokenRow | undefined;
  /** A signed-in person authorises one extension from the app: the token goes back to the app, which hands it over. */
  grantExtensionToken: (userId: string, extensionId: string, name: string, now?: number) => {
    row: ExtensionTokenRow;
    token: string;
  };
  /** The plaintext code is returned ONCE; only its hash is kept. */
  issueExtensionCode: (userId: string, now?: number) => {
    code: string;
    expiresAt: number;
  };
  isValidExtensionId: (id: unknown) => id is string;
  /** Own tokens; `all` (a superadmin) lists every account's. */
  listExtensionTokens: (userId: string, all: boolean) => PublicExtensionToken[];
  /** The code is consumed whatever follows. */
  redeemExtensionCode: (code: string, extensionId: string, name: string, now?: number, remoteOrigin?: string | null) => {
    row: ExtensionTokenRow;
    token: string;
  } | null;
  /** The origin an extension says it pairs through, as stored: an HTTPS origin and nothing else (no path, no credentials). */
  remoteOriginOf: (value: unknown) => string | null;
  revokeExtensionToken: (id: string, now?: number) => boolean;
  /** The extension offered to every profile of the browsers here. */
  connectEverywhere: (userId: string, opts?: Env & {
    watchMs?: number;
    pollMs?: number;
  }) => Promise<EverywhereStatus & {
    profiles: number;
    watching: Promise<void>;
  }>;
  /** Takes the entry away. */
  disconnectEverywhere: (opts?: Env) => Promise<EverywhereStatus>;
  EverywhereError: typeof EverywhereError;
  everywhereStatus: (opts?: Env) => Promise<EverywhereStatus>;
  /** One message to several agents. */
  GROUP_MEMBERS_MAX: number;
  GROUP_PROJECTS_MAX: number;
  /** What a member is told besides the person's words (an instruction part, not drawn in the thread). */
  groupGuidance: (self: string, all: Array<{
    agent: string;
    lead: boolean;
  }>, project?: string) => string;
  /** The orchestrator of a project: the first visible agent whose role says so. */
  orchestratorOf: <A extends {
    name: string;
    project?: string | null;
    role?: string | null;
  }>(agents: A[], project: string) => A | null;
  /** Records (or refreshes) a group. */
  registerGroup: (groupId: string, userId: string, members: GroupMember[], now?: number) => boolean;
  /** The other conversations of the group a mission belongs to (empty for a lone conversation). */
  siblingsOf: (missionId: string) => string[];
  /** What runs and what waits for this person. */
  answerCard: (user: UserRow, id: string, answer: Answer) => AnswerOutcome;
  /** Missions of the person that are running now, tasks in progress or blocked, latest notifications. */
  controlSnapshot: (user: UserRow, viewer: DbViewer | null) => {
    missions: ControlMission[];
    tasks: ControlTask[];
    notifications: ControlNotification[];
  };
  /** Every card waiting on this person, oldest first. */
  pendingCards: (user: UserRow) => PendingCard[];
  /** Whether a bus event may change what this person's control room shows (a hint to refetch, never data). */
  touchesControl: (user: UserRow, ev: {
    kind: string;
    missionId?: string | null;
    type?: string;
    ownerUserId?: string | null;
  }) => boolean;
  /** The pages a person keeps. */
  addClip: (userId: string, clip: NewClip, now?: number) => ClipRow;
  CLIP_EXCERPT_MAX: number;
  CLIP_NOTE_MAX: number;
  CLIP_TITLE_MAX: number;
  CLIP_URL_MAX: number;
  ClipLimitError: typeof ClipLimitError;
  /** Deletes one of this account's clips; false when it is not theirs or not there. */
  deleteClip: (userId: string, id: string) => boolean;
  /** Newest first; with a query, the best matches first (newest among equals). */
  listClips: (userId: string, opts?: {
    query?: string;
    project?: string;
    limit?: number;
  }) => ClipRow[];
  /** A page turned into a task, and a journey turned into a skill. */
  composeCaptureDescription: (input: Pick<TaskCaptureInput, 'note' | 'page' | 'annotations'>) => string;
  /** The cron of a routine: five fields, local to its time zone. */
  cronOf: (routine: { every: 'day' | 'weekday' | 'week'; at: string; tz?: string | undefined; }, now?: Date) => string;
  /** The SKILL.md: Agent Skills frontmatter (`name`, `description`), then the journey and how to replay it. */
  renderTaughtSkill: (id: string, input: TeachInput) => string;
  ROUTINE_MARKER: string;
  /** The first literal typed value that must have been a variable, if any. */
  secretStep: (steps: readonly TaughtStep[]) => number;
  /** `chrome-<slug>`: lower-case ASCII, bounded. */
  skillIdFor: (name: string, suffix?: string) => string;
  TaskCaptureBody: z.ZodType<{
    project: string;
    title: string;
    type: 'code' | 'research' | 'chore';
    idea_only: boolean;
    note?: string | undefined;
    page?: { url: string; title?: string | undefined; selection?: string | undefined; } | undefined;
    annotations?: {
      url: string;
      items: {
        n: number;
        kind: 'pin' | 'box' | 'arrow' | 'stroke';
        comment?: string | undefined;
        selector?: string | undefined;
        tag?: string | undefined;
        text?: string | undefined;
        rect?: { x: number; y: number; width: number; height: number; } | undefined;
      }[];
      title?: string | undefined;
      viewport?: { width: number; height: number; } | undefined;
      scroll?: { x: number; y: number; } | undefined;
    } | undefined;
    screenshot?: string | undefined;
  }>;
  TAUGHT_SKILL_PREFIX: string;
  TeachBody: z.ZodType<{
    name: string;
    start_url: string;
    agent: string;
    steps: ({
      kind: 'navigate';
      url: string;
      label?: string | undefined;
    } | {
      kind: 'click';
      target: { role?: string | undefined; name?: string | undefined; tag?: string | undefined; selector?: string | undefined; };
      label?: string | undefined;
    } | {
      kind: 'type';
      target: { role?: string | undefined; name?: string | undefined; tag?: string | undefined; selector?: string | undefined; };
      value?: string | undefined;
      variable?: string | undefined;
      label?: string | undefined;
    } | {
      kind: 'key';
      key: string;
      label?: string | undefined;
    } | {
      kind: 'scroll';
      direction: 'up' | 'down';
      label?: string | undefined;
    } | { kind: 'wait'; seconds: number; label?: string | undefined; })[];
    description?: string | undefined;
    variables?: { name: string; hint?: string | undefined; }[] | undefined;
    routine?: { every: 'day' | 'weekday' | 'week'; at: string; tz?: string | undefined; } | undefined;
  }>;
  /** The files an agent may hand to a page. */
  UPLOAD_MAX_FILES: number;
  UploadPathError: typeof UploadPathError;
  validateUploadPaths: (input: readonly string[]) => Promise<UploadFiles>;
  /** Reading an answer aloud, by the speech service of this install. */
  SPEECH_MAX_CHARS: number;
  SynthesisError: typeof SynthesisError;
  synthesizer: () => Synthesizer | null;
  readsAloud: () => boolean;
  /** The page watches. */
  ackAlert: (id: string, seq: number) => void;
  claimWatch: (id: string, now: number) => boolean;
  deleteWatch: (id: string) => void;
  /** The account's own watch: someone else's is `undefined`, like one that does not exist. */
  getWatchOf: (userId: string, id: string) => WatchRow | undefined;
  insertWatch: (w: NewWatch, now?: number) => WatchRow;
  listReadings: (watchId: string, limit?: number) => ReadingRow[];
  listWatches: (userId: string) => WatchRow[];
  /** Null when the selector is outside the supported subset: tag, #id,.class, [attr], [attr=value],:nth-of-type(n), with ' ' and '>'. */
  parseSelector: (selector: string) => Step[] | null;
  readDaemon: (spec: {
    url: string;
    target: WatchTarget;
    selector: string | null;
  }, fetcher?: PageFetcher) => Promise<ReadResult>;
  SELECTOR_MAX: number;
  setPaused: (id: string, paused: boolean, now?: number) => void;
  /** Settles one reading (from the daemon or from the person's Chrome): compares, records, and tells the person if it must. */
  settle: (row: WatchRow, result: ReadResult, now?: number, notifiers?: Notifiers) => Promise<Outcome>;
  TEXT_MAX: number;
  /** One tick: the daemon-read watches that are due, a few at a time. */
  tickWatches: (now?: number, fetcher?: PageFetcher, notifiers?: Notifiers) => Promise<number>;
  WATCH_CONDITIONS: readonly ['change', 'below', 'contains', 'not_contains'];
  WATCH_INTERVALS: readonly [15, 30, 60, 180, 360, 720, 1440];
  WATCH_MODES: readonly ['daemon', 'browser'];
  WATCH_TARGETS: readonly ['page', 'element', 'price'];
  WatchLimitError: typeof WatchLimitError;
  /** The tabs a person lends to one conversation. */
  tabs: {
    COMMAND_TIMEOUT_MS: number;
    TabLeaseError: typeof TabLeaseError;
    /** Replaces what one extension lends to one conversation. */
    announce: (tokenId: string, missionId: string, agent: string, tabs: LentTab[], now?: number) => void;
    /** The extension's answer. */
    complete: (tokenId: string, commandId: string, result: TabResult) => boolean;
    /** Sends one command to the extension that lent the tab and waits for its answer. */
    dispatch: (missionId: string, ref: string, action: TabAction, args: Record<string, unknown>, opts?: {
      now?: number;
      timeoutMs?: number;
    }) => Promise<TabResult>;
    /** A revoked extension token ends every lease it held. */
    endTokenLeases: (tokenId: string) => void;
    /** Which of these conversations holds a live lease on a browser tab (the lock of a group: one holder at a time). */
    holderOfTab: (tokenId: string, missionIds: string[], tabId: number, now?: number) => {
      missionId: string;
      agent: string;
    } | null;
    isTabAction: (value: unknown) => value is TabAction;
    /** The tabs an agent can see for one conversation (empty once the lease expired). */
    listLent: (missionId: string, now?: number) => Array<{
      id: string;
      url: string;
      title: string;
    }>;
    /** What a conversation event does to its lease: nothing, on purpose. */
    onConversationEvent: (_ev: {
      kind: string;
      missionId?: string | null;
      status?: string;
    }) => void;
    /** The stream of a conversation registers here to receive its commands. */
    subscribe: (tokenId: string, missionId: string, push: Listener) => () => void;
  };
  /** The agents Timon shows an account, project sharing included. */
  agentsSeenBy: (viewer: DbViewer | null) => AgentSummary[];
  /** The conversations a person started with these agents, the last first: none a routine or another agent did. */
  conversationsOf: (viewer: DbViewer | null, limit: number, agents: string[]) => MissionListRow[];
  db: {
    listChatEvents: (missionId: string) => EventRow[];
    markMissionUserEngaged: (id: string) => void;
    listWorkspaceRows: () => WorkspaceRow[];
    userPrefsGet: (userId: string | null | undefined) => UserPrefs;
    insertAuditLog: (input: {
      userId?: string | null;
      actor?: string | null;
      action: string;
      target?: string | null;
      ip?: string | null;
      at?: number;
      operationId?: string | null;
      detail?: string | null;
    }) => AuditLogRow;
  };
  /** The pairing is a door without a session: it is slowed down like a login, and refused to a relayed request. */
  auditIp: (req: AuditSource) => string | null;
  /** Refuses while ANY of the keys is locked; reports the longest wait. */
  checkThrottle: (keys: readonly string[], now?: number) => ThrottleVerdict;
  /** Whether the request went through the app's relay. */
  isAppRelayRequest: (req: Pick<Request, 'headers'>) => boolean;
  /** Counts the failure and audits the lockout it opens, once per bucket. */
  noteAuthFailure: (req: Request, keys: readonly string[]) => void;
  /** Same body for every locked-out caller, whatever the account behind it. */
  sendThrottled: (res: Response, verdict: Extract<ThrottleVerdict, {
    allowed: false;
  }>) => void;
  /** `subject` is the submitted email or invitation token hash — never a resolved account. */
  throttleKeys: (req: Request, scope: string, subject: string | null) => string[];
  /** Where a taught journey is written. */
  getSkill: (id: string) => SkillDetails | null;
  listSkillAttachments: (filter?: {
    scope?: SkillAttachmentScope;
    target?: string;
    skill?: string;
  }) => SkillAttachment[];
  listSkills: () => SkillSummary[];
  /** One attachment per (skill, scope, target): a second write replaces its mode and exclusion. */
  putSkillAttachment: (input: {
    skill: string;
    scope: SkillAttachmentScope;
    target: string;
    mode: SkillMode;
    exclude: boolean;
  }) => SkillAttachment;
  /** A create-only write found the skill already there: the route answers 409. */
  SkillExistsError: typeof SkillExistsError;
  upsertSkill: (id: string, content: string, opts?: {
    createOnly?: boolean;
  }) => SkillDetails;
}
