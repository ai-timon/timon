/**
 * What the tiles of a page do when they are dragged, the same on every page
 * (the cockpit's cards, the islands of the chat and of a project): two of them
 * trade places, one stacks on the title bar of another, splits it from an edge
 * or spans the page from its border.
 *
 * A tile that leaves its place, moved, folded or opened as a popup, leaves it
 * EMPTY instead of handing it to its neighbours. The place (`isSlotLeaf`)
 * takes what is dropped on it, and closing it gives the room back.
 *
 * Pure, over the operations of `island-tree.ts`.
 */

import { ADD_WIDGET_IDS } from '@/components/widget-host/add-widget';
import {
  ROOT_DROP_BAND_TOP,
  planIslandDrop,
  seamAt,
  type IslandDragSource,
  type IslandDropPlan,
  type IslandDropTarget,
  type ResolvedContent,
} from './island-drop';
import {
  HOST_ROUTE,
  WIDGET_CARD_TYPE,
  clampFloatRect,
  closeTab,
  collectLeaves,
  columnOf,
  commit,
  findLeaf,
  floatLeaf,
  floatOf,
  floatTab,
  isSlotLeaf,
  leafOfTab,
  mapLeaves,
  newIslandId,
  normalizeIslandTree,
  placeAgainst,
  removeLeaf,
  replaceNode,
  setFloatMinimized,
  type DropRegion,
  type IslandContent,
  type IslandEdge,
  type IslandId,
  type IslandLayout,
  type IslandLeaf,
  type IslandNode,
  type IslandResult,
  type IslandTree,
  type Rect,
  type SlotHolder,
  type TabId,
} from './island-tree';

/** Past it a tile that leaves gives its room back, as elsewhere: a screen full of holes helps no one. */
export const MAX_SLOTS = 8;

/** What an empty place is stored as (`isSlotTab`): the card an older version shows there. */
export const slotContent = (): IslandContent => ({ type: WIDGET_CARD_TYPE, params: { widget: ADD_WIDGET_IDS[0]!, empty: true } });

export function slotLeaf(heldFor?: SlotHolder): IslandLeaf {
  const tab = { id: newIslandId(), content: slotContent() };
  return { id: newIslandId(), kind: 'leaf', tabs: [tab], active: tab.id, ...(heldFor ? { heldFor } : {}) };
}

export const slotsLeft = (tree: IslandTree): number => MAX_SLOTS - collectLeaves(tree.root).filter(isSlotLeaf).length;

/** The docked island `id` when its place can be kept empty behind it. */
function leaving(tree: IslandTree, id: IslandId | undefined): IslandLeaf | null {
  const leaf = id === undefined ? undefined : collectLeaves(tree.root).find((x) => x.id === id);
  if (!leaf || isSlotLeaf(leaf)) return null;
  return slotsLeft(tree) > 0 ? leaf : null;
}

const holdsPage = (leaf: IslandLeaf): boolean => leaf.tabs.some((tab) => tab.content.type === HOST_ROUTE);

const vacated = (tree: IslandTree, id: IslandId, heldFor?: SlotHolder): IslandNode => replaceNode(tree.root, id, () => slotLeaf(heldFor));

/** Whether an island is nothing but side columns: narrow by nature. */
const isColumn = (leaf: IslandLeaf): boolean => leaf.tabs.every((tab) => columnOf(tab) !== null);

/** A column and its neighbour of the same row keep their own widths when they trade places: the page would end up as thin as a column. */
function widthsKept(node: IslandNode, a: IslandId, b: IslandId): IslandNode {
  if (node.kind === 'leaf') return node;
  const i = node.children.findIndex((child) => child.id === a);
  const j = node.children.findIndex((child) => child.id === b);
  if (i < 0 || j < 0 || node.dir !== 'row') return { ...node, children: node.children.map((child) => widthsKept(child, a, b)) };
  return { ...node, ratios: node.ratios.map((ratio, at) => (at === i ? node.ratios[j]! : at === j ? node.ratios[i]! : ratio)) };
}

/**
 * The two islands trade places, sizes included: each takes the other's. An
 * empty place is one of them like any other.
 */
export function swapIslands(tree: IslandTree, a: IslandId, b: IslandId): IslandResult {
  const docked = collectLeaves(tree.root);
  const first = docked.find((leaf) => leaf.id === a);
  const second = docked.find((leaf) => leaf.id === b);
  if (!first || !second) return { tree, refused: 'unknownTarget' };
  if (a === b) return { tree, refused: null };
  const root = mapLeaves(tree.root, (leaf) => (leaf.id === a ? second : leaf.id === b ? first : leaf));
  const uneven = isColumn(first) !== isColumn(second) && !isSlotLeaf(first) && !isSlotLeaf(second);
  return commit(tree, { ...tree, root: uneven ? widthsKept(root, a, b) : root, focus: a });
}

