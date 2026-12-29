/**
 * The places of a board: two tiles trade theirs, and the one that leaves keeps
 * its own empty until something is put in it or it is closed.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOST_ROUTE,
  WIDGET_CARD_TYPE,
  addTab,
  allLeaves,
  collectLeaves,
  defaultIslandTree,
  findLeaf,
  floatOf,
  insertAt,
  isSlotLeaf,
  layoutRects,
  normalizeIslandTree,
  readIslandTree,
  removeLeaf,
  type IslandContent,
  type IslandLeaf,
  type IslandTree,
} from './island-tree';
import { cycleIsland } from './island-keyboard';
import type { IslandDropTarget, ResolvedContent } from './island-drop';
import {
  BOARD_EDGE_PX,
  BOARD_SPAN_PX,
  MAX_SLOTS,
  boardDropOf,
  boardMoveTargetAt,
  boardTabTargetAt,
  boardTargetAt,
  closeInPlace,
  detachTab,
  dockInSlot,
  foldIsland,
  placeHeldFor,
  planBoardDrop,
  shortenIsland,
  slotLeaf,
  slotsLeft,
  swapIslands,
  unfoldIsland,
} from './island-slot';

const BOX = { x: 0, y: 0, width: 1000, height: 800 };
const POPUP = { x: 0.2, y: 0.2, width: 0.4, height: 0.4 };
const card = (widget: string): IslandContent => ({ type: WIDGET_CARD_TYPE, params: { widget } });
const leaf = (id: string, ...widgets: string[]): IslandLeaf => {
  const tabs = (widgets.length > 0 ? widgets : [id]).map((widget) => ({ id: `tab${widget}`, content: card(widget) }));
  return { id, kind: 'leaf', tabs, active: tabs[0]!.id };
};

/** `a` | `b` over `c`. */
const board = (): IslandTree => normalizeIslandTree({
  v: 1,
  pageless: true,
  focus: 'a',
  root: {
    id: 'row', kind: 'split', dir: 'row', ratios: [0.3, 0.7],
    children: [leaf('a'), { id: 'col', kind: 'split', dir: 'column', ratios: [0.4, 0.6], children: [leaf('b'), leaf('c')] }],
  },
});

const resolve = (content: IslandContent): ResolvedContent | null => (content.type === WIDGET_CARD_TYPE
  ? { content, options: { existing: (other) => other.params.widget === content.params.widget } }
  : null);
const rects = (tree: IslandTree) => layoutRects(tree, BOX, 8).islands;
const slots = (tree: IslandTree) => collectLeaves(tree.root).filter(isSlotLeaf);
const onto = (islandId: string, region: 'center' | 'left' = 'center'): IslandDropTarget => ({ kind: 'island', islandId, region });
const drop = (tree: IslandTree, from: string, target: IslandDropTarget) => planBoardDrop(tree, { kind: 'island', islandId: from }, target, resolve);
const stored = (tree: IslandTree) => readIslandTree(JSON.parse(JSON.stringify(tree)), { board: true });

test('a tile dropped on another trades places and sizes with it, and nothing else moves', () => {
  const before = board();
  assert.equal(boardDropOf(before, { kind: 'island', islandId: 'a' }, onto('c'), resolve), 'swap');
  const { tree, refused } = drop(before, 'a', onto('c'));
  assert.equal(refused, null);
  const [was, is] = [rects(before), rects(tree)];
  assert.deepEqual([is.a, is.c, is.b], [was.c, was.a, was.b]);
  assert.equal(tree.floats, undefined);
  assert.equal(slots(tree).length, 0);
  assert.deepEqual(rects(swapIslands(tree, 'a', 'c').tree), was, 'and back');
});

test('no drop makes a popup, and a tile dropped on itself stays', () => {
  const tree = board();
  assert.equal(drop(tree, 'a', { kind: 'float', rect: POPUP }).refused, 'self');
  assert.equal(drop(tree, 'a', onto('a')).refused, 'self');
});

test('a tile inserted elsewhere leaves its place empty', () => {
  const before = board();
  const { tree, refused } = drop(before, 'a', { kind: 'root', edge: 'right' });
  assert.equal(refused, null);
  assert.equal(slots(tree).length, 1);
  assert.equal(collectLeaves(tree.root)[0]!.id, slots(tree)[0]!.id, 'where it was');
  assert.equal(collectLeaves(tree.root).at(-1)!.id, 'a');
  assert.equal(tree.floats, undefined, 'the popup it goes through never shows');
  assert.equal(tree.focus, 'a');
});

