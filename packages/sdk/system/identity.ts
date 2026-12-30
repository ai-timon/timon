/** System area `identity`: who is behind a request, and what they may do. */
import type { Request, Response } from 'express';
import type { IncomingHttpHeaders } from 'node:http';
import type { AgentConfig, DbViewer, ForbiddenBody, OverrideAuthority, ProjectAction, RequestAuth, SharedPlace } from './shared.js';

export type ForbiddenOptions = {
  /** Required permission(s), for `kind: 'permission'` (`rejectUnlessAny` passes the list). */
  permission?: string | readonly string[];
  kind: ForbiddenKind;
  /** Human sentence. Overrides the default; cite only the caller's input or a constant. */
  reason?: string;
  /** Concrete next step. Overrides the default. */
  hint?: string;
};

/** Refusal kind — picks the stable `code` and the default `reason`/`hint`. */
export type ForbiddenKind = 'permission' | 'operator' | 'override' | 'account_required' | 'scope' | 'denied' | 'project_role';

export type SeesPlace = (place: SharedPlace) => boolean;

export type SpawnExtras = {
  extra_allowed_tools?: unknown;
  extra_mcp_servers?: unknown;
  extra_skills?: unknown;
};

/** `null`: the connection's access ended. */
export type ReauthResult = {
  auth: RequestAuth | undefined;
} | null;

export type DeviceConnectionKind = 'terminal' | 'events';

export type LiveConnection = {
  kind: LiveConnectionKind;
  /** The account behind the connection, `null` for the operator or an anonymous first-run caller. */
  userId: string | null;
  /** Re-checks the connection's credential and rights now; `false` (or a throw) closes it. */
  stillAllowed: () => boolean;
  close: () => void;
};

export type LiveConnectionKind = 'events' | 'terminal' | 'extension';

/** What `timon.identity` holds. */
export interface SystemIdentity {
  /** Audit + send a 403 with an exploitable body. */
  forbidden: (req: Request, res: Response, opts: ForbiddenOptions) => true;
  /** Pure body builder — unit-tested without a database. */
  forbiddenBody: (req: Request, opts: ForbiddenOptions) => ForbiddenBody;
  /** A person at a screen: a session cookie here, or a paired device relaying a person from another machine. */
  isPersonAuth: (auth: RequestAuth | undefined | null) => auth is RequestAuth & {
    kind: 'session' | 'device';
  };
  /**
   * A session of its own, not a paired device: the rights that speak for the project outside this machine
   * (`forge:publish`) are exercised by the person at the screen, never relayed by another machine.
   */
  isSessionAuth: (auth: RequestAuth | undefined | null) => auth is RequestAuth & {
    kind: 'session';
  };
  rejectIfDenied: (req: Request, res: Response, permission: string) => boolean;
  /** Operator-only: the daemon-token itself, not a session and not a spoofable `X-TIMON-Agent` header. */
  rejectIfNotDaemonToken: (req: Request, res: Response) => boolean;
  /**
   * Same as `rejectIfDenied` for a surface that several permissions open — `agents:read` OR `agents:manage` for
   * reading an agent, since `manage` does not cover `read` in the evaluator (siblings, not a scope).
   */
  rejectUnlessAny: (req: Request, res: Response, permissions: readonly string[]) => boolean;
  requestHasPermission: (req: Request, permission: string) => boolean;
  /** 401 unless a real user (session) or the daemon-token is on the request. */
  requireAuth: (req: Request, res: Response) => RequestAuth | null;
  viewerFromRequest: (req: Pick<Request, 'auth'>) => DbViewer | null;
  /** Project sharing: true once the request was refused, for a project or for an agent of one. */
  rejectIfProjectDenied: (req: Request, res: Response, slug: string, action: ProjectAction) => boolean;
  /**
   * Project sharing on agent `name` for a route that names it elsewhere than in its path (a body, a query): the
   * gate's answer, a 404 when the caller may not see the agent's project, a 403 when its role there is too low.
   */
  rejectIfAgentDenied: (req: Request, res: Response, name: string, action: ProjectAction) => boolean;
  /** What a mission may see beyond its team; `null` when nothing is hidden. */
  teamPlaceVisibility: (req: Request) => ((place: SharedPlace) => boolean) | null;
  /** The projects and agents a request may see: sharing for its account, and the team of a mission. */
  placesVisibleTo: (req: Request) => SeesPlace | null;
  /** The one way to write an audit row from an HTTP request. */
  auditRequest: (req: Request, action: string, target: string | null) => void;
  /** Whether a mission speaks, for a gesture kept to people; and the logged refusal of a write beyond the caller's rights. */
  isMissionToken: (req: Request) => boolean;
  /**
   * 403 + audit trail. Every refusal is recorded: an employee probing which overrides are accepted is exactly the
   * signal an operator wants to see, and the 403 alone leaves no trace.
   */
  rejectOverride: (req: Request, res: Response, action: string, target: string | null, reason: string) => true;
  /** Whether an agent may hand work to another, and whether that work would hold more than its author. */
  delegationRefusal: (req: Request, target: string, claimedMission?: string | null) => string | null;
  /** The spawn and task spelling of the same rule: extras on top of the agent's own config. */
  spawnWideningDenied: (req: Request, body: SpawnExtras, agentConfig: AgentConfig | null, agentName: string | null) => string | null;
  /** What a caller, or the account a mission works for, may choose of a model, and the refusal of a choice beyond it. */
  llmChoiceRefusal: (choice: {
    backend?: unknown;
    model?: unknown;
  }, authority: OverrideAuthority, label: string) => string | null;
  /** The authority of the account a mission acts as, rebuilt from the data for the moments no request is left to read it from. */
  missionOverrideAuthority: (missionId: string) => OverrideAuthority;
  /** Who is calling, for the refusal functions below. */
  overrideAuthority: (req: Request) => OverrideAuthority;
  /** The name of an account, for a list that says whose a thing is. */
  userName: (id: string) => string | null;
  /** What `agents.delegatingAgent` answers when the mission of a caller is gone. */
  UNKNOWN_CALLER: string;
  /** What the account itself holds, whatever the credential of the request. */
  accountAllows: (user: {
    id: string;
    is_superadmin: boolean;
  }, permission: string) => boolean;
  /** For a connection that outlives its request: who it is now, and closing it when its access or its device goes. */
  reauthenticate: (req: {
    headers?: IncomingHttpHeaders;
  }, original: RequestAuth | undefined) => ReauthResult;
  /** Registers one open connection of `deviceId`. */
  trackDeviceConnection: (deviceId: string, kind: DeviceConnectionKind, close: () => void) => () => void;
  /** Registers an open connection; returns what forgets it once it ends on its own. */
  trackLiveConnection: (connection: LiveConnection) => () => void;
}
