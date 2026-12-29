import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { IslandDropTarget } from './island-drop';
import { closeBesidePage } from './island-slot';
import {
  collectLeaves, columnOf, isSlotLeaf, readIslandTree, ISLAND_LIMITS, PAGE_COLUMN_TYPE,
  type IslandContent, type IslandLeaf, type IslandNode, type IslandTree,
} from './island-tree';
import { closeColumn, columnsAway, columnsBeside, gestureTree, lentCards, planDropWithColumns, withHomes, withoutColumns, type PageColumns } from './page-columns';

const LEFT = 'chat.left.widget';
const RIGHT = 'chat.right.widget';
const tabs = (id: string, content: IslandContent): IslandLeaf => ({ id, kind: 'leaf', active: `${id}t`, tabs: [{ id: `${id}t`, content }] });
const page = tabs('page', { type: 'host:route', params: {} });
const file = (id: string) => tabs(id, { type: 'x:file', params: { id } });
const row = (id: string, ratios: number[], children: IslandNode[]): IslandNode => ({ id, kind: 'split', dir: 'row', ratios, children });
const tree = (root: IslandNode): IslandTree => ({ v: 1, root, focus: 'page' });

const columns: PageColumns = {
  tabId: null,
  homes: [
    { zone: LEFT, side: 'left', share: 0.2, leafId: 'coll', tabId: 'collt' },
    { zone: RIGHT, side: 'right', share: 0.3, leafId: 'colr', tabId: 'colrt' },
  ],
  sides: { [LEFT]: 'left', [RIGHT]: 'right' },
};
const resolve = (content: IslandContent) => ({ content, options: {} });
const drop = (from: IslandTree, islandId: string, target: IslandDropTarget, on: PageColumns | null = columns) => {
  const done = planDropWithColumns(from, { kind: 'island', islandId }, target, on, resolve);
  assert.equal(done.refused, null);
  return done;
};
const on = (islandId: string, region: 'center' | 'left' | 'right' | 'top' | 'bottom', index?: number): IslandDropTarget => (
  { kind: 'island', islandId, region, ...(index === undefined ? {} : { index }) });
/** The tiles from left to right: a column by its zone, an empty place by a dot, the others by their id. */
const shape = (of: IslandTree): string[] => collectLeaves(of.root).map((leaf) => (
  isSlotLeaf(leaf) ? '.' : leaf.tabs.map((tab) => columnOf(tab)?.split('.')[1] ?? (tab.content.type === 'host:route' ? 'page' : leaf.id)).join('+')));

test('an arrangement stored before columns could move reads as it did', () => {
  const stored = tree(row('r', [0.6, 0.4], [page, file('a')]));
  const read = readIslandTree(JSON.parse(JSON.stringify(stored)));
  assert.deepEqual(read, stored);
  assert.equal(columnsAway(read).size, 0);
  assert.equal(withoutColumns(read), read);
});

test('the columns are lent to the gesture beside their page, and the page keeps its room', () => {
  const seen = withHomes(tree(page), columns);
  assert.deepEqual(shape(seen), ['left', 'page', 'right']);
  assert.deepEqual((seen.root as { ratios: number[] }).ratios, [0.2, 0.5, 0.3]);
  // In a row already: siblings, in the page's own share.
  const beside = withHomes(tree(row('r', [0.5, 0.5], [page, file('a')])), columns);
  assert.deepEqual(shape(beside), ['left', 'page', 'right', 'a']);
  assert.deepEqual((beside.root as { ratios: number[] }).ratios.map((r) => Math.round(r * 100)), [10, 25, 15, 50]);
});

test('a gesture on other tiles leaves the columns in their page', () => {
  const from = tree(row('r', [0.4, 0.3, 0.3], [page, file('a'), file('b')]));
  const { tree: next } = drop(from, 'a', on('b', 'center'));
  assert.deepEqual(shape(next), ['page', 'b', 'a']);
  assert.ok(Math.abs((next.root as { ratios: number[] }).ratios[0]! - 0.4) < 1e-9);
  assert.equal(JSON.stringify(next).includes('"home"'), false, 'nothing lent is stored');
});

test('a tile that trades places with the page trades with its columns too', () => {
  const from = tree(row('r', [0.6, 0.4], [page, file('a')]));
  assert.deepEqual(shape(drop(from, 'a', on('page', 'center')).tree), ['a', 'page']);
  // The page's own tile carries them along.
  assert.deepEqual(shape(drop(from, 'page', on('a', 'center')).tree), ['a', 'page']);
  assert.equal(gestureTree(from, { kind: 'island', islandId: 'page' }, columns), from);
});

test('a column dropped at the other border leaves its place empty, closed it comes home with it', () => {
  const { tree: next, moves } = drop(tree(page), 'coll', { kind: 'root', edge: 'right' });
  assert.deepEqual(shape(next), ['.', 'page', 'left']);
  assert.deepEqual(moves!.back, []);
  assert.deepEqual([...columnsAway(next).keys()], [LEFT]);
  const slot = collectLeaves(next.root)[0]!;
  assert.deepEqual(slot.heldFor, { island: 'coll' });
  assert.deepEqual(readIslandTree(JSON.parse(JSON.stringify(next))), next, 'stored and read back the same');
  assert.deepEqual(shape(closeBesidePage(next, 'collt').tree), ['page']);
});

test('the two columns trade their sides: the page only swaps them', () => {
  const from = tree(page);
  const { tree: next, moves } = drop(from, 'coll', on('colr', 'center'));
  assert.equal(next, from);
  assert.equal(moves!.swapped, true);
});

