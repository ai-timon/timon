'use client';

import type { ComponentProps, KeyboardEvent, ReactElement, ReactNode } from 'react';
import { cn } from '../cn';
import { ScrollFade } from './scroll-fade';

export interface SettingsNavGroup {
  title: string;
  /** NavItem entries; ListRow entries in the `page` variant. */
  items: ReactNode;
}

export interface SettingsNavProps extends ComponentProps<'nav'> {
  label: string;
  search?: ReactNode;
  /** Above the groups, such as the account. */
  top?: ReactNode;
  groups: readonly SettingsNavGroup[];
  /** Stays in sight under the groups. */
  footer?: ReactNode;
  /** `rail`: icons only, in a narrow island. `page`: the whole screen, the search under the thumb. */
  variant?: 'full' | 'rail' | 'page';
}

const ENTRIES = 'a[href], button:not(:disabled)';

/** The categories of a settings window, by group. `full` and `rail` stand on the chrome, beside an island. */
export function SettingsNav({ label, search, top, groups, footer, variant = 'full', className, onKeyDown, ...props }: SettingsNavProps): ReactElement {
  const rail = variant === 'rail';
  const page = variant === 'page';
  const surface = (items: ReactNode) => page ? <div className="rounded-kit-card bg-kit-surface-1 p-1">{items}</div> : items;
  const walk = (event: KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    const entries = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-entries]')).flatMap((zone) => Array.from(zone.querySelectorAll<HTMLElement>(ENTRIES)));
    const at = entries.indexOf(event.target as HTMLElement);
    if (at < 0) return;
    event.preventDefault();
    entries[(at + (event.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length]?.focus();
  };
  return (
    <nav {...props} aria-label={label} onKeyDown={walk} className={cn('flex min-h-0 flex-col gap-2',
      rail ? 'w-14 shrink-0 items-center px-2 pb-2' : page ? 'min-w-0 flex-1 flex-col-reverse p-3' : 'w-60 shrink-0 px-2 pb-2', className)}>
      {search && <div className="shrink-0">{search}</div>}
      {/* The margin leaves room for the focus ring, which a scrolled body would cut. */}
      <ScrollFade edges="bottom" data-entries="" className={cn('-mx-1 flex flex-1 flex-col px-1 py-1', rail ? 'items-center gap-3' : page ? 'gap-4' : 'gap-3')}>
        {top}
        {groups.map((group) => <div key={group.title} role="group" aria-label={group.title} className="flex shrink-0 flex-col">
          {!rail && <span aria-hidden="true" className="px-3 pb-1 text-kit-micro text-kit-muted-foreground">{group.title}</span>}
          {surface(group.items)}
        </div>)}
        {page && footer && <div className="shrink-0">{surface(footer)}</div>}
      </ScrollFade>
      {!page && footer && <div data-entries="" className="shrink-0">{footer}</div>}
    </nav>
  );
}