/** A popup into an empty place. It keeps its id. */
export function dockInSlot(tree: IslandTree, leafId: IslandId, slotId: IslandId): IslandResult {
  const float = floatOf(tree, leafId);
  const slot = findLeaf(tree, slotId);
  if (!float || !slot || !isSlotLeaf(slot)) return { tree, refused: 'unknownTarget' };
  return commit(tree, {
    ...tree,
    root: replaceNode(tree.root, slotId, () => float.leaf),
    floats: tree.floats!.filter((f) => f.leaf.id !== leafId),
    focus: leafId,
  });
}

/** The empty place an island out of the grid left behind it. */
export function placeHeldFor(tree: IslandTree, leafId: IslandId): IslandLeaf | null {
  return collectLeaves(tree.root).find((leaf) => isSlotLeaf(leaf) && leaf.heldFor?.island === leafId) ?? null;
}

function floatInPlace(tree: IslandTree, leafId: IslandId, rect: Rect, folded: boolean): IslandResult {
  const plain = floatLeaf(tree, leafId, rect);
  const leaf = leaving(tree, leafId);
  if (plain.refused || !leaf) return plain;
  return commit(tree, {
    ...tree,
    root: vacated(tree, leafId, { island: leafId, ...(folded ? { folded: true as const } : {}) }),
    floats: [...(tree.floats ?? []), { leaf, rect: clampFloatRect(rect) }],
    focus: leafId,
  });
}

/** A tab as a popup of its own; the place it was alone in stays empty, for it to come back to. */
export function detachTab(tree: IslandTree, tabId: TabId, rect: Rect): IslandResult {
  const source = leafOfTab(tree, tabId);
  return source?.tabs.length === 1 && !floatOf(tree, source.id) ? floatInPlace(tree, source.id, rect, false) : floatTab(tree, tabId, rect);
}

/** An island folded into the corner, from the grid or from its popup. */
export function foldIsland(tree: IslandTree, leafId: IslandId, rect: Rect): IslandResult {
  const floated = floatOf(tree, leafId) ? { tree, refused: null } : floatInPlace(tree, leafId, rect, true);
  return floated.refused ? floated : setFloatMinimized(floated.tree, leafId, true);
}

/** Back from the corner: in the grid if it was folded from there and its place is still empty, else as the popup it was. */
export function unfoldIsland(tree: IslandTree, leafId: IslandId): IslandResult {
  const shown = setFloatMinimized(tree, leafId, false);
  const place = shown.refused ? null : placeHeldFor(shown.tree, leafId);
  return place?.heldFor?.folded ? dockInSlot(shown.tree, leafId, place.id) : shown;
}

/** Closes a tab of a board of cards; the last one of an island leaves its place empty. */
export function closeInPlace(tree: IslandTree, tabId: TabId): IslandResult {
  const source = leafOfTab(tree, tabId);
  const leaf = source?.tabs.length === 1 && !holdsPage(source) ? leaving(tree, source.id) : null;
  return leaf ? commit(tree, { ...tree, root: vacated(tree, leaf.id) }) : closeTab(tree, tabId);
}

/**
 * Closes a tab beside a page. What was opened next to it was taking its room:
 * the last tab of an island gives it back, with the place kept for a popup
 * that is closed. A page left with nothing but empty places is whole again.
 */
export function closeBesidePage(tree: IslandTree, tabId: TabId): IslandResult {
  const source = leafOfTab(tree, tabId);
  const closed = closeTab(tree, tabId);
  if (closed.refused || !source || findLeaf(closed.tree, source.id)) return closed;
  const place = placeHeldFor(closed.tree, source.id);
  return { tree: wholeAgain(place ? removeLeaf(closed.tree, place.id).tree : closed.tree), refused: null };
}

/** The tree without its empty places when nothing else is left beside its page. */
export function wholeAgain(tree: IslandTree): IslandTree {
  const docked = collectLeaves(tree.root);
  const [page, ...others] = docked.filter((leaf) => !isSlotLeaf(leaf));
  const alone = docked.length > 1 && page !== undefined && others.length === 0 && page.tabs.length === 1 && holdsPage(page)
    && !tree.floats?.some((f) => !f.pinned);
  return alone ? normalizeIslandTree({ ...tree, root: page }) : tree;
}

