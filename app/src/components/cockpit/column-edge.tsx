'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { columnShare, COLUMN_MIN_WIDTH, type CockpitSide } from './cockpit-columns';

type Gesture = {
  pointer: number;
  x: number;
  /** The side column's width when the gesture began, in px. */
  width: number;
  /** Width of the row, and the most this column may take of it. */
  row: number;
  room: number;
  moved: boolean;
};

/**
 * The gap between two columns of the cockpit: dragging it makes the side
 * column wider or narrower, the filling column takes the difference. It sticks
 * to the usual shares (`COLUMN_SNAPS`), Shift drags freely. Left and right
 * arrows move it by 24px, Shift for 96; double-click restores the default.
 *
 * While dragging, the width is only painted (`paint`, a CSS variable on the
 * board): rendering every card of the cockpit at each move would lag behind
 * the pointer.
 */
export function ColumnEdge({ side, label, share, measure, paint, onCommit, className }: {
  side: CockpitSide;
  label: string;
  /** Stored share, absent at the default width. */
  share: number | undefined;
  /** Widths on screen, in px: the row, this column, and the third column when it has its own width. */
  measure: () => { row: number; width: number; other: number } | null;
  paint: (share: number | null) => void;
  onCommit: (share: number | null) => void;
  className?: string;
}) {
  const drag = useRef<Gesture | null>(null);
  const frame = useRef<number | null>(null);
  const [active, setActive] = useState(false);
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);

  // The left column grows to the right, the right one to the left.
  const direction = side === 'left' ? 1 : -1;
  const begin = (pointer: number, x: number): Gesture | null => {
    const sizes = measure();
    if (!sizes || sizes.row <= 0) return null;
    return { pointer, x, width: sizes.width, row: sizes.row, room: sizes.row - sizes.other - COLUMN_MIN_WIDTH, moved: false };
  };
  const cancelFrame = () => { if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null; } };
  const shareAt = (start: Gesture, x: number, free: boolean) =>
    columnShare(start.width + direction * (x - start.x), start.row, start.room, !free);

  const finish = (x: number | null, free: boolean) => {
    const start = drag.current;
    drag.current = null;
    setActive(false);
    cancelFrame();
    if (!start) return;
    // A click, or the first half of a double-click, moved nothing: no write.
    if (x === null || !start.moved) { paint(share ?? null); return; }
    const next = shareAt(start, x, free);
    paint(next);
    onCommit(next);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={share === undefined ? undefined : Math.round(share)}
      title={label}
      tabIndex={0}
      data-cockpit-edge={side}
      className={cn(
        // The gap itself is the handle: its whole width takes the pointer.
        'relative z-10 hidden w-3 shrink-0 cursor-col-resize touch-none outline-none md:block',
        'after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:rounded-full after:transition-colors',
        'hover:after:bg-primary/50 focus-visible:after:bg-primary',
        active && 'after:bg-primary',
        className,
      )}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const start = begin(e.pointerId, e.clientX);
        if (!start) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        drag.current = start;
        setActive(true);
      }}
      onPointerMove={(e) => {
        const start = drag.current;
        if (start?.pointer !== e.pointerId) return;
        const x = e.clientX;
        const free = e.shiftKey;
        if (x !== start.x) start.moved = true;
        if (!start.moved) return;
        // One layout per frame: a pointer reports more often than the screen repaints.
        cancelFrame();
        frame.current = requestAnimationFrame(() => { frame.current = null; paint(shareAt(start, x, free)); });
      }}
      onPointerUp={(e) => {
        if (drag.current?.pointer !== e.pointerId) return;
        finish(e.clientX, e.shiftKey);
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }}
      // Capture lost without a release (window left, touch cancelled): back to where it started.
      onLostPointerCapture={() => { if (drag.current) finish(null, true); }}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const start = begin(-1, 0);
        if (!start) return;
        e.preventDefault();
        const next = shareAt(start, (e.shiftKey ? 96 : 24) * (e.key === 'ArrowRight' ? 1 : -1), true);
        paint(next);
        onCommit(next);
      }}
      onDoubleClick={() => { paint(null); onCommit(null); }}
    />
  );
}
