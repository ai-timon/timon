/** System area `mcp`: the MCP servers of this machine, as the Connectors space lists them. */
import type { Request } from 'express';
import type {
  McpExternalConfig, McpHttpConfig, McpPluginConfig, McpScope, McpServer, McpStdioConfig, McpSummary,
} from '../src/contract/mcp-servers.js';
import type { GoogleMcpBinding, GoogleMcpVariant } from './shared.js';

/** A server as its file holds it (`McpServer` plus the storage-only fields). */
export type McpStoredServer = Omit<McpServer, 'transport'> & {
  transport: McpStoredStdioConfig | McpStoredHttpConfig | McpExternalConfig | McpPluginConfig;
  /**
   * A Google server only: the tools each variant listed at a mission's start (`v1` lists the tools that act for
   * the person, `v1self` leaves them out), so one variant's list never stands for the other's.
   */
  tools_cache_by_variant?: Partial<Record<GoogleMcpVariant, string[]>>;
  /** A Google server only: every tool a mission ever saw on it. */
  tools_seen?: string[];
};

/** A stdio transport as its file holds it. */
export type McpStoredStdioConfig = McpStdioConfig & {
  env_secrets?: Record<string, McpHeaderSecret>;
  /**
   * By index in `args`, the vault secret holding the credential of that argument: the file's argument reads
   * `prefix` + `***`, the bridge reads `prefix` + the value.
   */
  args_secrets?: Record<string, McpHeaderSecret>;
};

/** A header whose value the vault holds: the secret's id, and what goes before its value (`Bearer `). */
export type McpHeaderSecret = {
  secret_id: string;
  prefix?: string;
  /** `true`: one of the server's own `headers` (typed in the editor, sent through the API), moved to the vault. */
  typed?: true;
  /**
   * `true` (a variable only): the vault holds a path under the home written `~/…`, expanded when read, so that
   * `timon export` / `timon import` carry it to another home as they carry the paths of the server's file.
   */
  home?: true;
};

/** An http transport as its file holds it. */
export type McpStoredHttpConfig = McpHttpConfig & {
  header_secrets?: Record<string, McpHeaderSecret>;
  /** A server the Google connector declared for one account and one service: the relay adds that account's bearer. */
  google?: GoogleMcpBinding;
};

export type UpsertMcpInput = {
  id: string;
  name?: string;
  description?: string;
  transport: McpStdioConfig | McpHttpConfig;
  /** The stamp of the mission that declares the server; absent for a human. */
  createdBy?: McpServer['created_by'];
  /**
   * The writer is held to public addresses (`McpServer.public_only`); a write without it clears the mark — to
   * `false` on a server a mission declared, so that it never reads as one written before the rule.
   */
  publicOnly?: boolean;
  /** Vault-held headers (`McpHttpConfig.header_secrets`). */
  headerSecrets?: McpStoredHttpConfig['header_secrets'];
  /** The Apps catalogue entry this server was connected from (`McpServer.app_slug`). */
  appSlug?: string;
  /**
   * `McpServer.scope`. Absent keeps the stored one: a write of the transport never takes a server from the agents,
   * nor gives it to them.
   */
  scope?: McpScope;
};

/** What `timon.mcp` holds. */
export interface SystemMcp {
  listMcp: () => McpSummary[];
  /** The stored server, storage-only fields included: for the daemon's own code. */
  getMcp: (id: string) => McpStoredServer | null;
  upsertMcp: (input: UpsertMcpInput) => McpStoredServer;
  deleteMcp: (id: string) => boolean;
  /** Why this caller may not write a server every agent uses; `null` when they may. */
  globalRefusal: (req: Request, id: string) => string | null;
}