/** `leafId` keeps `share` of the height it has; an empty place takes the rest, under it. */
export function shortenIsland(tree: IslandTree, leafId: IslandId, share: number): IslandResult {
  const free = slotLeaf();
  const added = commit(tree, { ...tree, root: placeAgainst(tree.root, leafId, 'bottom', free), focus: leafId });
  if (added.refused) return added;
  const resize = (node: IslandNode): IslandNode => {
    if (node.kind === 'leaf') return node;
    const at = node.children.findIndex((child) => child.id === leafId);
    if (at < 0 || node.children[at + 1]?.id !== free.id) return { ...node, children: node.children.map(resize) };
    const pair = node.ratios[at]! + node.ratios[at + 1]!;
    return { ...node, ratios: node.ratios.map((ratio, i) => (i === at ? pair * share : i === at + 1 ? pair * (1 - share) : ratio)) };
  };
  return { tree: { ...added.tree, root: resize(added.tree.root) }, refused: null };
}

// ---------------------------------------------------------------- drops

/** An empty place has no sides: wherever it is aimed at, it is taken whole. */
export function wholeSlot(tree: IslandTree, target: IslandDropTarget): IslandDropTarget {
  if (target.kind !== 'island') return target;
  const leaf = findLeaf(tree, target.islandId);
  return leaf && isSlotLeaf(leaf) ? { kind: 'island', islandId: leaf.id, region: 'center' } : target;
}

/** The island a drag carries whole: its handle's, or the one whose only tab is dragged, or is the content dragged in again. */
function carried(tree: IslandTree, source: IslandDragSource, resolve: (content: IslandContent) => ResolvedContent | null): IslandDragSource {
  if (source.kind === 'tab') {
    const own = leafOfTab(tree, source.tabId);
    return own?.tabs.length === 1 ? { kind: 'island', islandId: own.id } : source;
  }
  if (source.kind !== 'content') return source;
  const resolved = resolve(source.content);
  const same = resolved?.options.existing;
  if (!resolved || !same) return source;
  const home = collectLeaves(tree.root).find((leaf) => !isSlotLeaf(leaf)
    && leaf.tabs.some((tab) => tab.content.type === resolved.content.type && same(tab.content)));
  return home?.tabs.length === 1 ? { kind: 'island', islandId: home.id } : source;
}

/** What a drop on the middle of a tile does, when it is neither a tab nor an insertion. */
export type TileDrop = 'swap' | 'slot';

export function tileDropOf(
  tree: IslandTree,
  given: IslandDragSource,
  target: IslandDropTarget,
  resolve: (content: IslandContent) => ResolvedContent | null,
): TileDrop | null {
  const at = wholeSlot(tree, target);
  if (at.kind !== 'island' || at.region !== 'center') return null;
  const onto = findLeaf(tree, at.islandId);
  if (onto && isSlotLeaf(onto)) return 'slot';
  // On its title bar: one more tab there.
  if (at.index !== undefined) return null;
  const source = carried(tree, given, resolve);
  const trades = source.kind === 'island' && !floatOf(tree, source.islandId) && !floatOf(tree, at.islandId);
  return trades ? 'swap' : null;
}

/** What the page's tab is called while its tile is carried as a popup: the page itself never floats. */
const CARRIED_PAGE = 'host:carried';

function renameTabs(tree: IslandTree, from: string, to: string): IslandTree {
  const rename = (leaf: IslandLeaf): IslandLeaf => ({
    ...leaf, tabs: leaf.tabs.map((tab) => (tab.content.type === from ? { ...tab, content: { ...tab.content, type: to } } : tab)),
  });
  return {
    ...tree,
    root: mapLeaves(tree.root, rename),
    ...(tree.floats ? { floats: tree.floats.map((f) => ({ ...f, leaf: rename(f.leaf) })) } : {}),
  };
}

