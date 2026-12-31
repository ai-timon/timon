'use client';

/**
 * The command bar of a "Column": its "+" on the left, the controls of any
 * widget on the right, no title. Away at rest, it slides in at the top of the
 * card after the pointer rests on a dash or right-clicks it. The keyboard,
 * touch and the open menu can also keep it out. The content makes room for it.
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
import type { WidgetMenuItem } from './widget-self';

const SHOW_AFTER_MS = 1000;
/** Time to cross the gap from the dashes to the bar. */
const HIDE_AFTER_MS = 250;

type Reason = 'hover' | 'focus' | 'menu' | 'touch' | 'missing-page';
type Bar = {
  hosts: number;
  reasons: Set<Reason>;
  show: ReturnType<typeof setTimeout> | null;
  hide: ReturnType<typeof setTimeout> | null;
  release?: () => void;
};

const bars = new Map<string, Bar>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const emit = () => { for (const listener of [...listeners]) listener(); };

function barOf(widget: string): Bar {
  let bar = bars.get(widget);
  if (!bar) { bar = { hosts: 0, reasons: new Set(), show: null, hide: null }; bars.set(widget, bar); }
  return bar;
}

function hold(widget: string, reason: Reason, on: boolean): void {
  const { reasons } = barOf(widget);
  if (reasons.has(reason) === on) return;
  if (on) reasons.add(reason);
  else reasons.delete(reason);
  emit();
}

function cancelShow(bar: Bar): void {
  if (bar.show !== null) clearTimeout(bar.show);
  bar.show = null;
}

function cancelHide(bar: Bar): void {
  if (bar.hide !== null) clearTimeout(bar.hide);
  bar.hide = null;
  bar.release?.();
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
      cancelShow(bar);
      cancelHide(bar);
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

/** A missing page leaves a placeholder without dashes. Its close command still needs to be reachable. */
export function useMissingColumnPage(widget: string, missing: boolean): void {
  useEffect(() => {
    if (!missing) return undefined;
    hold(widget, 'missing-page', true);
    return () => { if (bars.has(widget)) hold(widget, 'missing-page', false); };
  }, [widget, missing]);
}

/** Once out, the bar stays within reach during the crossing from a dash or a drag by its handle. */
export function columnBarHover(widget: string) {
  return {
    onPointerOver: (e: PointerEvent) => {
      const bar = bars.get(widget);
      if (bar?.reasons.has('hover') && e.pointerType !== 'touch') cancelHide(bar);
    },
    onPointerLeave: (e: PointerEvent) => {
      const bar = bars.get(widget);
      if (!bar || e.pointerType === 'touch') return;
      cancelShow(bar);
      if (!bar.reasons.has('hover')) return;
      cancelHide(bar);
      const hide = () => {
        bar.release?.();
        bar.hide = setTimeout(() => { bar.hide = null; hold(widget, 'hover', false); }, HIDE_AFTER_MS);
      };
      if (e.buttons === 0) { hide(); return; }
      bar.release = () => {
        document.removeEventListener('pointerup', hide);
        document.removeEventListener('pointercancel', hide);
        bar.release = undefined;
      };
      document.addEventListener('pointerup', hide);
      document.addEventListener('pointercancel', hide);
    },
  };
}

/** Only the dash itself can start a dwell. A press ends it even when the pointer stays in place. */
export function columnDashHover(widget: string) {
  const cancel = () => {
    const bar = bars.get(widget);
    if (bar) cancelShow(bar);
  };
  return {
    ...columnBarHover(widget),
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      cancel();
      const bar = bars.get(widget);
      if (!bar?.hosts || e.pointerType === 'touch' || e.buttons !== 0 || bar.reasons.has('hover')) return;
      // Geometry changes can send pointerover without a mouse move, including after switching tabs.
      const dash = e.currentTarget;
      bar.show = setTimeout(() => {
        bar.show = null;
        if (dash.isConnected) hold(widget, 'hover', true);
      }, SHOW_AFTER_MS);
    },
    onPointerDown: cancel,
    onPointerCancel: cancel,
    onClickCapture: cancel,
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => {
      const bar = bars.get(widget);
      if (!bar?.hosts || e.button !== 2 || (e.nativeEvent as Partial<globalThis.PointerEvent>).pointerType === 'touch') return;
      e.preventDefault();
      e.stopPropagation();
      cancelShow(bar);
      cancelHide(bar);
      hold(widget, 'hover', true);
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

/** The left end of the bar: the `add-column` of what the "Column" says may be done to it (`column-view.tsx`). */
export function ColumnAddButton({ actions }: { actions: readonly WidgetMenuItem[] | undefined }): ReactElement | null {
  const add = actions?.find(({ key }) => key === 'add-column');
  if (!add) return null;
  return (
    <button
      type="button"
      data-column-add=""
      aria-label={add.label}
      title={add.label}
      onClick={add.onSelect}
      // The bar around it is a handle: a click is not a move.
      onPointerDown={(e) => e.stopPropagation()}
      className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Plus className="size-3.5" aria-hidden />
    </button>
  );
}
