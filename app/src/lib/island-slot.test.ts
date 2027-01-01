/**
 * The places of the tiles: two of them trade theirs, and the one that leaves keeps
 * its own empty until something is put in it or it is closed.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOST_ROUTE,
  PAGE_COLUMN_TYPE,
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
  TILE_EDGE_PX,
  TILE_SPAN_PX,
  MAX_SLOTS,
  tileDropOf,
  tileMoveTargetAt,
  tileBarTargetAt,
  tileTargetAt,
  closeBesidePage,
  closeInPlace,
  detachTab,
  dockInSlot,
  foldIsland,
  placeHeldFor,
  planTileDrop,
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
const drop = (tree: IslandTree, from: string, target: IslandDropTarget) => planTileDrop(tree, { kind: 'island', islandId: from }, target, resolve);
const stored = (tree: IslandTree) => readIslandTree(JSON.parse(JSON.stringify(tree)), { board: true });

test('a tile dropped on another trades places and sizes with it, and nothing else moves', () => {
  const before = board();
  assert.equal(tileDropOf(before, { kind: 'island', islandId: 'a' }, onto('c'), resolve), 'swap');
  const { tree, refused } = drop(before, 'a', onto('c'));
  assert.equal(refused, null);
  const [was, is] = [rects(before), rects(tree)];
  assert.deepEqual([is.a, is.c, is.b], [was.c, was.a, was.b]);
  assert.equal(tree.floats, undefined);
  assert.equal(slots(tree).length, 0);
  assert.deepEqual(rects(swapIslands(tree, 'a', 'c').tree), was, 'and back');
});

test('dropped as a popup, a tile leaves its place empty; dropped on itself, it stays', () => {
  const tree = board();
  const out = drop(tree, 'a', { kind: 'float', rect: POPUP }).tree;
  assert.deepEqual(floatOf(out, 'a')!.rect, POPUP);
  assert.deepEqual(rects(out)[placeHeldFor(out, 'a')!.id], rects(tree).a);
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
  assert.equal(tileDropOf(closed, { kind: 'island', islandId: 'a' }, onto(free!.id, 'left'), resolve), 'slot', 'taken whole from any side');

  const moved = drop(closed, 'a', onto(free!.id, 'left')).tree;
  assert.deepEqual(rects(moved).a, rects(board()).b);
  assert.equal(slots(moved).length, 1, 'the place it left is empty in turn');

  const added = planTileDrop(closed, { kind: 'content', content: card('new') }, onto(free!.id), resolve).tree;
  const [taken] = collectLeaves(added.root).filter((x) => x.tabs.some((tab) => tab.content.params.widget === 'new'));
  assert.equal(taken!.tabs.length, 1);
  assert.equal(slots(added).length, 0);
  assert.deepEqual(rects(added)[taken!.id], rects(board()).b);
});

test('a card already on the board, dragged in again, moves with the same rules', () => {
  const { tree } = planTileDrop(board(), { kind: 'content', content: card('a') }, onto('c'), resolve);
  assert.deepEqual(rects(tree).a, rects(board()).c);
});

test('a tab of a stack still joins the tile it is dropped on, and its stack stays', () => {
  const before = addTab(board(), 'a', card('extra')).tree;
  const extra = findLeaf(before, 'a')!.tabs[1]!;
  const { tree } = planTileDrop(before, { kind: 'tab', tabId: extra.id }, onto('c'), resolve);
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

  const taken = planTileDrop(folded, { kind: 'content', content: card('new') }, onto(slots(folded)[0]!.id), resolve).tree;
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

/** The page | `x`, on a view that has a page of its own. */
const beside = () => {
  const base = defaultIslandTree();
  const tree = insertAt(base, base.root.id, 'right', card('x')).tree;
  const [page, x] = collectLeaves(tree.root) as [IslandLeaf, IslandLeaf];
  return { tree, page: page.id, x: x.id, tab: x.tabs[0]!.id };
};
const pageTabs = (tree: IslandTree) => allLeaves(tree).flatMap((leaf) => leaf.tabs).filter((tab) => tab.content.type === HOST_ROUTE).length;

