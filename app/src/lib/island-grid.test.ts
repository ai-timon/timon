import assert from 'node:assert/strict';
import { test } from 'node:test';
import { grabBoundary, grabLine, gridHandles, type GridStage } from './island-grid';
import { layoutRects, splitDepth, type IslandNode, type IslandTree, type Rect } from './island-tree';

const leaf = (id: string): IslandNode => ({
  id, kind: 'leaf', active: `${id}t`, tabs: [{ id: `${id}t`, content: { type: 'x:y', params: { id } } }],
});
const split = (id: string, dir: 'row' | 'column', ratios: number[], children: IslandNode[]): IslandNode => ({ id, kind: 'split', dir, ratios, children });
const box: Rect = { x: 8, y: 48, width: 1600, height: 1000 };
const stage: GridStage = { box, gap: 8, minOf: () => ({ width: 100, height: 100 }) };

/** The chat, and beside it two rows of two tiles: the case of the cockpit. */
const rows = (second = 0.5): IslandTree => ({ v: 1, focus: 'chat', root: split('root', 'row', [0.4, 0.6], [
  { id: 'chat', kind: 'leaf', active: 'chatt', tabs: [{ id: 'chatt', content: { type: 'host:route', params: {} } }] },
  split('col', 'column', [0.45, 0.55], [
    split('r1', 'row', [0.5, 0.5], [leaf('a'), leaf('b')]),
    split('r2', 'row', [second, 1 - second], [leaf('c'), leaf('d')]),
  ]),
]) });

const handlesOf = (tree: IslandTree) => gridHandles(tree, layoutRects(tree, box, 8).gutters, 8);
const rectsOf = (tree: IslandTree) => layoutRects(tree, box, 8).islands;
const close = (actual: Rect, expected: Rect, what: string) => {
  for (const side of ['x', 'y', 'width', 'height'] as const) {
    assert.ok(Math.abs(actual[side] - expected[side]) < 1e-6, `${what}: ${side} is ${actual[side]}, not ${expected[side]}`);
  }
};
const drag = (tree: IslandTree, before: string, after: string, px: number): IslandTree => {
  const handle = handlesOf(tree).handles.find((h) => h.boundary.before === before && h.boundary.after === after);
  assert.ok(handle, `a handle between ${before} and ${after}`);
  const result = grabBoundary(tree, handle.boundary, stage)!.op(px)(tree);
  assert.equal(result.refused, null);
  return result.tree;
};

test('rows whose separations are not level keep one common line', () => {
  const { handles, crossings } = handlesOf(rows(0.52));
  assert.equal(handles.filter((h) => h.dir === 'column').length, 1);
  assert.equal(crossings.length, 0);
});

test('in a grid, a column moves its height alone and nothing else moves', () => {
  const tree = rows();
  const was = rectsOf(tree);
  const { handles, crossings } = handlesOf(tree);
  assert.equal(handles.filter((h) => h.dir === 'column').length, 2);
  assert.equal(crossings.length, 1);

  const next = drag(tree, 'b', 'd', -100);
  const now = rectsOf(next);
  for (const id of ['chat', 'a', 'c']) close(now[id]!, was[id]!, id);
  close(now.b!, { ...was.b!, height: was.b!.height - 100 }, 'b');
  close(now.d!, { ...was.d!, y: was.d!.y - 100, height: was.d!.height + 100 }, 'd');
  assert.equal(handlesOf(next).crossings.length, 0);
});

test('heights level again give each row its width back', () => {
  const back = drag(drag(rows(), 'b', 'd', -100), 'b', 'd', 100);
  const was = rectsOf(back);
  const now = rectsOf(drag(back, 'c', 'd', 60));
  for (const id of ['chat', 'a', 'b']) close(now[id]!, was[id]!, id);
  close(now.c!, { ...was.c!, width: was.c!.width + 60 }, 'c');
});

test('the handle of a portion keeps its key once the grid is turned', () => {
  const tree = rows();
  const keyOf = (tr: IslandTree) => handlesOf(tr).handles.find((h) => h.boundary.after === 'd' && h.dir === 'column')!.key;
  assert.equal(keyOf(drag(tree, 'b', 'd', -100)), keyOf(tree));
});

test('the crossing moves a whole line, whichever way the grid is stored', () => {
  for (const tree of [rows(), drag(drag(rows(), 'b', 'd', -100), 'b', 'd', 100)]) {
    const was = rectsOf(tree);
    const [crossing] = handlesOf(tree).crossings;
    const down = rectsOf(grabLine(tree, crossing!.lines.column, stage)!.op(50)(tree).tree);
    close(down.a!, { ...was.a!, height: was.a!.height + 50 }, 'a');
    close(down.b!, { ...was.b!, height: was.b!.height + 50 }, 'b');
    const right = rectsOf(grabLine(tree, crossing!.lines.row, stage)!.op(50)(tree).tree);
    close(right.a!, { ...was.a!, width: was.a!.width + 50 }, 'a');
    close(right.c!, { ...was.c!, width: was.c!.width + 50 }, 'c');
  }
});

