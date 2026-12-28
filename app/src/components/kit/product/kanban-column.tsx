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
  return <section {...props} className={cn('min-w-0 rounded-kit-island p-3 text-kit-foreground', dropTarget ? 'bg-kit-surface-3' : 'bg-kit-surface-sunken', className)}>
    {variant === 'phone' && tabs}
    <h2 className="mb-3 flex items-center gap-2 text-kit-ui font-semibold">{dot}<span className="truncate">{name}</span>{count(total)}</h2>
    <ul className="grid gap-3" aria-label={t('kitProduct.column', { name, count: total })}>
      {Children.map(children, child => child != null && typeof child !== 'boolean' && <li className="min-w-0">{child}</li>)}
    </ul>
    {!total && empty}
  </section>;
}
