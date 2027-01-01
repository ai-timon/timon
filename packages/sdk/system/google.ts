import type {
  PluginGoogle, PluginGoogleErrorCode, PluginGoogleErrorDetails, PluginGoogleEventKind, PluginGoogleEventMap,
  PluginGoogleScope,
} from '../src/contract/google.js';
import type { OAuthClient, OAuthMetadata } from '../src/contract/mcp-servers.js';
import type { GoogleMcpBinding, GoogleMcpVariant } from './shared.js';

export type GoogleAgentClient = {
  clientId: string;
  clientSecret: string;
  /** The consent screen is in Testing: Google expires refresh tokens after 7 days. */
  testing: boolean;
  source: GoogleAgentClientSource;
};

export type GoogleAgentClientSource = 'env' | 'config' | 'build';

/** What this install has: a usable client, a pair set but malformed (named by its setting), or nothing. */
export type GoogleAgentClientState = {
  kind: 'ready';
  client: GoogleAgentClient;
} | {
  kind: 'misconfigured';
  setting: string;
} | {
  kind: 'none';
};

/** `key` is `<client id hash>/<sub>`; `value` the text that was sealed. */
export type GoogleAccountRow = {
  key: string;
  value: string;
};

export type RevocationError = 'network' | `http_${number}`;

export type GoogleContentService = 'gmail' | 'calendar' | 'drive';

/** The mark of a Google tool result, as stored on its `tool_result` block. */
export type GoogleContentMark = {
  source: 'google';
  /** The account's opaque id (16 hex), or its 8-hex prefix when it could not be resolved. */
  account: string;
  service: GoogleContentService | null;
  /** When the content is erased by the retention, in Unix ms. */
  expires_at: number;
  erased_at?: number;
  erased_reason?: GoogleErasedReason;
};

export type GoogleErasedReason = 'retention' | 'disconnected';

export type GoogleTouchRow = {
  account: string;
  holder: string;
  mission_id: string | null;
  plugin_id: string | null;
  first_touch_at: number;
  last_touch_at: number;
  purge_pending: number;
};

export type GoogleTouchHolder = {
  kind: 'mission';
  id: string;
} | {
  kind: 'plugin';
  id: string;
};

export type AccountList = () => string[];

export type AccountResolver = (prefix: string) => string | null;

export type GoogleEraseFilter = {
  /** Erase only this account's content (a full id). */
  account?: string;
  /** Erase only content whose mark expired by then (the retention). */
  expiredBy?: number;
  /** Erase only content of calls these ids name. */
  unmarkedToolUseIds?: ReadonlyMap<string, {
    prefix: string;
    at: number;
  }>;
  reason: GoogleErasedReason;
  now: number;
};

export type GooglePurgeDeps = {
  isRunning: (missionId: string) => boolean;
  /** Where the CLIs keep their sessions; the real home's folders unless a test points elsewhere. */
  sessionRoots: () => string[];
};

export type GooglePurgeCounts = {
  missions: number;
  results: number;
  spans: number;
  log_lines: number;
  summaries: number;
  learnings: number;
  session_files: number;
  scratch: number;
  /** Missions whose files wait for their CLI to stop. */
  deferred: number;
};

/** `account` is the opaque id (16 hex), never the `sub`; `email` is for display. */
export type GoogleAccountChangedEvent = {
  account: string;
  email?: string;
  change: GoogleAccountChange;
};

/** What the connector tells the rest of the daemon about accounts: an account removed (a disconnect), and the daily retention cutoff. */
export type GoogleAccountChange = 'connected' | 'scopes_changed' | 'reconnect_required' | 'removed';

/** Content read from `account` before `cutoff` (Unix ms) must be gone. */
export type GoogleRetentionDueEvent = {
  account: string;
  cutoff: number;
};

export type GoogleMcpCredentials = {
  /** Whether a launch hands the server to the CLI: the account exists and Google granted the service. */
  launchable: (binding: GoogleMcpBinding) => boolean;
  /** The bearer for one request. */
  upstream: (binding: GoogleMcpBinding, caller: GoogleMcpCaller, rejected?: string) => Promise<GoogleMcpGrant | GoogleMcpRefusal>;
  /**
   * The tools of this server no granted scope can serve (above the account's level for the service, or never
   * served): a launch puts them in the mission's disallowed tools so the model does not see them only to meet a
   * permission error.
   */
  hiddenTools?: (binding: GoogleMcpBinding, seen?: readonly string[]) => readonly string[];
  /** The variant a mission is served: its tool list is not the other variant's. */
  variantOf?: (missionId: string) => GoogleMcpVariant;
};

