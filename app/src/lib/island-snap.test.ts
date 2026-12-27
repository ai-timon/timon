import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ignoresMagnet, snapBoundary, snapShortened } from './island-snap';
import type { IslandNode, IslandTree } from './island-tree';

const leaf = (id: string): IslandNode => ({
  id, kind: 'leaf', active: `${id}t`, tabs: [{ id: `${id}t`, content: { type: 'x:y', params: { id } } }],
});
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test('a boundary sticks to the known shares and to the neighbours\' levels', () => {
  near(snapBoundary([0.4, 0.6], 0, 0.09, [0.1, 0.1], []), 0.1);
  near(snapBoundary([0.4, 0.6], 0, 0.2, [0.1, 0.1], [0.61]), 0.21);
  near(snapBoundary([0.4, 0.6], 0, 0.02, [0.1, 0.1], []), 0.02);
});

test('an island at the foot of its column sticks as if its new boundary were there', () => {
  const tree: IslandTree = { v: 1, focus: 'a', root: { id: 'row', kind: 'split', dir: 'row', ratios: [0.5, 0.25, 0.25], children: [
    leaf('a'),
    { id: 'c1', kind: 'split', dir: 'column', ratios: [0.42, 0.58], children: [leaf('b'), leaf('c')] },
    { id: 'c2', kind: 'split', dir: 'column', ratios: [0.2, 0.8], children: [leaf('d'), leaf('e')] },
  ] } };
  near(snapShortened(tree, 'a', 0.51, 0.1), 0.5);
  near(snapShortened(tree, 'a', 0.43, 0.1), 0.42);
  // `e` starts at 20 % of its column: level with 42 %, it keeps 22 of its 80.
  near(snapShortened(tree, 'e', 0.28, 0.1), 0.22 / 0.8);
});

test('Alt, and Shift as on the widget columns, let the edge go', () => {
  assert.ok(ignoresMagnet({ altKey: true, shiftKey: false }));
  assert.ok(ignoresMagnet({ altKey: false, shiftKey: true }));
  assert.ok(!ignoresMagnet({ altKey: false, shiftKey: false }));
});
