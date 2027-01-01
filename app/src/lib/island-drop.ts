/**
 * What a drop in the island workspace does (`docs/ISLAND-WORKSPACE.md` §6, §9):
 * where the pointer is (`tileTargetAt` of `island-slot.ts`), what the preview covers
 * (`dropPreviewRect`, `rootPreviewRect`) and which operation of the model the
 * drop is (`planIslandDrop`).
 *
 * Pure, like `island-tree.ts`. The preview and the drop run the SAME plan —
 * a dry run while the pointer moves, the real one on release — so the pill
 * never promises what the drop would refuse.
 */

import {
  addTab,
  childLength,
  floatLeaf,
  floatOf,
  floatTab,
  findNode,
  insertAt,
  insertAtRoot,
  insertBetween,
  leafOfTab,
  openFloat,
  mergeLeaf,
  moveLeaf,
  moveLeafBetween,
  moveLeafToRoot,
  moveTab,
  moveTabBetween,
  moveTabToRoot,
  splitTab,
  type DropRegion,
  type IslandContent,
  type IslandEdge,
  type IslandId,
  type IslandLayout,
  type IslandNode,
  type IslandRefusal,
  type IslandSeam,
  type IslandTree,
  type OpenOptions,
  type Rect,
  type TabId,
} from './island-tree';

/** What is being dragged: a content from outside, or a tab / an island of the workspace itself. */
export type IslandDragSource =
  | { kind: 'content'; content: IslandContent }
  | { kind: 'tab'; tabId: TabId }
  | { kind: 'island'; islandId: IslandId };

/**
 * A place in a side column of the page (`page-columns.ts`) or in a "Column"
 * widget, for a tile of widgets that becomes widgets of the column.
 */
export type ColumnSpot = {
  zone: string;
  /** On a card, as a tab of it or in its place; above or below it; at the end of the column; or the column itself, gone since it was emptied. */
  place: 'stack' | 'replace' | 'before' | 'after' | 'end' | 'rebuild';
  /** The card aimed at, for the first four. */
  card: string | null;
  /** What the place is called: the card's title. */
  title: string;
  /** The side of the page the column stands on; none for one of a "Column" widget. */
  side?: 'left' | 'right';
  /** The card, or the column: in the coordinates of the gesture. */
  rect: Rect;
};

/** Where it would land: an edge band of the whole workspace, or a region of one island. */
export type IslandDropTarget =
  | { kind: 'root'; edge: IslandEdge }
  | ({ kind: 'column' } & ColumnSpot)
  /** A popup of its own, at `rect` (fractions of the workspace): the drop that names no island. */
  | { kind: 'float'; rect: Rect }
  /** Between two neighbours of a column (`dir` column) or of a row, taking room from both. */
  | ({ kind: 'between' } & IslandSeam)
  /** `index`: over the tab bar, the place among the tabs (`center` only). */
  | { kind: 'island'; islandId: IslandId; region: DropRegion; index?: number };

/** `self`: the drop would change nothing. `unknownType`: no registered type takes this content. */
export type IslandDropRefusal = IslandRefusal | 'self' | 'unknownType';

export type IslandDropPlan = { tree: IslandTree; refused: IslandDropRefusal | null };

/** A content from outside, checked against the registry: its params cleaned, its singleton rule. */
export type ResolvedContent = { content: IslandContent; options: OpenOptions };

/** The sliver of the workspace's own top edge above the tab bars of the top islands. */
export const ROOT_DROP_BAND_TOP = 6;

/**
 * The operation a drop is. `resolve` checks an outside content against the
 * registry (`parseParams`, `singletonBy`); `null` means no type takes it.
 */
