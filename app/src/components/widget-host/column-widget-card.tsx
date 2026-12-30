'use client';

/**
 * The "Column" widget (`column-widget.ts`): the widgets of the column in front,
 * and above the frame a strip of dashes, one per column (`column-strip.ts`).
 * Its commands come over the content when they are wanted (`column-bar.tsx`).
 *
 * A column is an ordinary `WidgetZone`: its cards are lifted, stacked, resized
 * and removed like those of a side column, and a plugin's widget is painted by
 * the same code. What it adds is the strip, and the zones of the columns that
 * are not shown, declared so that their widgets count as placed.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useDndMonitor, useDroppable } from '@dnd-kit/core';
import { Pencil, Plus, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { AddWidgetCard } from './add-widget-card';
import { TILE_HEADER_PX } from '@/components/tile-header/tile-header';
import { columnFocus, columnHover, toggleColumnBar, useColumnBarShown } from './column-bar';
import { useColumnStripPlace } from './column-strip';
import { COLUMN_DROP_PREFIX, COLUMN_WIDGET_SLOT, columnZoneOf, MAX_COLUMNS } from './column-widget';
import { addColumn, columnName, columnTitle, removeColumn, renameColumn, showColumn } from './widget-columns';
import { useWidgetHost } from './widget-host';
import type { WidgetColumn } from './widget-layout';
import type { WidgetProps } from './widget-props';
import { useWidgetAbout, useWidgetId } from './widget-self';
import { WidgetZone } from './widget-zone';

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

/** How long a widget in the hand rests on a dash before its column opens. */
const OPEN_ON_HOVER_MS = 450;
/** The menu that asked for the name gives the focus back to its button as it closes: not a way out of the field. */
const MENU_CLOSES_MS = 500;

