/**
 * What a drop in the island workspace does (`docs/ISLAND-WORKSPACE.md` §6, §9):
 * where the pointer is (`islandDropTargetAt`), what the preview covers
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
  dropRegionAt,
  findLeaf,
  floatLeaf,
  floatOf,
  floatTab,
  findNode,
  isSlotLeaf,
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
  seamOf,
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

/** Where it would land: an edge band of the whole workspace, or a region of one island. */
export type IslandDropTarget =
  | { kind: 'root'; edge: IslandEdge }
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

/** Width of the bands along the workspace's own edges (§6). */
export const ROOT_DROP_BAND = 24;
/** The top band, over the tab bars of the top islands. */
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

export type DropHitOptions = {
  /** Height of an island's header: over it, a drop is a tab, at the place under the pointer. */
  headerPx: number;
  /** Width of the bands along the workspace's edges; 0 = none (one island: they would say the same). */
  rootBand: number;
  /** The place among the island's tabs at `x`, the dragged tab left out. */
  tabIndexAt?: (islandId: IslandId, x: number) => number;
  /** The islands that are popups: above the tree, and with no sides — only a centre. */
  floatIds?: ReadonlySet<IslandId>;
  /**
   * The tree `layout` was made from: the gap between two neighbours, and the
   * sides they turn to each other, then insert between the two (`between`).
   * Left out, a gap drops nothing and a side splits its island alone.
   */
  tree?: IslandTree;
};

/** How far past a gap's own few pixels it still answers: over a header, the rest stays the tabs'. */
export const SEAM_REACH = 8;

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

/** A side of an island: between it and its neighbour there, or against the island alone when it has none. */
function sideTarget(tree: IslandTree, islandId: IslandId, edge: IslandEdge): IslandDropTarget {
  const seam = seamOf(tree, islandId, edge);
  return seam ? { kind: 'between', ...seam } : { kind: 'island', islandId, region: edge };
}

/** The popup under a point, the last opened first: it has no sides, only a centre. */
export function popupTargetAt(
  layout: IslandLayout,
  x: number,
  y: number,
  floatIds: ReadonlySet<IslandId>,
  { headerPx, tabIndexAt }: Pick<DropHitOptions, 'headerPx' | 'tabIndexAt'> = { headerPx: 0 },
): IslandDropTarget | null {
  for (const [islandId, rect] of Object.entries(layout.islands).reverse()) {
    if (!floatIds.has(islandId)) continue;
    if (x < rect.x || x > rect.x + rect.width || y < rect.y || y > rect.y + rect.height) continue;
    return { kind: 'island', islandId, region: 'center', index: headerPx > 0 && y < rect.y + headerPx ? tabIndexAt?.(islandId, x) : undefined };
  }
  return null;
}

/**
 * Where a point of the workspace would drop, in the workspace's own
 * coordinates (those of `layoutRects`). `null` outside, or over a gap when no
 * `tree` is given: no target there.
 */
