import type { Request, Response } from 'express';
import type { LookupAddress } from 'node:dns';
import type { IncomingHttpHeaders } from 'node:http';
import type { z } from 'zod';
import type { ComputerUseMode, ThrottleVerdict } from './shared.js';

export declare class MachineRequestError extends Error {
  readonly code: MachineRequestErrorCode;
  constructor(code: MachineRequestErrorCode, message: string);
}

export type MachineRequestErrorCode = 'invalid_url' | 'blocked_address' | 'unreachable' | 'timeout' | 'tls_error' | 'redirect' | 'too_large';

export type MachineRow = {
  id: string;
  owner_user_id: string;
  name: string;
  url: string;
  remote_device_id: string;
  remote_user_email: string | null;
  remote_user_name: string | null;
  remote_is_superadmin: number;
  status: MachineStatus;
  version: string | null;
  api_level: number | null;
  last_checked_at: number | null;
  last_ok_at: number | null;
  created_at: number;
  updated_at: number;
  computer_share: number;
  /** JSON of `ComputerHostPolicy['agents']`; null = nobody. */
  computer_policy: string | null;
};

/** What this daemon last saw of the machine. */
export type MachineStatus = 'unknown' | 'online' | 'unreachable' | 'unauthorized' | 'tls_error' | 'error';

export type ConsentRequest = {
  id: string;
  machineId: string;
  /** The agent's name on the daemon it runs on. */
  agent: string;
  /** What it asked to drive; empty when it only asked to be let in. */
  apps: ConsentApp[];
  /** The agent is in "All applications" on its daemon: allowing lets it drive every application here (the person confirms it). */
  allApps?: true;
  at: number;
};

export type ConsentApp = {
  app: string;
  mode: Mode;
};

export type Mode = ComputerUseMode;

export type ComputerHostPolicy = {
  share: boolean;
  agents: {
    agent: string;
    apps: { app: string; mode: 'foreground' | 'virtual' | 'background'; }[];
    allApps?: boolean | undefined;
    excludedApps?: string[] | undefined;
  }[];
};

export type MachineRequest = {
  method: 'GET' | 'POST' | 'DELETE';
  /** Absolute path on the machine, `/api/...`. */
  path: string;
  token?: string;
  body?: unknown;
  timeoutMs?: number;
  /** Test seam: answers DNS in place of the system resolver. */
  resolver?: MachineResolver;
};

/** Every address a name resolves to. */
export type MachineResolver = (hostname: string, family: number | undefined, callback: (err: NodeJS.ErrnoException
  | null, addresses: LookupAddress[]) => void) => void;

export type MachineResponse = {
  status: number;
  headers: IncomingHttpHeaders;
  /** Parsed body when the machine answered JSON, `null` otherwise. */
  json: unknown;
};

export type ParsedMachineUrl = {
  /** `https://host[:port][/prefix]`, no trailing slash: paths are appended to it. */
  url: string;
  /** The host is the loopback, written as such. */
  loopback: boolean;
};

export type MachineUrlProblem = 'invalid_url' | 'https_required' | 'credentials_in_url' | 'query_in_url' | 'blocked_address';

export type PairedMachineInput = {
  ownerUserId: string;
  name: string;
  url: string;
  token: string;
  remoteDeviceId: string;
  remoteUser: {
    email: string;
    name: string;
    is_superadmin: boolean;
  };
  now?: number;
};

/** What a listing shows: never the token, sealed or not. */
export type PublicMachine = {
  id: string;
  name: string;
  url: string;
  status: MachineStatus;
  version: string | null;
  api_level: number | null;
  last_checked_at: number | null;
  last_ok_at: number | null;
  created_at: number;
  updated_at: number;
  /** The account this machine's device acts as, on that machine. */
  remote_user: {
    email: string | null;
    name: string | null;
    is_superadmin: boolean;
  };
};

