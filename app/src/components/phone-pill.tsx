'use client';

/**
 * The agents on the single bar of a phone (`lib/phone-bar.ts`): a row of round
 * faces the finger slides sideways, the one on screen alone saying its name.
 * Shared by the tabs of the Working agents widget and the agents of a chat
 * card, which take turns on that row.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { createContext, useContext, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { ChatLink } from '@/components/chat/chat-link';
import { accentVars } from '@/lib/accent-color';
import { STATE_VISUALS, type ActiveState } from '@/lib/agent-state';
import { t } from '@/lib/i18n';
import { setPhoneSheetOpen, usePhoneBar } from '@/lib/phone-bar';
import { cn } from '@/lib/utils';

/** The id of what the bar opens (`PhoneBarSheet`). */
export const PHONE_SHEET_ID = 'timon-phone-sheet';

const PhoneRailContext = createContext(false);

/** Whether the piece is painted on that row, where it takes the pill's shape. */
export const useInPhoneRail = (): boolean => useContext(PhoneRailContext);

/**
 * The row. It pans sideways and nothing else, and its track is always a pixel
 * wider than the row: a pull past its end would otherwise be the browser's own
 * (the previous page, on Android), which `overscroll-behavior` only stops on
 * something that scrolls.
 */
export function PhoneRail({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      data-phone-rail=""
      className={cn('min-w-0 flex-1 touch-pan-x overflow-x-auto overscroll-x-contain scrollbar-none', className)}
    >
      <div className="flex w-max min-w-[calc(100%+1px)] items-center">
        <PhoneRailContext.Provider value={true}>{children}</PhoneRailContext.Provider>
      </div>
    </div>
  );
}

/** Rows that already placed their active pill once: only the next moves glide. */
const placed = new WeakSet<Element>();

/** Brings the active pill to the middle of its row, so its neighbours show on both sides. */
function centre(pill: HTMLElement): void {
  const rail = pill.closest('[data-phone-rail]');
  if (!rail || typeof rail.scrollTo !== 'function') return;
  // Its own place, not the edge it sticks to.
  pill.style.position = 'static';
  const box = pill.getBoundingClientRect();
  pill.style.position = '';
  const view = rail.getBoundingClientRect();
  const still = !placed.has(rail) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  placed.add(rail);
  rail.scrollTo({ left: rail.scrollLeft + box.left - view.left - (view.width - box.width) / 2, behavior: still ? 'auto' : 'smooth' });
}

/** The round frame of a face on the row, in the agent's colour. */
export function PhoneFace({ color, bare = false, children }: {
  color?: string | null;
  /** A mascot is its own frame. */
  bare?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'grid size-8 shrink-0 place-items-center text-[13px] font-semibold',
        !bare && 'overflow-hidden rounded-full bg-[var(--accent-soft)] text-[var(--accent)] dark:bg-[var(--accent-soft-dark)] dark:text-[var(--accent-dark)]',
      )}
      style={bare ? undefined : accentVars(color)}
    >
      {children}
    </span>
  );
}

/**
 * One agent or project. At rest, its face and, while it works, a dot; a tap
 * goes to it. On screen, its name too: it sticks to the row's edges, so it
 * never leaves the bar, and a tap opens the sheet of its tools and tabs.
 */
export function PhonePill({ name, face, state = 'idle', active = false, href, onSelect, onContextMenu, ...data }: {
  name: string;
  /** Absent for a page or a widget: the name alone. */
  face?: ReactNode;
  state?: ActiveState;
  active?: boolean;
  /** Where a tap goes; or `onSelect`, for a choice that is no address. */
  href?: string;
  onSelect?: () => void;
  onContextMenu?: (event: MouseEvent) => void;
} & { [key: `data-${string}`]: string | true | undefined }) {
  const root = useRef<HTMLSpanElement>(null);
  const { open, conversation, tabs } = usePhoneBar();
  useLayoutEffect(() => { if (active && root.current) centre(root.current); }, [active, name]);
  const working = state === 'thinking' || state === 'needs_action';
  const title = working ? `${name} — ${t(`chatSurface.activeState.${state}`)}` : name;
  const opensSheet = active && (conversation !== null || tabs !== null);
  const picture = face && (
    <span className="relative grid shrink-0 place-items-center">
      {face}
      {working && (
        <span
          aria-hidden
          data-phone-working={state}
          className={cn('absolute bottom-0 right-0 size-2 rounded-full ring-2', active ? 'ring-muted' : 'ring-chrome')}
          style={{ background: STATE_VISUALS[state].colorVar }}
        />
      )}
    </span>
  );
  const content = active ? (
    <span className={cn('flex h-9 items-center gap-1.5 rounded-full bg-muted pr-2.5', face ? 'pl-0.5' : 'pl-3')}>
      {picture}
      <span className="max-w-[8.5rem] truncate text-[13.5px] font-semibold text-foreground">{name}</span>
      {opensSheet && <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />}
    </span>
  ) : picture;
  const target = cn(
    'flex h-11 items-center justify-center rounded-full no-underline outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
    active ? 'px-0.5' : 'w-10',
  );
  return (
    <span
      ref={root}
      {...data}
      data-phone-pill={active ? 'active' : 'rest'}
      className={cn('flex shrink-0', active && 'sticky inset-x-0 z-[1]')}
    >
      {href && !opensSheet ? (
        <ChatLink
          href={href}
          // A long press opens the pill's menu, it never lifts the link.
          draggable={false}
          title={title}
          aria-label={title}
          aria-current={active ? 'page' : undefined}
          onContextMenu={onContextMenu}
          className={target}
        >
          {content}
        </ChatLink>
      ) : (
        <button
          type="button"
          data-phone-title={active ? '' : undefined}
          title={title}
          aria-label={opensSheet ? t('phoneBar.open', { name: title }) : title}
          aria-current={active ? 'true' : undefined}
          aria-expanded={opensSheet ? open : undefined}
          aria-controls={opensSheet ? PHONE_SHEET_ID : undefined}
          onClick={opensSheet ? () => setPhoneSheetOpen(!open) : onSelect}
          onContextMenu={onContextMenu}
          className={target}
        >
          {content}
        </button>
      )}
    </span>
  );
}
