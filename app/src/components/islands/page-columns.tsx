'use client';

/**
 * The side columns of a page, moved out of it (`lib/page-columns.ts`): what
 * the page and the workspace around it tell each other.
 *
 * The page keeps painting its columns, wherever they are. At home it does it
 * as it always has. For one that was moved, the workspace gives an island
 * (`PageColumnIsland`) whose body is an empty frame, and the page paints the
 * column into it through a portal: the cards keep the context they are written
 * for, the chat of the page they belong to.
 *
 * The page answers for its columns through `usePageColumnsHost`. Only one does
 * at a time in a view: the chat that holds the widget zones (Q10).
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from 'react';
import { columnHover } from '@/components/widget-host/column-bar';
import { useOptionalWidgetHost, useWidgetHost } from '@/components/widget-host/widget-host';
import { t } from '@/lib/i18n';
import { allLeaves, newIslandId, type IslandId, type IslandParams, type IslandTree, type TabId } from '@/lib/island-tree';
import type { PageColumns, PageSide } from '@/lib/page-columns';
import { useIslandContent } from './island-content';

export const PAGE_COLUMN_KEY = 'page-column';

/** A zone of widgets: the last segment says so (`slot-compat.ts`). A tab of a column is not a column. */
const COLUMN_ZONE = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.widget$/;

/** `{ zone }`: the column's own zone. Its tabs, its width and its cards are its page's. */
export function parsePageColumnParams(raw: unknown): IslandParams | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { zone } = raw as Record<string, unknown>;
  return typeof zone === 'string' && zone.length <= 80 && COLUMN_ZONE.test(zone) ? { zone } : null;
}

/** What a page says of its columns while it holds them. */
export type PageColumnsHost = {
  /** The tab it is the content of; `null` for the view's own page. */
  tabId: TabId | null;
  columns: readonly {
    zone: string;
    side: PageSide;
    label: string;
    /** What the page reserves for it, in pixels, while it paints it at home; 0 when it does not. */
    room: number;
    /** No widget is left in it, and no island shows it: it can be brought back (`WidgetHost.emptyColumns`). */
    empty?: boolean;
    /** Unfolds it, when it was collapsed. */
    open?: () => void;
  }[];
  /** The width of the page these are taken from; a function is read when a gesture asks. */
  width: number | (() => number);
  /** The page put its columns aside (focus mode): the moved ones go back to it, to leave with the others. */
  aside: boolean;
  /** Trades the sides of its two columns; absent when each has its own for good. */
  swap?: () => void;
  /** A column came home with this room, counted as `columns.room`; absent when their width is fixed. */
  setRoom?: (zone: string, room: number) => void;
};

export type PageColumnsApi = {
  /** The columns shown by an island: their page does not paint them at home. */
  away: ReadonlySet<string>;
  /** On a screen too narrow for them, the moved columns back in their page: the side each one was moved to, from left to right. */
  beside: readonly { zone: string; side: PageSide }[];
  /** Where to paint those on screen; one hidden behind another tab has no place. */
  places: ReadonlyMap<string, HTMLElement>;
  /** Some page holds the columns: without one, a moved column has nothing to show. */
  held: boolean;
  /** The page has the view for itself: nothing else beside it makes one more column. */
  alone: boolean;
  /** A press on the handle of a column at home. Absent while nothing can move. */
  start?: (e: ReactPointerEvent<HTMLElement>, zone: string) => void;
  /** The same from the keyboard: the "Move…" mode. */
  move?: (zone: string) => void;
  /** Brings a moved column back to its page. */
  bringHome: (zone: string) => void;
  hold: (host: PageColumnsHost | null, from: object) => void;
  setPlace: (zone: string, place: HTMLElement | null) => void;
};

export const PageColumnsContext = createContext<PageColumnsApi | null>(null);
/** The view's columns, `null` outside a workspace. */
export const usePageColumns = (): PageColumnsApi | null => useContext(PageColumnsContext);

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Tells the workspace which columns this page holds, for as long as it does (`null`: it does not). */
export function usePageColumnsHost(host: PageColumnsHost | null): void {
  const hold = usePageColumns()?.hold;
  const [me] = useState(() => ({}));
  // Every render: a gesture reads where things are when it begins.
  useIsomorphicLayoutEffect(() => { hold?.(host, me); });
  useIsomorphicLayoutEffect(() => () => { hold?.(null, me); }, [hold, me]);
  // The menu that brings an emptied column back is outside the page (`theme-toggle.tsx`).
  const offer = useOptionalWidgetHost()?.onEmptyColumns;
  const now = useRef(host);
  now.current = host;
  const empty = host?.columns.filter((column) => column.empty).map(({ zone, side }) => `${side} ${zone}`).join('\n') ?? '';
  useEffect(() => {
    if (!offer || !empty) return undefined;
    offer(empty.split('\n').map((line) => {
      const [side, zone] = line.split(' ') as [PageSide, string];
      return { side, zone, open: () => { now.current?.columns.find((column) => column.zone === zone)?.open?.(); } };
    }));
    return () => { offer([]); };
  }, [offer, empty]);
}

