'use client';

import { useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FOCUS_INSET } from '../states';

export interface TabView {
  value: string;
  label: string;
  count?: ReactNode;
  disabledReason?: string;
  content: ReactNode;
}

export interface TabsProps extends ComponentProps<'div'> {
  label: string;
  tabs: TabView[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

export function Tabs({ label, tabs, value, defaultValue, onValueChange, className, ...props }: TabsProps) {
  const id = useId();
  const [local, setLocal] = useState(defaultValue);
  const enabled = tabs.filter(tab => !tab.disabledReason);
  const selected = enabled.find(tab => tab.value === (value ?? local)) ?? enabled[0];
  const list = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = list.current!;
    const active = node.querySelector<HTMLElement>('[aria-selected="true"]');
    const stroke = light.current;
    if (!active || !stroke) return;
    function move() {
      if (!active || !stroke) return;
      stroke.style.width = active.offsetWidth * 0.76 + 'px';
      stroke.style.left = active.offsetLeft + active.offsetWidth * 0.12 + 'px';
    }
    move();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(move);
    node.querySelectorAll('button').forEach(child => observer.observe(child));
    return () => observer.disconnect();
  }, [selected, tabs]);
  function select(tab: TabView) {
    if (tab.disabledReason || tab === selected) return;
    setLocal(tab.value);
    onValueChange?.(tab.value);
  }
  return (
    <div {...props} className={cn('min-w-0 text-kit-foreground', className)}>
      <div role="tablist" aria-label={label} ref={list}
        // The room below is the light's: a scroller would cut its glow. It lets the pointer through to the view.
        className="pointer-events-none relative -mb-2 flex gap-1 overflow-x-auto pb-2 [scrollbar-width:none]">
        {tabs.map((tab, i) => (
          <button key={tab.value} id={id + i} type="button" role="tab" disabled={!!tab.disabledReason}
            aria-selected={tab === selected} aria-controls={id + 'panel' + i} tabIndex={tab === selected ? 0 : -1}
            title={tab.disabledReason} aria-describedby={tab.disabledReason ? id + 'reason' + i : undefined}
            onClick={() => select(tab)}
            onKeyDown={event => {
              const index = enabled.indexOf(tab);
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1
                : event.key === 'ArrowLeft' ? index - 1 : event.key === 'ArrowRight' ? index + 1 : null;
              if (next === null) return;
              event.preventDefault();
              const target = enabled[(next + enabled.length) % enabled.length]!;
              document.getElementById(id + tabs.indexOf(target))?.focus();
              select(target);
            }}
            className={cn('pointer-events-auto flex h-kit-touch-target shrink-0 rounded-kit-inline items-center gap-2 whitespace-nowrap px-3 text-kit-ui text-kit-muted-foreground aria-selected:font-semibold aria-selected:text-kit-foreground kit-hover:text-kit-foreground sm:h-kit-control-height kit-coarse:min-h-kit-touch-target', KIT_FOCUS_INSET, KIT_DISABLED)}>
            {tab.label}{tab.count}
            {tab.disabledReason && <span className="sr-only" id={id + 'reason' + i}>{tab.disabledReason}</span>}
          </button>
        ))}
        {selected && <span ref={light} aria-hidden="true" className="pointer-events-none absolute bottom-2 h-0.5 rounded-kit-chip bg-kit-indicator-fill [filter:var(--kit-indicator-glow)] contrast-more:bg-kit-primary-glow contrast-more:bg-none contrast-more:filter-none motion-safe:transition-[left,width] motion-safe:duration-kit-slow motion-safe:ease-kit-out" />}
      </div>
      {tabs.map((tab, i) => (
        <div key={tab.value} id={id + 'panel' + i} role="tabpanel" aria-labelledby={id + i} hidden={tab !== selected} tabIndex={0} className={KIT_FOCUS_INSET}>
          {tab.content}
        </div>
      ))}
    </div>
  );
}
