/**
 * The places of a board (the cockpit): a tile that leaves one, moved, closed
 * or opened as a popup, leaves it EMPTY instead of handing it to its
 * neighbours. The place (`isSlotLeaf`) takes what is dropped on it, and only
 * closing it gives the room back.
 *
 * Pure, over the operations of `island-tree.ts`. Other views keep those as
 * they are: only a board plans its drops here.
 */

import { ADD_WIDGET_IDS } from '@/components/widget-host/add-widget';
import {
  planIslandDrop,
  windowSnapTargetsAt,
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
  commit,
  findLeaf,
  floatLeaf,
  floatOf,
  floatTab,
  isSlotLeaf,
  leafOfTab,
  mapLeaves,
  newIslandId,
  placeAgainst,
  replaceNode,
  setFloatMinimized,
  type IslandContent,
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
  if (!leaf || isSlotLeaf(leaf) || leaf.tabs.some((tab) => tab.content.type === HOST_ROUTE)) return null;
  return slotsLeft(tree) > 0 ? leaf : null;
}

const vacated = (tree: IslandTree, id: IslandId, heldFor?: SlotHolder): IslandNode => replaceNode(tree.root, id, () => slotLeaf(heldFor));

/** The two islands trade places, sizes included: each takes the other's. An empty place is one of them like any other. */
export function swapIslands(tree: IslandTree, a: IslandId, b: IslandId): IslandResult {
  const docked = collectLeaves(tree.root);
  const first = docked.find((leaf) => leaf.id === a);
  const second = docked.find((leaf) => leaf.id === b);
  if (!first || !second) return { tree, refused: 'unknownTarget' };
  if (a === b) return { tree, refused: null };
  const root = mapLeaves(tree.root, (leaf) => (leaf.id === a ? second : leaf.id === b ? first : leaf));
  return commit(tree, { ...tree, root, focus: a });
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

/** Closes a tab; the last one of an island leaves its place empty. */
export function closeInPlace(tree: IslandTree, tabId: TabId): IslandResult {
  const source = leafOfTab(tree, tabId);
  const leaf = source?.tabs.length === 1 ? leaving(tree, source.id) : null;
  return leaf ? commit(tree, { ...tree, root: vacated(tree, leaf.id) }) : closeTab(tree, tabId);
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
export function boardTarget(tree: IslandTree, target: IslandDropTarget): IslandDropTarget {
  if (target.kind !== 'island') return target;
  const leaf = findLeaf(tree, target.islandId);
  return leaf && isSlotLeaf(leaf) ? { kind: 'island', islandId: leaf.id, region: 'center' } : target;
}

/** The island a drag carries whole: its handle's, or the one whose only tab is the content dragged in again. */
function carried(tree: IslandTree, source: IslandDragSource, resolve: (content: IslandContent) => ResolvedContent | null): IslandDragSource {
  if (source.kind !== 'content') return source;
  const resolved = resolve(source.content);
  const same = resolved?.options.existing;
  if (!resolved || !same) return source;
  const home = collectLeaves(tree.root).find((leaf) => !isSlotLeaf(leaf)
    && leaf.tabs.some((tab) => tab.content.type === resolved.content.type && same(tab.content)));
  return home?.tabs.length === 1 ? { kind: 'island', islandId: home.id } : source;
}

/** What a drop on the middle of a tile does on a board, when it is neither a tab nor an insertion. */
export type BoardDrop = 'swap' | 'slot';

export function boardDropOf(
  tree: IslandTree,
  given: IslandDragSource,
  target: IslandDropTarget,
  resolve: (content: IslandContent) => ResolvedContent | null,
): BoardDrop | null {
  const at = boardTarget(tree, target);
  if (at.kind !== 'island' || at.region !== 'center') return null;
  const onto = findLeaf(tree, at.islandId);
  if (onto && isSlotLeaf(onto)) return 'slot';
  const source = carried(tree, given, resolve);
  const trades = source.kind === 'island' && !floatOf(tree, source.islandId) && !floatOf(tree, at.islandId);
  return trades ? 'swap' : null;
}

/**
 * A drop on a board, with the contract of `planIslandDrop`: an island on
 * another trades places with it, on an empty place it takes it, and wherever
 * else it goes its own place stays empty. A tab of a stack still joins the
 * tile it is dropped on. No drop makes a popup.
 */
export function planBoardDrop(
  tree: IslandTree,
  given: IslandDragSource,
  aimed: IslandDropTarget,
  resolve: (content: IslandContent) => ResolvedContent | null,
): IslandDropPlan {
  if (aimed.kind === 'float') return { tree, refused: 'self' };
  const target = boardTarget(tree, aimed);
  const source = carried(tree, given, resolve);
  const drop = boardDropOf(tree, source, target, resolve);
  if (source.kind === 'island' && target.kind === 'island' && drop) {
    if (source.islandId === target.islandId) return { tree, refused: 'self' };
    const done = floatOf(tree, source.islandId)
      ? dockInSlot(tree, source.islandId, target.islandId)
      : swapIslands(tree, source.islandId, target.islandId);
    return done.refused ? { tree, refused: done.refused } : { tree: done.tree, refused: null };
  }
  const plain = planIslandDrop(tree, source, target, resolve);
  const from = source.kind === 'island' ? source.islandId : source.kind === 'tab' ? leafOfTab(tree, source.tabId)?.id : undefined;
  const leaf = source.kind === 'tab' && leafOfTab(tree, source.tabId)?.tabs.length !== 1 ? null : leaving(tree, from);
  if (plain.refused || !leaf) return plain;
  // Out of the grid first, as a popup that never shows: its place is then
  // empty, and the seams around it are still where the drop saw them.
  const lifted: IslandTree = {
    ...tree,
    root: vacated(tree, leaf.id),
    floats: [...(tree.floats ?? []), { leaf, rect: { x: 0, y: 0, width: 1, height: 1 } }],
  };
  const done = planIslandDrop(lifted, source, target, resolve);
  return done.refused ? { tree, refused: done.refused } : done;
}

/**
 * How deep in a tile its border still inserts beside it: the gap and a little
 * more. A tile is mostly dragged by its title, along the titles of the others:
 * a deeper band would turn that swap into an insertion.
 */
const INSERT_PX = 8;

/**
 * Where a tile moved by its handle may land on a board, best first: the
 * window's borders and the gaps insert it, the rest of a tile swaps with it.
 * A popup goes back to the grid by those borders and gaps, or on an empty
 * place; over a tile it stays the popup its owner made of it.
 */
export function boardMoveTargetsAt(
  layout: IslandLayout,
  box: Rect,
  x: number,
  y: number,
  viewport: Rect,
  popups: ReadonlySet<IslandId>,
  tree: IslandTree,
  popup: boolean,
): IslandDropTarget[] {
  const near = windowSnapTargetsAt(layout, box, x, y, viewport, popups, tree, popup ? undefined : { lane: INSERT_PX, seam: INSERT_PX });
  if (near[0]?.kind === 'root') return near;
  const under = Object.entries(layout.islands).find(([id, r]) => !popups.has(id)
    && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
  const leaf = under ? findLeaf(tree, under[0]) : null;
  if (!leaf) return near;
  const onto: IslandDropTarget = { kind: 'island', islandId: leaf.id, region: 'center' };
  if (isSlotLeaf(leaf)) return [onto];
  return popup ? near : [...near, onto];
}
