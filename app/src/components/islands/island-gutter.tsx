'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react';
import { t } from '@/lib/i18n';
import {
  atBoundary, grabBoundary, grabLine, lineRect, together, type BoundaryHandle, type GridStage, type IslandBoundary, type LineCrossing, type LineGrab,
} from '@/lib/island-grid';
import { ignoresMagnet } from '@/lib/island-snap';
import { equalizeAt, type IslandResult, type IslandSplit, type IslandTree } from '@/lib/island-tree';
import { cn } from '@/lib/utils';
import { IslandLevelGuide } from './island-level-guide';

type Dir = IslandSplit['dir'];
type Apply = (op: (tree: IslandTree) => IslandResult, persist?: boolean, force?: boolean) => IslandResult;

/** Keyboard steps of a gutter, as fractions of the split (§11). */
const KEY_STEP = 0.02;
const KEY_STEP_LARGE = 0.1;
/** Under it a press is not a drag yet: the magnet would move the edge on a mere click. */
const DRAG_START_PX = 3;
/** Both lines of a crossing. */
const BOTH: readonly Dir[] = ['row', 'column'];
/** Held, the other side of a page of three columns moves in mirror. */
const mirrors = (e: { ctrlKey: boolean; metaKey: boolean }): boolean => e.ctrlKey || e.metaKey;
/** How far around a crossing the pointer takes it: the gap alone is too small to aim at. */
const CROSSING_REACH_PX = 5;

const ARROWS: Record<string, { dir: Dir; sign: 1 | -1 } | undefined> = {
  ArrowLeft: { dir: 'row', sign: -1 },
  ArrowRight: { dir: 'row', sign: 1 },
  ArrowUp: { dir: 'column', sign: -1 },
  ArrowDown: { dir: 'column', sign: 1 },
};

/** One line in hand during a gesture, and where the pointer last left it. */
type HeldLine = { dir: Dir; line: LineGrab; op: ReturnType<LineGrab['op']> | null };

/**
 * The lines followed by the pointer: one for a gap, both for a crossing. `dirs`
 * is the way their splits run: a `row` boundary moves sideways. Each line
 * leaves its place on its own first pixels, so a drag straight down does not
 * hand the other one to the magnet; from there they move together.
 */
function useLineDrag(dirs: readonly Dir[], grab: (dir: Dir) => LineGrab | null, apply: Apply, onHold?: (held: boolean) => void) {
  const drag = useRef<{ x: number; y: number; held: HeldLine[] } | null>(null);
  const [pressed, setPressed] = useState(false);

  const end = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setPressed(false);
    onHold?.(false);
    // One write per gesture, at release.
    const ops = d.held.flatMap(({ op }) => op ?? []);
    if (ops.length > 0) apply(together(ops), true, true);
  };
  return {
    pressed,
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, held: [] };
        setPressed(true);
        onHold?.(true);
      },
      onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
        const d = drag.current;
        if (!d) return;
        const moved: Record<Dir, number> = { row: e.clientX - d.x, column: e.clientY - d.y };
        for (const dir of dirs) {
          if (Math.abs(moved[dir]) < DRAG_START_PX || d.held.some((held) => held.dir === dir)) continue;
          const line = grab(dir);
          if (line) d.held.push({ dir, line, op: null });
        }
        if (d.held.length === 0) return;
        // A grid already turned by this gesture may have no mirror left: the boundary then moves alone.
        for (const mirrored of mirrors(e) && d.held.some(({ line }) => line.mirror) ? [true, false] : [false]) {
          const ops = d.held.map(({ dir, line }) => {
            const way = (mirrored && line.mirror) || line;
            return way.op(way.hold(moved[dir], ignoresMagnet(e)));
          });
          if (apply(together(ops), false).refused) continue;
          d.held.forEach((held, i) => { held.op = ops[i]!; });
          break;
        }
      },
      onPointerUp: end,
      onPointerCancel: end,
    },
  };
}

/** One keyboard step of a line, freely: the magnet would swallow a small one. */
function step(line: LineGrab | null, share: number, apply: Apply, mirror = false): void {
  const way = mirror ? line?.mirror ?? line : line;
  if (line && way) apply(way.op(way.hold(share * line.whole, true)));
}

/**
 * The gap between two neighbours, or the portion of it that is theirs in a
 * grid, and the handle that moves their boundary. Nothing at rest; under the
 * pointer or while dragging, a centred grip and a primary line that dissolves
 * at both ends — never a permanent line (rule 16) — as long as what will move.
 * It sticks to the known shares and to the other tiles' boundaries
 * (`lib/island-snap.ts`); Alt or Shift drags it freely. On a page of exactly
 * three columns, Ctrl (⌘ on a Mac) moves the other side in mirror.
 */
