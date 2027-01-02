'use client';

import { useEffect, useRef } from 'react';
import { liftWheelButton } from './agent-wheel-carry';
import type { WheelPlace } from './agent-wheel-geometry';
import { aimAt, type WheelAim } from './agent-wheel-types';

/** A finger that rests this long without moving asks for something else than the wheel (ms). */
const HOLD_MS = 450;
/** Below it a touch does not move (px), as on the rings (`use-wheel-turn.ts`). */
const SLOP = 8;
/** The browser makes the click up right after the finger left (ms). */
const CLICK_MS = 400;

type Press = { id: number; x: number; y: number; at: number; state: 'down' | 'sliding' | 'held'; carrying?: boolean };

/**
 * The button of the wheel, the component's own or the caller's: a tap opens or
 * closes; a finger that slides at once opens, aims, and chooses where it lifts;
 * one that rests first never opens: it takes the button elsewhere, or does nothing
 * where the page does not let it move.
 */
export function useWheelPress(button: HTMLElement | null, on: {
  /** `byKey`: from the keyboard or a screen reader. */
  toggle(byKey: boolean): void;
  slide(aim: WheelAim | null): void;
  /** `null`: lifted over nothing, or taken by the system. */
  lift(aim: WheelAim | null): void;
  /** The button was put elsewhere. Without it, it does not move. */
  move?(place: WheelPlace): void;
}) {
  const now = useRef(on);
  now.current = on;

  useEffect(() => {
    if (!button) return;
    let press: Press | null = null;
    let deafUntil = 0;
    let holding: ReturnType<typeof setTimeout> | undefined;
    let carried: ReturnType<typeof liftWheelButton> | null = null;
    const hold = () => {
      if (!press) return;
      press.state = 'held';
      if (now.current.move) carried = liftWheelButton(button);
    };
    const putBack = () => {
      clearTimeout(holding);
      carried?.cancel();
      carried = null;
    };
    const under = (event: PointerEvent) => aimAt(document.elementFromPoint(event.clientX, event.clientY));
    const down = (event: PointerEvent) => {
      // The same pointer pressing again never lifted as far as we saw: its old press is over.
      if ((press && press.id !== event.pointerId) || event.button !== 0) return;
      deafUntil = 0;
      putBack();
      holding = setTimeout(hold, HOLD_MS);
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, state: 'down' };
      // At once: unlike a finger, a mouse that leaves the button fast would be lost before its first move.
      button.setPointerCapture?.(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (press?.id !== event.pointerId) return;
      const by = { x: event.clientX - press.x, y: event.clientY - press.y };
      const moved = Math.hypot(by.x, by.y) > SLOP;
      if (press.state === 'down' && moved) {
        clearTimeout(holding);
        if (event.timeStamp - press.at < HOLD_MS) press.state = 'sliding';
        else hold();
      }
      if (press.state === 'sliding') now.current.slide(under(event));
      else if (press.state === 'held' && (moved || press.carrying)) {
        press.carrying = true;
        carried?.move(by.x, by.y);
      }
    };
    const end = (event: PointerEvent) => {
      if (press?.id !== event.pointerId) return;
      const { state, at } = press;
      press = null;
      const { move } = now.current;
      if (event.type === 'pointerup' && move) { carried?.drop(move); carried = null; }
      putBack();
      if (state === 'down' && event.timeStamp - at < HOLD_MS) return;
      deafUntil = Date.now() + CLICK_MS;
      if (state === 'sliding') now.current.lift(event.type === 'pointerup' ? under(event) : null);
    };
    // After a lift the press is already over. A finger starts captured by the face
    // it touched, which loses it to the button: that one is not the end.
    const lost = (event: PointerEvent) => { if (event.target === button) end(event); };
    const click = (event: MouseEvent) => {
      if (event.detail !== 0 && Date.now() < deafUntil) return;
      now.current.toggle(event.detail === 0);
    };
    // The focus, and the keyboard with it, stays in the field being written in.
    const keepFocus = (event: MouseEvent) => { event.preventDefault(); };
    // The system would otherwise scroll the page, or open its own menu, under the finger.
    const touch = button.style.touchAction;
    button.style.touchAction = 'none';
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointermove', move);
    button.addEventListener('pointerup', end);
    button.addEventListener('pointercancel', end);
    button.addEventListener('lostpointercapture', lost);
    button.addEventListener('click', click);
    button.addEventListener('mousedown', keepFocus);
    button.addEventListener('contextmenu', keepFocus);
    // A finger that rests on a picture would drag it instead.
    button.addEventListener('dragstart', keepFocus);
    return () => {
      putBack();
      button.style.touchAction = touch;
      button.removeEventListener('pointerdown', down);
      button.removeEventListener('pointermove', move);
      button.removeEventListener('pointerup', end);
      button.removeEventListener('pointercancel', end);
      button.removeEventListener('lostpointercapture', lost);
      button.removeEventListener('click', click);
      button.removeEventListener('mousedown', keepFocus);
      button.removeEventListener('contextmenu', keepFocus);
      button.removeEventListener('dragstart', keepFocus);
    };
  }, [button]);
}
