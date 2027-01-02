import { flushSync } from 'react-dom';
import { still } from '@/components/use-wheel-turn';
import { WHEEL_REACH, wheelDrop, type Point, type WheelPlace } from './agent-wheel-geometry';
import { wheelView } from './agent-wheel-view';

/** On the button while it is off the page; the classes that lift it. */
const ATTRIBUTE = 'data-wheel-lifted';
export const WHEEL_LIFTED = 'data-[wheel-lifted]:!scale-110';
/** The way from the finger to the edge (ms). */
const GLIDE_MS = 160;

const middle = (button: HTMLElement): Point => {
  const box = button.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

/** Takes the button of the wheel off the page, for a finger to put it elsewhere. Outside React: it follows the finger. */
export function liftWheelButton(button: HTMLElement) {
  const from = middle(button);
  let at: Point | null = null;
  button.setAttribute(ATTRIBUTE, '');
  // Felt under the thumb that hides it, where the browser can.
  navigator.vibrate?.(12);

  /** Puts it down, and lets it glide from under the finger to where the page now has it. */
  const settle = (change?: () => void) => {
    const left = middle(button);
    if (change) flushSync(change);
    button.style.translate = '';
    button.removeAttribute(ATTRIBUTE);
    const to = middle(button);
    if (at && !still()) button.animate?.([{ translate: `${left.x - to.x}px ${left.y - to.y}px` }, { translate: '0px 0px' }], { duration: GLIDE_MS, easing: 'ease-out' });
  };

  return {
    /** By how much the finger went since it pressed. */
    move(x: number, y: number) {
      // It stops where the wheel would no longer fit above it.
      at = { x: from.x + x, y: Math.max(from.y + y, WHEEL_REACH) };
      button.style.translate = `${at.x - from.x}px ${at.y - from.y}px`;
    },
    /** Let go: nothing happens to one that never moved. */
    drop(onMove: (place: WheelPlace) => void) {
      const place = at && wheelDrop(at, wheelView());
      settle(place ? () => { onMove(place); } : undefined);
    },
    /** Back where it was. */
    cancel() { settle(); },
  };
}