/** The workspace's side: who holds the columns, and where the moved ones go. */
export function useHeldColumns(treeRef: { readonly current: IslandTree }) {
  const host = useRef<{ from: object; value: PageColumnsHost } | null>(null);
  // What a render depends on; the rest is read when a gesture asks for it.
  const [state, setState] = useState({ held: false, aside: false });
  const [places, setPlaces] = useState<ReadonlyMap<string, HTMLElement>>(new Map());
  const ids = useRef(new Map<string, { leafId: IslandId; tabId: TabId }>());

  // A page hidden behind one of its own columns measures nothing: it keeps the width it had.
  const lastWidth = useRef(0);
  const hold = useCallback((value: PageColumnsHost | null, from: object) => {
    if (value && typeof value.width === 'number' && value.width > 0) lastWidth.current = value.width;
    if (value) host.current = { from, value: { ...value, width: value.width || lastWidth.current } };
    else if (host.current?.from === from) host.current = null;
    else return;
    const next = { held: host.current !== null, aside: host.current?.value.aside === true };
    setState((old) => (old.held === next.held && old.aside === next.aside ? old : next));
  }, []);
  const setPlace = useCallback((zone: string, place: HTMLElement | null) => {
    setPlaces((old) => {
      if ((old.get(zone) ?? null) === place) return old;
      const next = new Map(old);
      if (place) next.set(zone, place);
      else next.delete(zone);
      return next;
    });
  }, []);

  /** The columns as tiles, for the length of a gesture. A column keeps its ids until the tree has taken them. */
  const read = useCallback((gap: number): PageColumns | null => {
    const page = host.current?.value;
    const width = typeof page?.width === 'function' ? page.width() : page?.width ?? 0;
    if (!page || width <= 0) return null;
    const taken = new Set(allLeaves(treeRef.current).flatMap((leaf) => [leaf.id, ...leaf.tabs.map((tab) => tab.id)]));
    const idsOf = (zone: string) => {
      const known = ids.current.get(zone);
      if (known && !taken.has(known.leafId) && !taken.has(known.tabId)) return known;
      const made = { leafId: newIslandId(), tabId: newIslandId() };
      ids.current.set(zone, made);
      return made;
    };
    return {
      tabId: page.tabId,
      homes: page.aside ? [] : page.columns.filter((column) => column.room > 0)
        .map(({ zone, side, room }) => ({ zone, side, share: room / (width + gap), ...idsOf(zone) })),
      sides: Object.fromEntries(page.columns.map(({ zone, side }) => [zone, side])),
      fixed: !page.swap,
      vacant: page.aside ? [] : page.columns.filter((column) => column.empty).map(({ zone, side }) => ({ zone, side })),
    };
  }, [treeRef]);

  const hostRef = useMemo(() => ({ get current() { return host.current?.value ?? null; } }), []);
  return { ...state, places, hold, setPlace, read, host: hostRef };
}

const PAGE_WAIT_MS = 3000;

/** The body of a moved column: the frame its page paints it into. */
export function PageColumnIsland(): ReactElement {
  const { params, setTitle } = useIslandContent();
  const zone = typeof params.zone === 'string' ? params.zone : '';
  const columns = usePageColumns();
  const { widgetsOf, widget } = useWidgetHost();
  const setPlace = columns?.setPlace;
  const place = useCallback((el: HTMLElement | null) => { setPlace?.(zone, el); }, [setPlace, zone]);
  // Named after what it holds: a side says nothing any more once it has moved.
  const cards = widgetsOf(zone).slice(0, 3).map((w) => widget(w.id)?.title).filter(Boolean).join(' · ');
  useEffect(() => { setTitle(cards || null); }, [cards, setTitle]);
  // The page may still be on its way: nothing is said to be missing before it had the time to come.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), PAGE_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    // Without its page, a "Column" has no dashes to point at: its whole body brings the bar that closes it (`column-bar.tsx`).
    <div className="relative flex h-full min-h-0 flex-col" {...(waited && !columns?.held ? columnHover(zone) : {})}>
      {waited && !columns?.held && (
        <p className="m-auto max-w-72 p-6 text-center text-sm text-muted-foreground">{t('islands.pageColumn.absent')}</p>
      )}
      <div ref={place} data-page-column={zone} className={columns?.held ? 'flex min-h-0 flex-1 flex-col' : 'hidden'} />
    </div>
  );
}
