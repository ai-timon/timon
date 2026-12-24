/**
 * The packages built by `scripts/build-package.mjs`: what they ship is what
 * their sources say, both halves type-check against the app and the daemon,
 * and every language of the app is there with the same keys as English.
 *
 * It runs with the app because the build takes its tools (esbuild, Tailwind)
 * from here, and because a utility class changed in the app's config changes
 * the styles a package compiled.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { officialPackages } from '../../../scripts/official-packages.mjs';

const REPO = resolve(process.cwd(), '..');
const PLUGINS = join(REPO, 'plugins');
const TSC = join(REPO, 'orchestrator', 'node_modules', 'typescript', 'bin', 'tsc');
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;

const packages = officialPackages();

function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key)).sort();
}

test('there is at least one official package to check', () => assert.ok(packages.length > 0));

for (const name of packages) {
  const dir = join(PLUGINS, name);

  test(`${name}: \`lib/\` is the build of its sources`, async () => {
    const { staleOutputs } = await import(pathToFileURL(join(REPO, 'scripts', 'build-package.mjs')).href) as { staleOutputs(dir: string): Promise<string[]> };
    assert.deepEqual(await staleOutputs(dir), [], `run \`node scripts/build-package.mjs plugins/${name}\` and commit lib/`);
  });

  test(`${name}: both halves type-check`, async () => {
    for (const config of ['tsconfig.json', 'tsconfig.client.json'].filter((file) => existsSync(join(dir, file)))) {
      const { stdout } = await promisify(execFile)(process.execPath, [TSC, '-p', join(dir, config)], { cwd: dir })
        .catch((err: { stdout?: string }) => ({ stdout: err.stdout || String(err) }));
      assert.equal(stdout.trim(), '', config);
    }
  });

  if (existsSync(join(dir, 'locales'))) {
    test(`${name}: every language of the app, with the keys of English`, () => {
      const tags = readdirSync(join(REPO, 'app', 'src', 'locales')).filter((tag) => existsSync(join(REPO, 'app', 'src', 'locales', tag, 'meta.json')));
      const english = keys(json(join(dir, 'locales', 'en.json')));
      for (const tag of tags) assert.deepEqual(keys(json(join(dir, 'locales', `${tag}.json`))), english, tag);
    });
  }
}
