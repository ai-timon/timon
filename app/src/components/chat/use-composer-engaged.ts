'use client';

/**
 * Whether the person is writing, on a phone: the composer is one line until
 * then. "Writing" starts in the field and lasts while the focus is anywhere in
 * the composer, menus it opened included — a phone's tap on a button takes the
 * focus out of the field.
 */

import { useEffect, useState, type FocusEvent, type RefObject } from 'react';

/** Long enough for the tap that took the focus away to reach its button before the button goes. */
const SETTLE_MS = 180;
/** Under this, a shorter viewport is the browser's own bars, not a keyboard. */
const KEYBOARD_PX = 120;

const OPEN_LAYER = '[role="menu"][data-state="open"], [role="dialog"][data-state="open"], [role="listbox"][data-state="open"], [data-radix-popper-content-wrapper], [data-popover-area]';

export function useComposerEngaged(on: boolean, dock: RefObject<HTMLElement | null>, field: RefObject<HTMLTextAreaElement | null> | undefined): {
  engaged: boolean;
  handlers: { onFocus: (e: FocusEvent) => void; onBlur: (e: FocusEvent) => void };
} {
  const [engaged, setEngaged] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!leaving) return;
    const timer = setInterval(() => {
      if (dock.current?.contains(document.activeElement)) { setLeaving(false); return; }
      // A menu of the composer is painted elsewhere: it is still the composer.
      if (document.querySelector(OPEN_LAYER)) return;
      setLeaving(false);
      setEngaged(false);
    }, SETTLE_MS);
    return () => clearInterval(timer);
  }, [leaving, dock]);

  // Android puts its keyboard away and leaves the field focused: an empty field
  // nobody types in any more is at rest.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!on || !engaged || !vv) return;
    let tallest = vv.height;
    let typing = false;
    const onResize = () => {
      tallest = Math.max(tallest, vv.height);
      if (vv.height < tallest - KEYBOARD_PX) { typing = true; return; }
      if (!typing) return;
      typing = false;
      const el = field?.current;
      if (el && document.activeElement === el && !el.value) el.blur();
    };
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, [on, engaged, field]);

  return {
    engaged: on && engaged,
    handlers: {
      // Only the field unfolds the composer: a button that did would move away
      // between the press and the release, and lose its own tap.
      onFocus: (e) => { setLeaving(false); if (e.target === field?.current) setEngaged(true); },
      onBlur: (e) => { if (!(e.relatedTarget instanceof Node) || !dock.current?.contains(e.relatedTarget)) setLeaving(true); },
    },
  };
}
