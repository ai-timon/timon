'use client';

/**
 * The columns of the chat on a phone: one page each, on either side of the
 * conversation, where they stand on a computer (`phonePages`). A swipe turns
 * to the neighbour; the dots say where one is and do the same from a tap, the
 * keyboard, or the mouse of a window that is only as narrow as a phone. The
 * menu a column has on its tab elsewhere is on its dot here: a long press, a
 * right click, the Menu key.
 *
 * The dots take no height: they are drawn in the gap every page leaves under
 * the top bar. The pages are children of `area`, marked `SWIPE_PAGE`, painted
 * by the chat.
 */

// Explicit import: the test compilation turns JSX into `React.createElement` (tsconfig `jsx: preserve`).
import React, { useState, type ReactElement, type RefObject } from 'react';
import { useTabSwipe } from '@/components/islands/use-tab-swipe';
import { t } from '@/lib/i18n';
import { usePhoneColumn } from '@/lib/phone-bar';
import { cn } from '@/lib/utils';
import { useMenuPress } from './chat-column-menu';
import { FileContextMenu, type FileMenuItem } from './file-context-menu';

export type ChatPhonePage = {
  id: string;
  label: string;
  /** The column's menu; empty when there is nothing to do with it (the conversation). */
  menu: FileMenuItem[];
};

function PageDot({ page, current, onShow, onMenu }: {
  page: ChatPhonePage;
  current: boolean;
  onShow: () => void;
  onMenu?: (x: number, y: number) => void;
}): ReactElement {
  const menuPress = useMenuPress(onMenu);
  return (
    // The dot is small, what a finger aims at is not: it hangs over the top of the page.
    <button
      type="button"
      aria-label={page.label}
      aria-current={current ? 'page' : undefined}
      title={[page.label, onMenu && t('chatPage.columnMenuHint')].filter(Boolean).join('\n')}
      onClick={onShow}
      {...menuPress}
      className="group/dot pointer-events-auto flex h-5 min-w-0 max-w-10 flex-1 touch-manipulation select-none justify-center pt-[3px] outline-none [-webkit-touch-callout:none]"
    >
      <span
        aria-hidden
        className={cn(
          'h-[3px] max-w-full rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none',
          'group-focus-visible/dot:ring-2 group-focus-visible/dot:ring-ring',
          current ? 'w-4 bg-foreground/70' : 'w-1.5 bg-muted-foreground/60 group-hover/dot:bg-muted-foreground',
        )}
      />
    </button>
  );
}

export function ChatPhonePages({ area, pages, shown, onShow, swipe, column }: {
  area: RefObject<HTMLElement | null>;
  /** From left to right. */
  pages: readonly ChatPhonePage[];
  shown: string;
  onShow: (id: string) => void;
  /** Off while a card is dragged or the layout edited: those gestures move too. */
  swipe: boolean;
  /** What the top bar calls the column on screen; `null` for the conversation, which says its own title. */
  column: string | null;
}): ReactElement | null {
  usePhoneColumn(column);
  const at = pages.findIndex((page) => page.id === shown);
  const several = at >= 0 && pages.length > 1;
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  useTabSwipe(area, {
    enabled: several && swipe,
    shown,
    canTurn: (step) => pages[at + step] !== undefined,
    onTurn: (step) => { const next = pages[at + step]; if (next) onShow(next.id); },
  });
  if (!several) return null;
  const menuOf = menu && pages.find((page) => page.id === menu.id);
  return (
    <nav aria-label={t('chatPage.phonePages')} data-chat-page-dots="" className="pointer-events-none relative z-10 h-0 shrink-0">
      <div className="absolute inset-x-0 top-0 flex justify-center px-8">
        {pages.map((page, i) => (
          <PageDot
            key={page.id}
            page={page}
            current={i === at}
            onShow={() => onShow(page.id)}
            onMenu={page.menu.length > 0 ? (x, y) => setMenu({ id: page.id, x, y }) : undefined}
          />
        ))}
      </div>
      {menu && menuOf && (
        <FileContextMenu
          x={menu.x}
          y={menu.y}
          label={t('chatPage.columnMenu', { column: menuOf.label })}
          items={menuOf.menu}
          onClose={() => setMenu(null)}
        />
      )}
    </nav>
  );
}
