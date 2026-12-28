'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../cn';

export interface IslandProps extends Omit<ComponentProps<'section'>, 'title'> {
  title: ReactNode;
  /** Right after the title: a count, a state, the tabs. */
  header?: ReactNode;
  /** At the far end of the header: icon buttons, or a quiet word. */
  actions?: ReactNode;
  variant?: 'default' | 'wide' | 'tall' | 'narrow';
  /** The 32 px strip of islands that stand side by side: a small title, small icon buttons. A narrow island always has it. */
  compact?: boolean;
}

export function Island({ title, header, actions, children, variant = 'default', compact = variant === 'narrow', className, ...props }: IslandProps) {
  const id = useId();
  return (
    <section {...props} aria-labelledby={id} className={cn('min-w-0 rounded-kit-island bg-kit-surface-0 text-kit-foreground', !compact && 'p-kit-island-padding',
      variant === 'wide' && 'lg:col-span-2', variant === 'tall' && 'lg:row-span-2', variant === 'narrow' && 'w-full sm:max-w-[360px]', className)}>
      <div className={cn('flex items-center gap-2', compact ? 'h-8 pl-4 pr-1 kit-coarse:h-kit-touch-target' : 'mb-3 min-h-6')}>
        <h2 id={id} className={cn('min-w-0 truncate', compact ? 'text-kit-ui font-semibold' : 'text-kit-h2')}>{title}</h2>
        {header}
        {actions && <div className="ml-auto flex shrink-0 items-center gap-1 text-kit-small text-kit-muted-foreground">{actions}</div>}
      </div>
      {compact ? <div className="px-4 pb-4 pt-2">{children}</div> : children}
    </section>
  );
}

export function IslandWorkspace({ className, ...props }: ComponentProps<'main'>) {
  // The backdrop is spelled as an image: by its name, `cn` takes it for a second colour and drops the first.
  return <main {...props} className={cn('grid grid-cols-1 gap-kit-island-gap rounded-kit-workspace bg-kit-surface-sunken bg-[image:var(--kit-backdrop-calm)] p-kit-island-gap lg:grid-cols-2', className)} />;
}
