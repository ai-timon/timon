'use client';

import { useSyncExternalStore } from 'react';
import { visibleViewportHeight } from '@/lib/viewport-height';
import { wheelHeight } from './agent-wheel-geometry';

/** The part of the window a page paints on. */
export const wheelView = () => ({
  width: window.innerWidth,
  height: visibleViewportHeight(window.visualViewport) ?? window.innerHeight,
});

function subscribe(listener: () => void): () => void {
  window.addEventListener('resize', listener);
  window.visualViewport?.addEventListener('resize', listener);
  return () => {
    window.removeEventListener('resize', listener);
    window.visualViewport?.removeEventListener('resize', listener);
  };
}

/**
 * Where the middle of a moved button stands, in px from the top of the window,
 * again each time the window changes. `null`: in its own corner.
 */
export function useWheelHeight(height: number | null): number | null {
  const view = useSyncExternalStore(subscribe, () => wheelView().height, () => 0);
  return height === null ? null : wheelHeight(height * view, view);
}
