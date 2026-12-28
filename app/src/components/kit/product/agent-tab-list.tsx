'use client';

import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS_INSET } from '../states';
import { AgentTab, type AgentTabProps } from './agent-tab';

export interface AgentTabListProps extends ComponentProps<'div'> {
  'aria-label': string;
  tabs: readonly (AgentTabProps & { capsule?: string })[];
  variant?: AgentTabProps['variant'];
  onShowAll: () => void;
}

/** The list lays out the tabs. The host supplies the team menu and the full list. */
export function AgentTabList({ tabs, variant = 'capsule', onShowAll, className, 'aria-label': label, ...props }: AgentTabListProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const [outside, setOutside] = useState(0);
  useEffect(() => {
    const row = viewport.current;
    if (!row) return;
    const measure = () => {
      const { left, right } = row.getBoundingClientRect();
      const clipped = Array.from(row.querySelectorAll('[role=tab]')).filter(tab => {
        const rect = tab.getBoundingClientRect();
        return rect.left < left - 1 || rect.right > right + 1;
      });
      setOutside(clipped.length);
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.deltaX || !event.deltaY || row.scrollWidth <= row.clientWidth) return;
      const previous = row.scrollLeft;
      row.scrollLeft += event.deltaY;
      if (row.scrollLeft !== previous) event.preventDefault();
    };
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resize?.observe(row);
    for (const tab of Array.from(row.children)) resize?.observe(tab);
    measure();
    row.addEventListener('scroll', measure);
    row.addEventListener('wheel', wheel, { passive: false });
    return () => {
      resize?.disconnect();
      row.removeEventListener('scroll', measure);
      row.removeEventListener('wheel', wheel);
    };
  }, [tabs, variant]);

  return <div {...props} className={cn('flex min-w-0 items-center gap-1', className)}>
    <div role="tablist" aria-label={label} ref={viewport}
      className={cn('min-w-0 items-center overflow-x-auto [scrollbar-width:none]',
        variant === 'two-rows' ? 'grid grid-flow-col grid-rows-2 gap-1 auto-cols-max' : 'flex',
        outside > 0 && '[mask-image:linear-gradient(to_right,transparent,currentColor_8px,currentColor_calc(100%-8px),transparent)]')}>
      {tabs.map(({ capsule, ...tab }, index) => {
        const grouped = variant === 'capsule' && capsule;
        const before = grouped && tabs[index - 1]?.capsule === capsule;
        const after = grouped && tabs[index + 1]?.capsule === capsule;
        return <AgentTab key={tab.agent.name} variant={variant} {...tab}
          className={cn(before ? 'rounded-s-none' : 'ms-1', after && 'rounded-e-none', tab.className)} />;
      })}
    </div>
    {outside > 0 && <button type="button" onClick={onShowAll} aria-label={t('kitProduct.allCount', { count: tabs.length })}
      className={cn('min-h-6 shrink-0 rounded-kit-control px-2 text-kit-ui tabular-nums text-kit-foreground kit-coarse:min-h-kit-touch-target [--kit-fill:var(--kit-control)]', KIT_FILL, KIT_FOCUS_INSET)}>
      +{outside}
    </button>}
  </div>;
}
