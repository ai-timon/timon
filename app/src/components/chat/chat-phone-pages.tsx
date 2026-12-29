'use client';

/**
 * The columns of the chat on a phone: one page each, on either side of the
 * conversation, where they stand on a computer (`phonePages`). A swipe turns
 * to the neighbour; the dots say where one is and do the same from a tap, the
 * keyboard, or the mouse of a window that is only as narrow as a phone.
 *
 * The pages are children of `area`, marked `SWIPE_PAGE`, painted by the chat.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { type ReactElement, type RefObject } from 'react';
import { useTabSwipe } from '@/components/islands/use-tab-swipe';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type ChatPhonePage = { id: string; label: string };

export function ChatPhonePages({ area, pages, shown, onShow, swipe }: {
  area: RefObject<HTMLElement | null>;
  /** From left to right. */
  pages: readonly ChatPhonePage[];
  shown: string;
  onShow: (id: string) => void;
  /** Off while a card is dragged or the layout edited: those gestures move too. */
  swipe: boolean;
}): ReactElement | null {
  const at = pages.findIndex((page) => page.id === shown);
  const several = at >= 0 && pages.length > 1;
  useTabSwipe(area, {
    enabled: several && swipe,
    shown,
    canTurn: (step) => pages[at + step] !== undefined,
    onTurn: (step) => { const next = pages[at + step]; if (next) onShow(next.id); },
  });
  if (!several) return null;
  return (
    <nav aria-label={t('chatPage.phonePages')} data-chat-page-dots="" className="relative z-10 flex h-6 shrink-0 justify-center px-8">
      {pages.map((page, i) => (
        // The dot is small, what a finger aims at is not: the whole height of the line.
        <button
          key={page.id}
          type="button"
          aria-label={page.label}
          aria-current={i === at ? 'page' : undefined}
          title={page.label}
          onClick={() => onShow(page.id)}
          className="group/dot grid min-w-0 max-w-10 flex-1 place-items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            aria-hidden
            className={cn(
              'h-1.5 max-w-full rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none',
              i === at ? 'w-4 bg-foreground/70' : 'w-1.5 bg-muted-foreground/40 group-hover/dot:bg-muted-foreground/70',
            )}
          />
        </button>
      ))}
    </nav>
  );
}
