'use client';

/**
 * The one menu of everything that sits on a page: a widget's card (a chat
 * included), a stack of them, an island, a popup. Whoever paints the header
 * passes what applies; the order and the words are decided here, so two kinds
 * never offer the same thing in two ways.
 *
 * First what is particular to it, then its place, its header, its look, and
 * last what takes it away.
 */

import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import { AppWindow, ChevronDown, Minus, Palette, PanelRight, PanelTopClose, PanelTopOpen, Pin, PinOff, Trash2, Ungroup, X } from 'lucide-react';
import { IslandGlassSubmenu } from '@/components/islands/island-glass-menu';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPointerTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  POINTER_MENU_PLACE,
} from '@/components/ui/dropdown-menu';
import type { GlassScope } from '@/lib/glass-scope';
import { t } from '@/lib/i18n';
import type { TabLook } from '@/lib/island-tree';
import { TileAboutLines, type TileAbout } from './tile-about';

export type TileAppearance = {
  borderless: boolean;
  transparent: boolean;
  /** Absent where the title is a tab, which cannot go. */
  untitled?: boolean;
  onChange: (patch: TabLook) => void;
  /** Gives up its own choice for the site's; absent when there is none to give up. */
  onFollowSite?: () => void;
};

export type TileMenuEntry = { key: string; label: string; icon?: ReactNode; onSelect: () => void };

export type TileMenuItemsProps = {
  /** What the entries name. */
  title: string;
  /** What it says of itself, above everything that can be done to it. */
  about?: TileAbout | null;
  /** What only this kind of content, or this widget, can do. */
  extra?: readonly TileMenuEntry[];
  onPopup?: () => void;
  onDock?: () => void;
  onPin?: () => void;
  pinned?: boolean;
  onMinimize?: () => void;
  /** Where the frost sits; absent while the glass is off. */
  glass?: { value: GlassScope | null; onChange: (scope: GlassScope | null) => void };
  header?: { hidden: boolean; onChange: (hidden: boolean) => void };
  onDetachTab?: () => void;
  appearance?: TileAppearance;
  onClose?: () => void;
  closeGroup?: { label: string; onSelect: () => void };
  onDelete?: () => void;
};

export function TileMenuItems({
  title, about, extra, onPopup, onDock, onPin, pinned, onMinimize, glass, header, onDetachTab, appearance, onClose, closeGroup, onDelete,
}: TileMenuItemsProps): ReactElement {
  return (
    <>
      <TileAboutLines about={about} />
      {extra?.map((item) => (
        <DropdownMenuItem key={item.key} data-tile-menu={item.key} onSelect={item.onSelect}>
          {item.icon ?? <span className="size-4 shrink-0" />}
          {item.label}
        </DropdownMenuItem>
      ))}
      {onPopup && (
        <DropdownMenuItem data-tile-menu="popup" onSelect={onPopup}>
          <AppWindow className="size-4" aria-hidden />
          {t('islands.popup.open', { title })}
        </DropdownMenuItem>
      )}
      {onDock && (
        <DropdownMenuItem data-tile-menu="dock" onSelect={onDock}>
          <PanelRight className="size-4" aria-hidden />
          {t('islands.popup.dock')}
        </DropdownMenuItem>
      )}
      {onPin && (
        <DropdownMenuItem data-tile-menu="pin" onSelect={onPin}>
          {pinned ? <PinOff className="size-4" aria-hidden /> : <Pin className="size-4" aria-hidden />}
          {pinned ? t('islands.popup.unpin') : t('islands.popup.pin')}
        </DropdownMenuItem>
      )}
      {onMinimize && (
        <DropdownMenuItem data-tile-menu="minimize" onSelect={onMinimize}>
          <Minus className="size-4" aria-hidden />
          {t('islands.popup.minimize')}
        </DropdownMenuItem>
      )}
      {onDetachTab && (
        <DropdownMenuItem data-tile-menu="detach-tab" onSelect={onDetachTab}>
          <Ungroup className="size-4" aria-hidden />
          {t('widgets.detach')}
        </DropdownMenuItem>
      )}
      {header && (
        <DropdownMenuItem data-tile-menu="hide-header" onSelect={() => header.onChange(!header.hidden)}>
          {header.hidden ? <PanelTopOpen className="size-4" aria-hidden /> : <PanelTopClose className="size-4" aria-hidden />}
          {header.hidden ? t('islands.header.show') : t('islands.header.hide')}
        </DropdownMenuItem>
      )}
      {glass && <IslandGlassSubmenu value={glass.value} onChange={glass.onChange} />}
      {appearance && <AppearanceSubmenu {...appearance} />}
      {onClose && (
        <DropdownMenuItem data-tile-menu="close" onSelect={onClose}>
          <X className="size-4" aria-hidden />
          {t('islands.closeTab', { title })}
        </DropdownMenuItem>
      )}
      {closeGroup && (
        <DropdownMenuItem data-tile-menu="close-island" onSelect={closeGroup.onSelect}>
          <X className="size-4" aria-hidden />
          {closeGroup.label}
        </DropdownMenuItem>
      )}
      {onDelete && (
        <DropdownMenuItem data-tile-menu="delete" variant="destructive" className="mt-1" aria-label={t('widgets.remove', { title })} onSelect={onDelete}>
          <Trash2 className="size-4" aria-hidden />
          {t('widgets.delete')}
        </DropdownMenuItem>
      )}
    </>
  );
}

