'use client';

/**
 * An island moved by its title or its grip (`docs/ISLAND-WORKSPACE.md` §12).
 *
 * A pointer gesture, not an HTML5 drag. A docked island stays in the grid
 * while an outline of it follows the pointer, small enough to see what it goes
 * over: the middle of a tile trades places with it, its title bar stacks the
 * two, an edge splits that tile, a border of the page spans it
 * (`tileMoveTargetAt`). With Alt held it opens as a popup where it is let go,
 * the only way a drag makes one.
 *
 * A popup follows the pointer itself, and docks by the same places; over the
 * middle of a tile it stays the popup it is.
 */

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { setIslandWindowMoving } from '@/lib/island-drag';
import { sameDropTarget, type IslandDropRefusal, type IslandDropTarget, type ResolvedContent } from '@/lib/island-drop';
import { planTileDrop, tileMoveTargetAt } from '@/lib/island-slot';
import {
  clampFloatRect,
  floatLeaf,
  floatOf,
  floatRectAt,
  type IslandContent,
  type IslandLayout,
  type IslandResult,
  type IslandTree,
  type Rect,
} from '@/lib/island-tree';
import { tabIndexIn } from './island-tab-handles';

/** The pointer must travel this far before a press on the handle becomes a move: a click stays a click. */
export const WINDOW_MOVE_THRESHOLD = 4;
/**
 * And this far before it can dock: the title of an island at the top of the
 * page already sits near an edge, and nudging it must not dock it elsewhere.
 */
const WINDOW_DOCK_TRAVEL = 48;
/** The outline of a tile, in pixels: the tiles it may trade with stay in view. */
const TILE_OUTLINE = { width: 280, height: 160 };

export type IslandWindowMove = {
  leafId: string;
  /** Where it goes on release, drawn; `null` = it stays where it is. */
  target: IslandDropTarget | null;
  /** Why that place cannot be taken (too many levels of splits): said rather than swapped for another. */
  refused: IslandDropRefusal | null;
  /** The outline of a docked island, in the workspace's coordinates. */
  outline: Rect | null;
  /**
   * How far the pointer took the popup past the workspace, in pixels. The tree
   * keeps it inside (`clampFloatRect`); the popup is painted shifted by this,
   * so it keeps following the pointer up to the screen's border, and settles
   * back inside on release.
   */
  shift: { x: number; y: number } | null;
};

type Box = Rect;

