'use client';

import { useEffect, useState, type ComponentProps, type ReactElement } from 'react';
import { cn } from '../cn';

const DELAY_MS = 300;

/** Keep quick loads from flashing a placeholder. */
export function useDelayedLoading(loading: boolean): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setVisible(true), DELAY_MS);
    return () => { clearTimeout(timer); setVisible(false); };
  }, [loading]);
  return loading && visible;
}

const shapes = {
  line: 'h-2.5 w-full rounded-kit-inline',
  avatar: 'size-8 rounded-full',
  block: 'h-14 w-full rounded-kit-card',
  pill: 'h-kit-pill-height w-24 rounded-kit-chip',
};

export interface SkeletonProps extends Omit<ComponentProps<'span'>, 'children'> {
  variant?: keyof typeof shapes;
}

/** Compose in a loading StatePanel, which names the content and carries aria-busy. */
export function Skeleton({ variant = 'line', className, ...props }: SkeletonProps): ReactElement {
  const visible = useDelayedLoading(true);
  return (
    <span {...props} aria-hidden="true" className={cn(
      'block bg-[color:color-mix(in_srgb,var(--kit-foreground)_var(--kit-state-hover),transparent)]',
      shapes[variant],
      visible ? 'motion-safe:animate-out motion-safe:fade-out-[.55] motion-safe:direction-alternate motion-safe:repeat-infinite motion-safe:ease-in-out motion-safe:[animation-duration:.8s]' : 'invisible',
      className,
    )} />
  );
}
