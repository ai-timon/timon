'use client';

import type { ReactElement } from 'react';
import type { GutterRect, Rect } from '@/lib/island-tree';

/** Two boundaries this close are the same one, whatever the rounding of their rectangles. */
const SAME_LEVEL_PX = 0.1;

/**
 * Shown while a height is dragged and level with a boundary of another
 * column: one faint line through the gaps it lines up with. `edge` is the gap
 * being moved.
 */
export function IslandLevelGuide({ edge, gutters }: { edge: Rect; gutters: readonly GutterRect[] }): ReactElement | null {
  const level = gutters.filter((g) => g.dir === 'column'
    && Math.abs(g.rect.y - edge.y) < SAME_LEVEL_PX
    && Math.abs(g.rect.x - edge.x) > SAME_LEVEL_PX);
  if (level.length === 0) return null;
  const left = Math.min(edge.x, ...level.map((g) => g.rect.x));
  const right = Math.max(edge.x + edge.width, ...level.map((g) => g.rect.x + g.rect.width));
  return (
    <span
      aria-hidden
      data-island-level-guide=""
      className="timon-fade-ends-x pointer-events-none absolute z-10 h-0.5 -translate-y-1/2 bg-primary/40"
      style={{ left, top: edge.y + edge.height / 2, width: right - left }}
    />
  );
}
