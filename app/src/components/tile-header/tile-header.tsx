'use client';

/**
 * The one header of everything that sits on a page: a widget's card, a stack
 * of them, an island, a popup. From left to right: the picto and the title (or
 * the tabs), what a drag has to say, the handle that moves it, and the buttons
 * (`tile-menu.tsx` holds the menu).
 *
 * The handle and the buttons hide until the pointer is on the header
 * (`island-reveal.ts`); their room is kept, so nothing moves when they show.
 */

import type { CSSProperties, HTMLAttributes, MouseEvent, PointerEvent, ReactElement, ReactNode, Ref } from 'react';
import { GripVertical, Minus, X } from 'lucide-react';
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
  /** Said while it is dragged: which key docks it, then where to go. */
  dockHint?: 'key' | 'edge' | null;
  /** The handle (`TileHandle`). */
  handle?: ReactNode;
  /** Buttons of its own kind, before the menu. */
  buttons?: ReactNode;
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
  zone, revealed, hides, menu, menuLabel, menuItems, menuButton = true, onContextMenu, dockHint, handle, buttons,
  onMinimize, onClose, closeLabel, className, style, listens, children,
}: TileHeaderProps): ReactElement {
  return (
    <div
      {...listens}
      {...revealZone(zone)}
      data-tile-header=""
      data-tile-menu-open={menu.open ? '' : undefined}
      onContextMenu={onContextMenu}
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
      {/* After the title, or the room it keeps while unseen would push the picto off the edge. */}
      {handle}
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

const HANDLE = 'shrink-0 cursor-grab touch-none select-none rounded p-0.5 text-muted-foreground/70 transition-opacity duration-150 hover:bg-muted hover:text-foreground active:cursor-grabbing';

/**
 * What moves the whole thing. Seen with the pointer on the header only; its
 * room stays, and so does its press: a finger has no hover.
 *
 * `keyboard`: the handle is a button the keyboard lifts the card by. Without
 * it, the keyboard has another way (an island moves from its title), and the
 * handle is the pointer's alone.
 */
export function TileHandle({ revealed, title, onPointerDown, keyboard }: {
  revealed: boolean;
  title: string;
  onPointerDown?: (e: PointerEvent<HTMLElement>) => void;
  keyboard?: { ref: Ref<HTMLButtonElement>; props: HTMLAttributes<HTMLButtonElement> };
}): ReactElement {
  const className = cn(HANDLE, !revealed && 'opacity-0');
  if (keyboard) {
    return (
      <button
        type="button"
        ref={keyboard.ref}
        data-tile-handle=""
        aria-label={title}
        title={title}
        className={cn(className, 'outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring')}
        {...keyboard.props}
      >
        <GripVertical className="size-3.5" />
      </button>
    );
  }
  return (
    <span data-tile-handle="" onPointerDown={onPointerDown} title={title} aria-hidden className={className}>
      <GripVertical className="size-3.5" />
    </span>
  );
}

/** The name in a header. Hidden, it stays for a screen reader: the picto alone says nothing to it. */
export function TileTitle({ hidden, children }: { hidden: boolean; children: ReactNode }): ReactElement {
  return <span data-tile-title="" className={hidden ? 'sr-only' : 'truncate text-xs font-medium text-foreground'}>{children}</span>;
}
