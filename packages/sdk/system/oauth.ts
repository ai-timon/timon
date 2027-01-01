import type { OAuthClient, OAuthMetadata, OAuthTokens } from '../src/contract/mcp-servers.js';

export type OAuthFlowKind = 'google';

/** How a flow of another kind ends once its code arrived. */
export type OAuthFlowCompletion = (flow: PendingAuth, code: string) => Promise<{
  message: string;
}>;

export type PendingAuth = {
  mcp_id: string;
  mcp_url?: string;
  code_verifier: string;
  redirect_uri: string;
  metadata: FlowMetadata;
  client: OAuthClient;
  created_at: number;
  /**
   * The app origin the browser goes back to after the callback: one of the origins the daemon knows its app under,
   * checked at /oauth/start.
   */
  return_to?: string;
  /** The app page the browser goes back to (`OAUTH_RETURN_PATHS`), `/mcp` when absent. */
  return_path?: OAuthReturnPath;
  /**
   * A flow that is not an MCP server's own authorization: the callback hands it to the completion its kind
   * registered (`registerOAuthFlowCompletion`).
   */
  kind?: OAuthFlowKind;
  /** What that completion needs to finish the flow; it validates it itself. */
  payload?: unknown;
};

/** Only the daemon's MCP flows carry an RFC 8707 resource. */
export type FlowMetadata = OAuthMetadata & {
  resource?: string;
};

export type OAuthReturnPath = '/mcp' | '/apps' | '/connectors/google';

/** A token response: the tokens, and the `id_token` when the publisher sent one. */
export type TokenResponse = {
  tokens: OAuthTokens;
  id_token?: string;
};

/**
 * A completion's failure whose message is written for the callback page and the log: it names neither a code, a
 * token nor a publisher's body.
 */
export declare class OAuthFlowError extends Error {
  constructor(message: string);
}

/**
 * A refused refresh names its HTTP status and, from a closed list, the OAuth error code: the provider's body may
 * echo the refresh token it refuses, and this error ends up in the daemon's log.
 */
export declare class OAuthRefreshError extends Error {
  readonly status: number;
  readonly code: OAuthErrorCode | null;
  constructor(status: number, code?: OAuthErrorCode | null);
}

export type OAuthErrorCode = 'invalid_request' | 'unauthorized_client' | 'access_denied' | 'unsupported_response_type' | 'invalid_scope'
  | 'server_error' | 'temporarily_unavailable' | 'invalid_client' | 'invalid_grant' | 'unsupported_grant_type' | 'invalid_target'
  | 'unknown_error';

/** What `timon.oauth` holds. */
export interface SystemOauth {
  /**
   * The module that owns a kind of flow finishes it: the shared callback route carries state, PKCE, replays and
   * the way back to the app, and the module stores what it obtained.
   */
  registerOAuthFlowCompletion: (kind: OAuthFlowKind, complete: OAuthFlowCompletion) => () => void;
  putPending: (state: string, p: PendingAuth) => void;
  /** Forget every flow of a deleted server: none of its states answers any more. */
  forgetOAuthFlows: (mcpId: string) => void;
  pkcePair: () => {
    verifier: string;
    challenge: string;
  };
  /** A fresh state for an authorization of `mcpId`. */
  oauthState: (mcpId: string) => string;
  /** `extra` carries a publisher's own parameters (Google's `access_type`, `prompt`, `include_granted_scopes`, `login_hint`). */
  buildAuthorizeUrl: (metadata: FlowMetadata, client: OAuthClient, redirectUri: string, state: string, challenge: string, scope?: string,
    extra?: Readonly<Record<string, string>>) => string;
  /**
   * `exchangeCode`, keeping the OpenID Connect `id_token` of the response apart from the tokens: it says who
   * consented (`sub`), and has no place among the credentials an MCP server stores.
   */
  exchangeCodeWithIdToken: (metadata: FlowMetadata, client: OAuthClient, redirectUri: string, code: string,
    codeVerifier: string) => Promise<TokenResponse>;
  refreshTokens: (metadata: FlowMetadata, client: OAuthClient, refreshToken: string) => Promise<OAuthTokens>;
  /**
   * A completion's failure whose message is written for the callback page and the log: it names neither a code, a
   * token nor a publisher's body.
   */
  OAuthFlowError: typeof OAuthFlowError;
  /**
   * A refused refresh names its HTTP status and, from a closed list, the OAuth error code: the provider's body may
   * echo the refresh token it refuses, and this error ends up in the daemon's log.
   */
  OAuthRefreshError: typeof OAuthRefreshError;
  /** The callback on this machine, for a provider that accepts no other host. */
  loopbackRedirect: () => string;
  /** Where the browser goes back: a known page of the app, on an origin the daemon knows. */
  OAUTH_RETURN_PATHS: readonly ['/mcp', '/apps', '/connectors/google'];
  oauthReturnPath: (value: unknown) => OAuthReturnPath | undefined;
  /** `raw` reduced to its origin when it is one of `trustedAppOrigins`, else null. */
  trustedReturnOrigin: (raw: string) => string | null;
  isLoopbackHost: (host: string) => boolean;
}
