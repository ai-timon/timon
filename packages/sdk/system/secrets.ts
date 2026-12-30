/** System area `secrets`: writing to the vault, and blanking what it holds out of a text. No function here reads a value back. */

export interface CreateSecretInput {
  name: string;
  value: string;
  mode?: SecretMode;
  broker_spec?: unknown;
  note?: string | null;
  grants?: readonly ScopeInput[];
  /** Conditions on the audience; a legacy `backend:<id>` among `grants` joins them. */
  conditions?: readonly SecretCondition[];
}

/** `inject` enters the agent environment, `broker` never leaves the daemon. */
export type SecretMode = 'inject' | 'broker';

/** A scope given as a string or as a `{scope_kind, scope_ref}` pair, legacy spellings included. */
export type ScopeInput = SecretGrant | {
  scope_kind: string;
  scope_ref: string | null;
} | string;

export interface SecretGrant {
  scope_kind: SecretScopeKind;
  /** Project slug, agent name or plugin id; `null` for `everyone`. */
  scope_ref: string | null;
  /** When the audience was opened (ms epoch); moved to now when a condition is lifted. */
  created_at?: number | null;
}

/** Who a secret is FOR (the audience axis). */
export type SecretScopeKind = 'everyone' | 'project' | 'agent' | 'plugin';

export interface SecretCondition {
  kind: SecretConditionKind;
  ref: string;
  /** When the condition was set (ms epoch). */
  created_at?: number | null;
}

/** A condition on a secret. */
export type SecretConditionKind = 'backend' | 'expires_at';

/** What a client is allowed to see. */
export interface PublicSecret {
  id: string;
  name: string;
  mode: SecretMode;
  /** The audience, in the current spelling (`everyone`, `plugin`), whatever the row was written as. */
  grants: SecretGrant[];
  /** The conditions on the audience: `{ kind: 'backend', ref }`, `{ kind: 'expires_at', ref }`. */
  conditions: SecretCondition[];
  /** When the secret stops being delivered (ms epoch), or `null`. */
  expires_at: number | null;
  /** The expiry has passed: nobody receives it, injection, broker and plugins alike. */
  expired: boolean;
  /** A value is stored. `false` describes a row waiting to be filled in. */
  configured: boolean;
  note: string | null;
  broker_spec: string | null;
  /** Present when nothing can ever use this secret as it is stored: see `unusableReason`. */
  unusable?: true;
  unusable_reason?: UnusableReason;
  created_at: number;
  updated_at: number;
  /** When the value itself was last written (ms epoch). */
  value_set_at: number;
}

/** Why a secret can never be used, or `null` when nothing is wrong with it. */
export type UnusableReason = 'broker_with_backend_condition';

/** What `timon.secrets` holds. */
export interface SystemSecrets {
  vaultEnabled: () => boolean;
  /** Seals the value and keeps it; what comes back never holds it. */
  createSecret: (input: CreateSecretInput) => PublicSecret;
  deleteSecret: (id: string) => boolean;
  /** Mask every known value inside `text`. */
  redactText: (text: string) => string;
}
