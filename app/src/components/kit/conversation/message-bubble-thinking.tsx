import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../cn';

/** Three dots that breathe, then who is at it and since when. Under reduced motion they stand still. */
export function ThinkingLine({ elapsed, className, children, ...props }: ComponentProps<'span'> & { elapsed?: ReactNode }) {
  return (
    <span {...props} className={cn('flex min-w-0 items-center gap-2 text-kit-small text-kit-muted-foreground', className)}>
      {[0, 1, 2].map(i => <span key={i} aria-hidden="true" style={{ animationDelay: i * 200 + 'ms' }}
        className="size-1.5 shrink-0 rounded-full bg-kit-state-working motion-safe:animate-pulse motion-safe:[animation-duration:1.4s]" />)}
      <span className="truncate tabular-nums">{children}{elapsed && <> · {elapsed}</>}</span>
    </span>
  );
}
