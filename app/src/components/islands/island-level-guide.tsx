'use client';

import type { ReactElement } from 'react';
import type { BoundaryHandle } from '@/lib/island-grid';
import type { IslandSplit, Rect } from '@/lib/island-tree';
import { cn } from '@/lib/utils';

/** Two boundaries this close are the same one, whatever the rounding of their rectangles. */
const SAME_LEVEL_PX = 0.1;

/**
 * Shown while an edge is dragged and level with a boundary of another column,
 * or of another row for a width: one faint line through the gaps it lines up
 * with. `edge` is the gap being moved, `dir` the way its split runs.
 */
export function IslandLevelGuide({ dir, edge, others }: {
  dir: IslandSplit['dir'];
  edge: Rect;
  others: readonly BoundaryHandle[];
}): ReactElement | null {
  const row = dir === 'row';
  const levelOf = (r: Rect) => (row ? r.x : r.y);
  const startOf = (r: Rect) => (row ? r.y : r.x);
  const endOf = (r: Rect) => (row ? r.y + r.height : r.x + r.width);
  // What the edge covers moves with it: only a boundary beside it is level.
  const level = others.filter((other) => other.dir === dir
    && Math.abs(levelOf(other.rect) - levelOf(edge)) < SAME_LEVEL_PX
    && (startOf(other.rect) > endOf(edge) - SAME_LEVEL_PX || endOf(other.rect) < startOf(edge) + SAME_LEVEL_PX));
  if (level.length === 0) return null;
  const start = Math.min(startOf(edge), ...level.map((other) => startOf(other.rect)));
  const length = Math.max(endOf(edge), ...level.map((other) => endOf(other.rect))) - start;
  return (
    <span
      aria-hidden
      data-island-level-guide=""
      className={cn(
        'pointer-events-none absolute z-10 bg-primary/40',
        row ? 'timon-fade-ends-y w-0.5 -translate-x-1/2' : 'timon-fade-ends-x h-0.5 -translate-y-1/2',
      )}
      style={row
        ? { left: edge.x + edge.width / 2, top: start, height: length }
        : { left: start, top: edge.y + edge.height / 2, width: length }}
    />
  );
}
