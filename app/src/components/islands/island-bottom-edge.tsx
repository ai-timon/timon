'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react';
import { t } from '@/lib/i18n';
import type { Rect } from '@/lib/island-tree';
import { cn } from '@/lib/utils';

/** One arrow key, as a share of the island's height. */
const KEY_STEP = 0.1;

/**
 * The bottom edge of an island at the foot of a board. There is no gap under
 * it to drag (`IslandGutter`), so on a grid of single-card columns nothing
 * would change a height. The island is only reshaped at release: until then
 * the room it leaves is drawn over it.
 */
export function IslandBottomEdge({ rect, gap, min, onShorten }: {
  rect: Rect;
  gap: number;
  /** The least height left to the island, and to what comes under it. */
  min: number;
  /** The share of its height the island keeps. */
  onShorten: (share: number) => void;
}): ReactElement | null {
  const start = useRef<number | null>(null);
  const [kept, setKept] = useState<number | null>(null);
  const most = rect.height - min - gap;
  if (most < min) return null;

  const heightAt = (e: PointerEvent): number | null => {
    if (start.current === null) return null;
    const wanted = rect.height + e.clientY - start.current;
    // Barely moved: a press on the edge is not a gesture.
    return wanted > rect.height - 12 ? null : Math.min(most, Math.max(min, wanted));
  };
  const shorten = (height: number) => onShorten((height + gap / 2) / rect.height);
  const end = (e: PointerEvent, apply: boolean) => {
    const height = heightAt(e);
    start.current = null;
    setKept(null);
    if (apply && height !== null) shorten(height);
  };
  return (
    <>
      {kept !== null && (
        <div
          aria-hidden
          className="pointer-events-none absolute z-20 rounded-[var(--timon-island-radius)] bg-primary/15 backdrop-blur-sm"
          style={{ left: rect.x, top: rect.y + kept + gap, width: rect.width, height: rect.height - kept - gap }}
        />
      )}
      <div
        role="separator"
        data-island-bottom-edge=""
        aria-orientation="horizontal"
        aria-label={t('islands.resize')}
        aria-valuenow={100}
        aria-valuemin={0}
        aria-valuemax={100}
        tabIndex={0}
        className="group absolute z-20 cursor-row-resize touch-none outline-none"
        style={{ left: rect.x, top: rect.y + rect.height - 4, width: rect.width, height: 10 }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          start.current = e.clientY;
        }}
        onPointerMove={(e) => { if (start.current !== null) setKept(heightAt(e)); }}
        onPointerUp={(e) => end(e, true)}
        onPointerCancel={(e) => end(e, false)}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key !== 'ArrowUp') return;
          e.preventDefault();
          shorten(Math.min(most, Math.max(min, rect.height * (1 - KEY_STEP))));
        }}
      >
        <span
          aria-hidden
          className={cn(
            'absolute left-1/2 top-1/2 h-1.5 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100',
            kept !== null && 'opacity-100',
          )}
        />
      </div>
    </>
  );
}