/** What `timon.machines` holds. */
export interface SystemMachines {
  MACHINE_NAME_MAX: number;
  MACHINE_URL_MAX: number;
  MACHINES_PER_OWNER: number;
  MachineRequestError: typeof MachineRequestError;
  computerHostPolicySchema: z.ZodType<{
    share: boolean;
    agents: {
      agent: string;
      apps: { app: string; mode: 'foreground' | 'virtual' | 'background'; }[];
      allApps?: boolean | undefined;
      excludedApps?: string[] | undefined;
    }[];
  }>;
  /** Refuses while ANY of the keys is locked; reports the longest wait. */
  checkThrottle: (keys: readonly string[], now?: number) => ThrottleVerdict;
  /** A proven credential clears the buckets it was counted against. */
  clearThrottle: (keys: readonly string[]) => void;
  countOwnedMachines: (ownerUserId: string) => number;
  deleteMachine: (ownerUserId: string, id: string) => boolean;
  findOwnedMachineByUrl: (ownerUserId: string, url: string) => MachineRow | undefined;
  /** `undefined` for an unknown id AND for another account's machine: one answer. */
  getOwnedMachine: (ownerUserId: string, id: string) => MachineRow | undefined;
  /** The open requests of one machine of this person. */
  listConsentRequests: (ownerUserId: string, machineId: string, now?: number) => ConsentRequest[];
  listMachines: (ownerUserId: string) => MachineRow[];
  /** A row's policy, read defensively: an unreadable value grants nothing. */
  machineComputerPolicy: (row: Pick<MachineRow, 'computer_share' | 'computer_policy'>) => ComputerHostPolicy;
  /** Call `<base><path>` on a machine. */
  machineRequest: (base: string, req: MachineRequest) => Promise<MachineResponse>;
  /** The device token, opened. */
  machineToken: (row: Pick<MachineRow, 'id'>) => string;
  /** Counts the failure and audits the lockout it opens, once per bucket. */
  noteAuthFailure: (req: Request, keys: readonly string[]) => void;
  parseMachineUrl: (raw: unknown) => {
    ok: true;
    value: ParsedMachineUrl;
  } | {
    ok: false;
    problem: MachineUrlProblem;
  };
  recordMachineStatus: (id: string, seen: {
    status: MachineStatus;
    version?: string | null;
    apiLevel?: number | null;
  }, now?: number) => void;
  renameMachine: (ownerUserId: string, id: string, name: string, now?: number) => MachineRow | undefined;
  /**
   * The person's answer. Allow adds the agent and the applications it asked for to the machine's policy (an
   * application already listed keeps the stricter mode); refuse drops the request.
   */
  resolveConsentRequest: (ownerUserId: string, machineId: string, id: string, decision: 'allow' | 'refuse', now?: number) => {
    policy: ComputerHostPolicy;
  } | null;
  /** Writes a freshly paired machine. */
  savePairedMachine: (input: PairedMachineInput) => {
    row: MachineRow;
    created: boolean;
    replacedDeviceId: string | null;
  };
  /** Same body for every locked-out caller, whatever the account behind it. */
  sendThrottled: (res: Response, verdict: Extract<ThrottleVerdict, {
    allowed: false;
  }>) => void;
  setMachineComputerPolicy: (ownerUserId: string, id: string, policy: ComputerHostPolicy, now?: number) => MachineRow | undefined;
  /** `subject` is the submitted email or invitation token hash — never a resolved account. */
  throttleKeys: (req: Request, scope: string, subject: string | null) => string[];
  toPublicMachine: (row: MachineRow) => PublicMachine;
  vaultEnabled: () => boolean;
  /** The vault refused to seal or to open a token. */
  isVaultFailure: (err: unknown) => boolean;
  /** The app's own server asks for this machine's token: never a browser, whatever it sends. */
  isAppRelay: (headers: IncomingHttpHeaders, machineId: string) => boolean;
  /** A machine joined, left or changed what it shares: the relays follow without waiting for their next pass. */
  fleetChanged: () => void;
  /** The policy or the fleet changed: align at once rather than at the next tick. */
  computerHostChanged: () => void;
  /**
   * Until the package unloads: one event stream per machine, whose notifications are raised here, and one outgoing
   * channel per machine a person shares this computer with.
   */
  startRelays: () => void;
}
