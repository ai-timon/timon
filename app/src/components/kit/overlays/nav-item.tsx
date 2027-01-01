import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../cn';
import { Count } from '../display/count';
import { KIT_FILL, KIT_FOCUS_INSET } from '../states';
import { Tooltip } from './tooltip';

export interface NavItemProps extends ComponentProps<'a'> {
  href: string;
  icon: ReactNode;
  label: string;
  active?: boolean;
  variant?: 'pinned' | 'rail' | 'bottom-bar';
  /** A number is drawn as a `Count`, yellow with `attention`. */
  count?: ReactNode;
  countLabel?: string;
  attention?: boolean;
}

export function NavItem({ icon, label, active, variant = 'pinned', count, countLabel, attention, className, ...props }: NavItemProps) {
  const rail = variant === 'rail';
  const bottom = variant === 'bottom-bar';
  const countText = countLabel ?? (typeof count === 'number' || typeof count === 'string' ? count : undefined);
  const name = countText ? label + ', ' + countText : label;
  const badge = typeof count === 'number' ? !!count && <Count value={count} attention={attention} /> : count;
  const link = (
    <a {...props} aria-current={active ? 'page' : undefined} aria-label={name}
      className={cn('relative flex min-w-0 items-center text-kit-ui kit-hover:text-kit-foreground',
        active ? 'font-semibold text-kit-foreground' : 'text-kit-muted-foreground',
        bottom ? 'h-[52px] min-w-[72px] flex-1 flex-col gap-1 rounded-kit-card pt-1 text-kit-micro' : [
          'min-h-kit-touch-target rounded-kit-control sm:min-h-9 kit-coarse:min-h-kit-touch-target',
          rail ? 'w-10 justify-center' : 'gap-3 px-3',
          active ? '[--kit-fill:var(--kit-surface-0)]' : '[--kit-fill:transparent]', KIT_FILL,
        ],
        KIT_FOCUS_INSET, className)}>
      <span className="relative shrink-0 [&_svg]:size-kit-icon-size" aria-hidden="true">
        {icon}
        {bottom && !!badge && <span className="absolute -top-2.5 left-2 flex">{badge}</span>}
      </span>
      {!rail && <span className="max-w-full truncate">{label}</span>}
      {rail && !!badge && <span aria-hidden="true" className={cn('absolute right-1.5 top-1.5 size-1.5 rounded-kit-chip', attention ? 'bg-kit-warning' : 'bg-current')} />}
      {variant === 'pinned' && !!badge && <span className="ml-auto flex shrink-0">{badge}</span>}
      {/* The bar has no room for a filled entry: the light says which page is open. */}
      {bottom && active && <span aria-hidden="true" className="absolute bottom-0.5 left-1/2 h-0.5 w-9 -translate-x-1/2 rounded-kit-chip bg-kit-indicator-fill [filter:var(--kit-indicator-glow)] contrast-more:bg-kit-primary-glow contrast-more:bg-none contrast-more:filter-none" />}
    </a>
  );
  return rail ? <Tooltip label={name}>{link}</Tooltip> : link;
}
