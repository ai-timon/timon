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
  const [clipped, setClipped] = useState({ start: false, end: false });
  useEffect(() => {
    const row = viewport.current;
    if (!row) return;
    const measure = () => {
      const { left, right } = row.getBoundingClientRect();
      const rects = Array.from(row.querySelectorAll('[role=tab]'), tab => tab.getBoundingClientRect());
      const start = rects.filter(rect => rect.left < left - 1).length;
      const end = rects.filter(rect => rect.left >= left - 1 && rect.right > right + 1).length;
      setOutside(start + end);
      setClipped(before => before.start === start > 0 && before.end === end > 0 ? before : { start: start > 0, end: end > 0 });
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

  // Tabs of one capsule that follow each other share a single surface.
  const runs: { capsule?: string; tabs: AgentTabProps[] }[] = [];
  for (const { capsule, ...tab } of tabs) {
    const last = runs.at(-1);
    if (variant === 'capsule' && capsule && last?.capsule === capsule) last.tabs.push(tab);
    else runs.push({ capsule: variant === 'capsule' ? capsule : undefined, tabs: [tab] });
  }
  const stop = (clipped: boolean): string => clipped ? 'transparent' : 'currentColor';
  return <div {...props} className={cn('flex min-w-0 items-center gap-1', className)}>
    {/* The padding leaves room for the light under the open tab, which reaches the edge of the bar. */}
    <div role="tablist" aria-label={label} ref={viewport}
      className="flex min-w-0 items-center gap-1 overflow-x-auto py-2 [scrollbar-width:none]"
      style={outside > 0 ? { maskImage: `linear-gradient(to right, ${stop(clipped.start)}, currentColor 48px, currentColor calc(100% - 48px), ${stop(clipped.end)})` } : undefined}>
      {runs.map(run => run.capsule && run.tabs.length > 1
        ? <div key={run.tabs[0]!.agent.name} role="presentation" className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-kit-surface-0 py-0.5 pe-1 ps-0.5">
          {run.tabs.map(tab => <AgentTab key={tab.agent.name} variant={variant} mini={!tab.selected} {...tab} className={cn(tab.selected && 'h-8', tab.className)} />)}
        </div>
        : run.tabs.map(tab => <AgentTab key={tab.agent.name} variant={variant} {...tab} />))}
    </div>
    {outside > 0 && <button type="button" onClick={onShowAll} aria-label={t('kitProduct.allCount', { count: tabs.length })}
      className={cn('h-6 shrink-0 rounded-kit-chip px-2.5 text-kit-small font-medium tabular-nums text-kit-foreground-2 kit-coarse:min-h-kit-touch-target [--kit-fill:var(--kit-surface-4)]', KIT_FILL, KIT_FOCUS_INSET)}>
      +{outside}
    </button>}
  </div>;
}
