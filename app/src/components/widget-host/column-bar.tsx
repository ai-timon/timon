'use client';

/**
 * The command bar of a "Column": its "+" on the left, the controls of any
 * widget on the right, no title. Away at rest, it slides in at the top of the
 * card while the pointer is on the card or on its dashes, the keyboard on the
 * dashes or in the bar, or its menu is open. The content makes room for it.
 *
 * The bar belongs to whoever frames the card (`widget-card.tsx`, a tile of the
 * workspace), the room to the card's own content, and the page may paint the
 * two from different places: what they share is here, by placement id.
 *
 * Nothing moves while a button is held: a drag begins and ends on the layout
 * it was aimed at.
 */

import { useCallback, useEffect, useLayoutEffect, useSyncExternalStore, type FocusEvent, type PointerEvent, type ReactElement } from 'react';
import { Plus } from 'lucide-react';
import { t } from '@/lib/i18n';
import { MAX_COLUMNS } from './column-widget';
import { addColumn } from './widget-columns';
import { useOptionalWidgetHost } from './widget-host';

/** The pointer that only crosses the card opens nothing; the one that slips off it for a moment closes nothing. */
const SHOW_AFTER_MS = 120;
const HIDE_AFTER_MS = 250;

type Reason = 'hover' | 'focus' | 'menu' | 'touch';
type Bar = { hosts: number; reasons: Set<Reason>; timer: ReturnType<typeof setTimeout> | null; to: boolean };

const bars = new Map<string, Bar>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const emit = () => { for (const listener of [...listeners]) listener(); };

function barOf(widget: string): Bar {
  let bar = bars.get(widget);
  if (!bar) { bar = { hosts: 0, reasons: new Set(), timer: null, to: false }; bars.set(widget, bar); }
  return bar;
}

function hold(widget: string, reason: Reason, on: boolean): void {
  const { reasons } = barOf(widget);
  if (reasons.has(reason) === on) return;
  if (on) reasons.add(reason);
  else reasons.delete(reason);
  emit();
}

function hover(widget: string, on: boolean): void {
  const bar = barOf(widget);
  if (bar.timer !== null) {
    if (bar.to === on) return;
    clearTimeout(bar.timer);
    bar.timer = null;
  }
  if (bar.reasons.has('hover') === on) return;
  bar.to = on;
  bar.timer = setTimeout(() => { bar.timer = null; hold(widget, 'hover', on); }, on ? SHOW_AFTER_MS : HIDE_AFTER_MS);
}

/** Whether the bar of the card `widget` shows: never where nobody frames it with one (a stack, a phone's tabs). */
export function useColumnBarShown(widget: string | null): boolean {
  const shown = useCallback(() => {
    const bar = widget === null ? undefined : bars.get(widget);
    return bar !== undefined && bar.hosts > 0 && bar.reasons.size > 0;
  }, [widget]);
  return useSyncExternalStore(subscribe, shown, () => false);
}

/** For the frame that paints the bar of `widget` (`null`: it has none), and whose menu is `menuOpen`. */
export function useColumnBarHost(widget: string | null, menuOpen: boolean): void {
  useLayoutEffect(() => {
    if (widget === null) return undefined;
    const bar = barOf(widget);
    bar.hosts += 1;
    emit();
    return () => {
      bar.hosts -= 1;
      if (bar.hosts > 0) return;
      if (bar.timer !== null) clearTimeout(bar.timer);
      bars.delete(widget);
      emit();
    };
  }, [widget]);
  useEffect(() => {
    if (widget === null || !menuOpen) return undefined;
    hold(widget, 'menu', true);
    return () => { if (bars.has(widget)) hold(widget, 'menu', false); };
  }, [widget, menuOpen]);
}

/** What a part of the card listens to so that the bar comes: the pointer anywhere on it. */
export function columnHover(widget: string) {
  return {
    // Not `enter`: after a drop, the pointer is already inside.
    onPointerOver: (e: PointerEvent) => { if (e.pointerType !== 'touch' && e.buttons === 0) hover(widget, true); },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (e.buttons === 0) { hover(widget, false); return; }
      document.addEventListener('pointerup', () => { if (bars.has(widget)) hover(widget, false); }, { once: true });
    },
  };
}

/** The keyboard on the dashes, or in the bar. */
export function columnFocus(widget: string) {
  return {
    onFocus: (e: FocusEvent) => { if (e.target.matches(':focus-visible')) hold(widget, 'focus', true); },
    onBlur: () => { hold(widget, 'focus', false); },
  };
}

/** A finger has no hover: a tap on the dash in front brings the bar, the next one elsewhere puts it away. */
export function toggleColumnBar(widget: string): void {
  const on = !barOf(widget).reasons.has('touch');
  hold(widget, 'touch', on);
  if (!on) return;
  const away = (e: Event) => {
    if (e.target instanceof Element && e.target.closest(`[data-column-bar="${widget}"], [data-column-strip="${widget}"], [role="menu"]`)) return;
    document.removeEventListener('pointerdown', away, true);
    if (bars.has(widget)) hold(widget, 'touch', false);
  };
  document.addEventListener('pointerdown', away, true);
}

/** The classes of the bar, over the room the content makes for it. Unseen, it takes no press, and the Tab key still reaches it. */
export const columnBarClasses = (shown: boolean): string => (
  `transition-[opacity,translate] duration-150 ${shown ? 'opacity-100' : 'pointer-events-none -translate-y-1 opacity-0'}`);

/** The left end of the bar. */
export function ColumnAddButton({ widget }: { widget: string }): ReactElement | null {
  const host = useOptionalWidgetHost();
  if (!host || host.columnsOf(widget).columns.length >= MAX_COLUMNS) return null;
  return (
    <button
      type="button"
      data-column-add=""
      aria-label={t('widgets.column.add')}
      title={t('widgets.column.add')}
      onClick={() => host.onColumns((l) => addColumn(l, widget))}
      // The bar around it is a handle: a click is not a move.
      onPointerDown={(e) => e.stopPropagation()}
      className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Plus className="size-3.5" aria-hidden />
    </button>
  );
}
