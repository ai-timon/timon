/**
 * Where a tile made of widgets goes in the side columns of its page. A column
 * paints cards, not tiles: the workspace knows where the column is, only the
 * screen knows where its cards are.
 */

import { isAddWidgetPlaceholder } from '@/components/widget-host/add-widget';
import type { ColumnSpot, IslandDragSource, IslandDropTarget } from '@/lib/island-drop';
import { cardPlaceAt, pageLeaf, vacantColumnAt, widgetsCarried, type PageColumns, type PageSide } from '@/lib/page-columns';
import { collectLeaves, columnOf, floatOf, HOST_ROUTE, type Rect } from '@/lib/island-tree';
import type { IslandStage } from './use-island-window-move';

/** How far past a card its place still answers: half the gap between two. */
const CARD_REACH = 6;
/** The sides of a column belong to the tile it is: something dropped there stands beside it. */
const COLUMN_SIDE_PX = 24;

const holds = (r: Rect, x: number, y: number, reach = 0) => x >= r.x && x <= r.x + r.width && y >= r.y - reach && y <= r.y + r.height + reach;

/** The foot of a "Column" tile stays that of a tile: what is dropped there stands under it. */
const COLUMN_FOOT_PX = 16;

const stageRect = (el: Element, { origin }: IslandStage): Rect => {
  const r = el.getBoundingClientRect();
  return { x: r.left - origin.left, y: r.top - origin.top, width: r.width, height: r.height };
};

const cardUnder = (zone: Element, stage: IslandStage, x: number, y: number): HTMLElement | undefined =>
  Array.from(zone.querySelectorAll<HTMLElement>(':scope > [data-widget-id]')).find((card) => holds(stageRect(card, stage), x, y, CARD_REACH));

/**
 * What the same gesture does over a "Column" widget, a tile, a popup or a card
 * of a side column alike: among the cards it shows, or on the dash of another
 * of its columns. `null` when there is none under the pointer, or none that
 * takes what is carried.
 */
export function aimAtColumnWidget(
  source: IslandDragSource,
  stage: IslandStage,
  clientX: number,
  clientY: number,
  takes: (zone: string) => boolean,
  titleOf: (widget: string) => string,
): IslandDropTarget | null {
  const { tree, layout, origin } = stage;
  const x = clientX - origin.left;
  const y = clientY - origin.top;
  const own = source.kind === 'island' ? source.islandId : null;
  const at = (id: string) => id !== own && layout.islands[id] !== undefined && holds(layout.islands[id]!, x, y);
  // The last opened first, as it is painted. What it covers is out of reach.
  const under = Object.keys(layout.islands).reverse().map((id) => floatOf(tree, id)?.leaf).find((leaf) => leaf && at(leaf.id))
    ?? collectLeaves(tree.root).find((leaf) => at(leaf.id));
  const tab = under?.tabs.find((candidate) => candidate.id === under.active);
  if (!under || !tab) return null;
  // The columns at home are painted by their page, which has no frame of its own while it is alone.
  const ofPage = under.home || tab.content.type === HOST_ROUTE;
  const body = document.querySelector(`[data-island-tab="${ofPage ? HOST_ROUTE : tab.id}"]`) ?? (ofPage ? document : null);
  const spot = (zone: string, place: ColumnSpot['place'], card: string | null, rect: Rect): IslandDropTarget => (
    { kind: 'column', zone, place, card, title: card ? titleOf(card) : '', rect });
  // The dashes of a tile are above its frame, out of its body.
  const strip = document.querySelector(`[data-island-strip="${under.id}"]`);
  const places = [strip, body].flatMap((el) => Array.from(el?.querySelectorAll<HTMLElement>('[data-widget-columns] :is([data-column-dash], [data-widget-zone])') ?? []));
  for (const el of places) {
    const rect = stageRect(el, stage);
    if (rect.width <= 0 || rect.height <= 0 || !holds(rect, x, y)) continue;
    const zone = el.dataset.columnDash ?? el.dataset.widgetZone!;
    if (!takes(zone)) return null;
    if (el.dataset.columnDash) return spot(zone, 'end', null, rect);
    if (x < rect.x + COLUMN_SIDE_PX || x > rect.x + rect.width - COLUMN_SIDE_PX || y > rect.y + rect.height - COLUMN_FOOT_PX) return null;
    const card = cardUnder(el, stage, x, y);
    if (!card) return spot(zone, 'end', null, rect);
    const id = card.dataset.widgetId!;
    const box = stageRect(card, stage);
    return spot(zone, isAddWidgetPlaceholder(id) ? 'replace' : cardPlaceAt(box, y, false)!, id, box);
  }
  return null;
}

/**
 * What a gesture that carries widgets does at a point of the page's columns:
 * a place in a column, or `otherwise`, what the tiles alone answer.
 */
export function aimAtColumns(
  source: IslandDragSource,
  stage: IslandStage,
  clientX: number,
  clientY: number,
  page: PageColumns | null,
  titleOf: (widget: string) => string,
  otherwise: () => IslandDropTarget | null,
): IslandDropTarget | null {
  const { tree, layout, origin } = stage;
  const carried = page && widgetsCarried(tree, source);
  if (!page || !carried) return otherwise();
  const x = clientX - origin.left;
  const y = clientY - origin.top;
  const own = source.kind === 'island' ? source.islandId : null;
  const popups = (tree.floats ?? []).map((f) => f.leaf.id).filter((id) => id !== own);
  if (popups.some((id) => layout.islands[id] && holds(layout.islands[id]!, x, y))) return otherwise();

  // A column folded away waits past the edge of its page, under the tile next to it: only what its own tile shows counts.
  const under = collectLeaves(tree.root).find((leaf) => layout.islands[leaf.id] && holds(layout.islands[leaf.id]!, x, y));
  const onPage = under !== undefined && under.id === pageLeaf(tree, page.tabId)?.id;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-column-dash], [data-widget-zone]'))) {
    const zone = el.dataset.columnDash ?? el.dataset.widgetZone!;
    const column = zone.split('#')[0]!;
    const side: PageSide | undefined = page.sides[column];
    const rect = stageRect(el, stage);
    if (!side || !(onPage || under?.tabs.some((tab) => columnOf(tab) === column))) continue;
    if (rect.width <= 0 || rect.height <= 0 || !holds(rect, x, y)) continue;
    const spot = (place: ColumnSpot['place'], card: string | null, at: Rect): IslandDropTarget => (
      { kind: 'column', zone, side, place, card, title: card ? titleOf(card) : '', rect: at });
    if (el.dataset.columnDash) return spot('end', null, rect);
    if (x < rect.x + COLUMN_SIDE_PX || x > rect.x + rect.width - COLUMN_SIDE_PX) break;
    const card = cardUnder(el, stage, x, y);
    if (!card) return spot('end', null, rect);
    const at = stageRect(card, stage);
    const id = card.dataset.widgetId!;
    if (isAddWidgetPlaceholder(id)) return spot('replace', id, at);
    const island = collectLeaves(tree.root).find((leaf) => leaf.tabs.some((tab) => columnOf(tab) === column));
    // Only a whole tile of the grid has a place to trade.
    const whole = source.kind === 'island' && !floatOf(tree, source.islandId);
    const place = cardPlaceAt(at, y, whole && island !== undefined);
    return place ? spot(place, id, at) : { kind: 'island', islandId: island!.id, region: 'center' };
  }
  const target = otherwise();
  return vacantColumnAt(stage, target, page) ?? target;
}
