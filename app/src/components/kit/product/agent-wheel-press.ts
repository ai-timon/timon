'use client';

import { useEffect, useRef } from 'react';
import { aimAt, type WheelAim } from './agent-wheel-types';

/** A finger that rests this long without moving asks for something else than the wheel (ms). */
const HOLD_MS = 450;
/** Below it a touch does not move (px), as on the rings (`use-wheel-turn.ts`). */
const SLOP = 8;
/** The browser makes the click up right after the finger left (ms). */
const CLICK_MS = 400;

type Press = { id: number; x: number; y: number; at: number; state: 'down' | 'sliding' | 'held' };

/**
 * The button of the wheel, the component's own or the caller's: a tap opens or
 * closes; a finger that slides at once opens, aims, and chooses where it lifts;
 * one that rests first does nothing here, even when it lifts.
 */
export function useWheelPress(button: HTMLElement | null, on: {
  /** `byKey`: from the keyboard or a screen reader. */
  toggle(byKey: boolean): void;
  slide(aim: WheelAim | null): void;
  /** `null`: lifted over nothing, or taken by the system. */
  lift(aim: WheelAim | null): void;
}) {
  const now = useRef(on);
  now.current = on;

  useEffect(() => {
    if (!button) return;
    let press: Press | null = null;
    let deafUntil = 0;
    const under = (event: PointerEvent) => aimAt(document.elementFromPoint(event.clientX, event.clientY));
    const down = (event: PointerEvent) => {
      if (press || event.button !== 0) return;
      deafUntil = 0;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, state: 'down' };
    };
    const move = (event: PointerEvent) => {
      if (press?.id !== event.pointerId) return;
      if (press.state === 'down' && Math.hypot(event.clientX - press.x, event.clientY - press.y) > SLOP) {
        press.state = event.timeStamp - press.at < HOLD_MS ? 'sliding' : 'held';
        if (press.state === 'sliding') button.setPointerCapture?.(event.pointerId);
      }
      if (press.state === 'sliding') now.current.slide(under(event));
    };
    const end = (event: PointerEvent) => {
      if (press?.id !== event.pointerId) return;
      const { state, at } = press;
      press = null;
      if (state === 'down' && event.timeStamp - at < HOLD_MS) return;
      deafUntil = Date.now() + CLICK_MS;
      if (state === 'sliding') now.current.lift(event.type === 'pointerup' ? under(event) : null);
    };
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
    button.addEventListener('click', click);
    button.addEventListener('mousedown', keepFocus);
    button.addEventListener('contextmenu', keepFocus);
    return () => {
      button.style.touchAction = touch;
      button.removeEventListener('pointerdown', down);
      button.removeEventListener('pointermove', move);
      button.removeEventListener('pointerup', end);
      button.removeEventListener('pointercancel', end);
      button.removeEventListener('click', click);
      button.removeEventListener('mousedown', keepFocus);
      button.removeEventListener('contextmenu', keepFocus);
    };
  }, [button]);
}
