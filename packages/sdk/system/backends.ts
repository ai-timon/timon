import type { CatalogBackend } from './shared.js';

export declare class BackendAccountError extends Error {
  readonly code: BackendAccountErrorCode;
  constructor(code: BackendAccountErrorCode, message: string);
}

export type BackendAccountErrorCode = 'missing' | 'reauth' | 'forbidden' | 'unassigned';

export type LaunchBackend = {
  /** What the mission runs on: the bare backend or the account instance. */
  backend: string;
  account: BackendAccountRow | null;
  /** The account belongs to someone other than the mission's owner. */
  foreign: boolean;
};

export type BackendAccountRow = {
  id: string;
  backend: string;
  name: string;
  owner_user_id: string | null;
  status: BackendAccountStatus;
  created_by: string | null;
  created_at: number;
  updated_at: number;
  /** Hash of the provider identity the account is signed in as. */
  identity_key: string | null;
  /** What that identity is called (an e-mail): shown to its manager only. */
  identity_label: string | null;
};

/** `cooldown` is not stored: it is the backend cooldown of the instance id. */
export type BackendAccountStatus = 'active' | 'reauth';

/** What `timon.backends` holds. */
export interface SystemBackends {
  BackendAccountError: typeof BackendAccountError;
  /** The folder of the sign-in this person's missions use on a backend: their account, else the host sign-in Timon keeps. */
  signInFolder: (backend: string, userId: string | null) => string | null;
  /** Every sign-in this person may use on a backend by right of their own, the one their missions use first. */
  ownSignIns: (backend: string, userId: string) => {
    id: string;
    name: string | null;
    coolingDown: boolean;
    reopensAt: number | null;
  }[];
  /** The providers and their models, the one a mission runs on, and the account a launch would really use. */
  backendCatalog: () => CatalogBackend[];
  /** Catalogue entry for `id`, or undefined. */
  catalogBackend: (id: string | null | undefined) => CatalogBackend | undefined;
  /** Auxiliary work can inherit a live launch but must never choose or replace its account. */
  missionLaunchBackend: (missionId: string) => string | null;
  resolveLaunchBackend: (name: string, ownerUserId: string | null | undefined) => LaunchBackend;
  /** Whether a provider can answer a one-off question with no tool, and whether it can answer now. */
  backendRunsMinimalPrompt: (id: string) => boolean;
  canAnswerNow: (backend: string) => boolean;
}
