'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';

export type WheelPoint = { x: number; y: number };

/** The centre of the button while the wheel is open; the keyboard coming or going moves it. */
export function useWheelCentre(button: RefObject<HTMLElement | null>, open: boolean): WheelPoint | null {
  const [at, setAt] = useState<WheelPoint | null>(null);
  useLayoutEffect(() => {
    if (!open) { setAt(null); return; }
    const read = () => {
      const box = button.current?.getBoundingClientRect();
      if (box) setAt({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    };
    // Once the page has taken its new height.
    const later = () => { requestAnimationFrame(read); };
    read();
    window.addEventListener('resize', later);
    window.visualViewport?.addEventListener('resize', later);
    return () => {
      window.removeEventListener('resize', later);
      window.visualViewport?.removeEventListener('resize', later);
    };
  }, [button, open]);
  return at;
}
