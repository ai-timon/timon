'use client';

/**
 * A sideways swipe that turns the tabs piled up on a phone, or the pages of a
 * chat and its columns, the content under the finger. It only takes a touch
 * nobody else has a use for:
 *
 * - the first pixels decide: a move more vertical than sideways is left to the
 *   browser for good, so a page never scrolls and turns at once. One in between
 *   (a thumb draws an arc) is held until it says which it is;
 * - a touch that starts in something that scrolls sideways, in a field, or on
 *   an element that says it handles sideways moves itself (`touch-action`: a
 *   slider, a canvas, a chart, a drawer) is not a turn;
 * - nor is one that starts against the screen's edges (the system's Back), a
 *   held press (a text selection, a menu, a drag) or a second finger.
 *
 * Native listeners, not React's: the browser takes a sideways move for its own
 * (the history, on Android) unless `touchmove` is refused, and React listens
 * to it passively. The first move it takes is lost for good, the next ones
 * cannot be refused: `SWIPE_AREA` has the stylesheet keep it from panning
 * sideways there at all, and from turning an overscroll into a Back. The
 * system's own gesture from the edge of the screen is out of a page's reach.
 */

import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Kept for the system's Back gesture, on both sides of the screen (px). No
 * wider: a thumb starts its swipe close to the edge, and a touch the system
 * does take ends in a `touchcancel`, which turns nothing.
 */
export const SWIPE_EDGE = 20;
/** Below it a move says nothing yet (px). */
const SLOP = 8;
/** How much more sideways than vertical a move has to be. */
const SIDEWAYS = 1.2;
/** A finger that rested this long before moving is holding, not swiping (ms). */
const HOLD_MS = 500;
/** Content wider than its box by less than this has nothing to show sideways (px). */
const SCROLL_ROOM = 12;
/** What turns the tab: a quarter of the screen, or a flick (px/ms) of a few pixels. */
const TURN_SHARE = 0.25;
const FLICK_SPEED = 0.35;
const FLICK_MIN = 24;
/** The last moves, which make the speed: two events alone may repeat one position (ms). */
const TRAIL_MS = 100;
const SLIDE: KeyframeAnimationOptions = { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

/** What a finger moves sideways in a field: the caret, the value, the text itself. */
const FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], [role="scrollbar"], video, audio';

/** Marks the area a swipe turns, while it does: `globals.css` keeps the browser's own sideways moves out of it. */
export const SWIPE_AREA = { 'data-swipe-area': '' } as const;

/** What that stylesheet gives a `touch-action` for the swipe itself: it is no claim on the move. */
const OURS = '[data-swipe-area], [data-swipe-page], [data-island-tab], [data-chat-thread]';

/** Whether something between the touch and the workspace has its own use for a sideways move. */
export function takesSideways(path: readonly EventTarget[], area: Element): boolean {
  for (const node of path) {
    if (node === area) return false;
    // A plugin may paint in a shadow tree, whose root is no element.
    if (!(node instanceof Element)) continue;
    if (node.matches(FIELD)) return true;
    const style = getComputedStyle(node);
    if (style.touchAction && style.touchAction !== 'auto' && style.touchAction !== 'manipulation' && !node.matches(OURS)) return true;
    if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && node.scrollWidth > node.clientWidth + SCROLL_ROOM) return true;
  }
  return false;
}

/**
 * Which neighbour a released swipe shows: 1 the next tab (the finger went
 * left), -1 the previous one, 0 when it was too short or came back.
 */
export function swipeTurn(dx: number, speed: number, width: number): -1 | 0 | 1 {
  const flick = Math.abs(speed) >= FLICK_SPEED;
  // The finger was on its way back when it left the screen.
  if (flick && Math.sign(speed) !== Math.sign(dx)) return 0;
  if (Math.abs(dx) < (flick ? FLICK_MIN : width * TURN_SHARE)) return 0;
  return dx < 0 ? 1 : -1;
}

type Press = {
  id: number;
  x: number;
  y: number;
  at: number;
  target: EventTarget | null;
  /** The content that follows the finger, once the move is known to be a swipe. */
  content: HTMLElement | null;
  dx: number;
  /** Where the finger was of late: its speed when it leaves the screen. */
  trail: Array<{ at: number; dx: number }>;
};

/** Marks what a swipe turns, among the children of its area; `data-island-tab` does too. The hidden ones are `inert`. */
export const SWIPE_PAGE = { 'data-swipe-page': '' } as const;

const contentOf = (area: HTMLElement): HTMLElement | null =>
  Array.from(area.children).find((el): el is HTMLElement => el instanceof HTMLElement
    && (el.hasAttribute('data-island-tab') || el.hasAttribute('data-swipe-page')) && !el.hasAttribute('inert')) ?? null;

/** Past the last page the content still answers the finger, without following it. */
const HELD_BACK = 0.25;

/** The touches an area inside another one already follows: a chat with its columns, opened among the cards of a board. */
const taken = new WeakSet<Event>();

const stillMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useTabSwipe(area: RefObject<HTMLElement | null>, { enabled, shown, onTurn, canTurn }: {
  enabled: boolean;
  /** The tab on screen: the one a turn brings slides in when it changes. */
  shown: string;
  onTurn: (step: 1 | -1) => void;
  /** Whether there is a neighbour on that side; absent, there always is one. */
  canTurn?: (step: 1 | -1) => boolean;
}): void {
  const turn = useRef(onTurn);
  turn.current = onTurn;
  const leads = useRef(canTurn);
  leads.current = canTurn;
  /** Where the next content slides in from, `null` for a tab picked by other means. */
  const entersFrom = useRef<number | null>(null);
  const sliding = useRef<Animation | null>(null);
  const slide = useRef((el: HTMLElement | null, from: number) => {
    if (!el || from === 0 || typeof el.animate !== 'function' || stillMotion()) return;
    sliding.current = el.animate([{ transform: `translateX(${from}px)` }, { transform: 'none' }], SLIDE);
  });

  useLayoutEffect(() => {
    const from = entersFrom.current;
    entersFrom.current = null;
    if (from !== null && area.current) slide.current(contentOf(area.current), from);
  }, [area, shown]);

  useEffect(() => {
    const el = area.current;
    if (!enabled || !el) return undefined;
    let press: Press | null = null;

    // A thread repainted under the finger takes the touched node away, and the
    // rest of the touch with it: the node itself is listened to as well.
    const orphaned = (e: TouchEvent) => { if (press && press.target instanceof Node && !press.target.isConnected) follow(e); };
    const follow = (e: TouchEvent) => (e.type === 'touchmove' ? onMove(e) : onEnd(e));
    const watch = (target: EventTarget | null, on: boolean) => {
      for (const type of ['touchmove', 'touchend', 'touchcancel'] as const) {
        if (on) target?.addEventListener(type, orphaned as EventListener, { passive: false });
        else target?.removeEventListener(type, orphaned as EventListener);
      }
    };

    /** Lets the touch go. The content goes back to its place, unless a turn replaces it. */
    const release = (turned = false): void => {
      const { content, dx, target } = press ?? {};
      press = null;
      if (target) watch(target, false);
      if (!content) return;
      content.style.transform = '';
      if (!turned) slide.current(content, dx ?? 0);
    };

    const onStart = (e: TouchEvent): void => {
      release();
      entersFrom.current = null;
      const touch = e.touches[0];
      if (taken.has(e)) return;
      taken.add(e);
      if (e.touches.length !== 1 || !touch || e.defaultPrevented) return;
      if (touch.clientX < SWIPE_EDGE || touch.clientX > window.innerWidth - SWIPE_EDGE) return;
      // Zoomed in, a sideways move looks around the page.
      if ((window.visualViewport?.scale ?? 1) > 1.01) return;
      if (takesSideways(e.composedPath(), el)) return;
      const at = e.timeStamp;
      press = { id: touch.identifier, x: touch.clientX, y: touch.clientY, at, target: e.target, content: null, dx: 0, trail: [{ at, dx: 0 }] };
      watch(e.target, true);
    };

    const onMove = (e: TouchEvent): void => {
      if (!press) return;
      const touch = e.touches[0];
      if (e.touches.length !== 1 || !touch || touch.identifier !== press.id) { release(); return; }
      const dx = touch.clientX - press.x;
      const dy = touch.clientY - press.y;
      if (!press.content) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return;
        const ours = Math.abs(dx) > Math.abs(dy)
          && e.cancelable && !e.defaultPrevented
          && e.timeStamp - press.at < HOLD_MS
          && document.getSelection()?.isCollapsed !== false;
        // Neither a scroll nor a swipe yet. Refused meanwhile, or the browser
        // would take the rest of the touch.
        if (ours && Math.abs(dx) <= SIDEWAYS * Math.abs(dy)) { e.preventDefault(); return; }
        press.content = ours ? contentOf(el) : null;
        if (!press.content) { release(); return; }
        sliding.current?.cancel();
      }
      if (e.cancelable) e.preventDefault();
      const free = leads.current?.(dx < 0 ? 1 : -1) !== false;
      press.dx = free ? dx : dx * HELD_BACK;
      press.trail = [...press.trail.filter(({ at }) => e.timeStamp - at <= TRAIL_MS), { at: e.timeStamp, dx: press.dx }];
      if (!stillMotion()) press.content.style.transform = `translateX(${press.dx}px)`;
    };

    const onEnd = (e: TouchEvent): void => {
      if (!press) return;
      const { content, dx, trail } = press;
      const width = el.clientWidth;
      // Nothing recent: the finger stopped before it left the screen.
      const from = trail.find(({ at }) => e.timeStamp - at <= TRAIL_MS);
      const speed = from && e.timeStamp > from.at ? (dx - from.dx) / (e.timeStamp - from.at) : 0;
      const wanted = content && e.type === 'touchend' ? swipeTurn(dx, speed, width) : 0;
      const step = wanted !== 0 && leads.current?.(wanted) === false ? 0 : wanted;
      release(step !== 0);
      if (step === 0) return;
      // Side by side with the one that leaves: it enters where that one ended.
      entersFrom.current = step * width + dx;
      turn.current(step);
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      release();
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, [area, enabled]);
}
