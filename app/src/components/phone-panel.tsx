'use client';

/**
 * What a phone's top bar opens under itself: a card over the page, and the veil
 * that closes it. Both start one gutter below the bar, where a page with
 * columns has its dots (`ChatPhonePages`): they stay in sight and in reach.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useEffect, type ReactNode } from 'react';
import { NativeViewCover } from '@/lib/native-view-cover';
import { setPhonePanel, usePhoneBar, type PhonePanelName } from '@/lib/phone-bar';
import { cn } from '@/lib/utils';

export const phonePanelId = (name: PhonePanelName): string => `timon-phone-${name}`;

const BELOW = 'top-[calc(100%+var(--timon-island-gap))]';

/** Mounted while closed, only hidden: what is painted in it keeps its state between two openings. */
export function PhonePanel({ name, label, className, children }: {
  name: PhonePanelName;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const open = usePhoneBar().open === name;
  useEffect(() => () => { setPhonePanel(null); }, []);
  useEffect(() => {
    if (!open) return;
    // A menu opened from the panel takes the key first, and says so.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) setPhonePanel(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <>
      {open && <NativeViewCover />}
      {open && (
        <div
          aria-hidden
          data-phone-veil=""
          onClick={() => setPhonePanel(null)}
          className={cn('absolute inset-x-0 h-dvh bg-background/60 backdrop-blur-sm', BELOW)}
        />
      )}
      <div
        id={phonePanelId(name)}
        role="dialog"
        aria-label={label}
        hidden={!open}
        data-phone-panel={name}
        className={cn(
          'absolute inset-x-2 max-h-[calc(var(--timon-vvh,100dvh)-var(--timon-topbar-h,3rem)-2rem)] flex-col gap-4 overflow-y-auto overscroll-contain rounded-2xl bg-popover p-3 pb-4 shadow-elev-3',
          BELOW,
          open && 'flex',
          className,
        )}
      >
        {children}
      </div>
    </>
  );
}
