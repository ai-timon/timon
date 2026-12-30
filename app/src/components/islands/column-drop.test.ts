/** A tile of widgets over the cards of a side column: which card, and what it does there. */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { IslandDragSource, IslandDropTarget } from '@/lib/island-drop';
import { layoutRects, PAGE_COLUMN_TYPE, WIDGET_CARD_TYPE, type IslandContent, type IslandLeaf, type IslandTree, type Rect } from '@/lib/island-tree';
import type { PageColumns } from '@/lib/page-columns';
import { ADD_WIDGET_IDS } from '@/components/widget-host/add-widget';
import { COLUMN_WIDGET_IDS, columnZoneOf } from '@/components/widget-host/column-widget';
import { aimAtColumns, aimAtColumnWidget } from './column-drop';

const LEFT = 'chat.left.widget';
const BOX: Rect = { x: 0, y: 0, width: 1200, height: 800 };
/** Where the workspace starts on the screen. */
const ORIGIN = { left: 60, top: 50 };
const tile = (id: string, content: IslandContent): IslandLeaf => ({ id, kind: 'leaf', active: `${id}t`, tabs: [{ id: `${id}t`, content }] });
const TREE: IslandTree = {
  v: 1,
  focus: 'page',
  root: {
    id: 'r', kind: 'split', dir: 'row', ratios: [0.25, 0.5, 0.25],
    children: [
      { ...tile('col', { type: PAGE_COLUMN_TYPE, params: { zone: LEFT } }), home: true },
      tile('page', { type: 'host:route', params: {} }),
      tile('w', { type: WIDGET_CARD_TYPE, params: { widget: 'notes' } }),
    ],
  },
};
const PAGE: PageColumns = { tabId: null, homes: [], sides: { [LEFT]: 'left' } };
const TILES: IslandDropTarget = { kind: 'island', islandId: 'page', region: 'left' };
const CARDS: Record<string, [y: number, height: number]> = { one: [50, 300], [ADD_WIDGET_IDS[0]!]: [360, 200] };

async function column(t: TestContext) {
  const { JSDOM } = await import('jsdom');
  const { document } = new JSDOM('').window;
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: document, configurable: true });
  t.after(() => { if (had) Object.defineProperty(globalThis, 'document', had); else Reflect.deleteProperty(globalThis, 'document'); });
  const place = (el: HTMLElement, left: number, top: number, width: number, height: number) => {
    el.getBoundingClientRect = () => ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON() {} });
  };
  const zone = document.createElement('div');
  zone.dataset.widgetZone = `${LEFT}#2`;
  place(zone, 60, 50, 300, 800);
  for (const [id, [top, height]] of Object.entries(CARDS)) {
    const card = document.createElement('div');
    card.dataset.widgetId = id;
    place(card, 60, top, 300, height);
    zone.append(card);
  }
  document.body.append(zone);
  const stage = { tree: TREE, layout: layoutRects(TREE, BOX, 0), box: { ...BOX, gap: 0 }, origin: ORIGIN, alone: false };
  return (x: number, y: number, source: IslandDragSource = { kind: 'island', islandId: 'w' }, page: PageColumns | null = PAGE) => (
    aimAtColumns(source, stage, x, y, page, (id) => `Card ${id}`, () => TILES));
}

test('a tile of widgets goes back among the cards of a column', async (t) => {
  const at = await column(t);
  const stack = at(200, 180);
  assert.deepEqual(stack, {
    kind: 'column', zone: `${LEFT}#2`, side: 'left', place: 'stack', card: 'one', title: 'Card one',
    rect: { x: 0, y: 0, width: 300, height: 300 },
  }, 'in the coordinates of the workspace');
  const place = (x: number, y: number, source?: IslandDragSource) => {
    const spot = at(x, y, source);
    return spot?.kind === 'column' ? spot.place : spot;
  };
  assert.equal(place(200, 60), 'before');
  assert.equal(place(200, 345), 'after');
  assert.deepEqual(place(200, 250), { kind: 'island', islandId: 'col', region: 'center' }, 'the lower half trades with the column');
  assert.equal(place(200, 250, { kind: 'tab', tabId: 'wt' }), 'stack', 'a tab has no place to trade');
  assert.equal(place(200, 460), 'replace', 'the free place is taken');
  assert.equal(place(200, 700), 'end');
  assert.equal(place(62, 180), TILES, 'on its side, it stands beside the column');

  const dash = document.createElement('button');
  dash.dataset.columnDash = `${LEFT}#3`;
  dash.getBoundingClientRect = () => ({ left: 80, top: 50, width: 24, height: 24, x: 80, y: 50, right: 104, bottom: 74, toJSON() {} });
  document.body.prepend(dash);
  const spot = at(90, 60);
  assert.deepEqual(spot?.kind === 'column' && [spot.zone, spot.place, spot.card], [`${LEFT}#3`, 'end', null], 'on the dash of another column, it goes to that one');
});

