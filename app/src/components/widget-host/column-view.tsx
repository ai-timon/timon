'use client';

/**
 * What every "Column" shows, whoever keeps its columns: a strip of dashes, one
 * per column, and the widgets of the one in front. The card (`column-widget-card.tsx`)
 * and the side columns of the chat (`chat-rails.tsx`) are both this, over a
 * `ColumnModel`: the first keeps its columns on its placement, the second in
 * the view's row of columns.
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useDndMonitor, useDroppable } from '@dnd-kit/core';
import { Pencil, Plus, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { TILE_HEADER_PX } from '@/components/tile-header/tile-header';
import { AddWidgetCard } from './add-widget-card';
import { columnFocus, columnHover, toggleColumnBar, useColumnBarShown } from './column-bar';
import { useColumnStripPlace } from './column-strip';
import { COLUMN_DROP_PREFIX } from './column-widget';
import { columnName, columnTitle } from './widget-columns';
import { useWidgetHost } from './widget-host';
import type { WidgetColumn } from './widget-layout';
import type { WidgetMenuItem } from './widget-self';
import { WidgetZone } from './widget-zone';

export type ColumnModel = {
  /** What its bar and its strip go by (`column-bar.tsx`, `column-strip.ts`). */
  id: string;
  columns: readonly WidgetColumn[];
  front: string;
  slot: string;
  zoneOf: (column: string) => string;
  /** What a screen reader calls a column; absent, its title. */
  labelOf?: (column: string) => string;
  show: (column: string) => void;
  /** An empty name gives the column its number back. */
  rename?: (column: string, name: string) => void;
  /** Absent once there are as many as it takes. */
  add?: () => void;
  /** Absent for the last one. */
  remove?: (column: string) => void;
};

export type ColumnView = {
  model: ColumnModel;
  /** The column on screen: the one in front, or the one a widget in the hand has opened. */
  shown: string;
  peek: (column: string) => void;
  /** The column whose name is being written. */
  naming: string | null;
  setNaming: (column: string | null) => void;
  /** What may be done to its columns, for its menu. */
  actions: readonly WidgetMenuItem[];
};

/** How long a widget in the hand rests on a dash before its column opens. */
const OPEN_ON_HOVER_MS = 450;
/** The menu that asked for the name gives the focus back to its button as it closes: not a way out of the field. */
const MENU_CLOSES_MS = 500;

export function useColumnView(model: ColumnModel): ColumnView {
  const { dragging } = useWidgetHost();
  const { columns, front, add, rename, remove } = model;
  // Opened by a widget in the hand: nothing is written until it is let go, and
  // the column it left stays mounted, or the card would go from under the pointer.
  const [peeked, setPeeked] = useState<string | null>(null);
  useEffect(() => { if (dragging === null) setPeeked(null); }, [dragging]);
  const [naming, setNaming] = useState<string | null>(null);
  const icon = 'size-4';
  return {
    model,
    shown: peeked !== null && columns.some((c) => c.id === peeked) ? peeked : front,
    peek: setPeeked,
    naming,
    setNaming,
    actions: [
      ...(add ? [{ key: 'add-column', label: t('widgets.column.add'), icon: <Plus className={icon} aria-hidden />, onSelect: add }] : []),
      ...(rename ? [{ key: 'rename-column', label: t('widgets.column.rename'), icon: <Pencil className={icon} aria-hidden />, onSelect: () => setNaming(front) }] : []),
      ...(remove ? [{ key: 'remove-column', label: t('widgets.column.remove'), icon: <X className={icon} aria-hidden />, onSelect: () => remove(front) }] : []),
    ],
  };
}

const panelOf = (model: ColumnModel, column: string): string => `${model.zoneOf(column)}-panel`;

/** The dashes, or the field that names one of them. `place`: where they are painted, which decides what is in view. */
export function ColumnDashes({ view, place }: { view: ColumnView; place?: unknown }): ReactElement {
  const { model, shown, peek, naming, setNaming } = view;
  const { id, columns, show, rename } = model;
  const { dragging } = useWidgetHost();
  const strip = useRef<HTMLDivElement>(null);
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

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (dragging !== null || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const at = columns.findIndex((c) => c.id === shown);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? columns.length - 1 : (at + (e.key === 'ArrowRight' ? 1 : -1) + columns.length) % columns.length;
    show(columns[next]!.id);
    strip.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  if (naming !== null) {
    const column = columns.find((c) => c.id === naming);
    const name = (value: string) => {
      setNaming(null);
      if (columnName(value) !== (column?.name ?? '')) rename?.(naming, value);
    };
    return <NameField key={naming} column={column} onName={name} onCancel={() => setNaming(null)} />;
  }
  return (
    <div ref={strip} role="tablist" aria-label={t('widgets.column.columns')} onKeyDown={onKeyDown}
      // One line, however many: it slides, by the wheel of a mouse too.
      onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}
      className="scrollbar-none flex min-w-0 items-center overflow-x-auto overscroll-x-contain">
      {columns.map((column) => (
        <Dash
          key={column.id}
          zone={model.zoneOf(column.id)}
          slot={model.slot}
          title={columnTitle(columns, column.id)}
          name={column.name}
          shown={column.id === shown}
          panel={panelOf(model, column.id)}
          onShow={(finger) => { if (finger && column.id === shown) toggleColumnBar(id); show(column.id); }}
          onRest={() => peek(column.id)}
        />
      ))}
    </div>
  );
}

