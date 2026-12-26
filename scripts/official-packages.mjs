/**
 * The packages of `plugins/` that hold product code: the ones built by
 * `build-package.mjs`. The guards that read the daemon's and the app's sources
 * read theirs too, so that code does not leave the rules by leaving the tree.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGINS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins');

/** Their names, which are also their folders under `plugins/`. */
export function officialPackages() {
  return readdirSync(PLUGINS).filter((name) => {
    const manifest = join(PLUGINS, name, 'package.json');
    if (!existsSync(manifest)) return false;
    return String(JSON.parse(readFileSync(manifest, 'utf8')).scripts?.build ?? '').includes('build-package.mjs');
  }).sort();
}

/** Their `src/` folders, absolute. */
export const officialPackageSources = () => officialPackages().map((name) => join(PLUGINS, name, 'src'));
