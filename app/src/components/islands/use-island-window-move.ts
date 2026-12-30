'use client';

/**
 * An island moved by its title or its grip (`docs/ISLAND-WORKSPACE.md` §12).
 *
 * A pointer gesture, not an HTML5 drag. A docked island stays in the grid
 * while an outline of it follows the pointer, small enough to see what it goes
 * over: its title bar and the upper half of its middle stack the two, the lower
 * half trades places with it, an edge splits that tile, a border of the page
 * spans it (`tileMoveTargetAt`). With Alt held it opens as a popup where it is
 * let go, the only way a drag makes one.
 *
 * A popup follows the pointer itself and stays where it is let go, whatever
 * lies under it. Only with Shift held does it look for a place to dock, the
 * same ones; the whole middle of a tile stacks it, and over the middle of the
 * page it stays the popup it is.
 *
 * An island made of widgets goes back into a column of the page as well
 * (`column-drop.ts`).
 *
 * A column of the page moves the same way from its own handle, before it is
 * an island at all: the stage has it as a tile (`lib/page-columns.ts`).
 */

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { setIslandWindowMoving } from '@/lib/island-drag';
import { sameDropTarget, type IslandDragSource, type IslandDropRefusal, type IslandDropTarget } from '@/lib/island-drop';
import { tileMoveTargetAt } from '@/lib/island-slot';
import {
  clampFloatRect,
  floatLeaf,
  floatOf,
  floatRectAt,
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
  /**
   * What the header of a moved popup says about docking: the key to hold, then,
   * once held, where to go. `null` = nothing: a place is drawn and speaks for
   * itself, a docked island needs no key, a finger has none to hold.
   */
  hint: 'key' | 'edge' | null;
};

/** What a gesture looks at: tiles, where they are, and where that is on screen. */
export type IslandStage = {
  tree: IslandTree;
  layout: IslandLayout;
  box: Rect & { gap: number };
  /** The point of the screen the rectangles are counted from. */
  origin: { left: number; top: number };
  /** The page paints alone: nothing on screen is positioned over these rectangles. */
  alone: boolean;
};

/** Where a gesture lands at a point of the screen, given what the tiles alone answer (`aimAtColumns`). */
export type IslandAim = (
  source: IslandDragSource, stage: IslandStage, clientX: number, clientY: number, tiles: () => IslandDropTarget | null,
) => IslandDropTarget | null;

/** What a move reads of the pointer, kept to look again when only a key changed. */
type PointerAt = Pick<PointerEvent, 'clientX' | 'clientY' | 'altKey' | 'shiftKey'>;