export type GoogleMcpCaller = {
  missionId: string;
  agent: string;
};

export type GoogleMcpGrant = {
  /** `Bearer <access token>`: never logged, never handed to the CLI. */
  authorization: string;
  variant: GoogleMcpVariant;
  /** Google refused even this token: the account must be reconnected. */
  onUnauthorized?: () => void;
};

/** A sentence for the model and the person: why the server cannot answer now. */
export type GoogleMcpRefusal = {
  refusal: string;
};

export type GoogleEvent = PluginGoogleEventMap[PluginGoogleEventKind];

/** What `ctx.google` throws: a stable `code`, an English sentence, and `details` for the codes that carry some. */
export declare class PluginGoogleError extends Error {
  readonly code: PluginGoogleErrorCode;
  readonly details: PluginGoogleErrorDetails;
  constructor(code: PluginGoogleErrorCode, message: string, details?: PluginGoogleErrorDetails);
}

export type GooglePluginApi = {
  open: (scope: GoogleCallerScope) => PluginGoogle;
};

/** Who calls, computed by the host per call: never from the plugin's arguments. */
export type GoogleCallerScope = {
  pluginId: string;
  /** The name a person reads on Timon's consent page: the manifest's `label`, or its id. */
  pluginLabel: string;
  /** The manifest's `google.scopes`. */
  declared: readonly PluginGoogleScope[];
  /** The account the request serves; `null` for the plugin itself (a job, an event handler), which may use every account granted to it. */
  ownerUserId: string | null;
  /** A signed-in person made the request (a session or a paired device), not a token. */
  person: boolean;
};

export type GooglePluginConsentRequest = {
  plugin: string;
  plugin_label: string;
  email: string | null;
  scopes: string[];
  owner_user_id: string | null;
  created_at: number;
  reconsent?: boolean | undefined;
} & {
  id: string;
  expires_at: number;
};

export type GooglePluginGrant = {
  account: string;
  plugin: string;
  scopes: string[];
  granted_at: number;
  granted_by: string | null;
};