function Columns({ id, className }: { id: string; className?: string }): ReactElement {
  const { columnsOf, onColumns, widgetsOf, editing, dragging } = useWidgetHost();
  const { columns, front } = columnsOf(id);
  // Opened by a widget in the hand: nothing is written until it is let go, and
  // the column it left stays mounted, or the card would go from under the pointer.
  const [peeked, setPeeked] = useState<string | null>(null);
  useEffect(() => { if (dragging === null) setPeeked(null); }, [dragging]);
  const shown = peeked !== null && columns.some((c) => c.id === peeked) ? peeked : front;
  const [naming, setNaming] = useState<string | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const place = useColumnStripPlace(id);
  const barShown = useColumnBarShown(id);
  // The dash in front stays in view. By hand: `scrollIntoView` would move the page too.
  useEffect(() => {
    const el = strip.current;
    const dash = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!el || !dash) return;
    const box = el.getBoundingClientRect();
    const rect = dash.getBoundingClientRect();
    if (rect.left < box.left) el.scrollLeft -= box.left - rect.left;
    else if (rect.right > box.right) el.scrollLeft += rect.right - box.right;
  }, [shown, columns.length, naming, place]);

  const show = useCallback((column: string) => onColumns((l) => showColumn(l, id, column)), [onColumns, id]);
  const add = useCallback(() => onColumns((l) => addColumn(l, id)), [onColumns, id]);
  const name = (column: string, value: string) => {
    setNaming(null);
    if (columnName(value) !== (columns.find((c) => c.id === column)?.name ?? '')) onColumns((l) => renameColumn(l, id, column, value));
  };

  useWidgetAbout({
    facts: [],
    problems: [],
    actions: [
      ...(columns.length < MAX_COLUMNS ? [{ key: 'add-column', label: t('widgets.column.add'), icon: <Plus className="size-4" aria-hidden />, onSelect: add }] : []),
      { key: 'rename-column', label: t('widgets.column.rename'), icon: <Pencil className="size-4" aria-hidden />, onSelect: () => setNaming(front) },
      ...(columns.length > 1 ? [{ key: 'remove-column', label: t('widgets.column.remove'), icon: <X className="size-4" aria-hidden />, onSelect: () => onColumns((l) => removeColumn(l, id, front)) }] : []),
    ],
  });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (dragging !== null || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const at = columns.findIndex((c) => c.id === shown);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? columns.length - 1 : (at + (e.key === 'ArrowRight' ? 1 : -1) + columns.length) % columns.length;
    show(columns[next]!.id);
    strip.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  const panel = (column: string) => `${columnZoneOf(id, column)}-panel`;
  const painted = columns.filter((c) => c.id === shown || (dragging !== null && c.id === front));
  // Only what can be pressed takes the pointer: beside it, what lies under a popup's strip does.
  const above = (
    <div data-widget-columns={id} data-column-strip={id} {...columnFocus(id)} className={cn('pointer-events-none flex h-7 items-start justify-center px-1.5', !place && 'absolute inset-x-0 bottom-full')}>
      <div data-column-strip-bar="" className={cn('pointer-events-auto flex min-w-0 max-w-full items-center', naming !== null && 'w-full',
        // A popup lies over anything: its dashes are read on a plate of their own.
        'group-data-[column-popup]/strip:rounded-full group-data-[column-popup]/strip:bg-popover group-data-[column-popup]/strip:px-1 group-data-[column-popup]/strip:shadow-elev-2')}>
        {naming !== null ? (
          <NameField key={naming} column={columns.find((c) => c.id === naming)} onName={(value) => name(naming, value)} onCancel={() => setNaming(null)} />
        ) : (
          <div ref={strip} role="tablist" aria-label={t('widgets.column.columns')} onKeyDown={onKeyDown}
            // One line, however many: it slides, by the wheel of a mouse too.
            onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}
            className="scrollbar-none flex min-w-0 items-center overflow-x-auto overscroll-x-contain">
            {columns.map((column) => (
              <Dash
                key={column.id}
                zone={columnZoneOf(id, column.id)}
                title={columnTitle(columns, column.id)}
                name={column.name}
                shown={column.id === shown}
                panel={panel(column.id)}
                onShow={(finger) => { if (finger && column.id === shown) toggleColumnBar(id); show(column.id); }}
                onRest={() => setPeeked(column.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
  return (
    <div data-widget-columns={id} {...columnHover(id)} className={cn(className, 'flex min-h-0 flex-col')}>
      {place ? createPortal(above, place) : above}
      <div aria-hidden data-column-bar-room="" className="shrink-0 transition-[height] duration-150" style={{ height: barShown ? TILE_HEADER_PX : 0 }} />
      {columns.filter((c) => !painted.includes(c)).map((c) => <UnseenColumn key={c.id} zone={columnZoneOf(id, c.id)} label={columnTitle(columns, c.id)} />)}
      {painted.map((column) => {
        const zone = columnZoneOf(id, column.id);
        const inFront = column.id === shown;
        const inviting = inFront && !editing && widgetsOf(zone).length === 0;
        return (
          <div key={column.id} id={panel(column.id)} role="tabpanel" aria-label={columnTitle(columns, column.id)}
            className={inFront ? 'relative flex min-h-40 flex-1 flex-col overflow-hidden rounded-b-[11px] md:min-h-0' : 'hidden'}>
            <WidgetZone
              zone={zone}
              slot={COLUMN_WIDGET_SLOT}
              label={columnTitle(columns, column.id)}
              className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden p-1.5"
            />
            {/* Over the empty zone, not in it: the zone stays the place a widget is dropped on. */}
            {inviting && <AddWidgetCard handle={null} className="absolute inset-1.5 overflow-hidden" />}
          </div>
        );
      })}
    </div>
  );
}

/** A column that is not painted: its widgets are placed all the same. */
function UnseenColumn({ zone, label }: { zone: string; label: string }): null {
  const { registerZone } = useWidgetHost();
  useEffect(() => registerZone({ id: zone, slot: COLUMN_WIDGET_SLOT, label, hidden: true }), [registerZone, zone, label]);
  return null;
}

/**
 * One column in the strip: a dash, longer for the one in front, which says its
 * name when it was given one. A widget let go on it lands in its column, and
 * one that rests there opens it, to choose where.
 */
function Dash({ zone, title, name, shown, panel, onShow, onRest }: {
  zone: string;
  title: string;
  name?: string;
  shown: boolean;
  panel: string;
  /** `finger`: a tap, which has no hover to bring the bar with. */
  onShow: (finger: boolean) => void;
  onRest: () => void;
}): ReactElement {
  const { dragging, accepts } = useWidgetHost();
  const zoneDef = useMemo(() => ({ id: zone, slot: COLUMN_WIDGET_SLOT }), [zone]);
  // The one in front takes it too: a column that has just opened under the hand must not refuse what opened it.
  const { setNodeRef, isOver } = useDroppable({ id: `${COLUMN_DROP_PREFIX}${zone}`, disabled: !accepts(zoneDef) });
  const over = isOver && dragging !== null;
  const rest = useRef(onRest);
  rest.current = onRest;
  // Counted from the moment it is entered: `isOver` also turns true again when a neighbour is measured anew.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => { if (timer.current !== null) clearTimeout(timer.current); timer.current = null; };
  useDndMonitor({ onDragEnd: stop, onDragCancel: stop });
  useEffect(() => {
    if (!over) return undefined;
    timer.current = setTimeout(() => { timer.current = null; rest.current(); }, OPEN_ON_HOVER_MS);
    return stop;
  }, [over]);
  return (
    <button ref={setNodeRef} type="button" role="tab" aria-selected={shown} aria-controls={shown ? panel : undefined} aria-label={title} title={title}
      tabIndex={shown ? 0 : -1} onClick={(e) => onShow((e.nativeEvent as Partial<globalThis.PointerEvent>).pointerType === 'touch')} data-column-dash={zone}
      // The ring inside: the strip that scrolls would cut it.
      className={cn('group/dash flex h-6 min-w-6 max-w-40 shrink-0 items-center justify-center rounded-md px-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', dragging !== null && !shown && 'min-w-9')}>
      {shown && name
        ? <span className="min-w-0 truncate text-[11.5px] font-medium text-foreground">{name}</span>
        : <span aria-hidden className={cn('h-1 rounded-full transition-[width,background-color] duration-150',
          shown ? 'w-6 bg-foreground/70' : over ? 'w-6 bg-primary' : 'w-3.5 bg-foreground/20 group-hover/dash:bg-foreground/45')} />}
    </button>
  );
}

function NameField({ column, onName, onCancel }: { column: WidgetColumn | undefined; onName: (value: string) => void; onCancel: () => void }): ReactElement {
  const field = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(column?.name ?? '');
  const since = useRef(0);
  const left = useRef(false);
  useEffect(() => {
    since.current = Date.now();
    const timer = setTimeout(() => { field.current?.focus(); field.current?.select(); }, 0);
    return () => clearTimeout(timer);
  }, []);
  const leave = (then: () => void) => { if (!left.current) { left.current = true; then(); } };
  return (
    <input
      ref={field}
      value={value}
      maxLength={40}
      aria-label={t('widgets.column.name')}
      placeholder={t('widgets.column.name')}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) leave(() => onName(value));
        else if (e.key === 'Escape') leave(onCancel);
      }}
      onBlur={() => {
        if (Date.now() - since.current < MENU_CLOSES_MS) { setTimeout(() => field.current?.focus(), 0); return; }
        leave(() => onName(value));
      }}
      className="h-6 min-w-0 flex-1 rounded-md bg-muted px-2 text-center text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}