/** The drop of a docked tile, its own place left empty; the caller knows it is allowed. */
function dropLifted(tree: IslandTree, leaf: IslandLeaf, run: (lifted: IslandTree) => IslandDropPlan): IslandDropPlan {
  const page = holdsPage(leaf);
  // `pageless`: nothing puts the page back in while its tile is out of the grid.
  const base: IslandTree = page ? { ...renameTabs(tree, HOST_ROUTE, CARRIED_PAGE), pageless: true } : tree;
  // Out of the grid first, as a popup that never shows: its place is then
  // empty, and the seams around it are still where the drop saw them.
  const done = run({
    ...base,
    root: vacated(base, leaf.id),
    floats: [...(base.floats ?? []), { leaf: findLeaf(base, leaf.id)!, rect: { x: 0, y: 0, width: 1, height: 1 } }],
  });
  if (done.refused) return { tree, refused: done.refused };
  if (!page) return done;
  const { pageless: _carried, ...back } = renameTabs(done.tree, CARRIED_PAGE, HOST_ROUTE);
  return { tree: normalizeIslandTree(back), refused: null };
}

/**
 * A drop on a page, with the contract of `planIslandDrop`: an island on
 * another trades places with it, on its title bar it joins its tabs, on an
 * empty place it takes it, and wherever it leaves for its own place stays
 * empty. A tab of a stack joins the tile it is dropped on.
 */
export function planTileDrop(
  tree: IslandTree,
  given: IslandDragSource,
  aimed: IslandDropTarget,
  resolve: (content: IslandContent) => ResolvedContent | null,
): IslandDropPlan {
  const target = wholeSlot(tree, aimed);
  const source = carried(tree, given, resolve);
  if (target.kind === 'float' && source.kind === 'island' && !floatOf(tree, source.islandId)) {
    const done = floatInPlace(tree, source.islandId, target.rect, false);
    return done.refused ? { tree, refused: done.refused } : { tree: done.tree, refused: null };
  }
  const drop = tileDropOf(tree, source, target, resolve);
  if (source.kind === 'island' && target.kind === 'island' && drop) {
    if (source.islandId === target.islandId) return { tree, refused: 'self' };
    const done = floatOf(tree, source.islandId)
      ? dockInSlot(tree, source.islandId, target.islandId)
      : swapIslands(tree, source.islandId, target.islandId);
    return done.refused ? { tree, refused: done.refused } : { tree: done.tree, refused: null };
  }
  const plain = planIslandDrop(tree, source, target, resolve);
  const leaf = source.kind === 'island' ? leaving(tree, source.islandId) : null;
  return plain.refused || !leaf ? plain : dropLifted(tree, leaf, (lifted) => planIslandDrop(lifted, source, target, resolve));
}

/** How thin the band along the page's own borders is: a tile that touches one keeps its own edge right behind it. */
export const TILE_SPAN_PX = 16;
/** The part of a border, around its middle, that spans the page; towards its ends the tile there answers. */
const TILE_SPAN_MIDDLE = 0.5;
/** How deep in a tile its edges split it: a share of the tile, so that a small one keeps a middle, and no more than this. */
const TILE_EDGE_SHARE = 0.25;
export const TILE_EDGE_PX = 96;
/** What the gap between two tiles answers past its own few pixels. */
const TILE_SEAM_REACH = 2;

const holds = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

/** How far a point is from each side, the nearest first. */
const sidesOf = (r: Rect, x: number, y: number): { edge: IslandEdge; distance: number }[] => ([
  { edge: 'left', distance: x - r.x },
  { edge: 'right', distance: r.x + r.width - x },
  { edge: 'top', distance: y - r.y },
  { edge: 'bottom', distance: r.y + r.height - y },
] as { edge: IslandEdge; distance: number }[]).sort((a, b) => a.distance - b.distance);

/** The middle of a tile, or the edge of it the point is near. */
function tileRegionAt(rect: Rect, x: number, y: number): DropRegion {
  const near = sidesOf(rect, x, y).find(({ edge, distance }) => {
    const length = edge === 'left' || edge === 'right' ? rect.width : rect.height;
    return distance < Math.min(TILE_EDGE_PX, length * TILE_EDGE_SHARE);
  });
  return near?.edge ?? 'center';
}

/**
 * Where a drag lands on a page, the same for a tile moved by its title, a tab
 * and a widget from outside:
 *  1. the middle of a tile: the tile itself (`tileMiddleAt` and `tileDropOf` say what happens);
 *  2. near an edge of a tile: that tile alone is split, on that side;
 *  3. against a border of the page, around its middle: the whole width or height.
 * The gap between two tiles goes in between, and an empty place is taken whole.
 * The title bar of a tile stacks; it is asked for first (`tileBarTargetAt`).
 *
 * A point past the workspace (the top bar, the nav rail) counts as on its border:
 * a tile pushed too far still lands where it was pushed. `popups` never count.
 */
