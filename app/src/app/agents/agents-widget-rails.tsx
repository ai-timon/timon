'use client';

import { useEffect, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PanelLeft, PanelRight, X } from 'lucide-react';
import { WidgetZone } from '@/components/widget-host/widget-zone';
import { useWidgetHost } from '@/components/widget-host/widget-host';
import { useMobile } from '@/hooks/use-mobile';
import { useIslandRouteSize } from '@/components/islands/island-workspace';
import { usePageColumns, usePageColumnsHost } from '@/components/islands/page-columns';
import { PageCards } from '@/components/islands/widget-card-island';
import type { PageSide } from '@/lib/page-columns';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

export const AGENTS_LEFT_ZONE = 'agents.left.widget';
export const AGENTS_RIGHT_ZONE = 'agents.right.widget';

/** Below this width the rails fold into disclosures: the window's, or the page's island's. */
const RAILS_MIN_WIDTH = 1024;

/** What a rail takes from the page, margins included, and from which window it is the wider one (`xl:`). */
const railRoom = (): number => (typeof window !== 'undefined' && window.innerWidth >= 1280 ? 332 : 312);

const NONE_AWAY: ReadonlySet<string> = new Set();
/** The rails moved out of the page: an island of the view shows them (`page-columns.tsx`). */
const useRailsAway = (): ReadonlySet<string> => usePageColumns()?.away ?? NONE_AWAY;

/**
 * In an island narrower than the rails' breakpoint, the rails fold as on a
 * narrow window: the viewport's media query cannot see the island. A rail out
 * of the page asks for its own room less.
 */
function useIslandTooNarrow(): boolean {
  const size = useIslandRouteSize();
  const away = useRailsAway();
  const out = [AGENTS_LEFT_ZONE, AGENTS_RIGHT_ZONE].filter((zone) => away.has(zone)).length;
  return size !== null && size.width < RAILS_MIN_WIDTH - out * railRoom();
}

/** Content recovers a rail's space when its last widget is removed. */
export function useAgentsContentClass() {
  const { widgetsOf, editing } = useWidgetHost();
  const folded = useIslandTooNarrow();
  const away = useRailsAway();
  // The view selector stands at the top of every view: the content starts under it.
  return cn('px-3 pl-[calc(var(--timon-nav-w)+12px)] pt-[calc(var(--timon-topbar-h)+16px+var(--timon-agents-switch-h,0px))]',
    !folded && !away.has(AGENTS_LEFT_ZONE) && (editing || widgetsOf(AGENTS_LEFT_ZONE).length > 0) && 'lg:pl-[calc(var(--timon-nav-w)+312px)] xl:pl-[calc(var(--timon-nav-w)+332px)]',
    !folded && !away.has(AGENTS_RIGHT_ZONE) && (editing || widgetsOf(AGENTS_RIGHT_ZONE).length > 0) && 'lg:pr-[312px] xl:pr-[332px]');
}

/**
 * Where the canvas's top-right controls stand: 22 px off the page's right
 * edge, as the column of the "+", search and "?" buttons stands at the foot.
 * The right rail would cover them there: open, it runs from 16 px off the
 * edge, 280 then 300 px wide, and they keep 22 px from its left side; folded,
 * it is a 32 px button 8 px off the edge, and they stand 8 px beside it.
 */
export function useAgentsTopRightInset(): string {
  const folded = useIslandTooNarrow();
  const narrow = useMobile(`(max-width: ${RAILS_MIN_WIDTH - 1}px)`) || folded;
  const { widgetsOf, editing } = useWidgetHost();
  const away = useRailsAway();
  if (away.has(AGENTS_RIGHT_ZONE) || (!editing && widgetsOf(AGENTS_RIGHT_ZONE).length === 0)) return 'right-[22px]';
  return narrow ? 'right-12' : 'right-[318px] xl:right-[338px]';
}

/** One mounted copy of each zone, on desktop or in a mobile disclosure.
 * Disclosures leave the layout catalog reachable while editing on touch. */
