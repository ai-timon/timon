/**
 * scripts/test-dom-assert-preload.mjs on a real page: an assertion that fails on
 * an element React rendered ends at once. Node used to describe React's whole
 * tree for its message, and these five rows exhausted 2 GB.
 *
 * Here and not in scripts/: React and jsdom are installed for the app only.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../../package.json', import.meta.url));
const WRAPPER = fileURLToPath(new URL('../../../scripts/run-tests.mjs', import.meta.url));

const PAGE = `
  import assert from 'node:assert/strict';
  import { createRequire } from 'node:module';
  import { test } from 'node:test';
  const require = createRequire(${JSON.stringify(APP)});
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const React = require('react');
  const { createRoot } = require('react-dom/client');
  const h = React.createElement;
  function Row({ n }) {
    const [value] = React.useState(n);
    return h('li', null, h('button', { id: 'row-' + n, onClick: () => value }, 'Row ' + value));
  }
  const root = createRoot(document.getElementById('root'));
  await React.act(async () => root.render(h('ul', null, [0, 1, 2, 3, 4].map((n) => h(Row, { n, key: n })))));
  const first = document.getElementById('row-0');
  first.focus();
  test('same', () => assert.equal(document.activeElement, first));
  test('different', () => assert.equal(document.activeElement, document.getElementById('row-1')));
  test('none', () => assert.equal(document.activeElement, null));
  test('not that one', () => assert.notEqual(document.activeElement, first));
`;

test('a failed comparison of elements in a React page stays short, under a low memory ceiling', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'timon-dom-assert-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'page.test.mjs'), PAGE);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    // What this run hands down must not be what makes the page pass.
    NODE_OPTIONS: '',
    TIMON_TEST_MAX_OLD_SPACE_MB: '256',
    TIMON_TEST_MAX_RSS_MB: '1024',
  };
  delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, [WRAPPER, 'page.test.mjs'], { cwd: dir, env, encoding: 'utf8' });
  const out = run.stdout + run.stderr;
  assert.equal(run.status, 1, out.slice(0, 4000));
  assert.match(out, /# pass 1\b/);
  assert.match(out, /# fail 3\b/);
  assert.match(out, /<button "row-0">[\s\S]*<button "row-1">/);
  assert.ok(out.length < 20_000, `${out.length} characters of output`);
});
