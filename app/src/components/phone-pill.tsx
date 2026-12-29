'use client';

/**
 * The pieces of a face on the single bar of a phone (`lib/phone-bar.ts`): its
 * round frame, the dot of an agent at work, and the pill of the agent on
 * screen, which opens the tools and the tabs.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { type ReactNode, type Ref } from 'react';
import { ChevronDown } from 'lucide-react';
import { phonePanelId } from '@/components/phone-panel';
import { accentVars } from '@/lib/accent-color';
import { STATE_VISUALS, type ActiveState } from '@/lib/agent-state';
import { t } from '@/lib/i18n';
import { setPhonePanel, usePhoneBar } from '@/lib/phone-bar';
import { cn } from '@/lib/utils';

const FACE = {
  sm: { frame: 'size-6 text-[10.5px]', dot: 'size-2' },
  md: { frame: 'size-8 text-[13px]', dot: 'size-2' },
  lg: { frame: 'size-11 text-[17px]', dot: 'size-2.5' },
} as const;

export type PhoneFaceSize = keyof typeof FACE;

/** A face in the agent's colour and, while the agent works or waits, its dot. */
export function PhoneFace({ color, bare = false, size = 'md', state = 'idle', ring = 'ring-muted', children }: {
  color?: string | null;
  /** A mascot is its own frame. */
  bare?: boolean;
  size?: PhoneFaceSize;
  state?: ActiveState;
  /** The surface behind, which cuts the dot out. */
  ring?: string;
  children: ReactNode;
}) {
  const working = state === 'thinking' || state === 'needs_action';
  return (
    <span className="relative grid shrink-0 place-items-center">
      <span
        className={cn(
          'grid shrink-0 place-items-center font-semibold',
          FACE[size].frame,
          !bare && 'overflow-hidden rounded-full bg-[var(--accent-soft)] text-[var(--accent)] dark:bg-[var(--accent-soft-dark)] dark:text-[var(--accent-dark)]',
        )}
        style={bare ? undefined : accentVars(color)}
      >
        {children}
      </span>
      {working && (
        <span
          aria-hidden
          data-phone-working={state}
          className={cn('absolute bottom-0 right-0 rounded-full ring-2', FACE[size].dot, ring)}
          style={{ background: STATE_VISUALS[state].colorVar }}
        />
      )}
    </span>
  );
}

/**
 * The agent on screen, or the page's widget without one. Its name has the room
 * of the bar first (`stackFaces`), and is cut only past that.
 */
export function PhonePill({ name, nameRef, face, state = 'idle' }: {
  name: string;
  /** The words, whose whole width decides what is left to the others. */
  nameRef?: Ref<HTMLSpanElement>;
  /** Absent for a page or a widget: the name alone. */
  face?: ReactNode;
  state?: ActiveState;
}) {
  const open = usePhoneBar().open === 'sheet';
  const working = state === 'thinking' || state === 'needs_action';
  const title = working ? `${name} — ${t(`chatSurface.activeState.${state}`)}` : name;
  return (
    <button
      type="button"
      data-phone-pill=""
      title={title}
      aria-label={t('phoneBar.open', { name: title })}
      aria-expanded={open}
      aria-controls={phonePanelId('sheet')}
      onClick={() => setPhonePanel(open ? null : 'sheet')}
      className="flex h-11 min-w-0 items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <span className={cn('flex h-9 min-w-0 items-center gap-1.5 rounded-full bg-muted pr-2', face ? 'pl-0.5' : 'pl-3')}>
        {face}
        <span ref={nameRef} className="min-w-0 truncate text-[13.5px] font-semibold text-foreground">{name}</span>
        <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')} />
      </span>
    </button>
  );
}
