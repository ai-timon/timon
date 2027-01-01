/**
 * The swipe that changes the image of a pack or of its viewer. What turns it
 * is `swipeTurn`, as for the pages of a phone. Not `useTabSwipe` itself: that
 * one owns the touches of a page and moves its content, where here the same
 * fingers also pinch and move a zoomed image.
 */

import { useRef, useState, type PointerEvent } from 'react';

import { swipeTurn } from '@/components/islands/use-tab-swipe';

/** Past either end the image still answers the finger, without following it. */
const HELD_BACK = 0.25;
/** The last moves, which make the speed (ms). */
const TRAIL_MS = 100;

type Swipe = { id: number; x: number; y: number; trail: Array<{ at: number; x: number }> };

export function useMediaSwipe(index: number, count: number, onTurn: (step: 1 | -1) => void) {
  const swipe = useRef<Swipe | null>(null);
  /** How far the finger pulls the image, null when none does. */
  const [pull, setPull] = useState<number | null>(null);

  const start = (event: PointerEvent, allowed: boolean) => {
    // A second finger is a pinch, and the one it leaves behind does not swipe either.
    const alone = allowed && event.isPrimary && event.pointerType !== 'mouse';
    swipe.current = alone ? { id: event.pointerId, x: event.clientX, y: event.clientY, trail: [{ at: event.timeStamp, x: event.clientX }] } : null;
    setPull(null);
  };
  const move = (event: PointerEvent) => {
    const from = swipe.current;
    if (from?.id !== event.pointerId) return;
    const dx = event.clientX - from.x;
    from.trail = [...from.trail.filter(({ at }) => event.timeStamp - at <= TRAIL_MS), { at: event.timeStamp, x: event.clientX }];
    setPull((dx > 0 ? index > 0 : index < count - 1) ? dx : dx * HELD_BACK);
  };
  /** Whether the finger that left turned the image. */
  const end = (event: PointerEvent): boolean => {
    const from = swipe.current;
    if (from?.id !== event.pointerId) return false;
    swipe.current = null;
    setPull(null);
    const dx = event.clientX - from.x;
    // The browser cancels the pointer of a move it takes for a scroll.
    if (event.type !== 'pointerup' || Math.abs(dx) <= Math.abs(event.clientY - from.y)) return false;
    const recent = from.trail.find(({ at }) => event.timeStamp - at <= TRAIL_MS);
    const speed = recent && event.timeStamp > recent.at ? (event.clientX - recent.x) / (event.timeStamp - recent.at) : 0;
    const step = swipeTurn(dx, speed, event.currentTarget.clientWidth);
    if (step) onTurn(step);
    return step !== 0;
  };
  return { pull, start, move, end };
}
