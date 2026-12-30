/**
 * `packages/sdk/system/` is what a signed package compiles against, and it is
 * written by hand: nothing but this file says that it describes what the daemon
 * really hands out. The daemon's own type-check never reads it (its `rootDir`
 * refuses the SDK's sources), so the comparison is a program of its own,
 * compiled here with the repository's TypeScript.
 *
 * Each area of the daemon must fit the area a package sees, in what it gives
 * back and in what it takes: a field the daemon starts to require is one the
 * packages do not send. The functions of `HANDED_BACK` are the exception, by
 * name. TypeScript only compares arguments this way for a member written as a
 * property, so the contract holds no method.
 *
 * One thing stays out of reach: an object a package hands to the daemon
 * (`todos.registerExtension`) is read through the daemon's own type, and what a
 * METHOD of that type receives is compared either way round.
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
 * Functions that take back a row or an adapter the package received without a
 * part of it: the daemon asks for the whole, and the object it gets is its own.
 * Their arguments are compared either way round. A name leaves this list as
 * soon as its function fits without it.
 */
const HANDED_BACK = [
  // An account, without its password's hash.
  'chrome.answerCard', 'chrome.controlSnapshot', 'chrome.pendingCards', 'chrome.touchesControl', 'proposals.create',
  // The access of a request, whose account and device are cut the same way.
  'identity.isPersonAuth', 'identity.isSessionAuth', 'identity.reauthenticate', 'terminal.decideAccess',
  // A machine, without its sealed token.
  'machines.machineToken', 'machines.toPublicMachine',
  // A plugin as the gallery shows it, alone or in an event of the bus: the contract keeps five of its fields.
  'telemetry.signedByMarketplace', 'events.publish', 'triggers.createEventDispatcher',
  // The configuration, reduced to what a worker reads, and the adapter of the machine, without its keyring and its fence.
  'workers.appDirOf', 'workers.nodeRuntime', 'workers.supervise',
] as const;

const handedBack = HANDED_BACK.map((name) => {
  const [area = '', member = ''] = name.split('.');
  return { name, area, member };
});

/** The types the comparison is written with. `Loosely` rests on what TypeScript grants a method, and keeps an `x is T`. */
const PRELUDE = `
import type { SystemApi as Daemon } from ${JSON.stringify(posix(join(REPO, 'orchestrator', 'src', 'system-api', 'index.js')))};
import type { SystemApi as Contract } from ${JSON.stringify(posix(join(CONTRACT, 'api.js')))};
declare const daemon: Daemon;
type Loosely<F> =
  F extends (...args: infer A) => infer R
    ? F extends (value: any) => value is infer P ? { f(value: A[0]): value is A[0] & P }['f'] : { f(...args: A): Loosely<R> }['f']
    : F;
type Seen<A extends keyof Contract, L extends keyof Contract[A] = never> = Omit<Contract[A], L> & { [K in L]: Loosely<Contract[A][K]> };
type Swap<T, More> = Omit<T, keyof More> & More;
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Create = Contract['secrets']['createSecret'];
declare const drifted: Swap<Contract['secrets'], { createSecret: (input: Parameters<Create>[0] & { added: string }) => ReturnType<Create> }>;
declare const relaxed: Swap<Contract['secrets'], { createSecret: (input: Parameters<Create>[0] & { added?: string }) => ReturnType<Create> }>;
`;

/**
 * The claims (`type = value`, by name) the compiler refuses, and why. Only the
 * comparison is checked: the errors the daemon or the contract have of their
 * own belong to their type-checks.
 */
function refused(claims: Readonly<Record<string, string>>): Record<string, string> {
  const file = posix(join(work, 'check.ts'));
  const names = Object.keys(claims);
  const first = PRELUDE.split('\n').length;
  writeFileSync(file, [PRELUDE, ...names.map((name, i) => `export const claim${i}: ${claims[name]};`)].join('\n'));
  const daemonConfig = join(REPO, 'orchestrator', 'tsconfig.json');
  const { rootDir: _, ...own } = (ts.readConfigFile(daemonConfig, ts.sys.readFile).config as { compilerOptions: Record<string, unknown> }).compilerOptions;
  const { options, errors } = ts.convertCompilerOptionsFromJson({
    ...own,
    noEmit: true, strictFunctionTypes: true, types: ['node'], typeRoots: [posix(join(MODULES, '@types'))],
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
  return Object.fromEntries(program.getSemanticDiagnostics(source).map((d) => {
    const line = source.getLineAndCharacterOfPosition(d.start ?? 0).line;
    return [names[line - first] ?? `line ${line + 1} of the comparison`, text(d)];
  }));
}

/** What the compiler must refuse, or it compares nothing. */
const LIES = {
  'a name the daemon does not have': "Swap<Contract['settings'], { settingDate: (key: string) => Date }> = daemon.settings",
  'another result': "Swap<Contract['settings'], { settingInt: (key: string) => string }> = daemon.settings",
  'another argument': "Swap<Contract['settings'], { settingInt: (key: number) => number }> = daemon.settings",
  'a field the daemon now requires': "Seen<'secrets'> = drifted",
  'another result of a function compared loosely': "Loosely<(row: { id: string }) => number> = (row: { id: string; secret: string }) => row.secret",
};

/** The same claims, true this time: a refusal above is about what it says. */
const TRUTHS = {
  'the same argument and result': "Swap<Contract['settings'], { settingInt: (key: string) => number }> = daemon.settings",
  'a field the daemon now accepts': "Seen<'secrets'> = relaxed",
  'a row handed back without its secret': "Loosely<(row: { id: string }) => string> = (row: { id: string; secret: string }) => row.secret",
};

test('the contract has the areas of the daemon, each one held to what the daemon hands out and takes', { timeout: 120_000 }, () => {
  // One compilation for every question: it reads the whole daemon.
  const found = refused({
    ...LIES,
    ...TRUTHS,
    ...Object.fromEntries(handedBack.map(({ name, area, member }) => [name, `Contract['${area}']['${member}'] = daemon['${area}']['${member}']`])),
    'the list of areas': 'Same<keyof Daemon, keyof Contract> = true',
    ...Object.fromEntries(SYSTEM_AREAS.map((area) => {
      const loose = handedBack.filter((entry) => entry.area === area).map((entry) => `'${entry.member}'`).join(' | ');
      return [`area ${area}`, `Seen<'${area}', ${loose || 'never'}> = daemon['${area}']`];
    })),
  });
  const through = (names: readonly string[]): string[] => names.filter((name) => !(name in found));
  assert.deepEqual(through(Object.keys(LIES)), [], 'the comparison lets these through');
  assert.deepEqual(through(HANDED_BACK), [], 'these fit as they are: take them out of HANDED_BACK');
  const expected = new Set<string>([...Object.keys(LIES), ...HANDED_BACK]);
  assert.deepEqual(Object.fromEntries(Object.entries(found).filter(([name]) => !expected.has(name))), {},
    'the daemon changed what an area hands out or takes: change packages/sdk/system/ with it, and rebuild the packages that use it');
});

test('the contract writes its functions as properties: the arguments of a method are not held to anything', () => {
  const found: string[] = [];
  for (const name of contractFiles) {
    const source = ts.createSourceFile(name, readFileSync(join(CONTRACT, name), 'utf8'), ts.ScriptTarget.ESNext, true);
    const visit = (node: ts.Node): void => {
      if (ts.isMethodSignature(node) || ts.isMethodDeclaration(node)) {
        found.push(`${name}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${node.name.getText()}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(found, [], 'write `f: (x: X) => Y`, not `f(x: X): Y`');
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