export function AgentsWidgetRails() {
  const folded = useIslandTooNarrow();
  const narrow = useMobile(`(max-width: ${RAILS_MIN_WIDTH - 1}px)`) || folded;
  const [open, setOpen] = useState<string | null>(null);
  const { editing, widgetsOf } = useWidgetHost();
  const size = useIslandRouteSize();
  const columns = usePageColumns();
  const away = useRailsAway();
  const rails: { id: string; label: string; Icon: typeof PanelLeft; side: PageSide }[] = [
    { id: AGENTS_LEFT_ZONE, label: t('agentsLayout.leftRail'), Icon: PanelLeft, side: 'left' },
    { id: AGENTS_RIGHT_ZONE, label: t('agentsLayout.rightRail'), Icon: PanelRight, side: 'right' },
  ];
  usePageColumnsHost({
    tabId: null,
    columns: rails.map(({ id, side, label }) => ({
      zone: id, side, label, room: !narrow && !away.has(id) && (editing || widgetsOf(id).length > 0) ? railRoom() : 0,
      empty: !away.has(id) && widgetsOf(id).length === 0,
    })),
    width: () => size?.width
      ?? window.innerWidth - (Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--timon-nav-w')) || 0),
    aside: false,
  });
  return <>
    <PageCards />
    {/* The rails float over the canvas: on desktop only what can be used in
        them catches the pointer, the rest — the empty height of a zone, the
        blank space of a widget — lets the canvas be grabbed through it. */}
    <style>{`
      .agents-rail, .agents-rail * { pointer-events: none; }
      .agents-rail :is(a, button, input, select, textarea, label, summary, [role=button], [role=tab], [role=menuitem], .nr-card, .qr-card, [data-rail-solid]),
      .agents-rail :is(.nr-card, .qr-card, [data-rail-solid]) * { pointer-events: auto; }
    `}</style>
    {rails.map(({ id, label, Icon, side }) => {
    const occupied = widgetsOf(id).length > 0;
    if (away.has(id)) {
      const place = columns?.places.get(id);
      return place
        ? createPortal(<div data-agents-context-local="" className="flex min-h-0 flex-1 flex-col p-2">
          <WidgetZone zone={id} slot={id} label={label} className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-thin" />
        </div>, place, id)
        : <HiddenRail key={id} zone={id} label={label} />;
    }
    return <div key={id}>
      {narrow && (occupied || editing) && <button type="button" data-agents-rail-toggle={side} aria-label={label} title={label} aria-expanded={open === id} aria-controls={`rail-${id}`} onClick={() => setOpen(open === id ? null : id)} className={cn('fixed top-[calc(var(--timon-topbar-h)+12px)] z-[6] grid size-8 place-items-center rounded-md border border-border bg-card text-muted-foreground hover:text-foreground', side === 'left' ? 'left-[calc(var(--timon-nav-w)+8px)]' : 'right-2')}>
        {open === id ? <X className="size-4" /> : <Icon className="size-4" />}
      </button>}
      {(!narrow || open === id) && <AgentsRailFrame id={id} side={side} narrow={narrow}>
        {!narrow && occupied && columns?.start && <RailGrip
          label={`${label} · ${t('chatPage.moveColumn')}`}
          onGrab={(e) => columns.start?.(e, id)}
          onMove={() => columns.move?.(id)}
        />}
        <WidgetZone zone={id} slot={id} label={label} hideWhenEmpty className={cn('flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-thin', narrow || editing ? 'pointer-events-auto' : 'agents-rail')} />
      </AgentsRailFrame>}
    </div>;
  })}
  </>;
}

/**
 * What a rail is moved by, in the margin above it: seen under the pointer or
 * with the focus, so the page looks as it did. A press from the keyboard
 * starts the move by the arrow keys.
 */
function RailGrip({ label, onGrab, onMove }: { label: string; onGrab: (e: ReactPointerEvent<HTMLElement>) => void; onMove: () => void }) {
  return <button
    type="button"
    data-agents-rail-grip=""
    aria-label={label}
    title={t('chatPage.columnDragHint')}
    onPointerDown={(e) => { if (e.pointerType !== 'touch') onGrab(e); }}
    onClick={(e) => { if (e.detail === 0) onMove(); }}
    className="group/grip pointer-events-auto absolute inset-x-0 -top-3 flex h-3 cursor-grab touch-none items-center justify-center outline-none active:cursor-grabbing"
  >
    <span aria-hidden className="h-1 w-10 rounded-full bg-muted-foreground/60 opacity-0 transition-opacity group-hover/grip:opacity-100 group-focus-visible/grip:opacity-100 group-focus-visible/grip:bg-ring" />
  </button>;
}

/** A moved rail whose island is behind another tab: nothing of it is mounted, its cards still have a zone. */
function HiddenRail({ zone, label }: { zone: string; label: string }) {
  const { registerZone } = useWidgetHost();
  useEffect(() => registerZone({ id: zone, slot: zone, label, hidden: true }), [registerZone, zone, label]);
  return null;
}

/**
 * A rail's box. A widget card keeps the browser's own context menu (or its
 * own): a right click on it is not a right click on the page, so the page
 * menu leaves it alone. The blank parts let the pointer through to the canvas.
 * Whatever reaches the right edge stops above the column of the "?", search
 * and "+" buttons (its top, the "?", at 120 + 36 px).
 */
export function AgentsRailFrame({ id, side, narrow, children }: { id: string; side: string; narrow: boolean; children: ReactNode }) {
  return <div id={`rail-${id}`} data-agents-context-local="" className={cn('pointer-events-none fixed top-[calc(var(--timon-topbar-h)+16px)] z-[5] flex min-h-0 flex-col', narrow ? 'bottom-[7.5rem]' : side === 'right' ? 'bottom-[166px]' : 'bottom-20', narrow ? 'left-[calc(var(--timon-nav-w)+8px)] right-2 rounded-lg bg-background' : cn('w-[280px] xl:w-[300px]', side === 'left' ? 'left-[calc(var(--timon-nav-w)+16px)]' : 'right-4'))}>
    {children}
  </div>;
}
