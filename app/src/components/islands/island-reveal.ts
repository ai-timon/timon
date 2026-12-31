'use client';

/**
 * Which docked island shows its controls, or its whole header when that hides
 * (`IslandLeaf.headerHidden`). Hidden until the pointer is on the header, the
 * keyboard reaches them, or a finger rests anywhere on the island. A popup
 * always shows its own: it is a window, moved and closed at any time.
 *
 * A store and not a state of the workspace: the pointer crosses islands all the
 * time, and each crossing would render every content again. Not a CSS `:hover`
 * either: a long press reveals from the content, a sibling of the header.
 */

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

/** What a press must last to be a long one, and may move by meanwhile. */
const HOLD_MS = 500;
const HOLD_SLACK_PX = 10;

export type IslandReveal = {
  shown: () => string | null;
  show: (id: string | null) => void;
  /** The island whose hidden header the keyboard is in: the pointer leaving another does not hide it. */
  kept: () => string | null;
  keep: (id: string | null) => void;
  subscribe: (listener: () => void) => () => void;
};

function createIslandReveal(): IslandReveal {
  let current: string | null = null;
  let kept: string | null = null;
  const listeners = new Set<() => void>();
  const emit = () => { for (const listener of [...listeners]) listener(); };
  return {
    shown: () => current,
    show: (id) => {
      if (id === current) return;
      current = id;
      emit();
    },
    kept: () => kept,
    keep: (id) => {
      if (id === kept) return;
      kept = id;
      emit();
    },
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

const nobody = () => () => {};

/** Whether the controls of `id` show. Always, without a store (a view that does not hide them). */
export function useIslandRevealed(reveal: IslandReveal | null, id: string): boolean {
  return useSyncExternalStore(reveal?.subscribe ?? nobody, () => !reveal || reveal.shown() === id || reveal.kept() === id, () => !reveal);
}

/**
 * The classes of controls that hide. Their room is kept, so nothing moves when
 * they appear, and hidden they take no press: a finger must not close a tile
 * by a button it cannot see. `focus-visible` inside, or on the title of the
 * same header (`group/head`), shows them to the keyboard.
 */
export function revealClasses(hides: boolean, shown: boolean): string {
  if (!hides) return '';
  const base = 'transition-opacity duration-150 has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:opacity-100 group-has-[:focus-visible]/head:pointer-events-auto group-has-[:focus-visible]/head:opacity-100';
  return `${base} ${shown ? 'opacity-100' : 'pointer-events-none opacity-0'}`;
}

/**
 * What a pointer must be on to show the controls of `id`: its whole header, or
 * all of an empty place, which has none.
 */
export function revealZone(id: string): { 'data-island-reveal': string } {
  return { 'data-island-reveal': id };
}

const zoneAt = (el: Element): string | null => el.closest('[data-island-reveal]')?.getAttribute('data-island-reveal') ?? null;

/**
 * Follows the pointer over the `revealZone`s of `container` (`zoneOf`, for a
 * header that is not all in one), and a finger's long press over whole islands
 * (`islandOf`); `null` while `enabled` is false.
 */
export function useIslandReveal(
  container: RefObject<HTMLElement | null>,
  enabled: boolean,
  islandOf: (el: Element) => string | null,
  zoneOf: (el: Element) => string | null = zoneAt,
): IslandReveal | null {
  const [reveal] = useState(createIslandReveal);
  const find = useRef(islandOf);
  find.current = islandOf;
  const zone = useRef(zoneOf);
  zone.current = zoneOf;
  useEffect(() => {
    const el = container.current;
    if (!enabled || !el) return undefined;
    let hold: { timer: ReturnType<typeof setTimeout>; x: number; y: number } | null = null;
    let held = false;
    const drop = () => { if (hold) clearTimeout(hold.timer); hold = null; };
    const idOf = (e: Event) => (e.target instanceof Element && el.contains(e.target) ? find.current(e.target) : null);
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      reveal.show(e.target instanceof Element ? zone.current(e.target) : null);
    };
    const leave = (e: PointerEvent) => { if (e.pointerType !== 'touch') reveal.show(null); };
    // On the document: the next touch elsewhere is a finger's way to leave.
    const down = (e: PointerEvent) => {
      drop();
      held = false;
      if (e.pointerType !== 'touch') return;
      const id = idOf(e);
      if (reveal.shown() !== id) reveal.show(null);
      if (id === null) return;
      hold = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { hold = null; held = true; reveal.show(id); }, HOLD_MS) };
    };
    const move = (e: PointerEvent) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > HOLD_SLACK_PX) drop(); };
    // The end of a long press is not a tap on what was under the finger. A
    // click of the keyboard (`detail` 0) never ends one.
    const click = (e: MouseEvent) => {
      if (!held || e.detail === 0) return;
      held = false;
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener('pointerover', over);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('click', click, true);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', drop, true);
    document.addEventListener('pointercancel', drop, true);
    return () => {
      drop();
      reveal.show(null);
      el.removeEventListener('pointerover', over);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('click', click, true);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', drop, true);
      document.removeEventListener('pointercancel', drop, true);
    };
  }, [container, enabled, reveal]);
  return enabled ? reveal : null;
}
