'use client';

import { useEffect, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FIELD_FILL, KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';
import { Kbd } from '../display/kbd';
import { IconButton } from './icon-button';

export interface SearchTriggerProps extends Omit<ComponentProps<'button'>, 'children' | 'type'> {
  variant?: 'frame' | 'island' | 'phone';
  /** What it looks through, when not everything: "Search a conversation". */
  label?: string;
  /** Another shortcut than Ctrl K, in a Kbd. */
  shortcut?: ReactNode;
  onOpen: () => void;
  /** Turn off when the host already owns Ctrl K. */
  globalShortcut?: boolean;
}

export function SearchTrigger({ variant = 'frame', label, shortcut, globalShortcut = true, onOpen, onClick, className, ...props }: SearchTriggerProps): ReactElement {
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
    // What is written stays in the name, or voice control could not press it.
    'aria-label': label ? `${label} (${t('kitActions.shortcut')})` : t('kitActions.searchShortcut'),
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
      'inline-flex min-w-60 max-w-full items-center gap-2 rounded-kit-control text-start text-kit-ui font-normal text-kit-muted-foreground',
      'h-kit-control-height ps-4 pe-2 kit-coarse:min-h-kit-touch-target',
      // The island variant is drawn as a field, the frame one as a bare button.
      variant === 'island' ? cn('[--kit-fill:var(--kit-surface-sunken)]', KIT_FIELD_FILL) : cn('[--kit-fill:transparent]', KIT_FILL),
      KIT_PRESS, KIT_FOCUS, KIT_DISABLED, className,
    )}>
      <Search aria-hidden="true" strokeWidth={1.75} className="size-kit-icon-size shrink-0" />
      <span className="truncate">{label ?? t('kitActions.search')}</span>
      <span aria-hidden="true" className="ms-auto flex shrink-0">{shortcut ?? <Kbd sunken={variant === 'island'}>{t('kitActions.shortcut')}</Kbd>}</span>
    </button>
  );
}
