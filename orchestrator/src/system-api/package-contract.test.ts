/**
 * `packages/sdk/system/` is what a signed package compiles against, and it is
 * written by hand: nothing but this file says that it describes what the daemon
 * really hands out. The daemon's own type-check never reads it (its `rootDir`
 * refuses the SDK's sources), so the comparison is a program of its own,
 * compiled here with the repository's TypeScript.
 *
 * Each area of the daemon must fit the area a package sees. What an area gives
 * back is compared in full. What it takes is compared either way round
 * (`strictFunctionTypes: false`): a row a package received without its secret
 * goes back to the daemon that still holds it.
 */
import '../test-home.js';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';

const { SYSTEM_AREAS } = await import('./index.js');

const REPO = resolve(import.meta.dirname, '..', '..', '..');
const SDK = join(REPO, 'packages', 'sdk');
const CONTRACT = join(SDK, 'system');
const MODULES = join(REPO, 'orchestrator', 'node_modules');

const work = mkdtempSync(join(tmpdir(), 'timon-system-contract-'));
after(() => rmSync(work, { recursive: true, force: true }));

const posix = (path: string): string => path.replace(/\\/g, '/');
const contractFiles = readdirSync(CONTRACT).filter((name) => name.endsWith('.ts')).sort();

/**
 * The lines of `body` the compiler refuses, as `line: message`, with the two
 * sides in scope. Only the comparison is checked: the errors the daemon or the
 * contract have of their own belong to their type-checks.
 */
function refused(body: readonly string[]): string[] {
  const file = posix(join(work, 'check.ts'));
  writeFileSync(file, [
    `import type { SystemApi as Daemon } from ${JSON.stringify(posix(join(REPO, 'orchestrator', 'src', 'system-api', 'index.js')))};`,
    `import type { SystemApi as Contract } from ${JSON.stringify(posix(join(CONTRACT, 'api.js')))};`,
    'declare const daemon: Daemon;',
    ...body,
  ].join('\n'));
  const daemonConfig = join(REPO, 'orchestrator', 'tsconfig.json');
  const { rootDir: _, ...own } = (ts.readConfigFile(daemonConfig, ts.sys.readFile).config as { compilerOptions: Record<string, unknown> }).compilerOptions;
  const { options, errors } = ts.convertCompilerOptionsFromJson({
    ...own,
    noEmit: true, strictFunctionTypes: false, types: ['node'], typeRoots: [posix(join(MODULES, '@types'))],
    paths: {
      express: [posix(join(MODULES, '@types', 'express', 'index.d.ts'))],
      ws: [posix(join(MODULES, '@types', 'ws', 'index.d.ts'))],
      zod: [posix(join(MODULES, 'zod', 'index.d.ts'))],
    },
  }, posix(dirname(daemonConfig)));
  const program = ts.createProgram([file], options);
  const source = program.getSourceFile(file);
  assert.ok(source, 'the compiler did not read the comparison');
  const text = (d: ts.Diagnostic): string => ts.flattenDiagnosticMessageText(d.messageText, '\n');
  assert.deepEqual([...errors, ...program.getOptionsDiagnostics(), ...program.getGlobalDiagnostics(), ...program.getSyntacticDiagnostics(source)].map(text), []);
  return program.getSemanticDiagnostics(source).map((d) => `${source.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}: ${text(d)}`);
}

/** Claims the daemon does not honour: the compiler must refuse the first three, or it compares nothing. */
const LIES = [
  "export const missing: Lie<'settings', { settingDate: (key: string) => Date }> = daemon.settings;",
  "export const result: Lie<'settings', { settingInt: (key: string) => string }> = daemon.settings;",
  "export const argument: Lie<'settings', { settingInt: (key: number) => number }> = daemon.settings;",
  "export const honest: Lie<'settings', { settingInt: (key: string) => number }> = daemon.settings;",
];

test('the contract has the areas of the daemon, each one held to what the daemon hands out', { timeout: 120_000 }, () => {
  // One compilation for both questions: it reads the whole daemon.
  const found = refused([
    'type Lie<A extends keyof Contract, More> = Omit<Contract[A], keyof More> & More;',
    ...LIES,
    'type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;',
    'export const areas: Same<keyof Daemon, keyof Contract> = true;',
    ...SYSTEM_AREAS.map((area, i) => `export const area${i}: Contract['${area}'] = daemon['${area}'];`),
  ]);
  const lies = found.filter((line) => /^[567]: /.test(line));
  assert.equal(lies.length, 3, `a result the daemon does not give, or a name it does not have, went through:\n${found.join('\n')}`);
  assert.deepEqual(found.filter((line) => !lies.includes(line)), [],
    'the daemon changed what an area hands out: change packages/sdk/system/ with it, and rebuild the packages that use it');
});

test('no secret, no licence and no protection of the machine is in the contract', () => {
  const kept = /\b(?:password_hash|token_hash|token_enc|cleanup_token|Keyring|HostFence|FencePolicy|TimonLicense|licenseKey|license_key|installId)\b|\bkeyring\??:/;
  const found = contractFiles.flatMap((name) => readFileSync(join(CONTRACT, name), 'utf8').split('\n')
    // The head of index.ts says what is left out, in words.
    .flatMap((line, i) => (kept.test(line) && !/^\s*(?:\/\*\*|\*)/.test(line) ? [`${name}:${i + 1}: ${line.trim()}`] : [])));
  assert.deepEqual(found, [], 'leave the field out: a package receives the row without it');
});

test('the contract stays out of the package published on npm, and names nothing of the daemon', () => {
  const sources = readdirSync(join(SDK, 'src'), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.ts')).map((e) => join(e.parentPath, e.name));
  assert.ok(sources.length > 50, `only ${sources.length} sources read`);
  const reaching = sources.filter((file) => /['"](?:\.\.\/)+system\//.test(readFileSync(file, 'utf8')));
  assert.deepEqual(reaching.map((file) => relative(SDK, file)), [], '@timon-ai/sdk is for every author: the system API is not');
  const manifest = JSON.parse(readFileSync(join(SDK, 'package.json'), 'utf8')) as { files: string[]; exports: object };
  assert.deepEqual(manifest.files, ['dist']);
  assert.ok(!JSON.stringify(manifest.exports).includes('system'));

  const outside = contractFiles.flatMap((name) => [...readFileSync(join(CONTRACT, name), 'utf8').matchAll(/(?:from|import\()\s*'([^']+)'/g)]
    .map((m) => m[1] ?? '').filter((spec) => !/^(?:\.\/|\.\.\/src\/|node:|express$|ws$|zod$)/.test(spec)).map((spec) => `${name}: ${spec}`));
  assert.deepEqual(outside, []);
});