export function planIslandDrop(
  tree: IslandTree,
  source: IslandDragSource,
  target: IslandDropTarget,
  resolve: (content: IslandContent) => ResolvedContent | null,
): IslandDropPlan {
  let result: { tree: IslandTree; refused: IslandRefusal | null };
  // The widget host places it, not the tree: whoever holds the columns does it (`island-workspace.tsx`).
  if (target.kind === 'column') return { tree, refused: 'unknownTarget' };
  if (target.kind === 'float') {
    if (source.kind === 'content') {
      const resolved = resolve(source.content);
      if (!resolved) return { tree, refused: 'unknownType' };
      result = openFloat(tree, resolved.content, target.rect, resolved.options);
    } else if (source.kind === 'tab') {
      result = floatTab(tree, source.tabId, target.rect);
    } else {
      // A popup keeps its size where it is dropped; a tree island takes the target's.
      const own = floatOf(tree, source.islandId);
      const rect = own ? { ...target.rect, width: own.rect.width, height: own.rect.height } : target.rect;
      result = floatLeaf(tree, source.islandId, rect);
    }
    if (result.refused) return { tree, refused: result.refused };
    return { tree: result.tree, refused: null };
  }
  if (source.kind === 'content') {
    const resolved = resolve(source.content);
    if (!resolved) return { tree, refused: 'unknownType' };
    const { content, options } = resolved;
    if (target.kind === 'root') result = insertAtRoot(tree, target.edge, content, options);
    else if (target.kind === 'between') result = insertBetween(tree, target.splitId, target.index, content, options);
    else if (target.region === 'center') result = addTab(tree, target.islandId, content, target.index, options);
    else result = insertAt(tree, target.islandId, target.region, content, options);
  } else if (source.kind === 'tab') {
    if (target.kind === 'root') result = moveTabToRoot(tree, source.tabId, target.edge);
    else if (target.kind === 'between') result = moveTabBetween(tree, source.tabId, target.splitId, target.index);
    else if (target.region === 'center') {
      const from = leafOfTab(tree, source.tabId);
      // Dropped on the body of its own island, with no place named: it is already there.
      if (from?.id === target.islandId && target.index === undefined) return { tree, refused: 'self' };
      result = moveTab(tree, source.tabId, target.islandId, target.index);
    } else result = splitTab(tree, source.tabId, target.islandId, target.region);
  } else {
    if (target.kind === 'root') result = moveLeafToRoot(tree, source.islandId, target.edge);
    else if (target.kind === 'between') result = moveLeafBetween(tree, source.islandId, target.splitId, target.index);
    else if (source.islandId === target.islandId) return { tree, refused: 'self' };
    else if (target.region === 'center') result = mergeLeaf(tree, source.islandId, target.islandId, target.index);
    else result = moveLeaf(tree, source.islandId, target.islandId, target.region);
  }
  if (result.refused) return { tree, refused: result.refused };
  // A gesture that leaves the arrangement as it was is refused out loud, not
  // silently accepted: the pill says "already here" and the cursor says no.
  if (sameShape(result.tree.root, tree.root) && JSON.stringify(result.tree.floats ?? []) === JSON.stringify(tree.floats ?? [])) {
    return { tree, refused: 'self' };
  }
  return { tree: result.tree, refused: null };
}

/** Same islands, tabs and proportions. Split ids are left out: re-placing an island mints a new one. */
function sameShape(a: IslandNode, b: IslandNode): boolean {
  if (a === b) return true;
  if (a.kind === 'leaf' || b.kind === 'leaf') return JSON.stringify(a) === JSON.stringify(b);
  return a.dir === b.dir
    && a.children.length === b.children.length
    && a.ratios.every((ratio, i) => Math.abs(ratio - (b.ratios[i] ?? 0)) < 1e-9)
    && a.children.every((child, i) => sameShape(child, b.children[i]!));
}

/** The gap between two islands under a point, the nearest one where two meet. */
export function seamAt(layout: IslandLayout, x: number, y: number, reach: number): IslandDropTarget | null {
  let best: { seam: IslandSeam; distance: number } | null = null;
  for (const { splitId, index, dir, rect } of layout.gutters) {
    const row = dir === 'row';
    const along = row ? y : x;
    const from = row ? rect.y : rect.x;
    if (along < from || along > from + (row ? rect.height : rect.width)) continue;
    const across = row ? x : y;
    const start = row ? rect.x : rect.y;
    const distance = Math.max(0, start - across, across - start - (row ? rect.width : rect.height));
    if (distance <= reach && (!best || distance < best.distance)) best = { seam: { splitId, index, dir }, distance };
  }
  return best && { kind: 'between', ...best.seam };
}

/** The popup under a point, the last opened first: it has no sides, only a centre. */
export function popupTargetAt(
  layout: IslandLayout,
  x: number,
  y: number,
  floatIds: ReadonlySet<IslandId>,
  { headerPx, tabIndexAt }: { headerPx: number; tabIndexAt?: (islandId: IslandId, x: number) => number } = { headerPx: 0 },
): IslandDropTarget | null {
  for (const [islandId, rect] of Object.entries(layout.islands).reverse()) {
    if (!floatIds.has(islandId)) continue;
    if (x < rect.x || x > rect.x + rect.width || y < rect.y || y > rect.y + rect.height) continue;
    return { kind: 'island', islandId, region: 'center', index: headerPx > 0 && y < rect.y + headerPx ? tabIndexAt?.(islandId, x) : undefined };
  }
  return null;
}

function bodyOf(rect: Rect, headerPx: number): Rect {
  return { x: rect.x, y: rect.y + headerPx, width: rect.width, height: Math.max(1, rect.height - headerPx) };
}

/**
 * Where the dragged tab would land among the others: the number of tabs whose
 * middle is left of `x`. The dragged tab is left out, since `moveTab` takes
 * its final place, counted once it has left its own.
 */
export function tabInsertIndex(tabs: readonly { id: TabId; left: number; width: number }[], x: number, dragged?: TabId): number {
  return tabs.filter((tab) => tab.id !== dragged && tab.left + tab.width / 2 < x).length;
}