export function tileTargetAt(
  layout: IslandLayout,
  box: Rect,
  px: number,
  py: number,
  tree: IslandTree,
  popups: ReadonlySet<IslandId> = new Set(),
  headerOf: (islandId: IslandId) => number = () => 0,
): IslandDropTarget | null {
  if (box.width <= 0 || box.height <= 0) return null;
  const x = Math.min(box.x + box.width, Math.max(box.x, px));
  const y = Math.min(box.y + box.height, Math.max(box.y, py));
  const span = sidesOf(box, x, y).find(({ edge, distance }) => {
    const along = edge === 'left' || edge === 'right' ? (y - box.y) / box.height : (x - box.x) / box.width;
    return distance < TILE_SPAN_PX && Math.abs(along - 0.5) <= TILE_SPAN_MIDDLE / 2;
  });
  if (span) return { kind: 'root', edge: span.edge };
  const seam = seamAt(layout, x, y, TILE_SEAM_REACH);
  if (seam) return seam;
  const under = Object.entries(layout.islands).find(([id, rect]) => !popups.has(id) && holds(rect, x, y));
  if (!under) return null;
  const [islandId, rect] = under;
  // The bar has its own answer (`tileBarTargetAt`): the top edge starts under it, or it could hardly be aimed at.
  const bar = Math.min(headerOf(islandId), rect.height / 2);
  const body = { ...rect, y: rect.y + bar, height: rect.height - bar };
  return wholeSlot(tree, { kind: 'island', islandId, region: tileRegionAt(body, x, y) });
}

/** The title bars of the tiles: how high each one is (0: the tile paints none), and the place among its tabs at `x`. */
export type TileBars = {
  headerOf: (islandId: IslandId) => number;
  tabIndexAt: (islandId: IslandId, x: number) => number;
};

/** Over the title bar of a tile, alone in it or a stack already, what is in the hand becomes a tab there. */
export function tileBarTargetAt(
  layout: IslandLayout,
  box: Rect,
  x: number,
  y: number,
  tree: IslandTree,
  { headerOf, tabIndexAt }: TileBars,
): IslandDropTarget | null {
  // The sliver above the bars of the top tiles still belongs to the page's border.
  if (y - box.y < ROOT_DROP_BAND_TOP) return null;
  const under = collectLeaves(tree.root).find((leaf) => {
    const rect = layout.islands[leaf.id];
    return !isSlotLeaf(leaf) && rect && headerOf(leaf.id) > 0 && holds({ ...rect, height: headerOf(leaf.id) }, x, y);
  });
  return under ? { kind: 'island', islandId: under.id, region: 'center', index: tabIndexAt(under.id, x) } : null;
}

/**
 * What the middle of a tile does for a tile in the hand. Its upper half stacks
 * the two, like the title bar right above, which alone is too thin to be found;
 * its lower half trades their places. A popup has no place to trade: the whole
 * middle stacks it.
 *
 * The page and its columns keep their middle for the trade (a popup stays the
 * popup it is there): they are what the others stand around, and only their
 * title bar, aimed at on purpose, puts something in front of them. A tile that
 * paints no title bar takes no tab either.
 */
export function tileMiddleAt(
  layout: IslandLayout,
  y: number,
  tree: IslandTree,
  target: IslandDropTarget | null,
  popup: boolean,
  headerOf: (islandId: IslandId) => number,
): IslandDropTarget | null {
  if (target?.kind !== 'island' || target.region !== 'center' || target.index !== undefined) return target;
  const leaf = findLeaf(tree, target.islandId);
  const rect = layout.islands[target.islandId];
  if (!leaf || !rect || isSlotLeaf(leaf)) return target;
  const bar = headerOf(leaf.id);
  const stacks = bar > 0 && !holdsPage(leaf) && !leaf.tabs.some((tab) => columnOf(tab) !== null);
  if (stacks && (popup || y < rect.y + bar + (rect.height - bar) / 2)) return { ...target, index: leaf.tabs.length };
  return popup ? null : target;
}

/** Where a tile moved by its title lands, a popup included (`tileMiddleAt`). */
export function tileMoveTargetAt(
  layout: IslandLayout,
  box: Rect,
  x: number,
  y: number,
  tree: IslandTree,
  popups: ReadonlySet<IslandId>,
  popup: boolean,
  bars: TileBars,
): IslandDropTarget | null {
  const bar = tileBarTargetAt(layout, box, x, y, tree, bars);
  if (bar) return bar;
  return tileMiddleAt(layout, y, tree, tileTargetAt(layout, box, x, y, tree, popups, bars.headerOf), popup, bars.headerOf);
}