test('an empty place takes a tile, a card from outside, and is never a tab beside it', () => {
  const closed = closeInPlace(board(), 'tabb').tree;
  const [free] = slots(closed);
  assert.deepEqual(rects(closed)[free!.id], rects(board()).b, 'the neighbours did not grow');
  assert.equal(boardDropOf(closed, { kind: 'island', islandId: 'a' }, onto(free!.id, 'left'), resolve), 'slot', 'taken whole from any side');

  const moved = drop(closed, 'a', onto(free!.id, 'left')).tree;
  assert.deepEqual(rects(moved).a, rects(board()).b);
  assert.equal(slots(moved).length, 1, 'the place it left is empty in turn');

  const added = planBoardDrop(closed, { kind: 'content', content: card('new') }, onto(free!.id), resolve).tree;
  const [taken] = collectLeaves(added.root).filter((x) => x.tabs.some((tab) => tab.content.params.widget === 'new'));
  assert.equal(taken!.tabs.length, 1);
  assert.equal(slots(added).length, 0);
  assert.deepEqual(rects(added)[taken!.id], rects(board()).b);
});

test('a card already on the board, dragged in again, moves with the same rules', () => {
  const { tree } = planBoardDrop(board(), { kind: 'content', content: card('a') }, onto('c'), resolve);
  assert.deepEqual(rects(tree).a, rects(board()).c);
});

test('a tab of a stack still joins the tile it is dropped on, and its stack stays', () => {
  const before = addTab(board(), 'a', card('extra')).tree;
  const extra = findLeaf(before, 'a')!.tabs[1]!;
  const { tree } = planBoardDrop(before, { kind: 'tab', tabId: extra.id }, onto('c'), resolve);
  assert.equal(findLeaf(tree, 'c')!.tabs.length, 2);
  assert.equal(findLeaf(tree, 'a')!.tabs.length, 1);
  assert.equal(slots(tree).length, 0);
});

test('an empty place closed gives its room to the neighbours', () => {
  const closed = closeInPlace(board(), 'tabb').tree;
  const { tree, refused } = removeLeaf(closed, slots(closed)[0]!.id);
  assert.equal(refused, null);
  assert.equal(rects(tree).c!.height, BOX.height);
});

test('a tile opened as a popup finds its place again; closed as a popup, the place stays', () => {
  const out = detachTab(board(), 'tabb', POPUP).tree;
  assert.ok(floatOf(out, 'b'));
  const held = placeHeldFor(out, 'b')!;
  assert.deepEqual(rects(dockInSlot(out, 'b', held.id).tree).b, rects(board()).b);
  assert.equal(slots(closeInPlace(out, 'tabb').tree).length, 1);
});

test('a folded tile comes back to its place, to where it was as a popup once that place is taken', () => {
  const folded = stored(foldIsland(board(), 'b', POPUP).tree);
  assert.equal(floatOf(folded, 'b')!.minimized, true);
  assert.equal(slots(folded).length, 1);
  assert.deepEqual(rects(unfoldIsland(folded, 'b').tree), rects(board()));

  const taken = planBoardDrop(folded, { kind: 'content', content: card('new') }, onto(slots(folded)[0]!.id), resolve).tree;
  const shown = unfoldIsland(taken, 'b').tree;
  assert.ok(floatOf(shown, 'b') && !floatOf(shown, 'b')!.minimized);

  const popup = detachTab(board(), 'tabb', POPUP).tree;
  assert.ok(floatOf(unfoldIsland(foldIsland(popup, 'b', POPUP).tree, 'b').tree, 'b'), 'a popup folded is a popup shown');
});

test('a tile shortened from its foot leaves an empty place under it', () => {
  const { tree } = shortenIsland(board(), 'a', 0.6);
  assert.equal(slots(tree).length, 1);
  assert.ok(Math.abs(rects(tree).a!.height - BOX.height * 0.6) < 8);
});

test('past the most empty places, a tile that leaves gives its room back', () => {
  let tree = board();
  while (slotsLeft(tree) > 0) tree = shortenIsland(tree, 'a', 0.5).tree;
  assert.equal(slots(tree).length, MAX_SLOTS);
  assert.equal(slots(closeInPlace(tree, 'tabb').tree).length, MAX_SLOTS);
});

test('nothing left but empty places: the board is empty', () => {
  let tree = board();
  for (const id of ['taba', 'tabb', 'tabc']) tree = closeInPlace(tree, id).tree;
  assert.deepEqual(allLeaves(tree).flatMap((x) => x.tabs.map((tab) => tab.content.type)), [HOST_ROUTE]);
});

test('an empty place never has the focus, from a click or from the keys', () => {
  const closed = closeInPlace({ ...board(), focus: 'b' }, 'tabb').tree;
  assert.ok(!isSlotLeaf(findLeaf(closed, closed.focus!)!));
  assert.equal(cycleIsland(closed, 'a'), 'c');
  assert.equal(cycleIsland(closed, 'c'), 'a');
});