export function IslandGutter({ handle, tree, stage, apply, others, onHold }: {
  handle: BoundaryHandle;
  tree: IslandTree;
  stage: GridStage;
  apply: Apply;
  /** Every handle, to show which this one is level with. */
  others: readonly BoundaryHandle[];
  /** Told what is being dragged, then `null` at release. */
  onHold: (held: IslandBoundary | null) => void;
}): ReactElement {
  const { boundary, dir, rect } = handle;
  const row = dir === 'row';
  const grab = () => grabBoundary(tree, boundary, stage);
  const { pressed, handlers } = useLineDrag([dir], grab, apply, (held) => onHold(held ? boundary : null));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const arrow = ARROWS[e.key];
    let share: number | null = null;
    if (arrow?.dir === dir) share = arrow.sign * (e.shiftKey ? KEY_STEP_LARGE : KEY_STEP);
    else if (e.key === 'Home') share = -1;
    else if (e.key === 'End') share = 1;
    if (share === null) return;
    e.preventDefault();
    step(grab(), share, apply, mirrors(e));
  };
  return (
    <>
      {pressed && <IslandLevelGuide dir={dir} edge={rect} others={others} />}
      <div
        role="separator"
        aria-orientation={row ? 'vertical' : 'horizontal'}
        aria-label={t('islands.resize')}
        aria-valuenow={Math.round(handle.share * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        tabIndex={0}
        {...handlers}
        onDoubleClick={() => { if (grab()) apply((current) => atBoundary(current, boundary, equalizeAt)); }}
        onKeyDown={onKeyDown}
        className={cn('group absolute z-10 touch-none outline-none', row ? 'cursor-col-resize' : 'cursor-row-resize')}
        style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
      >
        <span
          aria-hidden
          className={cn(
            'absolute rounded-full bg-primary/70 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100',
            row ? 'timon-fade-ends-y inset-y-0 left-1/2 w-0.5 -translate-x-1/2' : 'timon-fade-ends-x inset-x-0 top-1/2 h-0.5 -translate-y-1/2',
            pressed && 'opacity-100',
          )}
        />
        <span
          aria-hidden
          className={cn(
            'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100',
            row ? 'h-10 w-1.5' : 'h-1.5 w-10',
            pressed && 'opacity-100',
          )}
        />
      </div>
    </>
  );
}

/**
 * Where two lines of a grid cross. The gaps around it move one tile's side
 * each; from here both whole lines follow the pointer, in every direction, and
 * the four tiles around it with them. An arrow key moves the line of its own
 * direction. Under the pointer both show at their full length: that is what is
 * about to move.
 */
export function IslandCrossing({ crossing, tree, stage, apply, others }: {
  crossing: LineCrossing;
  tree: IslandTree;
  stage: GridStage;
  apply: Apply;
  others: readonly BoundaryHandle[];
}): ReactElement {
  const { rect, lines } = crossing;
  const grab = (dir: Dir) => grabLine(tree, lines[dir], stage);
  const { pressed, handlers } = useLineDrag(BOTH, grab, apply);
  const spans = { row: lineRect(lines.row), column: lineRect(lines.column) };
  const left = rect.x - CROSSING_REACH_PX;
  const top = rect.y - CROSSING_REACH_PX;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const arrow = ARROWS[e.key];
    if (!arrow) return;
    e.preventDefault();
    step(grab(arrow.dir), arrow.sign * (e.shiftKey ? KEY_STEP_LARGE : KEY_STEP), apply);
  };
  const shown = pressed ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100';
  return (
    <>
      {pressed && BOTH.map((dir) => <IslandLevelGuide key={dir} dir={dir} edge={spans[dir]} others={others} />)}
      <div
        role="group"
        data-island-crossing=""
        aria-label={t('islands.resizeLine')}
        title={t('islands.resizeLine')}
        tabIndex={0}
        {...handlers}
        onKeyDown={onKeyDown}
        className="group absolute z-10 cursor-move touch-none outline-none"
        style={{ left, top, width: rect.width + 2 * CROSSING_REACH_PX, height: rect.height + 2 * CROSSING_REACH_PX }}
      >
        <span
          aria-hidden
          className={cn('timon-fade-ends-y pointer-events-none absolute w-0.5 -translate-x-1/2 rounded-full bg-primary/70 transition-opacity', shown)}
          style={{ left: spans.row.x + spans.row.width / 2 - left, top: spans.row.y - top, height: spans.row.height }}
        />
        <span
          aria-hidden
          className={cn('timon-fade-ends-x pointer-events-none absolute h-0.5 -translate-y-1/2 rounded-full bg-primary/70 transition-opacity', shown)}
          style={{ left: spans.column.x - left, top: spans.column.y + spans.column.height / 2 - top, width: spans.column.width }}
        />
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-sm transition-opacity',
            shown,
          )}
        />
      </div>
    </>
  );
}
