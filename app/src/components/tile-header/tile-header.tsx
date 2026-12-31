'use client';

/**
 * The one header of everything that sits on a page: a widget's card, a stack
 * of them, an island, a popup. From left to right: the picto and the title (or
 * the tabs), what a drag has to say, and the buttons (`tile-menu.tsx` holds the
 * menu). No handle: the header and its title are what a thing is moved by.
 *
 * Something docked has its menu and its close button, nothing else; minimise
 * belongs to a popup.
 *
 * The buttons hide until the pointer is on the header (`island-reveal.ts`);
 * their room is kept, so nothing moves when they show.
 */

import type { CSSProperties, HTMLAttributes, MouseEvent, PointerEvent, ReactElement, ReactNode } from 'react';
import { Minus, X } from 'lucide-react';
import { revealClasses, revealZone } from '@/components/islands/island-reveal';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { TILE_BUTTON, TileMenuButton, TilePointerMenu, type TileMenu } from './tile-menu';

export const TILE_HEADER_PX = 32;

export type TileHeaderProps = {
  /** What the pointer must be on for the controls to show (`revealZone`). */
  zone: string;
  revealed: boolean;
  /** Its buttons hide at rest. A popup's never do: it is a window. */
  hides: boolean;
  menu: TileMenu;
  menuLabel: string;
  /** The entries of the menu; absent where nothing may change. */
  menuItems?: ReactNode;
  menuButton?: boolean;
  onContextMenu?: (e: MouseEvent<HTMLElement>) => void;
  /** Where no title is there to take it by (a stack of tabs): a press on the header moves it. */
  onPointerDown?: (e: PointerEvent<HTMLElement>) => void;
  /** Said while it is dragged: which key docks it, then where to go. */
  dockHint?: 'key' | 'edge' | null;
  /** Buttons of its own kind, before the menu. */
  buttons?: ReactNode;
  /** A popup's only: a docked tile does not fold. */
  onMinimize?: () => void;
  onClose?: () => void;
  closeLabel?: string;
  className?: string;
  style?: CSSProperties;
  /** What a header that comes and goes listens to (`column-bar.tsx`). */
  listens?: Pick<HTMLAttributes<HTMLDivElement>, 'onPointerOver' | 'onPointerLeave' | 'onFocus' | 'onBlur'> & { 'data-column-bar'?: string };
  /** The title (`TileTitle`), or the tabs. */
  children: ReactNode;
};

export function TileHeader({
  zone, revealed, hides, menu, menuLabel, menuItems, menuButton = true, onContextMenu, onPointerDown, dockHint, buttons,
  onMinimize, onClose, closeLabel, className, style, listens, children,
}: TileHeaderProps): ReactElement {
  return (
    <div
      {...listens}
      {...revealZone(zone)}
      data-tile-header=""
      data-tile-menu-open={menu.open ? '' : undefined}
      onContextMenu={onContextMenu}
      onPointerDown={onPointerDown}
      className={cn('group/head flex shrink-0 items-center gap-1 px-1.5', className)}
      style={{ height: TILE_HEADER_PX, ...style }}
    >
      {children}
      {/* The title gives way to it: on a narrow popup it is the hint that must be read. */}
      {dockHint && (
        <span
          aria-hidden
          data-tile-dock-hint={dockHint}
          className="shrink-0 whitespace-nowrap rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-foreground"
        >
          {t(dockHint === 'key' ? 'islands.drag.dockKey' : 'islands.drag.dockEdge')}
        </span>
      )}
      <div data-tile-controls="" className={cn('flex shrink-0 items-center gap-1 empty:hidden', revealClasses(hides, revealed || menu.open))}>
        {buttons}
        {menuItems && menuButton && <TileMenuButton menu={menu} label={menuLabel}>{menuItems}</TileMenuButton>}
        {onMinimize && (
          <button type="button" data-tile-minimize="" aria-label={t('islands.popup.minimize')} title={t('islands.popup.minimize')} onClick={onMinimize} className={TILE_BUTTON}>
            <Minus className="size-3.5" />
          </button>
        )}
        {onClose && (
          <button
            type="button"
            data-tile-close=""
            aria-label={closeLabel}
            title={closeLabel}
            onClick={onClose}
            className={cn(TILE_BUTTON, 'hover:bg-destructive/15 hover:text-destructive')}
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      {menuItems && <TilePointerMenu menu={menu}>{menuItems}</TilePointerMenu>}
    </div>
  );
}

/** The name in a header. Hidden, it stays for a screen reader: the picto alone says nothing to it. */
export function TileTitle({ hidden, children }: { hidden: boolean; children: ReactNode }): ReactElement {
  return <span data-tile-title="" className={hidden ? 'sr-only' : 'truncate text-xs font-medium text-foreground'}>{children}</span>;
}
