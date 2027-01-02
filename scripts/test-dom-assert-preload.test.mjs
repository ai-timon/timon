/**
 * scripts/test-dom-assert-preload.mjs — same verdicts as Node, a short message
 * on a page element.
 *
 * Every case runs in a child process with no inherited NODE_OPTIONS: this file
 * runs under the wrapper, whose own preload would make any child pass. The real
 * React page is in app/src/lib/test-dom-assert-preload.test.ts, where React is
 * installed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PRELOAD = pathToFileURL(join(HERE, 'test-dom-assert-preload.mjs')).href;

function node(args, cwd) {
  const env = { ...process.env, NODE_OPTIONS: '' };
  delete env.NODE_TEST_CONTEXT;
  const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' });
  return { code: status, out: stdout + stderr };
}

// Two elements that read the same, as two rows of a list do. TREE stands for
// what React hangs on them: it must never reach a message.
const CASES = `
  import strict, { equal, strictEqual, notEqual, notStrictEqual } from 'node:assert/strict';
  import loose, { strictEqual as looseStrictEqual, notStrictEqual as looseNotStrictEqual } from 'node:assert';
  const element = (id) => ({ nodeType: 1, nodeName: 'BUTTON', fiber: 'TREE', getAttribute: (k) => (k === 'id' ? id : null) });
  const a = element('save'), twin = element('save'), b = element('close'), bare = element(null);
  const own = new TypeError('mine');
  const operands = {
    same: [a, a], other: [a, b], twin: [a, twin], bare: [bare, a], nothing: [a, null], missing: [undefined, a],
    text: [a, '<button "save">'], list: [a, [b]], said: [a, b, 'focus is elsewhere'], saidSame: [a, a, 'focus is elsewhere'],
    error: [a, b, own], errorSame: [a, a, own], alone: [a],
    numbers: [1, 2], sameNumbers: [1, 1], nan: [NaN, NaN], zeros: [0, -0], strings: ['a\\nb', 'a\\nc'],
    objects: [{ x: 1 }, { x: 1 }], saidPlain: [1, 2, 'plain'], errorPlain: [1, 2, own], none: [],
  };
  const functions = {
    'strict.equal': strict.equal, 'strict.strictEqual': strict.strictEqual, 'strict.notEqual': strict.notEqual,
    'strict.notStrictEqual': strict.notStrictEqual, equal, strictEqual, notEqual, notStrictEqual,
    'loose.strictEqual': loose.strictEqual, 'loose.notStrictEqual': loose.notStrictEqual, looseStrictEqual, looseNotStrictEqual,
  };
  const seen = {};
  for (const [name, fn] of Object.entries(functions)) for (const [operand, args] of Object.entries(operands)) {
    try { fn(...args); seen[name + ' ' + operand] = 'passed'; } catch (e) {
      seen[name + ' ' + operand] = { name: e.name, code: e.code, message: e.message, operator: e.operator, generated: e.generatedMessage,
        own: e === own, tree: JSON.stringify([e.message, e.actual, e.expected]).includes('TREE'), stack: e.stack };
    }
  }
  console.log(JSON.stringify(seen));
`;

const ON_ELEMENTS = new Set(['same', 'other', 'twin', 'bare', 'nothing', 'missing', 'text', 'list', 'said', 'saidSame', 'error', 'errorSame']);

function verdicts(...preload) {
  const dir = mkdtempSync(join(tmpdir(), 'timon-dom-assert-'));
  writeFileSync(join(dir, 'cases.mjs'), CASES);
  const { code, out } = node([...preload, 'cases.mjs'], dir);
  assert.equal(code, 0, out);
  // The folder differs from one run to the next, the call sites do not.
  return JSON.parse(out.replaceAll(pathToFileURL(dir).href, ''));
}

test('every verdict is Node\'s, and only a failure on an element reads differently', () => {
  const plain = verdicts();
  const short = verdicts(`--import=${PRELOAD}`);
  assert.deepEqual(Object.keys(short), Object.keys(plain));
  for (const [name, before] of Object.entries(plain)) {
    const after = short[name];
    if (before === 'passed' || !ON_ELEMENTS.has(name.split(' ')[1])) {
      // Node keeps ten frames: dropping the preload's own leaves one fewer.
      assert.deepEqual(after, before === 'passed' ? before : { ...before, stack: after.stack }, name);
      if (before.code === 'ERR_ASSERTION') assert.ok(before.stack.startsWith(after.stack), `${name}: ${after.stack}`);
      continue;
    }
    const same = ({ name: n, code, operator, generated, own }) => ({ n, code, operator, generated, own });
    assert.deepEqual(same(after), same(before), name);
    assert.equal(after.tree, false, `${name}: ${after.message}`);
    assert.ok(after.message.length < 300, `${name}: ${after.message}`);
    assert.doesNotMatch(after.stack, /test-dom-assert-preload/, name);
  }
});

test('the message names both operands, and a message given by the test comes first', () => {
  const seen = verdicts(`--import=${PRELOAD}`);
  assert.match(seen['equal other'].message, /<button "save">[\s\S]*<button "close">/);
  assert.match(seen['equal twin'].message, /<button "save">[\s\S]*<button "save"> \(another one\)/);
  assert.match(seen['equal nothing'].message, /<button "save">[\s\S]*null/);
  assert.match(seen['equal missing'].message, /undefined[\s\S]*<button "save">/);
  assert.match(seen['equal list'].message, /\[an object\]/);
  assert.match(seen['notEqual same'].message, /<button "save">/);
  // Node may add its own comparison after it.
  assert.match(seen['equal said'].message, /^focus is elsewhere/);
  assert.match(seen['notEqual saidSame'].message, /^focus is elsewhere/);
  assert.equal(seen['equal error'].own, true);
});

test('loose equal and notEqual stay Node\'s own functions', () => {
  const source = 'import a from "node:assert"; console.log(String(a.equal) + a.notEqual);';
  const args = ['--input-type=module', '-e', source];
  assert.equal(node([`--import=${PRELOAD}`, ...args]).out, node(args).out);
});

test('the wrapper loads it in every test file, but not in the programs a test spawns', () => {
  const dir = mkdtempSync(join(tmpdir(), 'timon-dom-assert-'));
  writeFileSync(join(dir, 'page.test.mjs'), `
    import { test } from 'node:test';
    import { spawnSync } from 'node:child_process';
    import { equal } from 'node:assert/strict';
    const element = (id) => ({ nodeType: 1, nodeName: 'LI', fiber: 'TREE', getAttribute: () => id });
    test('fails', () => { equal(element('first'), element('second')); });
    test('spawned', () => {
      const source = 'console.log(require("node:assert").strictEqual.name)';
      equal(spawnSync(process.execPath, ['-e', source], { encoding: 'utf8' }).stdout.trim(), 'strictEqual');
    });
  `);
  const { code, out } = node([join(HERE, 'run-tests.mjs'), 'page.test.mjs'], dir);
  assert.equal(code, 1, out);
  assert.match(out, /<li "first">[\s\S]*<li "second">/);
  assert.doesNotMatch(out, /TREE/);
  assert.match(out, /# pass 1\b/);
  assert.match(out, /# fail 1\b/);
});