export function useIslandWindowMove({
  container,
  treeRef,
  stageOf,
  apply,
  refusalOf,
  drop,
  headerOf,
  aim,
}: {
  container: RefObject<HTMLDivElement | null>;
  treeRef: { readonly current: IslandTree };
  stageOf: (source: IslandDragSource) => IslandStage | null;
  apply: (op: (current: IslandTree) => IslandResult, persist?: boolean, force?: boolean) => IslandResult;
  refusalOf: (source: IslandDragSource, target: IslandDropTarget) => IslandDropRefusal | null;
  /** Docks the island, and says so; `false` when it could not be. */
  drop: (leafId: string, target: IslandDropTarget) => boolean;
  /** The title bar of an island, which stacks what is dropped on it. */
  headerOf: (leafId: string) => number;
  /** The columns of the page first, then what the tiles answer. */
  aim: IslandAim;
}): { state: IslandWindowMove | null; start: (e: ReactPointerEvent<HTMLElement>, leafId: string, fromButton?: boolean) => void } {
  const [state, setState] = useState<IslandWindowMove | null>(null);
  const stageRef = useRef(stageOf);
  stageRef.current = stageOf;
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const refusalRef = useRef(refusalOf);
  refusalRef.current = refusalOf;
  const headerRef = useRef(headerOf);
  headerRef.current = headerOf;
  const aimRef = useRef(aim);
  aimRef.current = aim;
  const dropRef = useRef(drop);
  dropRef.current = drop;
  const cleanup = useRef<(() => void) | null>(null);
  // Unmounted in mid-move: the listeners go, and whatever sits above the DOM comes back.
  useEffect(() => () => { cleanup.current?.(); }, []);

  /** `fromButton`: the handle is a button of its own (a column's tab), whose click still does what it does. */
  const start = useCallback((e: ReactPointerEvent<HTMLElement>, leafId: string, fromButton = false) => {
    if (e.button !== 0) return;
    // A press on a button of the header (close, ⋯, a tab) is not the start of a move.
    if (!fromButton && (e.target as Element).closest('button, a, input, [role="tab"]')) return;
    const source: IslandDragSource = { kind: 'island', islandId: leafId };
    const stage = stageRef.current(source);
    const placed = stage?.layout.islands[leafId];
    const frame = container.current;
    if (!stage || !placed || !frame) return;
    if (!fromButton) e.preventDefault();
    cleanup.current?.();
    const handle = e.currentTarget;
    const { pointerId } = e;
    // Taken at once, the pointer would send the click of a mere press to the handle rather than to the tab under it.
    if (!fromButton) handle.setPointerCapture?.(pointerId);
    const startTree = treeRef.current;
    const { origin } = stage;
    const tile = !floatOf(startTree, leafId);
    const hinted = !tile && e.pointerType !== 'touch';
    const width = Math.min(placed.width, tile ? TILE_OUTLINE.width : placed.width);
    const height = Math.min(placed.height, tile ? TILE_OUTLINE.height : placed.height);
    // The point of the header under the pointer stays under it, scaled with a narrower outline.
    const grabX = (e.clientX - origin.left - placed.x) * (width / Math.max(1, placed.width));
    const grabY = Math.min(e.clientY - origin.top - placed.y, height);
    const from = { x: e.clientX, y: e.clientY };
    let started = false;
    let travelled = false;
    let target: IslandDropTarget | null = null;
    let last: PointerAt | null = null;

    const refusalOf = (t: IslandDropTarget) => refusalRef.current(source, t);
    const targetAt = (ev: PointerAt): IslandDropTarget | null => {
      const stage = stageRef.current(source);
      travelled ||= Math.hypot(ev.clientX - from.x, ev.clientY - from.y) >= WINDOW_DOCK_TRAVEL;
      if (!stage || !travelled) return null;
      // A popup is moved for its own sake: it docks on purpose only.
      if (!tile && !ev.shiftKey) return null;
      const { box, layout } = stage;
      const x = ev.clientX - origin.left;
      const y = ev.clientY - origin.top;
      if (tile && ev.altKey) return { kind: 'float', rect: floatRectAt((x - box.x) / box.width, (y - box.y) / box.height) };
      const popups = new Set((stage.tree.floats ?? []).map((f) => f.leaf.id));
      const bars = { headerOf: headerRef.current, tabIndexAt: tabIndexIn(frame, origin.left) };
      const aimed = aimRef.current(source, stage, ev.clientX, ev.clientY, () => tileMoveTargetAt(layout, box, x, y, stage.tree, popups, !tile, bars));
      return aimed && refusalOf(aimed) !== 'self' ? aimed : null;
    };
    const move = (ev: PointerAt) => {
      last = { clientX: ev.clientX, clientY: ev.clientY, altKey: ev.altKey, shiftKey: ev.shiftKey };
      if (!started) {
        if (Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < WINDOW_MOVE_THRESHOLD) return;
        started = true;
        if (fromButton && handle.isConnected) handle.setPointerCapture?.(pointerId);
        setIslandWindowMoving(true);
      }
      const box = stageRef.current(source)?.box;
      if (!box || box.width <= 0 || box.height <= 0) return;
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
      const hint = !hinted || next ? null : ev.shiftKey ? 'edge' : 'key';
      setState((old) => (old && sameDropTarget(old.target, next) && old.refused === refused && !outline && !old.outline && sameShift(old.shift, shift) && old.hint === hint
        ? old
        : { leafId, target: next, refused, outline, shift, hint }));
    };
    const finish = (commit: boolean) => {
      cleanup.current?.();
      if (!started) return;
      if (fromButton) swallowClick();
      if (!commit) {
        // Only a popup moved in the tree on the way.
        if (!tile) applyRef.current(() => ({ tree: startTree, refused: null }), true, true);
        return;
      }
      if (target && dropRef.current(leafId, target)) return;
      // A popup left where it is: written once, now that the gesture is over.
      if (!tile) applyRef.current((tr) => ({ tree: tr, refused: null }), true, true);
    };
    const up = (ev: PointerEvent) => {
      // The release has the last word: a Shift let go while another window had the keyboard was never heard.
      if (!tile && !ev.shiftKey) target = null;
      finish(true);
    };
    const cancel = () => finish(false);
    // Shift pressed or let go with the pointer still: the place shows or goes at once.
    const shiftChanged = (ev: KeyboardEvent) => {
      if (ev.key === 'Shift' && !ev.repeat && !tile && started && last) move({ ...last, shiftKey: ev.type === 'keydown' });
    };
    const key = (ev: KeyboardEvent) => {
      shiftChanged(ev);
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopPropagation();
      finish(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', shiftChanged, true);
    cleanup.current = () => {
      cleanup.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', shiftChanged, true);
      if (handle.isConnected && handle.hasPointerCapture?.(pointerId)) handle.releasePointerCapture(pointerId);
      setIslandWindowMoving(false);
      setState(null);
    };
  }, [container, treeRef]);

  return { state, start };
}

/** The click the browser makes of the release that ended a move: it is not one on the handle. */
function swallowClick(): void {
  const stop = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, true), 0);
}

function sameShift(a: { x: number; y: number } | null, b: { x: number; y: number } | null): boolean {
  return a === b || (!!a && !!b && a.x === b.x && a.y === b.y);
}