test('a width sticks to the separation of the other row, unless free', () => {
  const tree = rows(0.52);
  const handle = handlesOf(tree).handles.find((h) => h.boundary.before === 'c' && h.boundary.after === 'd')!;
  const line = grabBoundary(tree, handle.boundary, stage)!;
  const now = rectsOf(line.op(line.hold(-14, false))(tree).tree);
  assert.ok(Math.abs(now.c!.width - now.a!.width) < 1e-6);
  assert.ok(Math.abs(line.hold(-14, true) + 14) < 1e-6);
});

test('a grid that would nest too deep keeps its whole line', () => {
  const tree: IslandTree = { v: 1, focus: 'chat', root: split('root', 'row', [0.4, 0.6], [
    { id: 'chat', kind: 'leaf', active: 'chatt', tabs: [{ id: 'chatt', content: { type: 'host:route', params: {} } }] },
    split('col', 'column', [0.2, 0.4, 0.4], [
      leaf('top'),
      split('r1', 'row', [0.5, 0.5], [leaf('a'), leaf('b')]),
      split('r2', 'row', [0.5, 0.5], [leaf('c'), leaf('d')]),
    ]),
  ]) };
  assert.equal(splitDepth(tree.root), 3);
  const { handles, crossings } = handlesOf(tree);
  assert.equal(handles.filter((h) => h.dir === 'column').length, 2);
  assert.equal(crossings.length, 1, 'the crossing still moves the widths of both rows');
});

test('three columns: the mirror widens or narrows both sides, the middle absorbs', () => {
  const tree: IslandTree = { v: 1, focus: 'b', root: split('root', 'row', [0.25, 0.5, 0.25], [leaf('a'), leaf('b'), leaf('c')]) };
  const was = rectsOf(tree);
  const grab = (before: string, after: string) => grabBoundary(tree, { dir: 'row', before, after }, stage)!;
  for (const [line, px] of [[grab('a', 'b'), 60], [grab('b', 'c'), -60]] as const) {
    const now = rectsOf(line.mirror!.op(line.mirror!.hold(px, true))(tree).tree);
    close(now.a!, { ...was.a!, width: was.a!.width + 60 }, 'a');
    close(now.c!, { ...was.c!, x: was.c!.x - 60, width: was.c!.width + 60 }, 'c');
  }
  // Alone, the other side stays; the key let go on the way puts it back.
  const line = grab('a', 'b');
  const mirrored = line.mirror!.op(60)(tree).tree;
  for (const from of [tree, mirrored]) {
    const now = rectsOf(line.op(60)(from).tree);
    close(now.a!, { ...was.a!, width: was.a!.width + 60 }, 'a');
    close(now.c!, was.c!, 'c');
  }
  // The middle keeps its minimum, whatever is asked.
  const wide = rectsOf(line.mirror!.op(line.mirror!.hold(5000, true))(tree).tree);
  assert.ok(wide.b!.width >= 100 - 1e-6);
});

test('no mirror on a page of two or four columns, nor in a row that does not span the page', () => {
  assert.equal(grabBoundary(rows(), { dir: 'row', before: 'chat', after: 'a' }, stage)!.mirror, undefined);
  const four: IslandTree = { v: 1, focus: 'a', root: split('root', 'row', [0.25, 0.25, 0.25, 0.25], [leaf('a'), leaf('b'), leaf('c'), leaf('d')]) };
  assert.equal(grabBoundary(four, { dir: 'row', before: 'a', after: 'b' }, stage)!.mirror, undefined);
  const nested: IslandTree = { v: 1, focus: 'x', root: split('root', 'row', [0.5, 0.5], [leaf('x'), split('col', 'column', [0.5, 0.5], [
    leaf('y'), split('row', 'row', [0.3, 0.4, 0.3], [leaf('a'), leaf('b'), leaf('c')]),
  ])]) };
  assert.equal(grabBoundary(nested, { dir: 'row', before: 'a', after: 'b' }, stage)!.mirror, undefined);
});

test('three columns of two rows: the mirror of a portion moves its own row', () => {
  const tree: IslandTree = { v: 1, focus: 'a', root: split('root', 'row', [0.25, 0.5, 0.25], [
    split('c1', 'column', [0.5, 0.5], [leaf('a'), leaf('d')]),
    split('c2', 'column', [0.5, 0.5], [leaf('b'), leaf('e')]),
    split('c3', 'column', [0.5, 0.5], [leaf('c'), leaf('f')]),
  ]) };
  const was = rectsOf(tree);
  const line = grabBoundary(tree, { dir: 'row', before: 'a', after: 'b' }, stage)!;
  const now = rectsOf(line.mirror!.op(40)(tree).tree);
  close(now.a!, { ...was.a!, width: was.a!.width + 40 }, 'a');
  close(now.c!, { ...was.c!, x: was.c!.x - 40, width: was.c!.width + 40 }, 'c');
  for (const id of ['d', 'e', 'f']) close(now[id]!, was[id]!, id);
});
