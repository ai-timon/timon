'use client';

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { foldWaitingCard, onShowWaitingCard, presentWaitingCards, waitingCardFolded } from '@/lib/waiting-cards';

/**
 * The width of everything the composer is made of: the stack above it, its
 * header tab and its card. As wide as the thread's scroller (column + its 24px
 * gutters): its scrollbar then sits INSIDE the composer's edges, not out in
 * the margin beside it. On a phone the thread has no margin of its own, so the
 * whole column is inset from the screen's edge.
 */
export function composerColumnClass(wide: boolean): string {
  return cn('max-sm:px-2', !wide && 'mx-auto max-w-[calc(var(--chat-col,780px)+48px)]');
}

/** The first-run conversation's composer: its own width, which the stack above it takes too. */
export const SETUP_COMPOSER_COLUMN = 'mx-auto w-full max-w-2xl';

/** What the stack holds, counted: what a phone reads instead of the floors. */
export type StackSummary = {
  /** The cards waiting for the person, oldest first. */
  cards: readonly { id: string; form: boolean }[];
  /** The panel of side questions (`/btw`) while it is open; `shown` grows each time it has something to show. */
  aside?: { count: number; shown: number } | null;
  queued: number;
  tools: number;
  subagents: number;
  missions: number;
};

/** The parts of the line, what waits for the person first. */
export function stackSummaryParts({ cards, aside, queued, tools, subagents, missions }: StackSummary): string[] {
  const questions = cards.filter((card) => card.form).length;
  const counts = [
    ['phoneBar.stack.questions', questions],
    ['phoneBar.stack.decisions', cards.length - questions],
    // Open and still empty, it counts too: the line is what folds and unfolds it.
    ['phoneBar.stack.asides', aside ? Math.max(1, aside.count) : 0],
    ['phoneBar.stack.queued', queued],
    ['phoneBar.stack.tools', tools],
    ['phoneBar.stack.subagents', subagents],
    ['phoneBar.stack.missions', missions],
  ] as const;
  return counts.filter(([, count]) => count > 0).map(([key, count]) => t(key, { count }));
}

/**
 * Whether the floors of a summed-up stack are shown. A card nobody was shown
 * yet opens it by itself, once; the person's own tap decides the rest of the
 * time. Closed again once nothing waits, unless they opened it themselves. A
 * side question opens it each time: they just asked for it.
 */
function useStackOpen(summary: StackSummary | null): [boolean, () => void] {
  const [open, setOpen] = useState(false);
  const byCard = useRef(false);
  const byAside = useRef(false);
  const cards = summary?.cards;
  const ids = (cards ?? []).map((card) => card.id).join('\n');
  const waiting = useRef(cards);
  waiting.current = cards;
  useLayoutEffect(() => {
    if (!waiting.current) return;
    if (!ids) {
      if (byCard.current && !byAside.current) setOpen(false);
      byCard.current = false;
      return;
    }
    const all = ids.split('\n');
    const fresh = presentWaitingCards(all);
    if (fresh.length === 0) return;
    // At least one card open, or the stack would unfold on title lines only.
    if (all.every((id, i) => waitingCardFolded(id, i === 0))) foldWaitingCard(fresh.at(-1)!, false);
    byCard.current = true;
    setOpen(true);
  }, [ids]);
  useEffect(() => onShowWaitingCard((id) => {
    if (!waiting.current?.some((card) => card.id === id)) return;
    byCard.current = true;
    setOpen(true);
  }), []);
  const asideShown = summary?.aside?.shown ?? 0;
  useLayoutEffect(() => {
    if (asideShown > 0) {
      byAside.current = true;
      setOpen(true);
    } else if (byAside.current) {
      byAside.current = false;
      if (!waiting.current?.length) setOpen(false);
    }
  }, [asideShown]);
  return [open, () => { byCard.current = false; byAside.current = false; setOpen((was) => !was); }];
}

/**
 * The cards the agent waits on and the strips that say what is running, piled
 * on the composer: one width, no gap, each floor slipping under the rounded
 * top of the next and the last one under the composer's header tab
 * (`.composer-stack` in globals.css). A floor is a direct child with
 * `composerTrayClass`.
 *
 * Bounded as a whole. When room is short an open card gives way first, its
 * content scrolling inside it; past that, the stack itself scrolls.
 *
 * The dense composer of a multichat cell has no tab to slip under: its last
 * floor keeps its own rounded foot. The setup composer has no tab either, but
 * its card is opaque and painted over the stack: the last floor slips under
 * the card itself.
 *
 * With a `summary` (a phone), the floors stay behind one line that counts them.
 * They are hidden, not unmounted: a form being filled in lives in its card.
 */
export function ComposerStack({ compact, wide, setup = false, summary = null, children }: {
  compact: boolean;
  wide: boolean;
  setup?: boolean;
  summary?: StackSummary | null;
  children: ReactNode;
}) {
  const [open, toggle] = useStackOpen(summary);
  const parts = summary ? stackSummaryParts(summary) : [];
  return (
    <div
      data-composer-stack={compact ? 'loose' : 'docked'}
      data-stack-summed={summary ? (open ? 'open' : 'folded') : undefined}
      className={cn(
        'relative z-10 flex min-h-0 shrink flex-col',
        !setup && (compact ? 'px-1.5' : 'px-[var(--chat-pad,0.375rem)]'),
      )}
    >
      <div className={cn('flex min-h-0 w-full flex-col', setup ? SETUP_COMPOSER_COLUMN : !compact && composerColumnClass(wide))}>
        <div className="composer-stack scrollbar-none">
          {parts.length > 0 && (
            <button
              type="button"
              data-stack-summary=""
              data-tray-urgency={summary!.cards.length > 0 ? ('warning' satisfies TrayUrgency) : undefined}
              aria-expanded={open}
              title={t(open ? 'phoneBar.stack.fold' : 'phoneBar.stack.unfold')}
              onClick={toggle}
              className={cn(
                composerTrayClass(),
                'flex w-full items-center gap-2 px-3.5 text-left text-[12px] font-medium tabular-nums text-foreground/80 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50',
              )}
            >
              <span className="min-w-0 flex-1 truncate">{parts.join(' · ')}</span>
              <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-muted-foreground', !open && 'rotate-180')} />
            </button>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * The class of one floor of `ComposerStack`; its foot's padding is
 * `--tray-foot`. Never an outline, never a fill of its own: globals.css tells
 * the floors apart by their lightness. A floor that needs the person says so on
 * its header line, with `data-tray-urgency`.
 */
export function composerTrayClass(): string {
  return 'composer-tray [--tray-foot:0.375rem]';
}

/** `data-tray-urgency`: a decision awaited or a limit met, or a failure. Absent otherwise. */
export type TrayUrgency = 'warning' | 'danger';
