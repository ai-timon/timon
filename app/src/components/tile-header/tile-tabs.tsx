'use client';

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function TileTabStrip({ active, children, className, ...props }: ComponentProps<'div'> & { active: string }) {
  const strip = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const node = strip.current!;
    const content = rail.current!;
    const measure = () => {
      const left = node.scrollLeft > 1;
      const right = node.scrollLeft < node.scrollWidth - node.clientWidth - 1;
      setEdges((old) => old.left === left && old.right === right ? old : { left, right });
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientWidth : 1;
      const max = node.scrollWidth - node.clientWidth;
      const next = Math.min(max, Math.max(0, node.scrollLeft + event.deltaY * scale));
      // Leave scrolling to the page once the strip reaches the end.
      if (Math.abs(next - node.scrollLeft) < 1) return;
      event.preventDefault();
      node.scrollLeft = next;
    };
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resize?.observe(node);
    resize?.observe(content);
    node.addEventListener('wheel', wheel, { passive: false });
    node.addEventListener('scroll', measure);
    measure();
    return () => {
      resize?.disconnect();
      node.removeEventListener('wheel', wheel);
      node.removeEventListener('scroll', measure);
    };
  }, []);

  useEffect(() => {
    const node = strip.current!;
    const selected = node.querySelector('[data-tile-tab][data-selected]');
    if (!selected || node.clientWidth === 0) return;
    const view = node.getBoundingClientRect();
    const tab = selected.getBoundingClientRect();
    // Keep the focus inside the strip without scrolling an enclosing column.
    const start = node.scrollLeft + tab.left - view.left;
    if (tab.width > node.clientWidth || tab.left < view.left) node.scrollLeft = start;
    else if (tab.right > view.right) node.scrollLeft += tab.right - view.right;
  }, [active]);

  return (
    <div className={cn('relative flex h-full min-w-0 flex-1 items-center', className)}>
      <div
        {...props}
        ref={strip}
        role="tablist"
        data-tile-tab-strip=""
        data-hidden-left={edges.left || undefined}
        data-hidden-right={edges.right || undefined}
        className="tile-tab-strip h-full min-w-0 flex-1 overflow-x-scroll overflow-y-hidden"
      >
        <div ref={rail} className="flex h-full w-max min-w-full flex-nowrap items-center gap-0.5 p-0.5">
          {children}
        </div>
      </div>
    </div>
  );
}

type TileTabProps = ComponentProps<'div'> & {
  selected: boolean;
  label: string;
  button?: ComponentProps<'button'>;
  close?: { onClick: () => void };
  vertical?: boolean;
  trailing?: ReactNode;
};

/** The close target is a sibling of the tab button, with a reserved hit area. */
export function TileTab({ selected, label, button, close, vertical, trailing, className, children, ...props }: TileTabProps) {
  const closeLabel = close ? t('islands.closeTab', { title: label }) : undefined;
  return (
    <div
      {...props}
      data-tile-tab=""
      data-selected={selected || undefined}
      className={cn(
        'tile-tab relative flex shrink-0 items-center rounded-full text-xs font-medium',
        selected ? 'bg-kit-segment-active text-foreground' : 'text-muted-foreground hover:text-foreground',
        className,
      )}
    >
      <button
        {...button}
        type="button"
        role="tab"
        aria-selected={selected}
        tabIndex={selected ? 0 : -1}
        className={cn(
          'flex h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          close && 'pr-0.5', vertical && 'h-11 flex-1 px-3 text-left text-sm', button?.className,
        )}
        onAuxClick={close ? (event) => {
          if (event.button !== 1) return;
          event.preventDefault();
          close.onClick();
        } : undefined}
      >
        {children}
      </button>
      {trailing}
      {close && (
        <button
          type="button"
          data-tile-tab-close=""
          aria-label={closeLabel}
          title={closeLabel}
          tabIndex={-1}
          onClick={close.onClick}
          className="mr-0.5 shrink-0 rounded-full p-0.5 hover:bg-destructive/15 hover:text-destructive"
        >
          <X className="size-3" aria-hidden />
        </button>
      )}
    </div>
  );
}
