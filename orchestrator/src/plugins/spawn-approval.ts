/**
 * Where a plugin stands for starting missions, BEFORE it runs: the install
 * sheet's "Start missions" box and `timon plugin add --approve-spawn` read it
 * for a package that is not mounted yet, so its trust comes from the caller.
 * Once installed, its sheet reads the same standing from its rights
 * (`policy-rights.ts`). Writing it is `policy-grants.ts`, the one writer of the
 * operator's plugin grants.
 *
 * Starting missions spends the machine's AI subscriptions, so an unsigned plugin
 * declaring `missions:spawn` is refused until its id is in
 * `pluginPolicy.spawn.approved` (`policy.ts`). So is one declaring `models:ask`,
 * whose questions run on the same subscriptions.
 */
import { existsSync, readFileSync } from 'node:fs';
import { CONFIG_FILE, config } from '../config/load.js';
import { spendsSubscriptions, type PluginManifest } from './manifest.js';
import { pluginSpawnLimit } from './policy.js';

export const SPAWN_PERMISSION = 'missions:spawn';

/**
 * - `approved`: listed in `pluginPolicy.spawn.approved`; withdrawable;
 * - `signed`: signed or built in, and `autoApproveSigned` lets the signature stand for the consent;
 * - `denied`: listed in `pluginPolicy.spawn.denied`, which only an edit of the file lifts;
 * - `none`: refused until someone allows it.
 */
export type SpawnApprovalState = 'approved' | 'signed' | 'denied' | 'none';

export type SpawnApprovalView = {
  state: SpawnApprovalState;
  /** Missions it may start per window, `null` for no limit: its own limit, else the shared `pluginPolicy.spawn.max`. */
  max: number | null;
  windowMs: number;
  /** Its own limit, when it has one (`pluginPolicy.spawn.byPlugin`). */
  ownMax?: number | null;
};

export type PluginTrust = 'builtin' | 'signed' | 'unsigned';

export function declaresSpawn(manifest: Pick<PluginManifest, 'permissions'>): boolean {
  return spendsSubscriptions(manifest.permissions);
}

type Json = Record<string, unknown>;

function obj(value: unknown): Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : {};
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

/** Listed in `spawn.denied` in this process or in the operator's file: either refusal stands. */
function deniedAnywhere(pluginId: string, file: string): boolean {
  if (config().pluginPolicy.spawn.denied.includes(pluginId)) return true;
  try {
    if (!existsSync(file)) return false;
    return stringList(obj(obj(obj(JSON.parse(readFileSync(file, 'utf8'))).pluginPolicy).spawn).denied).includes(pluginId);
  } catch {
    // An unreadable file cannot be written either: the grant says why.
    return false;
  }
}

/**
 * Where a plugin stands, as the policy decides a spawn now. `takenOver`: the
 * package takes the id from another one, whose approval and own limit go before it
 * runs (`package-binding.ts`), so it reads as not approved, on the shared limit.
 */
export function spawnApprovalView(
  pluginId: string,
  trust: PluginTrust,
  opts: { takenOver?: boolean; file?: string } = {},
): SpawnApprovalView {
  const policy = config().pluginPolicy.spawn;
  const state: SpawnApprovalState = deniedAnywhere(pluginId, opts.file ?? CONFIG_FILE) ? 'denied'
    : policy.approved.includes(pluginId) && !opts.takenOver ? 'approved'
      : policy.autoApproveSigned && trust !== 'unsigned' ? 'signed'
        : 'none';
  const { max, ownMax } = opts.takenOver ? { max: policy.max } : pluginSpawnLimit(pluginId);
  return { state, max, windowMs: policy.windowMs, ...(ownMax === undefined ? {} : { ownMax }) };
}