export function useIslandWindowMove({
  container,
  treeRef,
  layoutRef,
  box,
  apply,
  resolve,
  headerOf,
  onDocked,
}: {
  container: RefObject<HTMLDivElement | null>;
  treeRef: { readonly current: IslandTree };
  layoutRef: { readonly current: IslandLayout | null };
  box: Box;
  apply: (op: (current: IslandTree) => IslandResult, persist?: boolean, force?: boolean) => IslandResult;
  resolve: (content: IslandContent) => ResolvedContent | null;
  /** The title bar of an island, which stacks what is dropped on it. */
  headerOf: (leafId: string) => number;
  /** Told once a move docked the island, with the tree as it was before. */
  onDocked: (leafId: string, target: IslandDropTarget, before: IslandTree) => void;
}): { state: IslandWindowMove | null; start: (e: ReactPointerEvent<HTMLElement>, leafId: string) => void } {
  const [state, setState] = useState<IslandWindowMove | null>(null);
  const boxRef = useRef(box);
  boxRef.current = box;
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const resolveRef = useRef(resolve);
  resolveRef.current = resolve;
  const headerRef = useRef(headerOf);
  headerRef.current = headerOf;
  const onDockedRef = useRef(onDocked);
  onDockedRef.current = onDocked;
  const cleanup = useRef<(() => void) | null>(null);
  // Unmounted in mid-move: the listeners go, and whatever sits above the DOM comes back.
  useEffect(() => () => { cleanup.current?.(); }, []);

  const start = useCallback((e: ReactPointerEvent<HTMLElement>, leafId: string) => {
    if (e.button !== 0) return;
    // A press on a button of the header (close, ⋯, a tab) is not the start of a move.
    if ((e.target as Element).closest('button, a, input, [role="tab"]')) return;
    const layout = layoutRef.current;
    const placed = layout?.islands[leafId];
    const frame = container.current;
    if (!placed || !frame) return;
    e.preventDefault();
    cleanup.current?.();
    const handle = e.currentTarget;
    handle.setPointerCapture?.(e.pointerId);
    const startTree = treeRef.current;
    const origin = frame.getBoundingClientRect();
    const tile = !floatOf(startTree, leafId);
    const width = Math.min(placed.width, tile ? TILE_OUTLINE.width : placed.width);
    const height = Math.min(placed.height, tile ? TILE_OUTLINE.height : placed.height);
    // The point of the header under the pointer stays under it, scaled with a narrower outline.
    const grabX = (e.clientX - origin.left - placed.x) * (width / Math.max(1, placed.width));
    const grabY = Math.min(e.clientY - origin.top - placed.y, height);
    const from = { x: e.clientX, y: e.clientY };
    let started = false;
    let travelled = false;
    let target: IslandDropTarget | null = null;

    const refusalOf = (t: IslandDropTarget) => planTileDrop(treeRef.current, { kind: 'island', islandId: leafId }, t, resolveRef.current).refused;
    const targetAt = (ev: PointerEvent): IslandDropTarget | null => {
      const layout = layoutRef.current;
      travelled ||= Math.hypot(ev.clientX - from.x, ev.clientY - from.y) >= WINDOW_DOCK_TRAVEL;
      if (!layout || !travelled) return null;
      const box = boxRef.current;
      const x = ev.clientX - origin.left;
      const y = ev.clientY - origin.top;
      if (tile && ev.altKey) return { kind: 'float', rect: floatRectAt((x - box.x) / box.width, (y - box.y) / box.height) };
      const popups = new Set((treeRef.current.floats ?? []).map((f) => f.leaf.id));
      const bars = { headerOf: headerRef.current, tabIndexAt: tabIndexIn(frame, origin.left) };
      const aimed = tileMoveTargetAt(layout, box, x, y, treeRef.current, popups, !tile, bars);
      return aimed && refusalOf(aimed) !== 'self' ? aimed : null;
    };
    const move = (ev: PointerEvent) => {
      if (!started) {
        if (Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < WINDOW_MOVE_THRESHOLD) return;
        started = true;
        setIslandWindowMoving(true);
      }
      const box = boxRef.current;
      if (box.width <= 0 || box.height <= 0) return;
      const left = ev.clientX - origin.left - grabX;
      const top = ev.clientY - origin.top - grabY;
      let outline: Rect | null = null;
      let shift: { x: number; y: number } | null = null;
      if (tile) {
        // Kept in the grid: past it, it would give the page scrollbars.
        const inside = (at: number, start: number, room: number) => Math.max(start, Math.min(at, start + room));
        outline = { x: inside(left, box.x, box.width - width), y: inside(top, box.y, box.height - height), width, height };
      } else {
        const rect = { x: (left - box.x) / box.width, y: (top - box.y) / box.height, width: width / box.width, height: height / box.height };
        applyRef.current((tr) => floatLeaf(tr, leafId, rect), false);
        const kept = clampFloatRect(rect);
        const x = Math.round(left - (box.x + kept.x * box.width));
        const y = Math.round(top - (box.y + kept.y * box.height));
        shift = x !== 0 || y !== 0 ? { x, y } : null;
      }
      target = targetAt(ev);
      const next = target;
      const refused = next && refusalOf(next);
      setState((old) => (old && sameDropTarget(old.target, next) && old.refused === refused && !outline && !old.outline && sameShift(old.shift, shift)
        ? old
        : { leafId, target: next, refused, outline, shift }));
    };
    const finish = (commit: boolean) => {
      cleanup.current?.();
      if (!started) return;
      if (!commit) {
        applyRef.current(() => ({ tree: startTree, refused: null }), true, true);
        return;
      }
      if (target) {
        const before = treeRef.current;
        const done = planTileDrop(before, { kind: 'island', islandId: leafId }, target, resolveRef.current);
        if (!done.refused) {
          applyRef.current(() => ({ tree: done.tree, refused: null }));
          onDockedRef.current(leafId, target, before);
          return;
        }
      }
      // A popup left where it is: written once, now that the gesture is over.
      if (!tile) applyRef.current((tr) => ({ tree: tr, refused: null }), true, true);
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      finish(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key, true);
    cleanup.current = () => {
      cleanup.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key, true);
      if (handle.isConnected && handle.hasPointerCapture?.(e.pointerId)) handle.releasePointerCapture(e.pointerId);
      setIslandWindowMoving(false);
      setState(null);
    };
  }, [container, treeRef, layoutRef]);

  return { state, start };
}

function sameShift(a: { x: number; y: number } | null, b: { x: number; y: number } | null): boolean {
  return a === b || (!!a && !!b && a.x === b.x && a.y === b.y);
}