test('on a page whose columns have a side each for good, traded they are two tiles', () => {
  const { tree: next, moves } = drop(tree(page), 'coll', on('colr', 'center'), { ...columns, fixed: true });
  assert.deepEqual(shape(next), ['right', 'page', 'left']);
  assert.equal(moves!.swapped, false);
  assert.equal(columnsAway(next).size, 2);
});

test('a column trades places with the conversation, each at its own width', () => {
  const { tree: next } = drop(tree(page), 'coll', on('page', 'center'));
  assert.deepEqual(shape(next), ['page', 'left', 'right']);
  assert.deepEqual((next.root as { ratios: number[] }).ratios.map((r) => Math.round(r * 100)), [50, 20, 30]);
});

test('a column on the title bar of the other: one island, two tabs', () => {
  const { tree: next } = drop(tree(page), 'coll', on('colr', 'center', 1));
  assert.deepEqual(shape(next), ['.', 'page', 'right+left']);
  assert.equal(columnsAway(next).size, 2);
  assert.deepEqual(shape(closeColumn(next, 'collt', { ...columns, homes: [] }).tree), ['page', 'right'], 'closed, the empty place goes with it');
  // Out of the stack again, onto the place it left.
  const slot = collectLeaves(next.root)[0]!.id;
  const back = planDropWithColumns(next, { kind: 'tab', tabId: 'collt' }, on(slot, 'center'), { ...columns, homes: [] }, resolve);
  assert.deepEqual(shape(back.tree), ['page', 'right']);
  assert.deepEqual(back.moves!.back.map((b) => b.zone), [LEFT]);
});

test('a column brought back beside its page is the page\'s again', () => {
  const out = drop(tree(page), 'coll', { kind: 'root', edge: 'right' }).tree;
  const slot = collectLeaves(out.root)[0]!.id;
  const { tree: next, moves } = drop(out, 'coll', on(slot, 'center'), { ...columns, homes: [columns.homes[1]!] });
  assert.equal(columnsAway(next).size, 0);
  assert.deepEqual(moves!.back, [{ zone: LEFT, islandId: 'coll' }]);
});

test('a screen without room shows the page whole, the arrangement untouched', () => {
  const away = tree(row('r', [0.2, 0.3, 0.2, 0.3], [
    { ...tabs('slot', { type: '@timon/ui-layout:widget-card', params: { widget: 'plugin:x:y', empty: true } }), heldFor: { island: 'coll' } },
    page,
    { id: 'coll', kind: 'leaf', active: 'collt', tabs: [{ id: 'collt', content: { type: PAGE_COLUMN_TYPE, params: { zone: LEFT } } }] },
    { ...file('a'), tabs: [...file('a').tabs, { id: 'colrt', content: { type: PAGE_COLUMN_TYPE, params: { zone: RIGHT } } }], active: 'colrt' },
  ]));
  const shown = withoutColumns(away);
  assert.deepEqual(shape(shown), ['page', 'a']);
  assert.equal(collectLeaves(shown.root)[1]!.active, 'at', 'the other tab of the stack takes over');
  assert.equal(columnsAway(away).size, 2);
});

test('a widget taken out of a column is a tile, and the column has it back where there is no room', () => {
  const card: IslandContent = { type: '@timon/ui-layout:widget-card', params: { widget: 'plugin:x:notes', lent: true } };
  const { tree: next, refused } = planDropWithColumns(tree(page), { kind: 'content', content: card }, on('page', 'bottom'), columns, resolve);
  assert.equal(refused, null);
  assert.equal(columnsAway(next).size, 0, 'the columns stay in their page');
  assert.equal(collectLeaves(next.root).length, 2);
  assert.deepEqual(lentCards(next), ['plugin:x:notes']);
  assert.equal(next.root.kind === 'split' && next.root.dir, 'column', 'under the page');
  assert.deepEqual(shape(withoutColumns(next)), ['page']);
  // One placed by hand or by an agent is nobody's: it stays.
  const own = planDropWithColumns(tree(page), { kind: 'content', content: { ...card, params: { widget: 'plugin:x:notes' } } }, on('page', 'right'), columns, resolve).tree;
  assert.deepEqual(lentCards(own), []);
  assert.equal(withoutColumns(own), own);
});

test('columns at home count in no limit; one that leaves does', () => {
  const others = Array.from({ length: ISLAND_LIMITS.islands - 1 }, (_, i) => file(`f${i}`));
  const full = tree(row('r', [1, ...others.map(() => 1)], [page, ...others]));
  assert.deepEqual(drop(full, 'f0', on('f1', 'center')).refused, null);
  const out = planDropWithColumns(full, { kind: 'island', islandId: 'coll' }, { kind: 'root', edge: 'right' }, columns, resolve);
  assert.equal(out.refused, 'maxIslands');
  assert.equal(out.tree, full);
});

test('a phone keeps the side a column was moved to, from left to right', () => {
  const column = (id: string, zone: string) => tabs(id, { type: PAGE_COLUMN_TYPE, params: { zone } });
  assert.deepEqual(columnsBeside(tree(row('s', [0.2, 0.2, 0.6], [column('r', RIGHT), column('l', LEFT), page]))), [
    { zone: RIGHT, side: 'left' },
    { zone: LEFT, side: 'left' },
  ]);
  assert.deepEqual(columnsBeside(tree(row('s', [0.6, 0.2, 0.2], [page, file('f'), column('l', LEFT)]))), [{ zone: LEFT, side: 'right' }]);
  const above: IslandNode = { id: 'v', kind: 'split', dir: 'column', ratios: [0.3, 0.7], children: [column('l', LEFT), page] };
  assert.deepEqual(columnsBeside(tree(above)), [], 'above the page, it has no side of its own');
});
