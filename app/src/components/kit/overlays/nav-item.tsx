import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS_INSET } from '../states';
import { Tooltip } from './tooltip';

export interface NavItemProps extends ComponentProps<'a'> {
  href: string;
  icon: ReactNode;
  label: string;
  active?: boolean;
  variant?: 'pinned' | 'rail' | 'bottom-bar';
  count?: ReactNode;
  countLabel?: string;
  attention?: boolean;
}

export function NavItem({ icon, label, active, variant = 'pinned', count, countLabel, attention, className, ...props }: NavItemProps) {
  const rail = variant === 'rail';
  const compact = variant !== 'pinned';
  const countText = countLabel ?? (typeof count === 'number' || typeof count === 'string' ? count : undefined);
  const name = countText ? label + ', ' + countText : label;
  const link = (
    <a {...props} aria-current={active ? 'page' : undefined} aria-label={name}
      className={cn('relative flex min-h-kit-touch-target min-w-0 items-center gap-2 rounded-kit-control px-3 text-kit-ui kit-hover:text-kit-foreground sm:min-h-9 kit-coarse:min-h-kit-touch-target',
        compact && 'justify-center', variant === 'bottom-bar' && 'flex-1 flex-col gap-0 text-kit-micro',
        active ? '[--kit-fill:var(--kit-surface-0)] font-semibold text-kit-foreground' : '[--kit-fill:transparent] text-kit-muted-foreground',
        KIT_FILL, KIT_FOCUS_INSET, className)}>
      <span className="relative shrink-0 [&_svg]:size-kit-icon-size" aria-hidden="true">
        {icon}
        {compact && !!count && <span className={cn('absolute -right-1 -top-1 size-1.5 rounded-kit-chip', attention ? 'bg-kit-warning' : 'bg-current')} />}
      </span>
      {!rail && <span className="max-w-full truncate">{label}</span>}
      {!compact && !!count && <span className="ml-auto">{count}</span>}
    </a>
  );
  return rail ? <Tooltip label={name}>{link}</Tooltip> : link;
}
