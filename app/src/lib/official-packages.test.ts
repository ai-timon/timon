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

/**
 * The halves whose config reads the same, checked as one program: each run
 * loads the types of the whole daemon or app, and one run per package outgrew
 * the time a test file has. A mistake is named by its path.
 */
const programs = new Map<string, { half: string; names: string[] }>();
for (const half of ['tsconfig.json', 'tsconfig.client.json']) {
  for (const name of packages) {
    const file = join(PLUGINS, name, half);
    if (!existsSync(file)) continue;
    const key = `${half}\n${readFileSync(file, 'utf8')}`;
    const program = programs.get(key) ?? { half, names: [] };
    program.names.push(name);
    programs.set(key, program);
  }
}

for (const { half, names } of programs.values()) {
  test(`${names.join(', ')}: ${half} type-checks`, async (t) => {
    const first = join(PLUGINS, names[0]!, half);
    const include = names.flatMap((name) => (json(first).include as string[]).map((file) => join(PLUGINS, name, file)));
    const dir = mkdtempSync(join(tmpdir(), 'timon-package-types-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ extends: first, include }));
    const run = (args: string[]) => promisify(execFile)(process.execPath, [TSC, '-p', join(dir, 'tsconfig.json'), ...args], { cwd: join(PLUGINS, names[0]!), maxBuffer: 64 * 1024 * 1024 })
      .then(({ stdout }) => stdout, (err: { stdout?: string }) => err.stdout || String(err));
    const listed = (await run(['--listFilesOnly'])).split('\n').map((line) => resolve(line.trim()));
    for (const name of names) assert.ok(listed.some((file) => file.startsWith(join(PLUGINS, name, 'src'))), `${name} is in the program`);
    assert.equal((await run([])).trim(), '');
  });
}
