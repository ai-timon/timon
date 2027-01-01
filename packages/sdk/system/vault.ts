/**
 * System area `vault`: the vaults this machine declares and what a path in one
 * is allowed to be. The daemon reads them too (prompts, librarian), so they
 * stay in it when the package that shows them is removed.
 */

export type VaultWrite = {
  ok: true;
  vault: VaultDef;
} | {
  ok: false;
  error: string;
};

export interface VaultDef {
  id: string;
  name: string;
  path: string;
  /** Folder names (any depth) or vault-relative paths; undefined = the defaults. */
  exclude?: string[];
}

export interface ResolvedVault extends VaultDef {
  /** Canonical (symlinks resolved) root: the boundary of every read in this vault. */
  root: string;
  exclude: string[];
}

/** What `timon.vault` holds. */
export interface SystemVault {
  /** Adds a vault after checking its path. */
  addVault: (input: {
    name?: string;
    path: string;
    exclude?: string[];
  }) => VaultWrite;
  /** Vaults whose folder exists now; an unreachable one is skipped, never discovered elsewhere. */
  configuredVaults: () => ResolvedVault[];
  /**
   * Declared vaults: `TIMON_BRAIN_VAULTS` (JSON list), with a pre-existing `TIMON_BRAIN_VAULT` kept as the first
   * one so no configuration breaks.
   */
  declaredVaults: () => VaultDef[];
  DEFAULT_VAULT_EXCLUDES: readonly string[];
  /** True when a vault-relative path sits in an excluded folder. */
  isExcluded: (relPath: string, excludes: readonly string[]) => boolean;
  /** True when `abs` (already canonical) is a file strictly inside `root`. */
  isInsideRoot: (root: string, abs: string) => boolean;
  /** Removes a vault. The legacy one is cleared from `TIMON_BRAIN_VAULT`. */
  removeVault: (id: string) => {
    ok: true;
  } | {
    ok: false;
    error: string;
  };
  /** Replaces the exclusions of one vault (empty list = nothing excluded). */
  setVaultExcludes: (id: string, exclude: string[]) => {
    ok: true;
  } | {
    ok: false;
    error: string;
  };
}
