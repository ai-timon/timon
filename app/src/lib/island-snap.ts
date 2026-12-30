/**
 * What an edge dragged in the island workspace sticks to: the known shares of
 * its column or row, and the boundaries of the others. The magnet is the one
 * of the widget columns (`moveEdge`); this file only hands it a split of the
 * tree, whose heights or widths are its ratios.
 */

import { moveEdge } from '@/components/widget-host/widget-layout';
import { findNode, neighbourLevels, type IslandId, type IslandNode, type IslandSplit, type IslandTree } from './island-tree';

/** Held during a drag, the edge follows the pointer freely. Shift does the same on the widget columns. */
export const ignoresMagnet = (e: { altKey: boolean; shiftKey: boolean }): boolean => e.altKey || e.shiftKey;

/** `delta` (a fraction of the split) as the minimums, and the magnet when `snap`, let boundary `index` take it. */
export function snapBoundary(
  ratios: readonly number[], index: number, delta: number, mins: readonly number[], levels: readonly number[], snap = true,
): number {
  const own = ratios[index] ?? 0;
  // `resizeAt`'s own floor, in a pair too small for both minimums.
  const half = (own + (ratios[index + 1] ?? 0)) / 2;
  return moveEdge(ratios, mins.map((min) => Math.min(min, half)), index, delta, snap, levels)[index]! - own;
}

/**
 * The same magnet for an island at the foot of its column, which has no
 * boundary under it yet: `share` is what it would keep of its height, `least`
 * the smallest share left to it and to what comes under it.
 */
export function snapShortened(tree: IslandTree, leafId: IslandId, share: number, least: number): number {
  const column = columnOf(tree.root, leafId);
  const at = column ? column.children.findIndex((child) => child.id === leafId) : 0;
  const ratios = [...(column ? column.ratios.slice(0, at + 1) : [1]), 0];
  const own = ratios[at]!;
  if (own <= 0) return share;
  const delta = snapBoundary(ratios, at, own * (share - 1), ratios.map(() => own * least), neighbourLevels(tree, column?.id ?? leafId));
  return 1 + delta / own;
}

function columnOf(node: IslandNode, leafId: IslandId): IslandSplit | null {
  if (node.kind === 'leaf') return null;
  if (node.children.some((child) => child.id === leafId)) return node.dir === 'column' ? node : null;
  const holder = node.children.find((child) => findNode(child, leafId));
  return holder ? columnOf(holder, leafId) : null;
}