/** The title bar of an island, for a drop that stacks on it. */
export const barRect = (rect: Rect, headerPx: number): Rect => ({ ...rect, height: Math.min(headerPx, rect.height) });

/** The place a drop on an island would take: half of it against an edge, its body in the centre. */
export function dropPreviewRect(rect: Rect, region: DropRegion, headerPx: number): Rect {
  const halfW = rect.width / 2;
  const halfH = rect.height / 2;
  switch (region) {
    case 'left': return { ...rect, width: halfW };
    case 'right': return { ...rect, x: rect.x + halfW, width: halfW };
    case 'top': return { ...rect, height: halfH };
    case 'bottom': return { ...rect, y: rect.y + halfH, height: halfH };
    default: return bodyOf(rect, headerPx);
  }
}

/**
 * The place a drop on an edge band would take: one more share of a root
 * split along that axis, half the workspace otherwise.
 */
export function rootPreviewRect(tree: IslandTree, box: Rect, edge: IslandEdge): Rect {
  const row = edge === 'left' || edge === 'right';
  const root = tree.root;
  const share = root.kind === 'split' && root.dir === (row ? 'row' : 'column') ? 1 / (root.children.length + 1) : 1 / 2;
  const width = row ? box.width * share : box.width;
  const height = row ? box.height : box.height * share;
  return {
    x: edge === 'right' ? box.x + box.width - width : box.x,
    y: edge === 'bottom' ? box.y + box.height - height : box.y,
    width,
    height,
  };
}

/**
 * The place a drop between two neighbours would take, astride their gap: the
 * third of each it is given (`placeBetween`). `null` once the layout has no
 * such gap.
 */
export function betweenPreviewRect(tree: IslandTree, layout: IslandLayout, seam: IslandSeam): Rect | null {
  const gutter = layout.gutters.find((g) => g.splitId === seam.splitId && g.index === seam.index);
  const split = findNode(tree.root, seam.splitId);
  if (!gutter || split?.kind !== 'split') return null;
  const row = gutter.dir === 'row';
  const gap = row ? gutter.rect.width : gutter.rect.height;
  const first = childLength(split.ratios[seam.index] ?? 0, gutter.size, gap) / 3;
  const second = childLength(split.ratios[seam.index + 1] ?? 0, gutter.size, gap) / 3;
  return row
    ? { ...gutter.rect, x: gutter.rect.x - first, width: first + gap + second }
    : { ...gutter.rect, y: gutter.rect.y - first, height: first + gap + second };
}

/** The place a drop in a column would take: the top of the card it becomes a tab of, half of it above or below, or all of it. */
export function columnPreviewRect({ place, rect }: ColumnSpot, headerPx: number): Rect {
  switch (place) {
    case 'stack': return barRect(rect, headerPx);
    case 'before': return dropPreviewRect(rect, 'top', headerPx);
    case 'after': return dropPreviewRect(rect, 'bottom', headerPx);
    default: return rect;
  }
}

/** The i18n key of the pill: what the drop would do, relative to its target. */
export function dropLabelKey(target: IslandDropTarget): string {
  if (target.kind === 'float') return 'islands.drop.float';
  if (target.kind === 'column') {
    switch (target.place) {
      case 'stack': return 'islands.drop.stack';
      case 'before': return 'islands.drop.top';
      case 'after': return 'islands.drop.bottom';
      case 'rebuild': return `islands.drop.column.${target.side}`;
      default: return 'islands.drop.slot';
    }
  }
  if (target.kind === 'between') return `islands.drop.between.${target.dir}`;
  if (target.kind === 'island' && target.index !== undefined) return 'islands.drop.stack';
  return target.kind === 'root' ? `islands.drop.root.${target.edge}` : `islands.drop.${target.region}`;
}

/** Same target, same preview: the pointer moving inside one region does not re-render anything. */
export function sameDropTarget(a: IslandDropTarget | null, b: IslandDropTarget | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.kind === 'float' || b.kind === 'float') {
    return a.kind === 'float' && b.kind === 'float'
      && Math.abs(a.rect.x - b.rect.x) < 0.002 && Math.abs(a.rect.y - b.rect.y) < 0.002;
  }
  if (a.kind === 'column' || b.kind === 'column') {
    return a.kind === 'column' && b.kind === 'column' && a.zone === b.zone && a.card === b.card && a.place === b.place;
  }
  if (a.kind === 'between' || b.kind === 'between') {
    return a.kind === 'between' && b.kind === 'between' && a.splitId === b.splitId && a.index === b.index;
  }
  if (a.kind === 'root' || b.kind === 'root') return a.kind === b.kind && a.kind === 'root' && b.kind === 'root' && a.edge === b.edge;
  return a.islandId === b.islandId && a.region === b.region && a.index === b.index;
}
