'use client';

/**
 * The button of the agents in the corner of the thumb, on a phone. It sits in
 * the composer on screen, or floats at the same place on a page without one,
 * where a finger that rests on it may take it elsewhere along either edge; it
 * opens the library's wheel (`kit/product/agent-wheel.tsx`) around itself. What
 * both show and do is `components/phone-agents.tsx`'s.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AgentWheel, type AgentWheelProps } from '@/components/kit/product/agent-wheel';
import { WHEEL_LIFTED } from '@/components/kit/product/agent-wheel-carry';
import { useWheelHeight } from '@/components/kit/product/agent-wheel-view';
import { setPhonePanel, usePhoneBar } from '@/lib/phone-bar';
import { setPhonePlace, usePhoneHeight, type PhoneHand } from '@/lib/phone-hand';
import { cn } from '@/lib/utils';
import { writingField } from '@/lib/writing-field';

/** On `<html>`, the hand's side, while the button is in its corner: `globals.css` then keeps it free. */
const FLOAT_ATTRIBUTE = 'data-phone-float';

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

export function PhoneWheel({ place, floating, hand, face, label, waiting, ...wheel }: {
  /** Where the button goes. */
  place: HTMLElement;
  /** Over the page, not in a composer. */
  floating: boolean;
  hand: PhoneHand;
  face: ReactNode;
  label: string;
  /** Agents that wait for the person. */
  waiting: number;
} & Pick<AgentWheelProps, 'agents' | 'projects' | 'project' | 'onProject' | 'chosen' | 'add' | 'onChoose' | 'onShowAll' | 'onMenu' | 'renderHead'>): ReactNode {
  const open = usePhoneBar().open === 'wheel';
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const writing = useWriting(floating);
  const inCorner = useWheelHeight(usePhoneHeight()) === null && floating;

  useLayoutEffect(() => {
    if (!inCorner) return;
    document.documentElement.setAttribute(FLOAT_ATTRIBUTE, hand);
    return () => { document.documentElement.removeAttribute(FLOAT_ATTRIBUTE); };
  }, [inCorner, hand]);

  // Left with the page: it must not come back open with the next one.
  useEffect(() => () => { setPhonePanel(null); }, []);

  return (
    <>
      {createPortal(
        // The wheel answers its gestures: a tap, and a finger that slides from it.
        <button
          ref={setButton}
          type="button"
          data-phone-thumb={floating ? 'floating' : 'composer'}
          title={label}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            'relative grid touch-manipulation select-none place-items-center rounded-full outline-none transition-[background-color,opacity,transform] [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-ring',
            floating ? 'size-12 bg-popover shadow-elev-3 hover:bg-muted' : 'size-11 bg-foreground/[0.07] hover:bg-foreground/[0.12]',
            WHEEL_LIFTED,
            // The open wheel has its own way out, and moves off the edge of the screen.
            open && 'opacity-0',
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
      <AgentWheel
        {...wheel}
        variant={hand === 'left' ? 'left-handed' : 'right-handed'}
        anchor={button}
        open={open}
        onOpenChange={(next) => setPhonePanel(next ? 'wheel' : null)}
        onMove={floating ? setPhonePlace : undefined}
      />
    </>
  );
}
