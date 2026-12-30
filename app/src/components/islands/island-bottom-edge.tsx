'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react';
import { t } from '@/lib/i18n';
import { ignoresMagnet } from '@/lib/island-snap';
import type { BoundaryHandle } from '@/lib/island-grid';
import type { Rect } from '@/lib/island-tree';
import { cn } from '@/lib/utils';
import { IslandLevelGuide } from './island-level-guide';

/** One arrow key, as a share of the island's height. */
const KEY_STEP = 0.1;

/**
 * The bottom edge of an island at the foot of a board. There is no gap under
 * it to drag (`IslandGutter`), so on a grid of single-card columns nothing
 * would change a height. The island is only reshaped at release: until then
 * the room it leaves is drawn over it.
 */
export function IslandBottomEdge({ rect, gap, min, others, snap, onShorten }: {
  rect: Rect;
  gap: number;
  /** The least height left to the island, and to what comes under it. */
  min: number;
  /** The other handles, to show which the edge is level with. */
  others: readonly BoundaryHandle[];
  /** The magnet: a share of its height, and the least one, to the share it sticks to. */
  snap: (share: number, least: number) => number;
  /** The share of its height the island keeps. */
  onShorten: (share: number) => void;
}): ReactElement | null {
  const drag = useRef<{ start: number; height: number | null } | null>(null);
  const [kept, setKept] = useState<number | null>(null);
  const most = rect.height - min - gap;
  if (most < min) return null;

  // A share counts the tile with its gap (`childLength`).
  const whole = rect.height + gap;
  const heightAt = (e: PointerEvent, start: number): number | null => {
    const wanted = rect.height + e.clientY - start;
    // Barely moved: a press on the edge is not a gesture.
    if (wanted > rect.height - 12) return null;
    const height = Math.min(most, Math.max(min, wanted));
    return ignoresMagnet(e) ? height : snap((height + gap) / whole, (min + gap) / whole) * whole - gap;
  };
  const shorten = (height: number) => onShorten((height + gap) / whole);
  const end = (apply: boolean) => {
    // The place shown, not the pointer's: a key let go with the button must not move it.
    const height = drag.current?.height ?? null;
    drag.current = null;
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
      {kept !== null && <IslandLevelGuide dir="column" edge={{ x: rect.x, y: rect.y + kept, width: rect.width, height: gap }} others={others} />}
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
          drag.current = { start: e.clientY, height: null };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          drag.current.height = heightAt(e, drag.current.start);
          setKept(drag.current.height);
        }}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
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