/** What `timon.google` holds. */
export interface SystemGoogle {
  /** The OAuth client of this install. */
  clientIdHash: (clientId: string) => string;
  GOOGLE_ISSUERS: readonly string[];
  GOOGLE_OAUTH_METADATA: OAuthMetadata;
  /** The usable agent client of this install, or null when it has none or a malformed one. */
  googleAgentClient: () => GoogleAgentClient | null;
  /** What this install has: the first source that holds a pair decides, malformed or not. */
  googleAgentClientState: () => GoogleAgentClientState;
  /** The client as the daemon sends it to Google. */
  oauthClientOf: (client: GoogleAgentClient) => OAuthClient;
  /** The accounts' own sealed rows, and no other secret of the vault. */
  deleteGoogleAccountRow: (key: string) => void;
  getGoogleAccountRow: (key: string) => string | null;
  /** Whether accounts can be read and stored: the vault holds them and nothing else does. */
  googleAccountsStorable: () => boolean;
  /** Every row that opens; none with the vault off. */
  listGoogleAccountRows: () => GoogleAccountRow[];
  /** Seals and stores a row; `false`, and nothing written, when the vault cannot seal it. */
  saveGoogleAccountRow: (key: string, value: string) => boolean;
  /** All or nothing: an account's tokens leave its row only to land in the entry that owes their revocation. */
  transaction: <T>(run: () => T) => T;
  revocationAnchor: (account: string) => string;
  /** Sends the revocation `sealGoogleRevocation` recorded for `account`, now. */
  revokeSealedGoogleTokens: (account: string, now?: number) => Promise<{
    left: string[];
    error: RevocationError | null;
  }>;
  /** Records that `tokens` must be revoked, due at once. */
  sealGoogleRevocation: (owed: {
    account: string;
    email: string;
    connected_by: string | null;
    tokens: readonly string[];
  }, now?: number) => void;
  /** What agents read from an account, and its erasure. */
  deleteGoogleTouch: (account: string, holder: string) => void;
  /** The mark to put on content read from an account at `at`. */
  googleContentMark: (account: string, at?: number, service?: GoogleContentService | null) => GoogleContentMark;
  /** Every ledger row, or those of one account (a full id; rows keyed by its prefix included). */
  googleTouches: (account?: string) => GoogleTouchRow[];
  /** Records that a mission or a plugin read `account` at `at`. */
  noteGoogleTouch: (account: string, holder: GoogleTouchHolder, at?: number) => void;
  /** The connector says which accounts are connected; the returned function takes it back. */
  registerGoogleAccountList: (next: AccountList) => () => void;
  /** The connector says how a prefix resolves to an account; the returned function takes it back. */
  registerGoogleAccountResolver: (next: AccountResolver) => () => void;
  setGoogleTouchPurgePending: (account: string, holder: string, pending: boolean) => void;
  /** Erases the Google content the filter names in each mission, then what was derived from it. */
  purgeGoogleContent: (missionIds: readonly string[], filter: GoogleEraseFilter, deps: GooglePurgeDeps, opts?: {
    allFiles?: boolean;
  }) => {
    counts: GooglePurgeCounts;
    pending: Set<string>;
    erased: Set<string>;
  };
  defaultPurgeDeps: GooglePurgeDeps;
  emitGoogleAccountChanged: (ev: GoogleAccountChangedEvent) => void;
  /** Subscribes; the returned function unsubscribes. */
  onGoogleAccountChanged: (handler: (ev: GoogleAccountChangedEvent) => void) => () => void;
  onGoogleRetentionDue: (handler: (ev: GoogleRetentionDueEvent) => void) => () => void;
  /** The servers declared for the accounts, and the bearer the relay adds to their requests. */
  listGoogleMcpServers: () => Array<{
    id: string;
    binding: GoogleMcpBinding;
  }>;
  /** Declares (or renames) the server of one account's service at Google's endpoint. */
  putGoogleMcpServer: (input: {
    id: string;
    name: string;
    description: string;
    binding: GoogleMcpBinding;
  }) => boolean;
  /** The connector registers itself while it runs; the returned function takes it back. */
  registerGoogleMcpCredentials: (next: GoogleMcpCredentials) => () => void;
  /** Whether the operator allows the tools Google asks the person to confirm. */
  confirmedActions: () => boolean;
  /** `ctx.google`, as the plugin host serves it. */
  deliverPluginGoogleEvent: (audience: readonly string[], ev: GoogleEvent) => void;
  /** `ctx.google` with the connector off: every member answers `unavailable`. */
  googleOff: () => PluginGoogle;
  /** What `ctx.google` throws: a stable `code`, an English sentence, and `details` for the codes that carry some. */
  PluginGoogleError: typeof PluginGoogleError;
  /** The module's implementation, while it runs. */
  registerGooglePluginApi: (api: GooglePluginApi) => () => void;
  PLUGIN_GOOGLE_SCOPES: readonly ['gmail.readonly', 'gmail.compose', 'gmail.modify', 'calendar.calendarlist.readonly',
    'calendar.events.freebusy', 'calendar.events.readonly', 'calendar.events', 'drive.readonly', 'drive.file'];
  /** Answers a request: it is used once, whatever the answer. */
  closeGooglePluginConsent: (id: string) => void;
  consentPagePath: (id: string) => string;
  /** Records a request and returns it; its page is `consentPagePath(id)`. */
  createGooglePluginConsent: (input: {
    plugin: string;
    pluginLabel: string;
    email: string | null;
    scopes: readonly string[];
    ownerUserId: string | null;
    reconsent?: boolean;
  }) => GooglePluginConsentRequest;
  /** A live request, or null (unknown, expired, already answered). */
  getGooglePluginConsent: (id: string) => GooglePluginConsentRequest | null;
  /** Adds scopes to a plugin's grant on an account: a new consent never narrows what it was given before. */
  addGooglePluginGrant: (account: string, plugin: string, scopes: readonly string[], grantedBy: string | null) => GooglePluginGrant;
  /** Drops every grant of an account: it was disconnected. */
  dropGooglePluginGrants: (account: string) => void;
  getGooglePluginGrant: (account: string, plugin: string) => GooglePluginGrant | null;
  /** The plugins granted an account, for an event's audience. */
  googleAccountPlugins: (account: string) => string[];
  /** Every scope the plugins granted on an account rely on. */
  googlePluginScopesInUse: (account?: string) => string[];
  /** The grants of one account, or of every account. */
  listGooglePluginGrants: (account?: string) => GooglePluginGrant[];
  /** Withdraws a plugin's grant on an account. */
  revokeGooglePluginGrant: (account: string, plugin: string) => boolean;
}
