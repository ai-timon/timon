'use client';

import type { ComponentProps } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { Drawer } from './drawer';
import { useNarrowerThan } from './dialog-layer';
import { NavItem, type NavItemProps } from './nav-item';

export interface NavigationEntry extends NavItemProps {
  expertOnly?: boolean;
  /** In display order: Home or Cockpit, Conversations, Decisions. */
  bottom?: 1 | 2 | 3;
}

export interface VerticalNavProps extends ComponentProps<'nav'> {
  groups: NavigationEntry[][];
  settings?: NavItemProps;
  variant?: 'pinned' | 'rail' | 'drawer' | 'bottom-bar';
  expert?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function VerticalNav({ groups, settings, variant, expert, open, onOpenChange, className, onKeyDown, ...props }: VerticalNavProps) {
  const narrow = useNarrowerThan(1024);
  const mode = variant === 'drawer' || variant === 'bottom-bar' ? variant
    : narrow ? 'rail' : variant ?? (expert ? 'rail' : 'pinned');
  const bottom = mode === 'bottom-bar';
  const rail = mode === 'rail';
  const visible = groups.map(group => group.filter(entry => expert || !entry.expertOnly)).filter(group => group.length);
  const rows = bottom ? [visible.flat().filter(entry => entry.bottom).sort((a, b) => a.bottom! - b.bottom!)] : visible;
  function item({ expertOnly, bottom: position, onClick, ...entry }: NavigationEntry) {
    return <NavItem key={entry.href} {...entry} variant={mode === 'drawer' ? 'pinned' : mode} onClick={event => {
      onClick?.(event);
      if (mode === 'drawer' && !event.defaultPrevented) onOpenChange?.(false);
    }} />;
  }
  const nav = (
    <nav aria-label={t('kitOverlays.main')} data-kit-density={rail ? 'expert' : mode === 'pinned' ? 'basic' : undefined} {...props}
      onKeyDown={event => {
        onKeyDown?.(event);
        if (event.defaultPrevented) return;
        const keys = bottom ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
        if (!keys.includes(event.key)) return;
        const links = Array.from(event.currentTarget.querySelectorAll('a'));
        const i = links.findIndex(link => link === event.target);
        if (i < 0) return;
        event.preventDefault();
        links[(i + (event.key === keys[0] ? -1 : 1) + links.length) % links.length]?.focus();
      }}
      className={cn('flex min-h-0 flex-col gap-4 overflow-auto scroll-p-2',
        bottom ? 'fixed inset-x-0 bottom-0 z-30 overflow-visible bg-kit-chrome px-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] pt-2 sm:hidden'
          : mode === 'drawer' ? 'h-full [&_a]:min-h-kit-touch-target'
          : ['hidden w-kit-nav-width shrink-0 bg-kit-chrome p-2', rail ? 'sm:flex' : 'lg:flex'],
        className)}>
      {rows.map((group, i) => <div key={i} className={cn('flex', bottom ? 'justify-around' : 'flex-col gap-0.5')}>{group.map(item)}</div>)}
      {!bottom && settings && item(settings)}
    </nav>
  );
  return mode === 'drawer' ? <Drawer variant="modal" open={!!open} onOpenChange={next => onOpenChange?.(next)} title={t('kitOverlays.main')}>{nav}</Drawer> : nav;
}