function AppearanceSubmenu({ borderless, transparent, untitled, onChange, onFollowSite }: TileAppearance): ReactElement {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger data-tile-menu="appearance">
        <Palette className="size-4" aria-hidden />
        {t('widgets.style')}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuCheckboxItem data-tile-look="borderless" checked={borderless} onCheckedChange={(on) => onChange({ borderless: on === true })}>
          {t('widgets.borderless')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem data-tile-look="transparent" checked={transparent} onCheckedChange={(on) => onChange({ transparent: on === true })}>
          {t('widgets.transparent')}
        </DropdownMenuCheckboxItem>
        {untitled !== undefined && (
          <DropdownMenuCheckboxItem data-tile-look="untitled" checked={untitled} onCheckedChange={(on) => onChange({ untitled: on === true })}>
            {t('widgets.untitled')}
          </DropdownMenuCheckboxItem>
        )}
        {onFollowSite && (
          <DropdownMenuItem data-tile-look="follow" inset onSelect={onFollowSite}>{t('widgets.followSiteStyle')}</DropdownMenuItem>
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

export type TileMenu = {
  open: boolean;
  /** `null` while closed. */
  from: 'button' | 'pointer' | null;
  at: { x: number; y: number } | null;
  openFromButton: () => void;
  openFromAnchor: (anchor: HTMLElement) => void;
  restoreFocus: () => void;
  openAt: (at: { x: number; y: number }) => void;
  close: () => void;
};

/**
 * Where the menu was asked from: its button and the keyboard, or a right click,
 * which opens it under the pointer. `onClosed` runs however it was opened.
 */
export function useTileMenu(onClosed?: () => void): TileMenu {
  const [from, setFrom] = useState<TileMenu['from']>(null);
  const [at, setAt] = useState<TileMenu['at']>(null);
  const anchor = useRef<HTMLElement | null>(null);
  return {
    open: from !== null,
    from,
    at,
    openFromButton: () => setFrom('button'),
    openAt: (point) => { anchor.current = null; setAt(point); setFrom('pointer'); },
    openFromAnchor: (element) => {
      anchor.current = element;
      const { left, bottom } = element.getBoundingClientRect();
      setAt({ x: left, y: bottom });
      setFrom('pointer');
    },
    restoreFocus: () => {
      anchor.current?.focus({ preventScroll: true });
      anchor.current = null;
    },
    close: () => { setFrom(null); onClosed?.(); },
  };
}

export const TILE_BUTTON = 'shrink-0 rounded-md p-1 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring';

/** The menu, from its button. */
export function TileMenuButton({ menu, label, children }: {
  menu: TileMenu;
  /** Its accessible name and tooltip. */
  label: string;
  children: ReactNode;
}): ReactElement {
  return (
    <DropdownMenu open={menu.from === 'button'} onOpenChange={(open) => { if (open) menu.openFromButton(); else menu.close(); }}>
      <DropdownMenuTrigger aria-label={label} title={label} data-tile-menu-button="" className={TILE_BUTTON}>
        <ChevronDown className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The same menu, under the pointer that asked for it. */
export function TilePointerMenu({ menu, modal, children }: { menu: TileMenu; modal?: boolean; children: ReactNode }): ReactElement | null {
  if (!menu.at) return null;
  return (
    <DropdownMenu modal={modal} open={menu.from === 'pointer'} onOpenChange={(open) => { if (!open) menu.close(); }}>
      <DropdownMenuPointerTrigger at={menu.at} />
      <DropdownMenuContent {...POINTER_MENU_PLACE} onCloseAutoFocus={(e) => {
        e.preventDefault();
        menu.restoreFocus();
      }}>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
