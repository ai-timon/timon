'use client';

/**
 * The button of the agents in the corner of the thumb, on a phone, and the
 * quarter of a wheel it opens. The button sits in the composer on screen, or
 * floats at the same place on a page without one; what it shows and does is
 * `components/phone-agents.tsx`'s.
 *
 * The wheel is painted over the whole window, around the centre of the button:
 * inside the composer it would be cut by every box that clips.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { phonePanelId } from '@/components/phone-panel';
import { t } from '@/lib/i18n';
import { NativeViewCover } from '@/lib/native-view-cover';
import { WHEEL_EDGE, wheelSpots } from '@/lib/phone-agents';
import { setPhonePanel, usePhoneBar } from '@/lib/phone-bar';
import type { PhoneHand } from '@/lib/phone-hand';
import { cn } from '@/lib/utils';

/** On `<html>`, the hand's side: `globals.css` then keeps the corner of the page free. */
const FLOAT_ATTRIBUTE = 'data-phone-float';
const EDITABLE = 'textarea, select, [contenteditable]:not([contenteditable="false"]), input:not([type="checkbox"], [type="radio"], [type="button"], [type="range"], [type="color"])';

/** The field the person writes in, whose keyboard may be up. */
export function writingField(): HTMLElement | null {
  const el = document.activeElement;
  return el instanceof HTMLElement && el.matches(EDITABLE) ? el : null;
}

/** Whether a field has the focus, while `on`. */
function useWriting(on: boolean): boolean {
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    if (!on) { setWriting(false); return; }
    const read = () => setWriting(writingField() !== null);
    // The focus is nowhere yet when it leaves a field for another.
    const onOut = () => { requestAnimationFrame(read); };
    read();
    document.addEventListener('focusin', read);
    document.addEventListener('focusout', onOut);
    return () => {
      document.removeEventListener('focusin', read);
      document.removeEventListener('focusout', onOut);
    };
  }, [on]);
  return writing;
}

type Point = { x: number; y: number };

/** The centre of the button while the wheel is open; the keyboard coming or going moves it. */
function useCentre(button: RefObject<HTMLElement | null>, open: boolean): Point | null {
  const [at, setAt] = useState<Point | null>(null);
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

/** Leaves the focus, and the keyboard with it, to the field being written in. */
const keepFocus = (event: MouseEvent) => { event.preventDefault(); };

export function PhoneWheel({ place, floating, hand, face, label, waiting, items, onOpen }: {
  /** Where the button goes. */
  place: HTMLElement;
  /** Over the page, not in a composer. */
  floating: boolean;
  hand: PhoneHand;
  face: ReactNode;
  label: string;
  /** Agents that wait for the person. */
  waiting: number;
  /** From the top of the wheel to its foot. */
  items: readonly { key: string; node: ReactNode }[];
  onOpen: () => void;
}): ReactNode {
  const open = usePhoneBar().open === 'wheel';
  const button = useRef<HTMLButtonElement>(null);
  const wheel = useRef<HTMLDivElement>(null);
  const at = useCentre(button, open);
  /** Opened from the keyboard: its first agent takes the focus. */
  const byKey = useRef(false);
  const writing = useWriting(floating);

  useLayoutEffect(() => {
    if (!floating) return;
    document.documentElement.setAttribute(FLOAT_ATTRIBUTE, hand);
    return () => { document.documentElement.removeAttribute(FLOAT_ATTRIBUTE); };
  }, [floating, hand]);

  const shown = at !== null;
  useEffect(() => {
    if (shown && byKey.current) wheel.current?.querySelector<HTMLElement>('[data-phone-agent], [data-phone-all]')?.focus();
    byKey.current = false;
  }, [shown]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      // A menu opened from the wheel takes the key first.
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="menu"]')) return;
      if (wheel.current?.contains(document.activeElement)) button.current?.focus();
      setPhonePanel(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  const onArrow = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowLeft: hand === 'left' ? -1 : 1, ArrowUp: -1, ArrowRight: hand === 'left' ? 1 : -1 }[event.key];
    const all = Array.from(wheel.current?.querySelectorAll<HTMLElement>('[data-phone-agent], [data-phone-all]') ?? []);
    const from = all.indexOf(document.activeElement as HTMLElement);
    if (!step || from < 0) return;
    event.preventDefault();
    all[(from + step + all.length) % all.length]?.focus();
  };
  const spots = wheelSpots(items.length, hand);

  return (
    <>
      {createPortal(
        <button
          ref={button}
          type="button"
          data-phone-thumb={floating ? 'floating' : 'composer'}
          title={label}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? phonePanelId('wheel') : undefined}
          onMouseDown={keepFocus}
          onClick={(event) => { byKey.current = event.detail === 0; onOpen(); }}
          className={cn(
            'relative grid touch-manipulation select-none place-items-center rounded-full outline-none transition-[background-color,opacity] [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-ring',
            floating ? 'size-12 bg-popover shadow-elev-3 hover:bg-muted' : 'size-11 bg-foreground/[0.07] hover:bg-foreground/[0.12]',
            // The keyboard's page is short, and the field may well be right under it.
            writing && 'pointer-events-none opacity-0',
          )}
        >
          {face}
          {waiting > 0 && (
            // The colour of an agent that waits, as on its dot (`STATE_VISUALS`).
            <span data-phone-waiting="" className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold leading-none tabular-nums text-primary-foreground">
              {waiting}
            </span>
          )}
        </button>,
        place,
      )}
      {open && at && createPortal(
        <div data-phone-wheel="" className="fixed inset-0 z-50 touch-none overflow-hidden" onContextMenu={keepFocus}>
          <NativeViewCover />
          <div aria-hidden onMouseDown={keepFocus} onClick={() => setPhonePanel(null)} className="absolute inset-0 bg-background/50 animate-in fade-in-0" />
          <div ref={wheel} id={phonePanelId('wheel')} role="dialog" aria-label={label} onKeyDown={onArrow} onMouseDown={keepFocus}>
            <span
              aria-hidden
              className="absolute rounded-full bg-popover shadow-elev-3 duration-200 ease-out animate-in fade-in-0 zoom-in-[.3]"
              style={{ left: at.x - WHEEL_EDGE, top: at.y - WHEEL_EDGE, width: 2 * WHEEL_EDGE, height: 2 * WHEEL_EDGE }}
            />
            <ul>
              {items.map((item, index) => (
                <li
                  key={item.key}
                  className="absolute -ml-[29px] -mt-[22px] w-[58px] duration-200 ease-out animate-in fade-in-0 zoom-in-75 [animation-fill-mode:both]"
                  style={{ left: at.x + spots[index]!.x, top: at.y + spots[index]!.y, animationDelay: `${40 + index * 30}ms` }}
                >
                  {item.node}
                </li>
              ))}
            </ul>
            <button
              type="button"
              aria-label={t('phoneBar.closeWheel')}
              title={t('phoneBar.closeWheel')}
              onClick={() => { if (wheel.current?.contains(document.activeElement)) button.current?.focus(); setPhonePanel(null); }}
              className="absolute -ml-6 -mt-6 grid size-12 place-items-center rounded-full bg-muted text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{ left: at.x, top: at.y }}
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
