/**
 * Where a tile made of widgets goes in the side columns of its page. A column
 * paints cards, not tiles: the workspace knows where the column is, only the
 * screen knows where its cards are.
 */

import { isAddWidgetPlaceholder } from '@/components/widget-host/add-widget';
import type { ColumnSpot, IslandDragSource, IslandDropTarget } from '@/lib/island-drop';
import { cardPlaceAt, pageLeaf, vacantColumnAt, widgetsCarried, type PageColumns, type PageSide } from '@/lib/page-columns';
import { collectLeaves, columnOf, floatOf, type Rect } from '@/lib/island-tree';
import type { IslandStage } from './use-island-window-move';

/** How far past a card its place still answers: half the gap between two. */
const CARD_REACH = 6;
/** The sides of a column belong to the tile it is: something dropped there stands beside it. */
const COLUMN_SIDE_PX = 24;

const holds = (r: Rect, x: number, y: number, reach = 0) => x >= r.x && x <= r.x + r.width && y >= r.y - reach && y <= r.y + r.height + reach;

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

  const toStage = (el: Element): Rect => {
    const r = el.getBoundingClientRect();
    return { x: r.left - origin.left, y: r.top - origin.top, width: r.width, height: r.height };
  };
  // A column folded away waits past the edge of its page, under the tile next to it: only what its own tile shows counts.
  const under = collectLeaves(tree.root).find((leaf) => layout.islands[leaf.id] && holds(layout.islands[leaf.id]!, x, y));
  const onPage = under !== undefined && under.id === pageLeaf(tree, page.tabId)?.id;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-widget-zone]'))) {
    const zone = el.dataset.widgetZone!;
    const column = zone.split('#')[0]!;
    const side: PageSide | undefined = page.sides[column];
    const rect = toStage(el);
    if (!side || !(onPage || under?.tabs.some((tab) => columnOf(tab) === column))) continue;
    if (rect.width <= 0 || rect.height <= 0 || !holds(rect, x, y)) continue;
    if (x < rect.x + COLUMN_SIDE_PX || x > rect.x + rect.width - COLUMN_SIDE_PX) break;
    const spot = (place: ColumnSpot['place'], card: string | null, at: Rect): IslandDropTarget => (
      { kind: 'column', zone, side, place, card, title: card ? titleOf(card) : '', rect: at });
    const card = Array.from(el.querySelectorAll<HTMLElement>(':scope > [data-widget-id]')).find((c) => holds(toStage(c), x, y, CARD_REACH));
    if (!card) return spot('end', null, rect);
    const at = toStage(card);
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
