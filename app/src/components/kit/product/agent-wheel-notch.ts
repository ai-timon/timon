'use client';

import { useEffect, useRef, type RefObject } from 'react';

/** What a mouse wheel or a trackpad scrolls for one place (px). */
const NOTCH = 60;

/** A mouse wheel over a ring moves it by whole places, and the page under it not at all. */
export function useWheelNotch(ring: RefObject<HTMLElement | null>, onStep: (by: 1 | -1) => void) {
  const now = useRef(onStep);
  now.current = onStep;
  useEffect(() => {
    const el = ring.current;
    if (!el) return;
    let scrolled = 0;
    const turn = (event: WheelEvent) => {
      event.preventDefault();
      // A mouse counts in lines on some browsers: one notch is then one place.
      scrolled += event.deltaMode === 0 ? event.deltaY : Math.sign(event.deltaY) * NOTCH;
      if (Math.abs(scrolled) < NOTCH) return;
      now.current(scrolled > 0 ? 1 : -1);
      scrolled = 0;
    };
    // React listens to this event passively, and could not hold the page still.
    el.addEventListener('wheel', turn, { passive: false });
    return () => el.removeEventListener('wheel', turn);
  }, [ring]);
}
