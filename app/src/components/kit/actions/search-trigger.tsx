'use client';

import { useEffect, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';
import { IconButton } from './icon-button';

export interface SearchTriggerProps extends Omit<ComponentProps<'button'>, 'children' | 'type'> {
  variant?: 'frame' | 'island' | 'phone';
  /** Pass the display family's Kbd here. */
  shortcut?: ReactNode;
  onOpen: () => void;
  /** Turn off when the host already owns Ctrl K. */
  globalShortcut?: boolean;
}

export function SearchTrigger({ variant = 'frame', shortcut, globalShortcut = true, onOpen, onClick, className, ...props }: SearchTriggerProps): ReactElement {
  const blocked = props.disabled || props['aria-disabled'] === true || props['aria-disabled'] === 'true';
  useEffect(() => {
    if (blocked || !globalShortcut) return;
    function open(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
          !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      if (!event.repeat) onOpen();
    }
    window.addEventListener('keydown', open);
    return () => window.removeEventListener('keydown', open);
  }, [blocked, globalShortcut, onOpen]);

  const trigger = {
    ...props,
    'aria-label': t('kitActions.searchShortcut'),
    'aria-haspopup': 'dialog',
    'aria-keyshortcuts': 'Control+K Meta+K',
    onClick(event) {
      if (blocked) return;
      onClick?.(event);
      if (!event.defaultPrevented) onOpen();
    },
  } satisfies ComponentProps<'button'>;

  if (variant === 'phone') return <IconButton {...trigger} icon={<Search />} size="lg" className={className} />;
  return (
    <button {...trigger} type="button" className={cn(
      'inline-flex min-w-0 items-center gap-2 rounded-kit-control text-kit-ui font-normal text-kit-muted-foreground',
      'h-kit-control-height px-4 py-2 kit-coarse:min-h-kit-touch-target',
      variant === 'island' ? '[--kit-fill:var(--kit-surface-sunken)]' : '[--kit-fill:transparent]',
      KIT_FILL, KIT_PRESS, KIT_FOCUS, KIT_DISABLED, className,
    )}>
      <Search aria-hidden="true" className="size-kit-icon-size shrink-0" />
      <span className="truncate">{t('kitActions.search')}</span>
      <span aria-hidden="true" className="ms-auto shrink-0">{shortcut ?? t('kitActions.shortcut')}</span>
    </button>
  );
}
