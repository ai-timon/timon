import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../cn';

export type ScenePlaqueProps = ComponentProps<'span'> & { dot?: ReactNode } & (
  | { variant: 'figure'; figure: string | number }
  | { variant?: 'name'; state?: string }
);

export function ScenePlaque({ children, className, dot, ...props }: ScenePlaqueProps) {
  const base = 'inline-flex min-w-0 max-w-full items-center whitespace-nowrap rounded-kit-chip bg-kit-surface-1 text-kit-foreground [.light_&]:bg-kit-surface-3 [[data-kit-theme=light]_&]:bg-kit-surface-3';
  const mark = dot && <span aria-hidden="true" className="inline-flex shrink-0">{dot}</span>;
  if (props.variant === 'figure') {
    const { figure, variant, ...rest } = props;
    return <span {...rest} className={cn(base, 'h-10 gap-1.5 pe-3 ps-2.5 sm:gap-2 sm:px-4', className)}>
      {mark}
      <span key={figure} className="min-w-[.6em] text-center text-kit-h2 tabular-nums motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-fast">{figure}</span>
      <span className="truncate text-kit-small text-kit-muted-foreground">{children}</span>
    </span>;
  }
  const { state, variant, ...rest } = props;
  return <span {...rest} className={cn(base, 'h-7 gap-1.5 pe-3 ps-2.5 text-kit-small', className)}>
    {mark}
    <span className={cn('truncate font-semibold', state && 'lg:shrink-0')}>{children}</span>
    {state && <span className="sr-only min-w-0 shrink-[99] text-kit-micro text-kit-muted-foreground lg:not-sr-only lg:truncate">{state}</span>}
  </span>;
}
