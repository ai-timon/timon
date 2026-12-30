/**
 * The cockpit's cards as islands: what was saved as columns becomes a grid
 * without losing a card, a width or a height, and the two stored rows (which
 * cards, where) stay in agreement afterwards.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { WidgetLayout, ZoneId } from '../widget-host/widget-layout';
import {
  HOST_ROUTE, allLeaves, collectLeaves, defaultIslandTree, insertAt, isSlotLeaf, layoutRects, readIslandTree,
  type IslandSplit, type IslandTree,
} from '../../lib/island-tree';
import { shortenIsland } from '../../lib/island-slot';
import { RIGHT_SIDEBAR, WIDGET_CARD_TYPE, boardTree, boardWidgets, cardTabId, type BoardCards } from './cockpit-bento';
import { COCKPIT_CENTER, COCKPIT_LEFT_RAIL, COCKPIT_RIGHT_RAIL } from './cockpit-zones';

const card = (id: string, rail: ZoneId, more: Partial<WidgetLayout> = {}): WidgetLayout =>
  ({ id, rail, rang: 0, hauteur: 450, ...more });

const cards = (stacks: [ZoneId, WidgetLayout[][]][], more: Partial<BoardCards> = {}): BoardCards =>
  ({ stacks: new Map(stacks), shares: {}, known: () => true, current: (id) => id, ...more });

const four = (): [ZoneId, WidgetLayout[][]][] => [
  [COCKPIT_LEFT_RAIL, [[card('chat', COCKPIT_LEFT_RAIL)]]],
  [COCKPIT_CENTER, [[card('jobs', COCKPIT_CENTER)]]],
  [COCKPIT_RIGHT_RAIL, [[card('tasks', COCKPIT_RIGHT_RAIL)], [card('todo', COCKPIT_RIGHT_RAIL)]]],
  [RIGHT_SIDEBAR, [[card('bell', RIGHT_SIDEBAR)]]],
];

const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} is not ${b}`);
const stored = (tree: IslandTree) => readIslandTree(JSON.parse(JSON.stringify(tree)), { board: true });

test('the columns, right sidebar included, become one grid at the widths and heights they had', () => {
  const given = cards(four(), { shares: { left: 40, right: 25 } });
  const tree = boardTree(defaultIslandTree(), given);
  assert.deepEqual([...boardWidgets(tree)], ['chat', 'jobs', 'tasks', 'todo', 'bell']);
  assert.ok(!allLeaves(tree).some((leaf) => leaf.tabs.some((tab) => tab.content.type === HOST_ROUTE)), 'no empty page island');
  const { islands } = layoutRects(tree, { x: 0, y: 0, width: 1, height: 1 }, 0);
  const of = (widget: string) => islands[collectLeaves(tree.root).find((leaf) => leaf.tabs[0]!.id === cardTabId(widget))!.id]!;
  near(of('bell').width, 0.18, 'the sidebar');
  near(of('chat').width, 0.4 * 0.82, 'the left column');
  near(of('tasks').width, 0.25 * 0.82, 'the right column');
  near(of('tasks').height, 0.5, 'two cards of the same height share their column');
  assert.deepEqual(boardTree(defaultIslandTree(), given).root, tree.root, 'the same rows give the same grid');
});

test('a resized grid is read back as it was left', () => {
  const given = cards(four());
  const tree = boardTree(defaultIslandTree(), given);
  const root = tree.root as IslandSplit;
  const resized: IslandTree = { ...tree, root: { ...root, ratios: [0.4, 0.3, 0.2, 0.1] } };
  const again = boardTree(stored(resized), given).root as IslandSplit;
  again.ratios.forEach((ratio, i) => near(ratio, [0.4, 0.3, 0.2, 0.1][i]!, `column ${i}`));
});

test('a card placed since joins the grid, one taken out leaves it, one whose plugin is off keeps its place', () => {
  const tree = boardTree(defaultIslandTree(), cards(four()));
  const without = four().filter(([zone]) => zone !== RIGHT_SIDEBAR);
  assert.ok(!boardWidgets(boardTree(stored(tree), cards(without))).has('bell'));
  assert.ok(boardWidgets(boardTree(stored(tree), cards(without, { known: (id) => id !== 'bell' }))).has('bell'));
  const added = four();
  added[0]![1].push([card('graph', COCKPIT_LEFT_RAIL)]);
  assert.ok(boardWidgets(boardTree(stored(tree), cards(added))).has('graph'));
});

test('what was opened beside the page of columns stays beside the grid', () => {
  const page = defaultIslandTree();
  const opened = insertAt(page, page.root.id, 'right', { type: '@timon/term:shell', params: {} }).tree;
  const tree = boardTree(opened, cards(four()));
  assert.ok(allLeaves(tree).some((leaf) => leaf.tabs.some((tab) => tab.content.type === '@timon/term:shell')));
  assert.equal(boardWidgets(tree).size, 5);
});

test('a stack of tabs is one island, its front tab in front', () => {
  const tree = boardTree(defaultIslandTree(), cards([
    [COCKPIT_CENTER, [[card('a', COCKPIT_CENTER, { group: 'g' }), card('b', COCKPIT_CENTER, { group: 'g', activeTab: true })]]],
  ]));
  const [leaf, ...others] = collectLeaves(tree.root);
  assert.equal(others.length, 0);
  assert.equal(leaf!.tabs.length, 2);
  assert.equal(leaf!.active, cardTabId('b'));
});

test('a widget that changed id is the same card, not a second one', () => {
  const tree = boardTree(defaultIslandTree(), cards([[COCKPIT_CENTER, [[card('old', COCKPIT_CENTER)]]]]));
  const next = boardTree(stored(tree), cards([[COCKPIT_CENTER, [[card('new', COCKPIT_CENTER)]]]], {
    known: (id) => id === 'new', current: (id) => (id === 'old' ? 'new' : id),
  }));
  assert.deepEqual([...boardWidgets(next)], ['new']);
  assert.equal(collectLeaves(next.root).length, 1);
});

test('a popup kept everywhere is the account\'s: the board neither drops nor places it', () => {
  const tree = boardTree(defaultIslandTree(), cards(four()));
  const leaf = { id: 'pin', kind: 'leaf' as const, active: 'pintab', tabs: [{ id: 'pintab', content: { type: WIDGET_CARD_TYPE, params: { widget: 'other' } } }] };
  const pinned: IslandTree = { ...tree, floats: [{ leaf, rect: { x: 0.5, y: 0.5, width: 0.3, height: 0.3 }, pinned: true }] };
  assert.equal(boardTree(pinned, cards(four())).floats?.length, 1);
});

test('a card alone in its column can be shortened: an empty place takes the rest, and no card is placed for it', () => {
  const tree = boardTree(defaultIslandTree(), cards(four()));
  const chat = collectLeaves(tree.root)[0]!.id;
  const { tree: next, refused } = shortenIsland(tree, chat, 0.6);
  assert.equal(refused, null);
  assert.equal(collectLeaves(next.root).filter(isSlotLeaf).length, 1);
  assert.deepEqual(boardWidgets(next), boardWidgets(tree));
  near(layoutRects(next, { x: 0, y: 0, width: 1, height: 1 }, 0).islands[chat]!.height, 0.6, 'the card');
});

test('a card taken out by other means leaves its place empty, the same at every read; a card placed since does not fill it', () => {
  const tree = boardTree(defaultIslandTree(), cards(four()));
  const rects = (of: IslandTree) => layoutRects(of, { x: 0, y: 0, width: 1, height: 1 }, 0).islands;
  const home = collectLeaves(tree.root).find((leaf) => leaf.tabs[0]!.id === cardTabId('jobs'))!.id;
  const without = four().filter(([zone]) => zone !== COCKPIT_CENTER);
  const read = () => boardTree(stored(tree), cards(without));
  assert.deepEqual(read(), read());
  assert.ok(isSlotLeaf(collectLeaves(read().root).find((leaf) => leaf.id === home)!));
  assert.deepEqual(rects(read()), rects(tree));

  without.push([COCKPIT_CENTER, [[card('graph', COCKPIT_CENTER)]]]);
  const added = boardTree(stored(tree), cards(without));
  assert.ok(boardWidgets(added).has('graph'));
  assert.ok(collectLeaves(added.root).some(isSlotLeaf), 'never filled on its own');
});

test('a tile moved into a "Column" leaves the grid; a popup taken out of one stays for as long as it is open', () => {
  const tree = boardTree(defaultIslandTree(), cards(four()));
  const lent = (id: string) => id === 'jobs';
  const without = four().filter(([zone]) => zone !== COCKPIT_CENTER);
  assert.ok(!boardWidgets(boardTree(stored(tree), cards(without, { lent }))).has('jobs'), 'the column shows it now');

  const leaf = { id: 'pop', kind: 'leaf' as const, active: 'poptab', tabs: [{ id: 'poptab', content: { type: WIDGET_CARD_TYPE, params: { widget: 'jobs', lent: true } } }] };
  const popped: IslandTree = { ...boardTree(stored(tree), cards(without)), floats: [{ leaf, rect: { x: 0.5, y: 0.5, width: 0.3, height: 0.3 } }] };
  assert.equal(boardTree(stored(popped), cards(without, { lent })).floats?.length, 1);
  assert.equal(boardTree(stored(popped), cards(without)).floats?.length ?? 0, 0, 'taken out of the column meanwhile, it goes');
});

test('an empty board shows its page again', () => {
  const tree = boardTree(stored(boardTree(defaultIslandTree(), cards(four()))), cards([]));
  assert.deepEqual(collectLeaves(tree.root).flatMap((leaf) => leaf.tabs.map((tab) => tab.content.type)), [HOST_ROUTE]);
});

test('read by another view, a board\'s row gets that view\'s page', () => {
  const tree = readIslandTree(JSON.parse(JSON.stringify(boardTree(defaultIslandTree(), cards(four())))));
  assert.equal(allLeaves(tree).flatMap((leaf) => leaf.tabs).filter((tab) => tab.content.type === HOST_ROUTE).length, 1);
  assert.equal(tree.pageless, undefined);
});
