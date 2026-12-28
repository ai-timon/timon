import type { ComponentProps, ReactElement } from 'react';
import { getLocale } from '@/lib/i18n';
import { cn } from '../cn';

export interface CountProps extends Omit<ComponentProps<'span'>, 'children'> {
  value: number;
  variant?: 'neutral' | 'attention' | 'badge' | 'dot';
  /** Only when the count represents decisions waiting for the user. */
  attention?: boolean;
}

export function Count({ value, variant = 'neutral', attention, className, ...props }: CountProps): ReactElement {
  const count = value.toLocaleString(getLocale());
  const dot = variant === 'dot';
  return (
    <span {...props} className={cn(
      'inline-flex shrink-0 items-center justify-center rounded-kit-chip text-kit-micro font-[650] tabular-nums',
      attention || variant === 'attention' ? 'bg-kit-warning text-kit-primary-foreground' : 'bg-kit-surface-4 text-kit-foreground',
      dot ? 'size-1.5' : variant === 'badge'
        ? 'absolute -end-kit-badge-inset -top-kit-badge-inset h-kit-badge-size min-w-kit-badge-size px-1'
        : 'h-kit-count-size min-w-kit-count-size px-1',
      className,
    )}>
      {dot || value > 99 ? <span className="sr-only">{count}</span> : null}
      {!dot && <span key={value} aria-hidden={value > 99 || undefined} className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-fast">{value > 99 ? '99+' : count}</span>}
    </span>
  );
}