test('the tile of the page moves like any other: its place stays empty, and there is still one page', () => {
  const { tree, page, x } = beside();
  for (const target of [{ kind: 'root', edge: 'bottom' }, { kind: 'island', islandId: x, region: 'bottom' }, { ...onto(x), index: 0 }] as IslandDropTarget[]) {
    const { tree: next, refused } = drop(tree, page, target);
    assert.equal(refused, null);
    assert.equal(pageTabs(next), 1);
    assert.equal(slots(next).length, 1);
    assert.equal(next.pageless, undefined);
    assert.equal(next.floats, undefined);
    assert.deepEqual(rects(next)[slots(next)[0]!.id], target.kind === 'root' ? { ...rects(tree)[page]!, height: 396 } : rects(tree)[page]);
    assert.deepEqual(readIslandTree(JSON.parse(JSON.stringify(next))), next, 'stored and read back the same');
  }
  assert.deepEqual(rects(drop(tree, page, onto(x)).tree)[page], rects(tree)[x], 'and trades places');
  assert.equal(drop(tree, page, { kind: 'float', rect: POPUP }).refused, 'routeTab');
});

test('beside a page, a closed island gives its room back, and an empty place never outlives the last of them', () => {
  const { tree, x, tab } = beside();
  assert.equal(closeBesidePage(tree, tab).tree.root.kind, 'leaf');
  const moved = drop(tree, x, { kind: 'root', edge: 'bottom' }).tree;
  assert.equal(slots(moved).length, 1);
  assert.equal(closeBesidePage(moved, tab).tree.root.kind, 'leaf');
  // Two islands beside the page: the empty place is still wanted.
  const two = insertAt(moved, x, 'right', card('y')).tree;
  assert.equal(slots(closeBesidePage(two, tab).tree).length, 1);
  // A popup takes the place kept for it away with it.
  const popup = detachTab(two, tab, POPUP).tree;
  assert.equal(slots(popup).length, 2);
  assert.equal(slots(closeBesidePage(popup, tab).tree).length, 1);
});

const BARS = { headerOf: () => 32, tabIndexAt: () => 1 };