test('a column folded past the edge of its page is not found under the tile next to it', async (t) => {
  const at = await column(t);
  const zone = document.querySelector<HTMLElement>('[data-widget-zone]')!;
  for (const el of [zone, ...Array.from(zone.children)] as HTMLElement[]) {
    const { top, width, height } = el.getBoundingClientRect();
    el.getBoundingClientRect = () => ({ left: 960, top, width, height, x: 960, y: top, right: 960 + width, bottom: top + height, toJSON() {} });
  }
  assert.equal(at(1100, 180, { kind: 'content', content: { type: WIDGET_CARD_TYPE, params: { widget: 'other' } } }), TILES);
});

test('a "Column" tile takes a tile of widgets among its cards, or on the dash of another of its columns', async (t) => {
  await column(t);
  const [COLUMN] = COLUMN_WIDGET_IDS as [string];
  const [FIRST, OTHER] = [columnZoneOf(COLUMN, '1'), columnZoneOf(COLUMN, '2')];
  const tree: IslandTree = {
    v: 1, focus: 'box',
    root: { id: 'r', kind: 'split', dir: 'row', ratios: [0.5, 0.5], children: [
      tile('box', { type: WIDGET_CARD_TYPE, params: { widget: COLUMN } }), tile('w', { type: WIDGET_CARD_TYPE, params: { widget: 'notes' } }),
    ] },
    floats: [{ leaf: tile('pop', { type: WIDGET_CARD_TYPE, params: { widget: 'clock' } }), rect: { x: 0.1, y: 0.75, width: 0.2, height: 0.2 } }],
  };
  const el = (parent: Element, data: Record<string, string>, left: number, top: number, width: number, height: number) => {
    const node = document.createElement('div');
    Object.assign(node.dataset, data);
    node.getBoundingClientRect = () => ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON() {} });
    parent.append(node);
    return node;
  };
  const card = el(el(document.body, { islandTab: 'boxt' }, 60, 80, 600, 770), { widgetColumns: COLUMN }, 60, 80, 600, 770);
  // The dashes of a tile are above its frame, out of its body.
  el(el(el(document.body, { islandStrip: 'box' }, 60, 80, 600, 28), { widgetColumns: COLUMN }, 60, 80, 600, 28), { columnDash: OTHER }, 380, 82, 24, 24);
  el(el(card, { widgetZone: FIRST }, 60, 110, 600, 740), { widgetId: 'one' }, 60, 110, 600, 300);

  const layout = layoutRects(tree, BOX, 0);
  const stage = { tree, layout: { ...layout, islands: { ...layout.islands, pop: { x: 120, y: 600, width: 240, height: 160 } } }, box: { ...BOX, gap: 0 }, origin: ORIGIN, alone: false };
  const at = (x: number, y: number, source: IslandDragSource = { kind: 'island', islandId: 'w' }, takes = (_zone: string) => true) => {
    const spot = aimAtColumnWidget(source, stage, x, y, takes, (id) => id);
    return spot?.kind === 'column' ? [spot.zone, spot.place, spot.card] : spot;
  };
  assert.deepEqual(at(300, 250), [FIRST, 'stack', 'one']);
  assert.deepEqual(at(300, 115), [FIRST, 'before', 'one']);
  assert.deepEqual(at(300, 400), [FIRST, 'after', 'one']);
  assert.deepEqual(at(300, 500), [FIRST, 'end', null]);
  assert.deepEqual(at(390, 95), [OTHER, 'end', null]);
  assert.equal(at(65, 250), null, 'on its side, a tile stands beside it');
  assert.equal(at(300, 845), null, 'at its foot, under it');
  assert.equal(at(300, 700), null, 'a popup covers what is under it');
  assert.equal(at(900, 250), null, 'another tile');
  assert.equal(at(300, 250, { kind: 'island', islandId: 'box' }), null, 'never in itself');
  assert.equal(at(300, 250, undefined, () => false), null, 'nor what a column does not take');
});

test('what is not a widget, and a place outside the columns, are left to the tiles', async (t) => {
  const at = await column(t);
  assert.equal(at(200, 180, { kind: 'island', islandId: 'page' }), TILES);
  assert.equal(at(700, 180), TILES);
  assert.equal(at(200, 180, undefined, null), TILES);
  assert.equal(at(200, 180, undefined, { ...PAGE, sides: {} }), TILES, 'a column that does not take them');
});
