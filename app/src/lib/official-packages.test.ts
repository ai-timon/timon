/**
 * The packages built by `scripts/build-package.mjs`: what they ship is what
 * their sources say, and every language of the app is there with the same keys as English.
 * Their types are `official-packages-types.test.ts` and `official-packages-client-types.test.ts`.
 *
 * It runs with the app because the build takes its tools (esbuild, Tailwind)
 * from here, and because a utility class changed in the app's config changes
 * the styles a package compiled.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { officialPackages, officialPackageSources, packageDirs } from '../../../scripts/official-packages.mjs';

const REPO = resolve(process.cwd(), '..');
const PLUGINS = join(REPO, 'plugins');
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;

const packages = officialPackages();

function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key)).sort();
}

/** The names a file must import for the JSX it writes, and does not: the type check reads another JSX runtime and cannot see it. */
function missingJsxNames(file: string): string[] {
  const names = new Set<string>();
  const needs = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isImportSpecifier(node) || ts.isNamespaceImport(node)) names.add(node.name.text);
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) needs.add('createElement');
    if (ts.isJsxFragment(node)) needs.add('createElement').add('Fragment');
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return [...needs].filter((name) => !names.has(name));
}

test('every file that draws imports what the build turns its JSX into', () => {
  const broken = officialPackageSources().filter((src) => existsSync(src)).flatMap((src) => (readdirSync(src, { recursive: true }) as string[])
    .filter((file) => file.endsWith('.tsx') && !file.includes('.test.'))
    .flatMap((file) => missingJsxNames(join(src, file)).map((missing) => `${relative(REPO, join(src, file))}: ${missing}`)));
  assert.deepEqual(broken, [], 'the screen would throw as soon as it is drawn');
});

test('there is at least one official package to check', () => assert.ok(packages.length > 0));

test('a browser half that bundles a licensed library keeps its notice', async (t) => {
  const { buildPackage } = await import(pathToFileURL(join(REPO, 'scripts', 'build-package.mjs')).href) as { buildPackage(dir: string): Promise<Record<string, string>> };
  const dir = mkdtempSync(join(tmpdir(), 'package-licences-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const write = (file: string, text: string) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  };
  write('package.json', JSON.stringify({ name: 'fixture', timon: { id: 'fixture' } }));
  // One library the entry imports, one that only a part loaded on demand does.
  write('src/client.tsx', "import { X } from 'lucide-react';\nexport default [X, () => import('./page.js')];\n");
  write('src/page.ts', "export { forceSimulation } from 'd3-force-3d';\n");

  const outputs = await buildPackage(dir);
  const client = outputs['lib/client.js']!;
  // What the library wrote in its code, then the text of its licence.
  assert.match(client, /@license lucide-react/);
  assert.match(client, /Copyright \(c\) for portions of Lucide/);
  // d3-force-3d writes no comment: its licence file is all there is.
  assert.match(client, /Copyright \(c\) 2017 Vasco Asturiano/);

  // A library that states no licence stops the build.
  write('node_modules/unlicensed/index.js', 'export const answer = 42;\n');
  write('src/client.tsx', "export { answer } from 'unlicensed';\n");
  await assert.rejects(buildPackage(dir), /unlicensed is bundled and has no licence file/);
});

test('every package of plugins/ is one of them', () => {
  const withManifest = readdirSync(PLUGINS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(PLUGINS, entry.name, 'package.json')))
    .map((entry) => entry.name);
  const unchecked = withManifest.filter((name) => !packages.includes(name));
  // A package whose script does not name `scripts/build-package.mjs` is built by
  // nobody's check: this file is what reads them all.
  assert.deepEqual(unchecked, [], `these packages escape every check here: ${unchecked.join(', ')}`);
});

for (const name of packages) {
  const dir = join(PLUGINS, name);

  test(`${name}: \`lib/\` is the build of its sources`, async () => {
    const { staleOutputs } = await import(pathToFileURL(join(REPO, 'scripts', 'build-package.mjs')).href) as { staleOutputs(dir: string): Promise<string[]> };
    assert.deepEqual(await staleOutputs(dir), [], `run \`node scripts/build-package.mjs plugins/${name}\` and commit lib/`);
  });
}

for (const dir of packageDirs()) {
  const name = basename(dir);
  if (existsSync(join(dir, 'locales'))) {
    test(`${name}: every language of the app, with the keys of English`, () => {
      const tags = readdirSync(join(REPO, 'app', 'src', 'locales')).filter((tag) => existsSync(join(REPO, 'app', 'src', 'locales', tag, 'meta.json')));
      const english = keys(json(join(dir, 'locales', 'en.json')));
      for (const tag of tags) assert.deepEqual(keys(json(join(dir, 'locales', `${tag}.json`))), english, tag);
    });
  }
}