test('it is stored as a card a version that does not know it can show, and reads back the same', () => {
  const closed = closeInPlace(board(), 'tabb').tree;
  assert.deepEqual(stored(closed), closed);
  const [tab] = slots(closed)[0]!.tabs;
  assert.equal(tab!.content.type, WIDGET_CARD_TYPE);
  assert.match(String(tab!.content.params.widget), /add-widget/i, 'the "Your widget here" card');
});

test('a view that is not a board keeps closing up on what leaves', () => {
  const base = defaultIslandTree();
  const split = insertAt(base, base.root.id, 'right', card('x')).tree;
  const x = collectLeaves(split.root)[1]!;
  assert.equal(removeLeaf(split, x.id).tree.root.kind, 'leaf');
});

const BARS = { headerOf: () => 32, tabIndexAt: () => 1 };

/** Where a point of `tree` lands, and the tile's rectangles to aim at. */
const zones = (tree: IslandTree) => {
  const layout = layoutRects(tree, BOX, 8);
  const at = (x: number, y: number) => boardTargetAt(layout, BOX, x, y, tree);
  return { at, tile: (id: string) => layout.islands[id]!, layout };
};
const side = (islandId: string, region: 'left' | 'right' | 'top' | 'bottom'): IslandDropTarget => ({ kind: 'island', islandId, region });

test('zone 1: the middle of a tile is the tile itself', () => {
  const { at, tile } = zones(board());
  for (const id of ['a', 'b', 'c']) {
    const r = tile(id);
    assert.deepEqual(at(r.x + r.width / 2, r.y + r.height / 2), onto(id));
  }
});

test('zone 2: near an edge, a tile is split alone, even beside a neighbour', () => {
  const { at, tile } = zones(board());
  const r = tile('c');
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
  assert.deepEqual(at(x, r.y + 20), side('c', 'top'), 'towards b');
  assert.deepEqual(at(r.x + 20, y), side('c', 'left'), 'towards a');
  assert.deepEqual(at(x, r.y + r.height - BOARD_SPAN_PX - 4), side('c', 'bottom'), 'behind the border of the board');
  assert.deepEqual(at(r.x + r.width - BOARD_SPAN_PX - 4, y), side('c', 'right'));
  assert.deepEqual(at(x, r.y + BOARD_EDGE_PX + 1), onto('c'), 'no deeper than its band');
  assert.deepEqual(at(r.x + 12, r.y + 30), side('c', 'left'), 'the nearest edge in a corner');
});

test('zone 2: a small tile keeps a middle', () => {
  const tree = normalizeIslandTree({
    v: 1, pageless: true, focus: 'a',
    root: { id: 'col', kind: 'split', dir: 'column', ratios: [0.15, 0.85], children: [leaf('a'), leaf('b')] },
  });
  const { at, tile } = zones(tree);
  const r = tile('a');
  assert.deepEqual(at(500, r.y + r.height / 2), onto('a'));
  assert.deepEqual(at(500, r.y + r.height * 0.8), side('a', 'bottom'));
});

test('zone 3: the thin middle of each border spans the board, its ends are the tile\'s', () => {
  const { at } = zones(board());
  assert.deepEqual(at(2, 400), { kind: 'root', edge: 'left' });
  assert.deepEqual(at(998, 400), { kind: 'root', edge: 'right' });
  assert.deepEqual(at(500, 2), { kind: 'root', edge: 'top' });
  assert.deepEqual(at(500, 798), { kind: 'root', edge: 'bottom' });
  assert.deepEqual(at(500, 800 - BOARD_SPAN_PX - 1), side('c', 'bottom'), 'just behind it, the tile');
  assert.deepEqual(at(100, 798), side('a', 'bottom'), 'away from the middle, the tile');
  assert.deepEqual(at(998, 60), side('b', 'right'));
});

test('past the board, a point counts as on its border', () => {
  const { at } = zones(board());
  assert.deepEqual(at(500, -30), { kind: 'root', edge: 'top' });
  assert.deepEqual(at(-40, 400), { kind: 'root', edge: 'left' });
  assert.deepEqual(at(100, -30), side('a', 'top'));
});

test('the gap between two tiles still inserts between them, and an empty place has no edges', () => {
  const { at, tile } = zones(board());
  const c = tile('c');
  assert.equal(at(c.x + c.width / 2, c.y - 4)!.kind, 'between');
  const closed = closeInPlace(board(), 'tabc').tree;
  const free = slots(closed)[0]!.id;
  assert.deepEqual(zones(closed).at(c.x + 20, c.y + 200), onto(free));
});

