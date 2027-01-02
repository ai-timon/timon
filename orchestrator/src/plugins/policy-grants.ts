/**
 * The one writer of a plugin's operator grants: `pluginPolicy.spawn.approved`,
 * `pluginPolicy.spawn.byPlugin`, `pluginPolicy.http.byPlugin` and
 * `pluginPolicy.kanban.projects`. Every gesture goes through it: the run-time
 * request answered from the bell or the sheet, a right allowed or withdrawn on
 * the sheet (`/api/plugins/-/policy/:id`, `/api/plugins/-/rights/:id/withdraw`),
 * the plugin's own mission limit (`/api/plugins/-/rights/:id/spawn-limit`), the install sheet's "Start missions" box and `timon plugin add --approve-spawn`.
 *
 *  - the write lands in the operator's own file, through a temporary file of the
 *    same folder that keeps the old one's mode and must pass `loadConfig` before
 *    the rename: a file the schema refuses is never produced;
 *  - the live copy takes THIS change alone. A hand edit that widens something
 *    else does not ride along with the click: it still waits for a restart, as
 *    `narrowLivePluginGrants` promises;
 *  - `spawn.denied` wins, on disk or already loaded: an approval of a refused id
 *    is a 409, never a silent entry next to the refusal.
 *
 * Who may call it is the caller's business: the routes admit a superadmin signed
 * in to the app and nobody else, the CLI is the operator at their terminal.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { CONFIG_FILE, config, loadConfig, setConfig } from '../config/load.js';
import { spendsSubscriptions, type PluginManifest } from './manifest.js';
import { clearPluginPermissionRequests, type PluginPolicyScope } from './permission-requests.js';
import {
  answerPluginSpawnCard, grantedKanbanProjects, hostCovers, narrowLivePluginGrants, pluginHttpHosts, pluginSpawnGrant, setLivePluginSpawnLimit,
} from './policy.js';

type GrantManifest = Pick<PluginManifest, 'id' | 'permissions' | 'http'>;

/** `file`: the configuration to write; only the daemon's own file moves the live policy. */
export type PluginPolicyGrantOptions = { file?: string };

export class PluginPolicyGrantError extends Error {
  constructor(readonly status: 400 | 409, readonly code: string, message: string) {
    super(message);
  }
}

export function declaresPluginPolicyScope(manifest: GrantManifest, scope: PluginPolicyScope): boolean {
  if (scope.kind === 'missions:spawn') return spendsSubscriptions(manifest.permissions);
  if (!manifest.permissions.includes(scope.kind)) return false;
  // The manifest only asks to read the board; which projects is the operator's choice.
  if (scope.kind === 'kanban:read:project') return true;
  return manifest.http?.hosts.some(({ host }) => host === scope.host) ?? false;
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function withGrant(values: readonly string[], grant: string): string[] {
  return values.includes(grant) ? [...values] : [...values, grant];
}

function readConfigText(file: string): string | undefined {
  return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
}

type PluginPolicy = ReturnType<typeof config>['pluginPolicy'];

/**
 * Applies `change` to the `pluginPolicy` of the file. It edits the raw section and
 * says whether there is something to write: when not, the file stays byte for byte
 * what the operator wrote.
 */
function savePluginPolicy(file: string, change: (policy: Record<string, unknown>, disk: PluginPolicy) => boolean): void {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    const raw = readConfigText(file);
    const disk = loadConfig(file, { readonly: true }).pluginPolicy;
    const saved = object(raw === undefined ? {} : JSON.parse(raw));
    const policy = object(saved.pluginPolicy);
    if (!change(policy, disk)) return;
    saved.pluginPolicy = policy;
    const mode = raw === undefined ? 0o600 : statSync(file).mode & 0o777;
    writeFileSync(temporary, `${JSON.stringify(saved, null, 2)}\n`, { flag: 'wx', mode });
    loadConfig(temporary, { readonly: true });
    if (readConfigText(file) !== raw) {
      throw new PluginPolicyGrantError(409, 'config-changed', 'timon.config.json changed while saving the permission; retry the change');
    }
    renameSync(temporary, file);
  } catch (error) {
    if (error instanceof PluginPolicyGrantError) throw error;
    throw new PluginPolicyGrantError(409, 'config-write-failed', 'the permission could not be saved to timon.config.json');
  } finally {
    try { rmSync(temporary, { force: true }); } catch { /* Preserve the original config error. */ }
  }
}

