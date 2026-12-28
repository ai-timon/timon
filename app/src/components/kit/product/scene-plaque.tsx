import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../cn';

export type ScenePlaqueProps = ComponentProps<'span'> & (
  | { variant: 'figure'; figure: string | number }
  | { variant?: 'name'; dot?: ReactNode; state?: string }
);

export function ScenePlaque({ children, className, ...props }: ScenePlaqueProps) {
  const base = 'inline-flex min-w-0 max-w-full items-center justify-center gap-1 rounded-kit-chip bg-kit-surface-1 text-kit-small text-kit-foreground [.light_&]:bg-kit-surface-3 [[data-kit-theme=light]_&]:bg-kit-surface-3';
  if (props.variant === 'figure') {
    const { figure, variant, ...rest } = props;
    return <span {...rest} className={cn(base, 'min-h-10 flex-wrap px-3 py-2.5 text-center max-sm:flex-1 max-sm:flex-col sm:px-4 sm:py-2', className)}>
      <span key={figure} className="text-kit-h2 tabular-nums motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-fast">{figure}</span>
      <span className="min-w-0 break-words">{children}</span>
    </span>;
  }
  const { dot, state, variant, ...rest } = props;
  return <span {...rest} className={cn(base, 'h-7 px-2', className)}>
    {dot && <span aria-hidden="true" className="inline-flex shrink-0">{dot}</span>}
    <span className="truncate font-semibold">{children}</span>
    {state && <span className="sr-only truncate text-kit-micro text-kit-muted-foreground lg:not-sr-only">{state}</span>}
  </span>;
}
