import { Children, type ComponentProps, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';

export interface KanbanColumnProps extends ComponentProps<'section'> {
  name: string;
  dot: ReactNode;
  /** The neutral Count slot. */
  count: (total: number) => ReactNode;
  variant?: 'default' | 'phone';
  tabs?: ReactNode;
  empty?: ReactNode;
  dropTarget?: boolean;
}

/** One child per card. On phones the board mounts only the selected column. */
export function KanbanColumn({ name, dot, count, children, empty, variant = 'default', tabs, dropTarget, className, ...props }: KanbanColumnProps) {
  const total = Children.toArray(children).length;
  return <section {...props} className={cn('grid min-w-0 content-start gap-2 rounded-kit-card p-2 text-kit-foreground motion-safe:transition-colors motion-safe:duration-kit-fast',
    dropTarget ? 'bg-kit-primary/15' : 'bg-kit-surface-sunken', className)}>
    {variant === 'phone' && tabs}
    <h2 className="flex min-w-0 items-center gap-2 px-2 py-1.5 text-kit-ui font-semibold">
      {/* The column's name already says the state: a StatusDot keeps its word for screen readers only. */}
      <span className="inline-flex shrink-0 [&_[aria-hidden]+span]:sr-only">{dot}</span>
      <span className="min-w-0 flex-1 truncate">{name}</span>{count(total)}
    </h2>
    <ul className="grid gap-2" aria-label={t('kitProduct.column', { name, count: total })}>
      {Children.map(children, child => child != null && typeof child !== 'boolean' && <li className="min-w-0">{child}</li>)}
    </ul>
    {!total && empty}
  </section>;
}