/** Where a point of `tree` lands, and the tile's rectangles to aim at. */
const zones = (tree: IslandTree) => {
  const layout = layoutRects(tree, BOX, 8);
  const at = (x: number, y: number) => tileTargetAt(layout, BOX, x, y, tree);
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
  assert.deepEqual(at(x, r.y + r.height - TILE_SPAN_PX - 4), side('c', 'bottom'), 'behind the border of the board');
  assert.deepEqual(at(r.x + r.width - TILE_SPAN_PX - 4, y), side('c', 'right'));
  assert.deepEqual(at(x, r.y + TILE_EDGE_PX + 1), onto('c'), 'no deeper than its band');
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
  assert.deepEqual(at(500, 800 - TILE_SPAN_PX - 1), side('c', 'bottom'), 'just behind it, the tile');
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

test('the middle of a tile stacks from its upper half and trades from its lower one', () => {
  const tree = board();
  const at = (on: IslandTree, x: number, y: number, bars = BARS) => tileMoveTargetAt(layoutRects(on, BOX, 8), BOX, x, y, on, new Set(), false, bars);
  const c = rects(tree).c!;
  const x = c.x + c.width / 2;
  const half = c.y + 32 + (c.height - 32) / 2;
  assert.deepEqual(at(tree, x, half - 2), { ...onto('c'), index: 1 });
  assert.deepEqual(at(tree, x, half + 2), onto('c'));
  assert.deepEqual(at(addTab(tree, 'c', card('extra')).tree, x, half - 2), { ...onto('c'), index: 2 }, 'after the tabs already there');
  assert.deepEqual(at(tree, x, half - 2, { ...BARS, headerOf: () => 0 }), onto('c'), 'no title bar, no tab');
  const closed = closeInPlace(tree, 'tabc').tree;
  assert.deepEqual(at(closed, x, half - 2), onto(slots(closed)[0]!.id), 'an empty place is taken whole');
});

test('a tile that leaves a stack goes back to it', () => {
  const stacked = addTab(board(), 'c', card('extra')).tree;
  const tab = findLeaf(stacked, 'c')!.tabs[1]!.id;
  const apart = planTileDrop(stacked, { kind: 'tab', tabId: tab }, side('a', 'bottom'), resolve).tree;
  const alone = collectLeaves(apart.root).find((leaf) => leaf.tabs[0]?.id === tab)!;
  assert.equal(findLeaf(apart, 'c')!.tabs.length, 1);
  const c = rects(apart).c!;
  const target = tileMoveTargetAt(layoutRects(apart, BOX, 8), BOX, c.x + c.width / 2, c.y + c.height * 0.35, apart, new Set(), false, BARS)!;
  const back = drop(apart, alone.id, target);
  assert.equal(back.refused, null);
  assert.equal(findLeaf(back.tree, 'c')!.tabs[1]!.id, tab);
});

test('the page and its columns keep their middle to trade places, and a popup stays one there', () => {
  const page: IslandLeaf = { id: 'page', kind: 'leaf', active: 'pt', tabs: [{ id: 'pt', content: { type: HOST_ROUTE, params: {} } }] };
  const column: IslandLeaf = { id: 'col', kind: 'leaf', active: 'ct', tabs: [{ id: 'ct', content: { type: PAGE_COLUMN_TYPE, params: { zone: 'chat.left.widget' } } }] };
  const tree: IslandTree = { v: 1, root: { id: 'r', kind: 'split', dir: 'row', ratios: [0.5, 0.5], children: [page, column] }, focus: 'page' };
  for (const id of ['page', 'col']) {
    const r = rects(tree)[id]!;
    const at = (popup: boolean) => tileMoveTargetAt(layoutRects(tree, BOX, 8), BOX, r.x + r.width / 2, r.y + r.height * 0.4, tree, new Set(), popup, BARS);
    assert.deepEqual(at(false), onto(id));
    assert.equal(at(true), null);
  }
});

test('a popup takes an edge, an empty place, or a tab in the whole middle of a tile', () => {
  const tree = board();
  const at = (on: IslandTree, x: number, y: number) => tileMoveTargetAt(layoutRects(on, BOX, 8), BOX, x, y, on, new Set(), true, BARS);
  const c = rects(tree).c!;
  const middle = [c.x + c.width / 2, c.y + c.height / 2] as const;
  assert.deepEqual(at(tree, ...middle), { ...onto('c'), index: 1 });
  assert.deepEqual(at(tree, middle[0], c.y + c.height * 0.7), { ...onto('c'), index: 1 }, 'it has no place to trade');
  assert.deepEqual(at(tree, c.x + 40, c.y + 16), { ...onto('c'), index: 1 }, 'its title stacks it');
  assert.deepEqual(at(tree, c.x + 20, middle[1]), side('c', 'left'));
  const closed = closeInPlace(tree, 'tabc').tree;
  assert.deepEqual(at(closed, ...middle), onto(slots(closed)[0]!.id));
});

test('the title bar of a tile stacks, alone in it or not; a tile without one, and an empty place, do not', () => {
  const tree = closeInPlace(addTab(board(), 'c', card('extra')).tree, 'tabb').tree;
  const { layout, tile } = zones(tree);
  const at = (id: string, down: number, headerOf = BARS.headerOf) => tileBarTargetAt(layout, BOX, tile(id).x + 40, tile(id).y + down, tree, { ...BARS, headerOf });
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
  const at = (down: number) => tileTargetAt(layout, BOX, c.x + c.width / 2, c.y + down, board(), new Set(), BARS.headerOf);
  assert.deepEqual(at(32 + TILE_EDGE_PX - 4), side('c', 'top'));
  assert.deepEqual(at(32 + TILE_EDGE_PX + 4), onto('c'));
});

test('a tile dropped on the bar of another becomes its tab, and its own place stays empty', () => {
  const before = addTab(board(), 'c', card('extra')).tree;
  const target: IslandDropTarget = { kind: 'island', islandId: 'c', region: 'center', index: 1 };
  assert.equal(tileDropOf(before, { kind: 'island', islandId: 'a' }, target, resolve), null, 'neither a swap nor a free place');
  const { tree, refused } = drop(before, 'a', target);
  assert.equal(refused, null);
  assert.deepEqual(findLeaf(tree, 'c')!.tabs.map((tab) => tab.content.params.widget), ['c', 'a', 'extra']);
  assert.equal(findLeaf(tree, 'c')!.active, 'taba');
  assert.deepEqual(rects(tree)[slots(tree)[0]!.id], rects(before).a);
  assert.equal(tree.floats, undefined);
  // The only tab of a tile is that tile: from the keyboard as from its title.
  assert.equal(tileDropOf(before, { kind: 'tab', tabId: 'taba' }, onto('b'), resolve), 'swap');
});

test('a slot leaf names no island unless it is held for one', () => {
  assert.equal(slotLeaf().heldFor, undefined);
  assert.deepEqual(slotLeaf({ island: 'b' }).heldFor, { island: 'b' });
});
