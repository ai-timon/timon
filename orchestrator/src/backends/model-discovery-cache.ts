/**
 * The last model list each discovery found, kept on disk for the next start.
 *
 * A provider whose profile names no model (Antigravity, Hermes, Pi) has nothing
 * to fall back on until its first probe answers: for those seconds, or for as
 * long as the probe fails, the catalogue would refuse a model the user already
 * chose. Only what the upstream reported is kept, never the profile's own
 * metadata, which the catalogue grafts on every read: an update of Timon must
 * not be masked by a file the previous version wrote.
 *
 * A convenience, never a dependency: a file that is missing, damaged or cannot
 * be written costs the fallback and nothing else.
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { z } from 'zod';
import { discoveredModelsFile } from '../paths.js';
import type { BackendProfile, DiscoveredModel } from './types.js';

const cacheSchema = z.object({
  origin: z.string().nullable(),
  // A provider's probe is plugin code: a malformed detail drops the detail, not the list.
  models: z.array(z.object({
    slug: z.string().min(1),
    supportedReasoningLevels: z.array(z.string()).optional().catch(undefined),
    contextWindow: z.number().int().positive().optional().catch(undefined),
  })).min(1),
});

export type CachedDiscovery = { origin: string | null; models: DiscoveredModel[] };

/** Where a profile's list comes from: its endpoint, or null for a dialect's own
 *  probe. Hashed, because the address of a provider the user added may carry a key. */
export function discoveryOrigin(profile: BackendProfile): string | null {
  const url = profile.modelsEndpoint?.url;
  return url ? createHash('sha256').update(url).digest('hex') : null;
}

/** The list kept for this profile, or null when there is none that can be read. */
export function readCachedDiscovery(profileId: string): CachedDiscovery | null {
  try {
    return cacheSchema.parse(JSON.parse(readFileSync(discoveredModelsFile(profileId), 'utf8')));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn(`[model-discovery] the saved model list of ${profileId} cannot be read; waiting for a new one`);
    }
    return null;
  }
}

/** Replaces the list kept for this profile. Written aside then renamed: a crash
 *  in between leaves the previous list whole. Never throws. */
export function writeCachedDiscovery(profileId: string, entry: CachedDiscovery): void {
  const file = discoveredModelsFile(profileId);
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(tmp, `${JSON.stringify(entry)}\n`, { mode: 0o600 });
    renameSync(tmp, file);
  } catch (err) {
    try { rmSync(tmp, { force: true }); } catch { /* the failure reported is the write's */ }
    console.warn(`[model-discovery] the model list of ${profileId} could not be saved: ${(err as NodeJS.ErrnoException).code ?? 'unknown error'}`);
  }
}
