'use client';

import { useCallback, useRef, useSyncExternalStore, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { COCKPIT_CENTER, COCKPIT_RIGHT_RAIL, COCKPIT_LEFT_RAIL, COCKPIT_SLOT } from './cockpit-zones';
import {
  COCKPIT_COLUMNS_SUFFIX, fillingColumn, occupiedColumns, readCockpitColumns, withColumnShare,
  type CockpitColumn, type CockpitSide,
} from './cockpit-columns';
import { ColumnEdge } from './column-edge';
import { WidgetZone } from '@/components/widget-host/widget-zone';
import { useWidgetHost } from '@/components/widget-host/widget-host';
import { useWorkspaceLayout } from '@/components/workspace-layout-provider';
import { useStoredLayout } from '@/hooks/use-stored-layout';
import { pluginsSynced, subscribePluginSync } from '@/lib/plugin-host/loader';
import { t } from '@/lib/i18n';

// Both rails share the `cockpit.widget` slot: it is the nature of what they
// accept, not their identity, so a placement has to say which of the two.
const RAIL_SLOT = COCKPIT_SLOT;

// The rail's classes, as they were when this file still carried the drag and
// drop mechanics: the width comes after `md:w-auto` so `tailwind-merge` keeps
// it, as before.
// Same padding as the centre (`p-0.5`, room for a focus ring): with an extra
// `pb-2` the rails ended 6px above the centre's chat card (the maintainer, 05/11/2026).
const RAIL_BASE =
  'scrollbar-thin flex w-full shrink-0 flex-col gap-3 rounded-2xl p-0.5 md:w-auto md:overflow-y-auto';

// On mobile `WidgetCard` sets neither `flex` nor an inline height (the rails
// scroll at their natural height): a "fill" widget in the centre, the chat,
// was therefore never bounded and its thread no longer scrolled. The centre
// is the pane's full-height column: its "fill" cards share the room there.
// From `md:` the inline height takes over again, these classes change nothing.
const CENTRE_CLASSES = [
  'scrollbar-thin flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-0.5',
  '[&>.widget-frame[data-height-mode=fill]]:min-h-0 [&>.widget-frame[data-height-mode=fill]]:flex-1 [&>.widget-frame[data-height-mode=fill]]:basis-0',
].join(' ');

const ZONE_OF: Record<CockpitColumn, string> = { left: COCKPIT_LEFT_RAIL, centre: COCKPIT_CENTER, right: COCKPIT_RIGHT_RAIL };
const SHARE_VAR: Record<CockpitSide, string> = { left: '--cockpit-left-w', right: '--cockpit-right-w' };

// The columns' places from `md:`, a gutter between each two of them.
const ORDER: Record<CockpitColumn, string> = { left: 'md:order-1', centre: 'md:order-3', right: 'md:order-5' };
const GUTTER_AFTER: Record<CockpitColumn, string> = { left: 'md:order-2', centre: 'md:order-4', right: '' };

/** A side column's own width: its stored share, or the default until its edge is dragged. */
const SIDE_WIDTH: Record<CockpitSide, string> = {
  left: 'md:w-[var(--cockpit-left-w,min(26vw,320px))] md:shrink md:min-w-[min(200px,26%)]',
  right: 'md:w-[var(--cockpit-right-w,min(27vw,340px))] md:shrink md:min-w-[min(200px,26%)]',
};
const FILLS = 'md:w-auto md:flex-1 md:min-w-[min(280px,30%)]';
/** An empty column, back for the length of a drag: enough to drop on. */
const DROP_STRIP = 'md:w-40 md:flex-none';

const nothingSynced = () => false;

export function CockpitBoard() {
  const { widgetsOf, editing } = useWidgetHost();
  const workspace = useWorkspaceLayout();
  const { raw, update } = useStoredLayout(workspace.key ? `${workspace.key}.${COCKPIT_COLUMNS_SUFFIX}` : null);
  const shares = readCockpitColumns(raw);
  const board = useRef<HTMLDivElement | null>(null);

  // A column without a card gives its room to the others. Not before every
  // plugin has had its turn to register: a card still on its way would find
  // its column folded, and push the others back as it lands.
  const synced = useSyncExternalStore(subscribePluginSync, pluginsSynced, nothingSynced);
  const holds = (column: CockpitColumn) => !synced || widgetsOf(ZONE_OF[column]).length > 0;
  const occupied = occupiedColumns({ left: holds('left'), centre: holds('centre'), right: holds('right') });
  const filling = fillingColumn(occupied);
  // An empty column comes back while a widget is in the hand, or the widget window open: it is a place to drop.
  const shown = editing ? (['left', 'centre', 'right'] as const) : occupied;

  const widthOf = (column: CockpitColumn): string => {
    if (!occupied.includes(column)) return editing ? DROP_STRIP : 'md:hidden';
    return column === filling || column === 'centre' ? FILLS : SIDE_WIDTH[column];
  };

  const paint = useCallback((side: CockpitSide, share: number | null) => {
    if (share === null) board.current?.style.removeProperty(SHARE_VAR[side]);
    else board.current?.style.setProperty(SHARE_VAR[side], `${share}%`);
  }, []);
  const commit = useCallback((side: CockpitSide, share: number | null) => {
    void update((stored) => withColumnShare(stored, side, share));
  }, [update]);
  const measure = (side: CockpitSide) => {
    const el = board.current;
    if (!el) return null;
    const box = getComputedStyle(el);
    const row = el.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight);
    const width = (column: CockpitColumn) => el.querySelector(`[data-widget-zone="${ZONE_OF[column]}"]`)?.getBoundingClientRect().width ?? 0;
    const third = occupied.filter((column) => column !== side && column !== filling);
    const gutters = Array.from(el.querySelectorAll('[data-cockpit-edge]')).reduce((sum, edge) => sum + edge.getBoundingClientRect().width, 0);
    return { row, width: width(side), other: third.reduce((sum, column) => sum + width(column), gutters) };
  };

  const style: Record<string, string> = {};
  if (shares.left !== undefined) style[SHARE_VAR.left] = `${shares.left}%`;
  if (shares.right !== undefined) style[SHARE_VAR.right] = `${shares.right}%`;

  return (
    <>
      {/* The background is empty since the 3D graph became a widget: no more
          need for the `pointer-events-none` that once protected the canvas
          underneath. Every widget therefore gets its events normally. */}
      {/* Mobile: two panes swiped with the thumb, the centre first, the rails
          next. Desktop keeps its three columns, the order being restored there
          by the `md:order-*` classes; the gap between two of them is a gutter
          of its own, the handle that resizes them. */}
      <div
        ref={board}
        style={style as CSSProperties}
        className={cn(
          'relative z-10 flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden',
          'scrollbar-none md:snap-none md:overflow-hidden md:p-3',
        )}
      >
        {/* Pane 1: the centre, full height. */}
        <section
          className={cn(
            'relative order-1 flex h-full w-full min-w-0 shrink-0 snap-start flex-col p-2 md:h-auto md:p-0',
            ORDER.centre,
            widthOf('centre'),
          )}
          aria-label={t('cockpit.board.centerZone')}
        >
          <WidgetZone
            zone={COCKPIT_CENTER}
            slot={RAIL_SLOT}
            label={t('cockpit.board.centerZone')}
            className={CENTRE_CLASSES}
          />
        </section>

        {/* Pane 2: the rails, stacked and scrolling as one. On desktop this
            container dissolves (`display: contents`) to make the two rails
            siblings of the central pane, as before. */}
        <div className="order-2 flex h-full w-full shrink-0 snap-start flex-col gap-3 overflow-y-auto overscroll-contain p-2 md:contents">
          <WidgetZone
            zone={COCKPIT_LEFT_RAIL}
            slot={RAIL_SLOT}
            label={t('cockpit.board.leftRail')}
            className={cn(RAIL_BASE, ORDER.left, widthOf('left'))}
          />
          <WidgetZone
            zone={COCKPIT_RIGHT_RAIL}
            slot={RAIL_SLOT}
            label={t('cockpit.board.rightRail')}
            className={cn(RAIL_BASE, ORDER.right, widthOf('right'))}
          />
        </div>

        {shown.slice(0, -1).map((column, i) => {
          // The centre has no width of its own: its right edge moves the right column's.
          const side: CockpitSide = column === 'left' ? 'left' : 'right';
          const movable = occupied.includes(column) && occupied.includes(shown[i + 1]!);
          return movable ? (
            <ColumnEdge
              key={side}
              side={side}
              label={t('cockpit.board.resize', { title: t(side === 'left' ? 'cockpit.board.leftRail' : 'cockpit.board.rightRail') })}
              share={shares[side]}
              measure={() => measure(side)}
              paint={(share) => paint(side, share)}
              onCommit={(share) => commit(side, share)}
              className={GUTTER_AFTER[column]}
            />
          ) : <div key={side} aria-hidden className={cn('hidden w-3 shrink-0 md:block', GUTTER_AFTER[column])} />;
        })}
      </div>
    </>
  );
}
