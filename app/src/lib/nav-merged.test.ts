import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hiddenOf, setHidden } from './nav-hidden';
import { mergedNavRow } from './nav-merged';
import { navLayoutOf } from './nav-order';

test('a menu that placed both entries keeps the place of Plugins', () => {
  const row = mergedNavRow({ pinned: true, order: ['/', '/capabilities', '/kanban', '/marketplace'], footer: [] });
  assert.deepEqual(navLayoutOf(row), { order: ['/', '/kanban', '/marketplace'], footer: [] });
  assert.equal(row.pinned, true);
});

test('the merged entry takes the place of Capabilities when the menu placed only that one', () => {
  const row = mergedNavRow({ order: ['/', '---', '/kanban'], footer: ['/capabilities', '/terminal'] });
  assert.deepEqual(navLayoutOf(row), { order: ['/', '---', '/kanban'], footer: ['/marketplace', '/terminal'] });
});

test('whoever had hidden Plugins and kept Capabilities keeps it where Capabilities was', () => {
  const row = mergedNavRow({ hidden: ['/marketplace', '/dreams'], order: ['/capabilities', '/', '/marketplace'], footer: [] });
  assert.deepEqual(navLayoutOf(row).order, ['/marketplace', '/']);
  assert.deepEqual(hiddenOf(row), ['/dreams']);
});

test('the entry is hidden only if both were', () => {
  assert.deepEqual(hiddenOf(mergedNavRow({ hidden: ['/capabilities'] })), []);
  assert.deepEqual(hiddenOf(mergedNavRow({ hidden: ['/marketplace'] })), []);
  assert.deepEqual(hiddenOf(mergedNavRow({ hidden: ['/capabilities', '/marketplace'] })), ['/marketplace']);
});

test('a row from before the foot of the menu keeps its shape', () => {
  const row = mergedNavRow({ order: ['/kanban', '/capabilities', '/'] });
  assert.deepEqual(navLayoutOf(row), { order: ['/kanban', '/marketplace', '/'], footer: null });
});

test('a row written under /plugins is read under /marketplace, merged or not', () => {
  for (const areaMerged of [1, undefined]) {
    const row = mergedNavRow({ areaMerged, order: ['/', '---', '/plugins'], footer: [], hidden: ['/dreams'] });
    assert.deepEqual(navLayoutOf(row), { order: ['/', '---', '/marketplace'], footer: [] });
  }
  assert.deepEqual(hiddenOf(mergedNavRow({ areaMerged: 1, hidden: ['/plugins'] })), ['/marketplace']);
});

test('hiding the merged entry afterwards is obeyed', () => {
  const written = setHidden(mergedNavRow({ order: ['/', '/marketplace'] }), '/marketplace', true);
  assert.deepEqual(hiddenOf(mergedNavRow(written)), ['/marketplace']);
  assert.deepEqual(hiddenOf(mergedNavRow(setHidden(mergedNavRow(null), '/marketplace', true))), ['/marketplace']);
});
