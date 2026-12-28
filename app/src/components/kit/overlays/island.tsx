'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../cn';

export interface IslandProps extends Omit<ComponentProps<'section'>, 'title'> {
  title: ReactNode;
  header?: ReactNode;
  variant?: 'default' | 'wide' | 'tall' | 'narrow';
}

export function Island({ title, header, children, variant = 'default', className, ...props }: IslandProps) {
  const id = useId();
  return (
    <section {...props} aria-labelledby={id} className={cn('min-w-0 rounded-kit-island bg-kit-surface-0 p-kit-island-padding text-kit-foreground',
      variant === 'wide' && 'lg:col-span-2', variant === 'tall' && 'lg:row-span-2', variant === 'narrow' && 'w-full sm:max-w-[360px]', className)}>
      <div className="mb-4 flex min-h-8 items-center gap-3">
        <h2 id={id} className="min-w-0 truncate text-kit-h2">{title}</h2>
        {header}
      </div>
      {children}
    </section>
  );
}

export function IslandWorkspace({ className, ...props }: ComponentProps<'main'>) {
  return <main {...props} className={cn('grid grid-cols-1 gap-kit-island-gap rounded-kit-workspace bg-kit-surface-sunken bg-kit-backdrop-calm p-kit-island-gap lg:grid-cols-2', className)} />;
}
