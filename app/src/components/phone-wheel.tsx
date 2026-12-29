'use client';

/**
 * The button of the agents in the corner of the thumb, on a phone, and the
 * quarter of a wheel it opens. The button sits in the composer on screen, or
 * floats at the same place on a page without one; what it shows and does is
 * `components/phone-agents.tsx`'s.
 *
 * The wheel is painted over the whole window, around the centre of the button:
 * inside the composer it would be cut by every box that clips. The disc, the
 * faces and the turn (`use-wheel-turn.ts`) share that one centre.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { phonePanelId } from '@/components/phone-panel';
import { useWheelTurn } from '@/components/use-wheel-turn';
import { t } from '@/lib/i18n';
import { NativeViewCover } from '@/lib/native-view-cover';
import { WHEEL_EDGE } from '@/lib/phone-agents';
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

/** Leaves the focus, and the keyboard with it, to the field being written in. What the "+" opens sends its events up here too, and has a field of its own. */
const keepFocus = (event: MouseEvent) => { if (event.currentTarget.contains(event.target as Node)) event.preventDefault(); };

type WheelItem = { key: string; node: ReactNode };

export function PhoneWheel({ place, floating, hand, face, label, waiting, items, after, onOpen }: {
  /** Where the button goes. */
  place: HTMLElement;
  /** Over the page, not in a composer. */
  floating: boolean;
  hand: PhoneHand;
  face: ReactNode;
  label: string;
  /** Agents that wait for the person. */
  waiting: number;
  /** The agents, from the top of the wheel to its foot and round again. */
  items: readonly WheelItem[];
  /** The "+" that adds an agent: it stays in place while the wheel turns. */
  after?: ReactNode;
  onOpen: () => void;
}): ReactNode {
  const open = usePhoneBar().open === 'wheel';
  const button = useRef<HTMLButtonElement>(null);
  const at = useCentre(button, open);
  /** Opened from the keyboard: its first agent takes the focus. */
  const byKey = useRef(false);
  const writing = useWriting(floating);

  useLayoutEffect(() => {
    if (!floating) return;
    document.documentElement.setAttribute(FLOAT_ATTRIBUTE, hand);
    return () => { document.documentElement.removeAttribute(FLOAT_ATTRIBUTE); };
  }, [floating, hand]);

  // Left with the page: it must not come back open with the next one.
  useEffect(() => () => { setPhonePanel(null); }, []);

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
        <OpenWheel centre={at} hand={hand} label={label} items={items} after={after} opener={button} byKey={byKey} />,
        document.body,
      )}
    </>
  );
}

/** Mounted while open: it always opens on its first agents. */
function OpenWheel({ centre, hand, label, items, after, opener, byKey }: {
  centre: Point;
  hand: PhoneHand;
  label: string;
  items: readonly WheelItem[];
  after?: ReactNode;
  opener: RefObject<HTMLButtonElement | null>;
  byKey: RefObject<boolean>;
}) {
  const wheel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const { reveal, handlers } = useWheelTurn({ list, centre, hand, keys: items.map((item) => item.key) });

  useEffect(() => {
    if (byKey.current) wheel.current?.querySelector<HTMLElement>('[data-phone-agent]')?.focus({ preventScroll: true });
    byKey.current = false;
  }, [byKey]);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // A menu, or the list of the "+", opened from the wheel takes the key first.
      const dialog = document.activeElement?.closest('[role="dialog"]');
      if (document.querySelector('[role="menu"]') || (dialog && dialog !== wheel.current)) return;
      if (wheel.current?.contains(document.activeElement)) opener.current?.focus();
      setPhonePanel(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [opener]);

  const onArrow = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowLeft: hand === 'left' ? -1 : 1, ArrowUp: -1, ArrowRight: hand === 'left' ? 1 : -1 }[event.key];
    const all = Array.from(list.current?.querySelectorAll<HTMLElement>('[data-phone-agent]') ?? []);
    const from = all.indexOf(document.activeElement as HTMLElement);
    if (!step || from < 0) return;
    event.preventDefault();
    all[(from + step + all.length) % all.length]?.focus({ preventScroll: true });
  };

  return (
    // `overflow-clip`, not hidden: the focus going to an agent out of sight must turn the wheel, not scroll it.
    <div data-phone-wheel="" className="fixed inset-0 z-50 touch-none select-none overflow-clip" onContextMenu={keepFocus} onDragStart={keepFocus} {...handlers}>
      <NativeViewCover />
      <div aria-hidden onMouseDown={keepFocus} onClick={() => setPhonePanel(null)} className="absolute inset-0 bg-background/50 animate-in fade-in-0" />
      {/* No size of its own: it is the centre, of the disc, of the faces and of the way they all grow in. */}
      <div
        ref={wheel}
        id={phonePanelId('wheel')}
        role="dialog"
        aria-label={label}
        onKeyDown={onArrow}
        onMouseDown={keepFocus}
        className="absolute size-0 duration-200 ease-out animate-in fade-in-0 zoom-in-90 motion-reduce:animate-none"
        style={{ left: centre.x, top: centre.y }}
      >
        {/* The same shadow all around: the theme's falls below, and the disc looked oval. */}
        <span
          aria-hidden
          data-wheel-disc=""
          className="absolute rounded-full bg-popover shadow-[0_0_40px_hsl(0_0%_0%/0.24)]"
          style={{ left: -WHEEL_EDGE, top: -WHEEL_EDGE, width: 2 * WHEEL_EDGE, height: 2 * WHEEL_EDGE }}
        />
        <ul
          ref={list}
          onFocus={(event) => {
            const index = Array.from(event.currentTarget.children).findIndex((el) => el.contains(event.target));
            if (index >= 0) reveal(index);
          }}
        >
          {/* Placed by `useWheelTurn`. */}
          {items.map((item) => <li key={item.key} className="absolute left-0 top-0 size-0 will-change-transform">{item.node}</li>)}
        </ul>
        {after && (
          <div data-wheel-add="" className={cn('absolute -top-[45px] w-max -translate-x-1/2 -translate-y-1/2', hand === 'left' ? 'left-[45px]' : '-left-[45px]')}>
            {after}
          </div>
        )}
        <button
          type="button"
          aria-label={t('phoneBar.closeWheel')}
          title={t('phoneBar.closeWheel')}
          onClick={() => { if (wheel.current?.contains(document.activeElement)) opener.current?.focus(); setPhonePanel(null); }}
          className="absolute -left-6 -top-6 grid size-12 place-items-center rounded-full bg-muted text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
    </div>
  );
}