export function islandDropTargetAt(
  layout: IslandLayout,
  box: Rect,
  x: number,
  y: number,
  { headerPx, rootBand, tabIndexAt, floatIds, tree }: DropHitOptions,
): IslandDropTarget | null {
  if (x < box.x || y < box.y || x > box.x + box.width || y > box.y + box.height) return null;
  // Popups are above the tree: they answer before the bands and before what is under them.
  const popup = floatIds ? popupTargetAt(layout, x, y, floatIds, { headerPx, tabIndexAt }) : null;
  if (popup) return popup;
  if (rootBand > 0) {
    // The top band is a sliver: below it sit the tab bars of the top islands,
    // which a full band would leave almost out of reach.
    const topBand = headerPx > 0 ? Math.min(rootBand, ROOT_DROP_BAND_TOP) : rootBand;
    const bands: { edge: IslandEdge; distance: number; band: number }[] = [
      { edge: 'left', distance: x - box.x, band: rootBand },
      { edge: 'right', distance: box.x + box.width - x, band: rootBand },
      { edge: 'top', distance: y - box.y, band: topBand },
      { edge: 'bottom', distance: box.y + box.height - y, band: rootBand },
    ];
    const near = bands.filter((b) => b.distance < b.band).sort((a, b) => a.distance - b.distance)[0];
    if (near) return { kind: 'root', edge: near.edge };
  }
  const seam = tree ? seamAt(layout, x, y, SEAM_REACH) : null;
  if (seam) return seam;
  for (const [islandId, rect] of Object.entries(layout.islands)) {
    if (x < rect.x || x > rect.x + rect.width || y < rect.y || y > rect.y + rect.height) continue;
    const leaf = tree ? findLeaf(tree, islandId) : null;
    // An empty place has neither tabs nor sides: it is taken whole.
    if (leaf && isSlotLeaf(leaf)) return { kind: 'island', islandId, region: 'center' };
    if (headerPx > 0 && y < rect.y + headerPx) {
      // Over the tab bar a drop is always a tab, never an edge (§9).
      return { kind: 'island', islandId, region: 'center', index: tabIndexAt?.(islandId, x) };
    }
    const region = dropRegionAt(bodyOf(rect, headerPx), x, y);
    return tree && region !== 'center' ? sideTarget(tree, islandId, region) : { kind: 'island', islandId, region };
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

/** How close to the screen's edge a window moved by its handle must come to span the whole workspace (§12). */
export const WINDOW_SNAP_PX = 24;

/**
 * The edge of the screen a window being moved is pressed against, if any
 * (§12). The nearest edge wins in a corner.
 */
export function windowSnapEdgeAt(
  x: number,
  y: number,
  viewport: { width: number; height: number },
  band: number = WINDOW_SNAP_PX,
): IslandEdge | null {
  return windowSnapEdgesAt(x, y, viewport, band)[0] ?? null;
}

/** Every screen edge the pointer presses against, nearest first: two in a corner. */
export function windowSnapEdgesAt(
  x: number,
  y: number,
  viewport: { width: number; height: number },
  band: number = WINDOW_SNAP_PX,
): IslandEdge[] {
  if (viewport.width <= 0 || viewport.height <= 0) return [];
  return ([
    { edge: 'left', distance: x },
    { edge: 'right', distance: viewport.width - x },
    { edge: 'top', distance: y },
    { edge: 'bottom', distance: viewport.height - y },
  ] as { edge: IslandEdge; distance: number }[]).filter((b) => b.distance <= band).sort((a, b) => a.distance - b.distance).map((b) => b.edge);
}

/**
 * How much deeper than the screen's edge the second band goes: there, a window
 * docks to one column (or one row) instead of the whole workspace.
 */
export const WINDOW_SNAP_LANE_PX = 72;
/** That band never takes more than this share of the workspace: a small one keeps a middle. */
const WINDOW_SNAP_LANE_SHARE = 0.2;
/**
 * How deep inside an island, from a side it turns to another one, a moved
 * window docks there: narrower than a drag's bands, since the middle of an
 * island is where a popup is left.
 */
export const WINDOW_SEAM_PX = 56;
/** And never more than this share of the island. */
const WINDOW_SEAM_SHARE = 0.25;

/**
 * What a window being moved may dock to, best first, from how far the pointer
 * is from an edge — never from where it is along it. Pressed against the
 * screen's border: a band across the whole workspace (`root`). A little
 * further in: the island that touches that edge under the pointer, so only its
 * column (or its row). Deeper, with the `tree` the layout was made from: the
 * gap between two islands and the sides they turn to each other
 * (`innerTargetsAt`). Anywhere else: nothing.
 *
 * `x`, `y` and `viewport` (the screen) are in the workspace's coordinates.
 * What lies between the screen's border and the workspace (the top bar, the
 * nav rail) belongs to the second band. Popups (`exclude`) never count.
 */
export function windowSnapTargetsAt(
  layout: IslandLayout,
  box: Rect,
  x: number,
  y: number,
  viewport: Rect,
  exclude: ReadonlySet<IslandId> = new Set(),
  tree?: IslandTree,
): IslandDropTarget[] {
  if (viewport.width <= 0 || viewport.height <= 0) return [];
  const pressed = windowSnapEdgesAt(x - viewport.x, y - viewport.y, viewport);
  if (pressed.length > 0) return pressed.map((edge) => ({ kind: 'root', edge }));
  const lane = (length: number) => Math.min(WINDOW_SNAP_LANE_PX, length * WINDOW_SNAP_LANE_SHARE);
  // `inside`: how far past the workspace's edge; `margin`: from the screen's border to that edge.
  const sides: { edge: IslandEdge; inside: number; margin: number; depth: number }[] = [
    { edge: 'left', inside: x - box.x, margin: box.x - viewport.x, depth: lane(box.width) },
    { edge: 'right', inside: box.x + box.width - x, margin: viewport.x + viewport.width - box.x - box.width, depth: lane(box.width) },
    { edge: 'top', inside: y - box.y, margin: box.y - viewport.y, depth: lane(box.height) },
    { edge: 'bottom', inside: box.y + box.height - y, margin: viewport.y + viewport.height - box.y - box.height, depth: lane(box.height) },
  ];
  const lanes = sides
    .filter((s) => s.inside <= Math.max(0, WINDOW_SNAP_PX - s.margin) + s.depth)
    .map((s) => ({ distance: s.inside, target: laneTargetAt(layout, box, s.edge, s.edge === 'top' || s.edge === 'bottom' ? x : y, exclude) }));
  return [...lanes, ...(tree ? innerTargetsAt(tree, layout, box, x, y, exclude) : [])]
    .sort((a, b) => a.distance - b.distance)
    .map((s) => s.target)
    .filter((target): target is IslandDropTarget => target !== null);
}

/** Whether an island lies along `edge` of the workspace. */
function touchesEdge(r: Rect, box: Rect, edge: IslandEdge): boolean {
  if (edge === 'top') return Math.abs(r.y - box.y) < 1;
  if (edge === 'bottom') return Math.abs(r.y + r.height - (box.y + box.height)) < 1;
  if (edge === 'left') return Math.abs(r.x - box.x) < 1;
  return Math.abs(r.x + r.width - (box.x + box.width)) < 1;
}

/** Away from the workspace's own edges: the gap under the point, or the near sides of the island there. */
function innerTargetsAt(
  tree: IslandTree,
  layout: IslandLayout,
  box: Rect,
  x: number,
  y: number,
  exclude: ReadonlySet<IslandId>,
): { distance: number; target: IslandDropTarget }[] {
  const seam = seamAt(layout, x, y, 0);
  if (seam) return [{ distance: 0, target: seam }];
  const under = Object.entries(layout.islands).find(([id, r]) => !exclude.has(id)
    && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
  if (!under) return [];
  const [islandId, r] = under;
  const deep = (length: number) => Math.min(WINDOW_SEAM_PX, length * WINDOW_SEAM_SHARE);
  const sides: { edge: IslandEdge; distance: number; depth: number }[] = [
    { edge: 'left', distance: x - r.x, depth: deep(r.width) },
    { edge: 'right', distance: r.x + r.width - x, depth: deep(r.width) },
    { edge: 'top', distance: y - r.y, depth: deep(r.height) },
    { edge: 'bottom', distance: r.y + r.height - y, depth: deep(r.height) },
  ];
  return sides
    .filter((s) => s.distance <= s.depth && !touchesEdge(r, box, s.edge))
    .map((s) => ({ distance: s.distance, target: sideTarget(tree, islandId, s.edge) }));
}

/**
 * The island that touches `edge` of the workspace at `along`. `null` with a
 * single island there: its column is the whole workspace, which the screen's
 * border already gives.
 */
function laneTargetAt(
  layout: IslandLayout,
  box: Rect,
  edge: IslandEdge,
  along: number,
  exclude: ReadonlySet<IslandId>,
): IslandDropTarget | null {
  const horizontal = edge === 'top' || edge === 'bottom';
  const lane = Object.entries(layout.islands)
    .filter(([id, r]) => !exclude.has(id) && touchesEdge(r, box, edge))
    .map(([islandId, r]) => ({ islandId, from: horizontal ? r.x : r.y, to: horizontal ? r.x + r.width : r.y + r.height }));
  if (lane.length < 2) return null;
  const start = horizontal ? box.x : box.y;
  const length = horizontal ? box.width : box.height;
  const at = Math.min(start + length, Math.max(start, along));
  const under = lane.find((s) => at >= s.from && at <= s.to)
    ?? lane.reduce((best, s) => (Math.min(Math.abs(at - s.from), Math.abs(at - s.to)) < Math.min(Math.abs(at - best.from), Math.abs(at - best.to)) ? s : best));
  return { kind: 'island', islandId: under.islandId, region: edge };
}

/** The i18n key of the pill: what the drop would do, relative to its target. */
export function dropLabelKey(target: IslandDropTarget): string {
  if (target.kind === 'float') return 'islands.drop.float';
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
  if (a.kind === 'between' || b.kind === 'between') {
    return a.kind === 'between' && b.kind === 'between' && a.splitId === b.splitId && a.index === b.index;
  }
  if (a.kind === 'root' || b.kind === 'root') return a.kind === b.kind && a.kind === 'root' && b.kind === 'root' && a.edge === b.edge;
  return a.islandId === b.islandId && a.region === b.region && a.index === b.index;
}