/** The strip above a frame. `hanging`: from the top edge of the card; else where it is put (`column-strip.ts`). */
function ColumnStrip({ view, place, hanging }: { view: ColumnView; place?: unknown; hanging: boolean }): ReactElement {
  const { id } = view.model;
  return (
    // The whole line brings the bar, not the column under it. In a popup only the dashes take the pointer.
    <div data-widget-columns={id} data-column-strip={id} {...columnHover(id)} {...columnFocus(id)} className={cn('pointer-events-auto flex h-7 items-start justify-center px-1.5 group-data-[column-popup]/strip:pointer-events-none', hanging && 'absolute inset-x-0 bottom-full')}>
      <div data-column-strip-bar="" className={cn('pointer-events-auto flex min-w-0 max-w-full items-center', view.naming !== null && 'w-full',
        // A popup lies over anything: its dashes are read on a plate of their own.
        'group-data-[column-popup]/strip:rounded-full group-data-[column-popup]/strip:bg-popover group-data-[column-popup]/strip:px-1 group-data-[column-popup]/strip:shadow-elev-2')}>
        <ColumnDashes view={view} place={place} />
      </div>
    </div>
  );
}

/** The whole of a "Column" that something frames: a card of a zone, a tile, a popup. */
export function ColumnBody({ view, className }: { view: ColumnView; className?: string }): ReactElement {
  const { id } = view.model;
  const place = useColumnStripPlace(id);
  const barShown = useColumnBarShown(id);
  const strip = <ColumnStrip view={view} place={place} hanging={!place} />;
  return (
    <div data-widget-columns={id} className={cn(className, 'flex min-h-0 flex-col')}>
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

/** The widgets of the column in front. The others are declared, not painted: they would read the daemon for nothing. */
export function ColumnPanels({ view, panelClassName, zoneClassName, inviteClassName }: {
  view: ColumnView;
  panelClassName: string;
  zoneClassName: string;
  inviteClassName: string;
}): ReactElement {
  const { model, shown } = view;
  const { columns, front, slot, zoneOf } = model;
  const { widgetsOf, editing, dragging } = useWidgetHost();
  const latest = useRef(model);
  latest.current = model;
  // A widget let go in a column that is not in front brings it there, or it would vanish.
  const ids = columns.map((c) => c.id).join('\n');
  const bring = useMemo(() => new Map(ids.split('\n').map((column) => [column, () => {
    if (latest.current.front !== column) latest.current.show(column);
  }])), [ids]);
  const label = (column: string) => model.labelOf?.(column) ?? columnTitle(columns, column);
  const painted = columns.filter((c) => c.id === shown || (dragging !== null && c.id === front));
  return (
    <>
      {columns.filter((c) => !painted.includes(c)).map((c) => <UnseenColumn key={c.id} zone={zoneOf(c.id)} slot={slot} label={label(c.id)} bring={bring.get(c.id)} />)}
      {painted.map((column) => {
        const zone = zoneOf(column.id);
        const inFront = column.id === shown;
        const inviting = inFront && !editing && widgetsOf(zone).length === 0;
        return (
          <div key={column.id} id={panelOf(model, column.id)} role="tabpanel" aria-label={columnTitle(columns, column.id)} className={inFront ? panelClassName : 'hidden'}>
            <WidgetZone zone={zone} slot={slot} label={label(column.id)} bring={bring.get(column.id)} className={zoneClassName} />
            {/* Over the empty zone, not in it: the zone stays the place a widget is dropped on. */}
            {inviting && <AddWidgetCard handle={null} className={inviteClassName} />}
          </div>
        );
      })}
    </>
  );
}

/** A column that is not painted: its widgets are placed all the same. */
export function UnseenColumn({ zone, slot, label, bring }: { zone: string; slot: string; label: string; bring?: () => void }): null {
  const { registerZone } = useWidgetHost();
  useEffect(() => registerZone({ id: zone, slot, label, hidden: true, bring }), [registerZone, zone, slot, label, bring]);
  return null;
}

/**
 * One column in the strip: a dash, longer for the one in front, which says its
 * name when it was given one. A widget let go on it lands in its column, and
 * one that rests there opens it, to choose where.
 */
function Dash({ zone, slot, title, name, shown, panel, onShow, onRest }: {
  zone: string;
  slot: string;
  title: string;
  name?: string;
  shown: boolean;
  panel: string;
  /** `finger`: a tap, which has no hover to bring the bar with. */
  onShow: (finger: boolean) => void;
  onRest: () => void;
}): ReactElement {
  const { dragging, accepts, widgetsOf, widget } = useWidgetHost();
  // A dash says there is a column, not what it holds: the pointer that waits on it is told.
  const held = widgetsOf(zone).map((w) => widget(w.id)?.title).filter(Boolean).join(', ');
  const zoneDef = useMemo(() => ({ id: zone, slot }), [zone, slot]);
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
    <button ref={setNodeRef} type="button" role="tab" aria-selected={shown} aria-controls={shown ? panel : undefined} aria-label={title} title={held ? `${title} — ${held}` : title}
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
      className="h-6 min-w-0 flex-1 rounded-md bg-muted px-2 text-center text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring [@media_(pointer:coarse)]:text-[16px]"
    />
  );
}