/** Whether the file held the grant before: a caller that rolls back withdraws only what it added. */
function writePluginPolicyScope(
  manifest: GrantManifest, scope: PluginPolicyScope, grant: boolean, file: string,
): { before: boolean } {
  if (!declaresPluginPolicyScope(manifest, scope)) {
    throw new PluginPolicyGrantError(400, 'not-declared', 'the plugin does not declare this permission and scope');
  }

  const { id } = manifest;
  let before = false;
  // The plugin's own mission limit can widen the right: it leaves with it, approved by hand or not.
  let limitGone = false;
  savePluginPolicy(file, (policy, disk) => {
    if (scope.kind === 'missions:spawn') {
      if (grant && (disk.spawn.denied.includes(id) || config().pluginPolicy.spawn.denied.includes(id))) {
        throw new PluginPolicyGrantError(409, 'spawn-denied', 'the plugin is explicitly denied mission spawning in timon.config.json');
      }
      before = disk.spawn.approved.includes(id);
      limitGone = !grant && Object.hasOwn(disk.spawn.byPlugin, id);
      policy.spawn = {
        ...object(policy.spawn),
        approved: grant ? withGrant(disk.spawn.approved, id) : disk.spawn.approved.filter((entry) => entry !== id),
        ...(limitGone ? { byPlugin: withSpawnLimit(disk, id, 'shared') } : {}),
      };
    } else if (scope.kind === 'kanban:read:project') {
      const kanban = object(policy.kanban);
      const projects = { ...object(kanban.projects) };
      const held = Object.hasOwn(disk.kanban.projects, id) ? disk.kanban.projects[id]! : [];
      before = held.includes(scope.project);
      const slugs = grant ? withGrant(held, scope.project) : held.filter((entry) => entry !== scope.project);
      if (slugs.length) projects[id] = slugs;
      else delete projects[id];
      policy.kanban = { ...kanban, projects };
    } else {
      const http = object(policy.http);
      const byPlugin = { ...object(http.byPlugin) };
      const held = Object.hasOwn(disk.http.byPlugin, id) ? disk.http.byPlugin[id]! : [];
      before = held.some((entry) => samePluginHttpHost(entry, scope.host));
      const hosts = grant ? withGrant(held, scope.host) : held.filter((entry) => !samePluginHttpHost(entry, scope.host));
      if (hosts.length) byPlugin[id] = hosts;
      else delete byPlugin[id];
      policy.http = { ...http, byPlugin };
    }
    return before !== grant || limitGone;
  });

  if (file === CONFIG_FILE) {
    narrowLivePluginGrants();
    if (scope.kind === 'missions:spawn' && !grant) setLivePluginSpawnLimit(id, 'shared');
  }
  return { before };
}

/** Missions per window for one plugin, `null` for no limit, `'shared'` to follow `spawn.max` again. */
export type PluginSpawnLimitChoice = number | null | 'shared';

function withSpawnLimit(disk: PluginPolicy, id: string, limit: PluginSpawnLimitChoice): Record<string, number | null> {
  const byPlugin = { ...disk.spawn.byPlugin };
  if (limit === 'shared') delete byPlugin[id];
  else byPlugin[id] = limit;
  return byPlugin;
}

/**
 * Gives one plugin its own mission limit, or puts it back on the shared one. Only
 * for a plugin that may start missions: a limit left beside a refusal would widen
 * a later approval nobody meant to widen.
 */
export function setPluginSpawnLimit(manifest: GrantManifest, limit: PluginSpawnLimitChoice): void {
  if (!declaresPluginPolicyScope(manifest, { kind: 'missions:spawn' })) {
    throw new PluginPolicyGrantError(400, 'not-declared', 'the plugin does not declare this permission and scope');
  }
  const { id } = manifest;
  // A refusal written by hand counts from now on, not from the next restart.
  narrowLivePluginGrants();
  const standing = pluginSpawnGrant(id);
  if (standing === 'denied') {
    throw new PluginPolicyGrantError(409, 'spawn-denied', 'the plugin is explicitly denied mission spawning in timon.config.json');
  }
  if (standing === 'none') {
    throw new PluginPolicyGrantError(409, 'spawn-not-allowed', 'the plugin may not start missions: allow it first');
  }
  savePluginPolicy(CONFIG_FILE, (policy, disk) => {
    const held = Object.hasOwn(disk.spawn.byPlugin, id) ? disk.spawn.byPlugin[id]! : 'shared';
    policy.spawn = { ...object(policy.spawn), byPlugin: withSpawnLimit(disk, id, limit) };
    return held !== limit;
  });
  setLivePluginSpawnLimit(id, limit);
  // The card says the limit it hit: the next refusal raises one with the new limit.
  answerPluginSpawnCard(id);
}

/** Match the policy's host normalization without removing a broader wildcard. */
export function samePluginHttpHost(entry: string, host: string): boolean {
  return entry.trim().toLowerCase() === host;
}

export function withdrawPluginPolicyScope(
  manifest: GrantManifest, scope: PluginPolicyScope, opts: PluginPolicyGrantOptions = {},
): { before: boolean } {
  return writePluginPolicyScope(manifest, scope, false, opts.file ?? CONFIG_FILE);
}

/** Commits the consent to disk before widening the live policy or answering a request. */
export function grantPluginPolicyScope(
  manifest: GrantManifest, scope: PluginPolicyScope, opts: PluginPolicyGrantOptions = {},
): { before: boolean } {
  const file = opts.file ?? CONFIG_FILE;
  const written = writePluginPolicyScope(manifest, scope, true, file);
  if (file !== CONFIG_FILE) return written;

  // Reload restrictions, then apply only the approved addition. Unrelated disk edits
  // must not widen the live policy as a side effect of this click.
  const { id } = manifest;
  const live = config();
  const policy = live.pluginPolicy;
  if (scope.kind === 'missions:spawn') {
    const spawn = { ...policy.spawn, approved: withGrant(policy.spawn.approved, id) };
    setConfig({ ...live, pluginPolicy: { ...policy, spawn } });
    clearPluginPermissionRequests(id, (candidate) => candidate.kind === 'missions:spawn');
    // The card asked for exactly this, maybe before a restart that forgot the request:
    // answered now, not at the plugin's next attempt, days away for a weekly routine.
    answerPluginSpawnCard(id);
  } else if (scope.kind === 'kanban:read:project') {
    const projects = { ...policy.kanban.projects, [id]: withGrant(grantedKanbanProjects(id), scope.project) };
    setConfig({ ...live, pluginPolicy: { ...policy, kanban: { ...policy.kanban, projects } } });
  } else {
    const byPlugin = { ...policy.http.byPlugin, [id]: withGrant(pluginHttpHosts(id), scope.host) };
    setConfig({ ...live, pluginPolicy: { ...policy, http: { ...policy.http, byPlugin } } });
    clearPluginPermissionRequests(id, (candidate) => candidate.kind === 'http:outbound' && hostCovers(scope.host, candidate.host));
  }
  return written;
}
