'use client';

import { useRef, type ComponentProps, type KeyboardEvent, type ReactElement, type ReactNode, type TouchEvent } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS_INSET } from '../states';

const SWIPE_DISTANCE = 48;
const LINES = { 1: 'block truncate', 2: 'line-clamp-2 break-words' } as const;

type RowContent = {
  title: string;
  subtitle?: ReactNode;
  status?: ReactNode;
  time?: ReactNode;
  head?: ReactNode;
  variant?: 'default' | 'unread' | 'selected';
  /** An unread row can also be the current one. */
  unread?: boolean;
  /** `start`: the dot has a column of its own before the head, as in the bell's list. */
  unreadColumn?: 'start' | 'end';
  read?: boolean;
  /** `2`: what belongs to the row above it. Quieter and lower; the status and the line under the title wrap together. */
  level?: 1 | 2;
  /** How many lines each text may take before it is cut. On a two-line title, what does not fit beside the status goes under it. */
  titleLines?: 1 | 2;
  subtitleLines?: 1 | 2;
  onSwipe?: () => void;
};

export type ListRowProps = RowContent & (
  | (Omit<ComponentProps<'button'>, 'title' | 'children'> & { href?: never })
  | (Omit<ComponentProps<'a'>, 'title' | 'children' | 'href'> & { href: string })
);

function moveOption(event: KeyboardEvent<HTMLButtonElement>): void {
  const box = event.currentTarget.closest('[role="listbox"]');
  if (!box || event.defaultPrevented) return;
  const options = Array.from(box.querySelectorAll<HTMLElement>('[role="option"]:not(:disabled, [aria-disabled="true"])'));
  const index = options.indexOf(event.currentTarget);
  const next = event.key === 'ArrowDown' ? index + 1 : event.key === 'ArrowUp' ? index - 1
    : event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : null;
  if (next === null || !options.length) return;
  event.preventDefault();
  const target = options[(next + options.length) % options.length]!;
  for (const option of options) option.tabIndex = option === target ? 0 : -1;
  target.focus();
}

export function ListRow({
  title, subtitle, status, time, head, variant = 'default', unread = variant === 'unread', unreadColumn = 'end', read, level = 1, titleLines = 1, subtitleLines = 1, onSwipe, className, ...props
}: ListRowProps): ReactElement {
  const start = useRef<{ x: number; y: number } | null>(null);
  const selected = variant === 'selected';
  const nested = level === 2;
  const classes = cn(
    'flex w-full min-w-0 items-center gap-3 rounded-kit-item px-3 py-2 text-start',
    nested ? 'min-h-kit-row-height kit-coarse:min-h-kit-touch-target' : 'min-h-16 sm:min-h-kit-list-row-height',
    'motion-safe:animate-in motion-safe:slide-in-from-top-1 motion-safe:[animation-duration:var(--kit-duration-base)] motion-safe:kit-press:scale-[.99]',
    '[&_[data-time]]:kit-hover:text-kit-muted-foreground [&_[data-secondary]]:kit-press:text-kit-foreground-2',
    selected ? '[--kit-fill:var(--kit-surface-4)]' : '[--kit-fill:transparent]',
    KIT_FILL, KIT_FOCUS_INSET, KIT_DISABLED, className,
  );
  const leading = unreadColumn === 'start';
  const dot = <span aria-hidden="true" className="size-kit-dot-size rounded-full bg-kit-primary" />;
  const content = (
    <>
      {/* Kept when read: the heads of a feed stay on one line. */}
      {leading && <span className="flex h-5 w-kit-dot-size shrink-0 items-center self-start">{unread && dot}</span>}
      {head && <span aria-hidden="true" className="size-8 shrink-0 [&>*]:size-full">{head}</span>}
      <span className="min-w-0 flex-1">
        <span data-title="" className={cn(LINES[titleLines], 'text-kit-ui', (read || nested) && !unread ? 'font-medium text-kit-foreground-2' : 'font-semibold text-kit-foreground')}>{title}</span>
        {(subtitle != null || status) && (
          <span className={cn('flex items-center gap-2', (nested || titleLines === 2) && 'flex-wrap gap-y-0', status && 'mt-0.5')}>
            {status && <span className="flex shrink-0">{status}</span>}
            {subtitle != null && <span data-secondary="" className={cn(LINES[subtitleLines], 'min-w-0 text-kit-small text-kit-muted-foreground')}>{subtitle}</span>}
          </span>
        )}
      </span>
      {(time != null || unread) && (
        <span className="mt-1 flex shrink-0 flex-col items-end gap-1.5 self-start">
          <span data-time="" data-secondary="" className={cn('text-kit-micro tabular-nums', selected ? 'text-kit-muted-foreground' : 'text-kit-faint-foreground')}>{time}</span>
          {unread && !leading && dot}
          {/* Always last: the title is what the row is called. */}
          {unread && <span className="sr-only">{t('kitDisplay.unread')}</span>}
        </span>
      )}
    </>
  );

  const swipe = onSwipe && {
    onTouchStart(event: TouchEvent) {
      const touch = event.touches[0];
      start.current = touch && event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
    },
    onTouchEnd(event: TouchEvent) {
      const from = start.current;
      start.current = null;
      const to = event.changedTouches[0];
      if (!from || !to) return;
      const distance = Math.abs(to.clientX - from.x);
      if (distance >= SWIPE_DISTANCE && distance > Math.abs(to.clientY - from.y) * 2) {
        event.preventDefault();
        onSwipe();
      }
    },
  };
  if (props.href !== undefined) {
    return <a aria-current={selected ? 'page' : undefined} {...swipe} {...props} className={classes}>{content}</a>;
  }
  const option = props.role === 'option';
  return (
    <button type="button" aria-current={!option && selected ? true : undefined} aria-selected={option ? selected : undefined}
      tabIndex={option && !selected ? -1 : undefined} {...swipe} {...props} className={classes}
      onKeyDown={event => {
        props.onKeyDown?.(event);
        if (option) moveOption(event);
      }}>
      {content}
    </button>
  );
}
