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
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

type TsConfig = { extends: string; include: string[]; compilerOptions: Record<string, unknown> & { baseUrl?: string; paths?: Record<string, string[]> } };

/**
 * One program for a half of every package: each reads the app's or the
 * daemon's types, so one compiler per package reads the same thousand files
 * again. The options are each package's own, the same everywhere; only the
 * libraries they name differ.
 */
function oneProgram(config: string): TsConfig {
  const together: TsConfig = { extends: '', include: [], compilerOptions: {} };
  const paths: Record<string, string[]> = {};
  for (const name of packages) {
    const dir = join(PLUGINS, name);
    if (!existsSync(join(dir, config))) continue;
    const { extends: base, include, compilerOptions: { paths: own = {}, baseUrl = '.', ...options } } = json(join(dir, config)) as TsConfig;
    const from = resolve(dir, baseUrl);
    const absolute = { ...options, ...(options.rootDir ? { rootDir: REPO } : {}), typeRoots: (options.typeRoots as string[]).map((root) => resolve(dir, root)) };
    if (together.extends) assert.deepEqual({ extends: resolve(dir, base), options: absolute }, { extends: together.extends, options: together.compilerOptions }, `${name}/${config}: the options of the other packages`);
    together.extends = resolve(dir, base);
    together.compilerOptions = absolute;
    for (const [module, files] of Object.entries(own)) {
      const resolved = files.map((file) => resolve(from, file));
      assert.deepEqual(resolved, paths[module] ?? resolved, `${name}/${config}: another \`${module}\``);
      paths[module] = resolved;
    }
    together.include.push(...include.map((file) => resolve(dir, file)));
  }
  together.compilerOptions = { ...together.compilerOptions, paths };
  return together;
}

for (const config of ['tsconfig.json', 'tsconfig.client.json']) {
  test(`every package type-checks: ${config}`, async (t) => {
    const tmp = mkdtempSync(join(tmpdir(), 'timon-packages-'));
    t.after(() => rmSync(tmp, { recursive: true, force: true }));
    writeFileSync(join(tmp, 'tsconfig.json'), JSON.stringify(oneProgram(config)));
    const { stdout } = await promisify(execFile)(process.execPath, [TSC, '-p', tmp], { cwd: REPO })
      .catch((err: { stdout?: string }) => ({ stdout: err.stdout || String(err) }));
    assert.equal(stdout.trim(), '');
  });
}

for (const name of packages) {
  const dir = join(PLUGINS, name);

  test(`${name}: \`lib/\` is the build of its sources`, async () => {
    const { staleOutputs } = await import(pathToFileURL(join(REPO, 'scripts', 'build-package.mjs')).href) as { staleOutputs(dir: string): Promise<string[]> };
    assert.deepEqual(await staleOutputs(dir), [], `run \`node scripts/build-package.mjs plugins/${name}\` and commit lib/`);
  });

  if (existsSync(join(dir, 'locales'))) {
    test(`${name}: every language of the app, with the keys of English`, () => {
      const tags = readdirSync(join(REPO, 'app', 'src', 'locales')).filter((tag) => existsSync(join(REPO, 'app', 'src', 'locales', tag, 'meta.json')));
      const english = keys(json(join(dir, 'locales', 'en.json')));
      for (const tag of tags) assert.deepEqual(keys(json(join(dir, 'locales', `${tag}.json`))), english, tag);
    });
  }
}
