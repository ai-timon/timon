'use client';

/**
 * The "Column" widget (`column-widget.ts`): the widgets of the column in front,
 * and above the frame a strip of dashes, one per column (`column-strip.ts`).
 * Its commands come over the content when they are wanted (`column-bar.tsx`).
 *
 * A column is an ordinary `WidgetZone`: its cards are lifted, stacked, resized
 * and removed like those of any zone, and a plugin's widget is painted by the
 * same code. What it adds (`column-view.tsx`) is the strip, and the zones of
 * the columns that are not shown, declared so that their widgets count as
 * placed.
 */

import type { ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { TILE_HEADER_PX } from '@/components/tile-header/tile-header';
import { columnHover, useColumnBarShown } from './column-bar';
import { useColumnStripPlace } from './column-strip';
import { ColumnPanels, ColumnStrip, useColumnView } from './column-view';
import { COLUMN_WIDGET_SLOT, columnZoneOf, MAX_COLUMNS } from './column-widget';
import { addColumn, removeColumn, renameColumn, showColumn } from './widget-columns';
import { useWidgetHost } from './widget-host';
import type { WidgetProps } from './widget-props';
import { useWidgetAbout, useWidgetId } from './widget-self';

export function ColumnWidget({ className }: WidgetProps): ReactElement {
  const id = useWidgetId();
  // The widget window and the card in the hand paint it without a place: no zone of theirs may answer a drop.
  return id === null ? <ColumnSketch className={className} /> : <Columns id={id} className={className} />;
}

function ColumnSketch({ className }: { className?: string }): ReactElement {
  return (
    <div aria-hidden className={cn(className, 'flex flex-col gap-2 p-3')}>
      <span className="flex justify-center gap-1.5">
        {['w-5 bg-foreground/60', 'w-3 bg-foreground/20', 'w-3 bg-foreground/20'].map((look, n) => <span key={n} className={cn('h-1 rounded-full', look)} />)}
      </span>
      <span className="flex flex-1 flex-col gap-2 rounded-xl bg-foreground/[0.04] p-2">
        {[0, 1].map((n) => <span key={n} className="min-h-12 flex-1 rounded-lg bg-foreground/[0.05]" />)}
      </span>
    </div>
  );
}

function Columns({ id, className }: { id: string; className?: string }): ReactElement {
  const { columnsOf, onColumns } = useWidgetHost();
  const { columns, front } = columnsOf(id);
  const place = useColumnStripPlace(id);
  const barShown = useColumnBarShown(id);
  const view = useColumnView({
    id,
    columns,
    front,
    slot: COLUMN_WIDGET_SLOT,
    zoneOf: (column) => columnZoneOf(id, column),
    show: (column) => onColumns((l) => showColumn(l, id, column)),
    rename: (column, name) => onColumns((l) => renameColumn(l, id, column, name)),
    add: columns.length < MAX_COLUMNS ? () => onColumns((l) => addColumn(l, id)) : undefined,
    remove: columns.length > 1 ? (column) => onColumns((l) => removeColumn(l, id, column)) : undefined,
  });
  useWidgetAbout({ facts: [], problems: [], actions: view.actions });
  const strip = <ColumnStrip view={view} place={place} hanging={!place} />;
  return (
    <div data-widget-columns={id} {...columnHover(id)} className={cn(className, 'flex min-h-0 flex-col')}>
      {place ? createPortal(strip, place) : strip}
      <div aria-hidden data-column-bar-room="" className="shrink-0 transition-[height] duration-150" style={{ height: barShown ? TILE_HEADER_PX : 0 }} />
      <ColumnPanels
        view={view}
        panelClassName="relative flex min-h-40 flex-1 flex-col overflow-hidden rounded-b-[11px] md:min-h-0"
        zoneClassName="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden p-1.5"
        inviteClassName="absolute inset-1.5 overflow-hidden"
      />
    </div>
  );
}