test('each zone does what it says: the target halves, or the whole side is taken', () => {
  const before = board();
  const was = rects(before);
  const split = drop(before, 'a', side('c', 'bottom'));
  assert.equal(split.refused, null);
  const is = rects(split.tree);
  assert.deepEqual([is.a!.x, is.a!.width], [was.c!.x, was.c!.width]);
  assert.ok(is.a!.y > is.c!.y && Math.abs(is.a!.height - is.c!.height) < 1);
  assert.deepEqual(is.b, was.b, 'the other tile of the column does not move');
  assert.deepEqual(rects(split.tree)[slots(split.tree)[0]!.id], was.a, 'its place stays empty');

  const across = drop(before, 'b', side('c', 'left'));
  assert.ok(rects(across.tree).b!.x < rects(across.tree).c!.x && rects(across.tree).b!.y === rects(across.tree).c!.y);

  assert.equal(rects(drop(before, 'b', { kind: 'root', edge: 'bottom' }).tree).b!.width, BOX.width);
  assert.equal(rects(drop(before, 'b', { kind: 'root', edge: 'left' }).tree).b!.height, BOX.height);
});

test('a popup takes an edge or an empty place, and stays one over the middle of a tile', () => {
  const tree = board();
  const at = (on: IslandTree, x: number, y: number) => boardMoveTargetAt(layoutRects(on, BOX, 8), BOX, x, y, on, new Set(), true, BARS);
  const c = rects(tree).c!;
  const middle = [c.x + c.width / 2, c.y + c.height / 2] as const;
  assert.equal(at(tree, ...middle), null);
  assert.deepEqual(at(tree, c.x + 40, c.y + 16), { ...onto('c'), index: 1 }, 'its title stacks it');
  assert.deepEqual(at(tree, c.x + 20, middle[1]), side('c', 'left'));
  const closed = closeInPlace(tree, 'tabc').tree;
  assert.deepEqual(at(closed, ...middle), onto(slots(closed)[0]!.id));
});

test('the title bar of a tile stacks, alone in it or not; a tile without one, and an empty place, do not', () => {
  const tree = closeInPlace(addTab(board(), 'c', card('extra')).tree, 'tabb').tree;
  const { layout, tile } = zones(tree);
  const at = (id: string, down: number, headerOf = BARS.headerOf) => boardTabTargetAt(layout, BOX, tile(id).x + 40, tile(id).y + down, tree, { ...BARS, headerOf });
  assert.deepEqual(at('c', 16), { ...onto('c'), index: 1 });
  assert.deepEqual(at('a', 16), { ...onto('a'), index: 1 });
  assert.equal(at('a', 2), null, 'the border of the board, above the bar');
  assert.equal(at('c', 40), null);
  assert.equal(at('a', 16, () => 0), null);
  assert.equal(at(slots(tree)[0]!.id, 16), null);
});

test('the top edge of a tile starts under its bar', () => {
  const { layout, tile } = zones(board());
  const c = tile('c');
  const at = (down: number) => boardTargetAt(layout, BOX, c.x + c.width / 2, c.y + down, board(), new Set(), BARS.headerOf);
  assert.deepEqual(at(32 + BOARD_EDGE_PX - 4), side('c', 'top'));
  assert.deepEqual(at(32 + BOARD_EDGE_PX + 4), onto('c'));
});

test('a tile dropped on the bar of another becomes its tab, and its own place stays empty', () => {
  const before = addTab(board(), 'c', card('extra')).tree;
  const target: IslandDropTarget = { kind: 'island', islandId: 'c', region: 'center', index: 1 };
  assert.equal(boardDropOf(before, { kind: 'island', islandId: 'a' }, target, resolve), null, 'neither a swap nor a free place');
  const { tree, refused } = drop(before, 'a', target);
  assert.equal(refused, null);
  assert.deepEqual(findLeaf(tree, 'c')!.tabs.map((tab) => tab.content.params.widget), ['c', 'a', 'extra']);
  assert.equal(findLeaf(tree, 'c')!.active, 'taba');
  assert.deepEqual(rects(tree)[slots(tree)[0]!.id], rects(before).a);
  assert.equal(tree.floats, undefined);
  // The only tab of a tile is that tile: from the keyboard as from its title.
  assert.equal(boardDropOf(before, { kind: 'tab', tabId: 'taba' }, onto('b'), resolve), 'swap');
});

test('a slot leaf names no island unless it is held for one', () => {
  assert.equal(slotLeaf().heldFor, undefined);
  assert.deepEqual(slotLeaf({ island: 'b' }).heldFor, { island: 'b' });
});
