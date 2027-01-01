'use client';

import dynamic from 'next/dynamic';
import { isChatZone, mergeWorkspaceWidgets, rebuildColumn, workspaceWidgets } from './widget-defaults';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  type CollisionDetection,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
  type ScreenReaderInstructions,
} from '@dnd-kit/core';
import { widgetKeyboardCoordinates } from './widget-keyboard';
import { GripVertical } from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { HUD_SURFACE } from '@/components/cockpit/hud-surface';
import { isZoneVisible, useCapabilities } from '@/lib/capabilities';
import { useStoredLayout } from '@/hooks/use-stored-layout';
import { workspaceRowHandover } from '@/lib/workspace-route';
import { useWorkspaceLayout } from '@/components/workspace-layout-provider';
import { t } from '@/lib/i18n';
import {
  moveStackTab,
  moveWidget,
  dockWidget,
  selectWidgetTab,
  mergeLayout,
  orphanPlacements,
  placeAtStackEnd,
  resizeWidget,
  restoreWidget,
  distributeHeights,
  hideWidgetHeader,
  removeWidget,
  removedWidgets,
  replaceWidget,
  pourZone,
  placeInColumn,
  widgetsAllowedByConfig,
  widgetsOfZone,
  availableWidgets,
  type ColumnPlace,
  type ZoneId,
  type WidgetLayout,
} from './widget-layout';
import {
  isZoneDropId,
  zoneAcceptsWidget,
  zoneDropId,
  DEFAULT_WIDGET_SLOTS,
  type WidgetZoneDef,
} from './widget-dnd';
import { COLUMN_DROP_PREFIX, COLUMN_WIDGET_SLOT, columnOfZone, columnZoneOf, isColumnWidget, LEGACY_CHAT_COLUMN_IDS, nestsColumns } from './column-widget';
import { chatColumnPlacements, legacyAgentsColumns, legacyChatColumns } from '@/lib/chat-column-migration';
import { columnsOf as columnsIn, columnTitle, showColumn, type CardColumns } from './widget-columns';
import { useWidgetCatalog, type RenderableEntry } from './use-widget-catalog';
import { usePublishWidgetSnapshot } from './use-widget-snapshot';
import { withChatRailCards } from '@/components/chat/chat-rail-cards';

// Fetched when the palette first opens (docs/BUNDLE-SIZE.md).
const WidgetPalette = dynamic(() => import('./widget-palette').then((m) => m.WidgetPalette), { ssr: false });

/**
 * The widget host: layout state, persistence and ONE drag context, shared by
 * every zone that shows widgets.
 *
 * One context, not one per surface: a widget only travels from the cockpit to a
 * sidebar if the gesture that lifts it and the zone that catches it belong to
 * the same `DndContext`. That is why the host is mounted by the layout, above
 * the nav rail, the routed page and the right rail alike, rather than by the
 * cockpit board that used to own it.
 *
 * Zones announce themselves instead of being listed here. Third-party layouts
 * declare their own widget slots (§10.8), and zones come and go with the page
 * that renders them — a placement pointing at a zone nobody mounts is simply
 * not shown, and is kept untouched until that zone comes back.
  * What the host places comes from the CATALOGUE (`use-widget-catalog.tsx`),
  * which merges the native table and the slot registry's registrations. There
  * is thus no parallel table any more: a plugin widget is a card like any other,
  * and the old "after the rails" rendering by `<Slot />` disappeared with it.
  */

/** A tab (and the end of the bar after the last one) lies ON its card's
 *  docking target: without an explicit priority, aiming at the tab bar would
 *  dock instead of reorder. */
const DROP_TARGETS = /^(tab:|tab-end:|dock:|insert:|rail:|column:)/;
const TAB_TARGET = /^tab(-end)?:/;
const hitsATab = (ids: readonly string[]) => ids.some((id) => TAB_TARGET.test(id));

/**
 * A "Column" card is a card with zones in it: a point over one of its columns
 * is over the card too. The inner place wins; a "Column" in the hand sees none
 * of them, and lands on the card or beside it.
 */
export function preferColumns<T extends { inner: boolean }>(hits: T[], dragged: string): T[] {
  const inner = hits.filter((hit) => hit.inner);
  return inner.length === 0 ? hits : isColumnWidget(dragged) ? hits.filter((hit) => !hit.inner) : inner;
}

const within: CollisionDetection = (args) => preferColumns(pointerWithin(args).flatMap((hit) => {
  const { node } = (hit.data as { droppableContainer?: { node: { current: HTMLElement | null } } } | undefined)?.droppableContainer ?? {};
  // dnd-kit still measures the part of a tab that extends out of its strip.
  const strip = TAB_TARGET.test(String(hit.id)) ? node?.current?.closest('[data-tile-tab-strip]') : null;
  const pointer = args.pointerCoordinates;
  if (strip && pointer) {
    const { left, right, top, bottom } = strip.getBoundingClientRect();
    if (pointer.x < left || pointer.x > right || pointer.y < top || pointer.y > bottom) return [];
  }
  return [{ hit, inner: !!node?.current?.closest('[data-widget-columns]') }];
}), widgetIdOfDrag(String(args.active.id))).map(({ hit }) => hit);

const widgetCollision: CollisionDetection = (args) => {
  const hits = within(args);
  if (hits.length) {
    const specific = hits.filter((hit) => DROP_TARGETS.test(String(hit.id)));
    const ids = specific.map((hit) => String(hit.id));
    if (hitsATab(ids)) return specific.filter((hit) => TAB_TARGET.test(String(hit.id)));
    return specific.length ? specific : hits;
  }
  if (args.pointerCoordinates) return [];
  // The keyboard getter positions the dragged rectangle's centre on a target.
  const centre = { x: args.collisionRect.left + args.collisionRect.width / 2, y: args.collisionRect.top + args.collisionRect.height / 2 };
  const keyboardHits = within({ ...args, pointerCoordinates: centre });
  return keyboardHits.filter((hit) => DROP_TARGETS.test(String(hit.id))).slice(0, 1);
};

type WidgetHostValue = {
  /**
   * A layout gesture is under way: the widget window is open or a widget is in
   * the hand. There is no Edit Layout mode any more — cards drag by their title
   * and resize by their edges at any time — so this only says when empty zones
   * and column commands must show to give the gesture somewhere to land.
   */
  editing: boolean;
  /** The widget catalog panel, opened from the Customize interface menu. */
  paletteOpen: boolean;
  setPaletteOpen: (value: boolean) => void;
  zones: readonly WidgetZoneDef[];
  /** Placed widgets of a zone, ordered, minus those whose module is off and those a tile shows (`lent`). */
  widgetsOf: (zone: ZoneId) => WidgetLayout[];
  /** Widgets a tile of the page shows instead of their zone, where they keep their place. */
  lent: ReadonlySet<string>;
  lend: (ids: readonly string[]) => void;
  /** Declares a zone for as long as it is mounted. Returns its disposer. */
  registerZone: (zone: WidgetZoneDef) => () => void;
  /** Widget being dragged right now, `null` outside of a gesture. */
  dragging: string | null;
  /** Whether the widget being dragged may land in this zone. */
  accepts: (zone: WidgetZoneDef) => boolean;
  /** A tab in the hand needs all the strips to stay under the pointer. */
  draggingTab: boolean;
  /** Widgets taken out of the interface, i.e. the inventory to drag back from. */
  palette: WidgetLayout[];
  /** Catalog entry behind a placement: its title, its constraints, its body. */
  widget: (id: string) => RenderableEntry | undefined;
  /** The stored row has an entry for this widget, placed or taken out. Without one, its absence is no one's choice. */
  named: (id: string) => boolean;
  /** Where a widget is placed on this view, and how it looks there; `undefined` once taken out. */
  placement: (id: string) => WidgetLayout | undefined;
  /** The stored placement of the view has answered; `ready`: it can be written too. */
  known: boolean;
  ready: boolean;
  /** Takes a widget out of the interface. `onUndo` runs once the toast's Undo has put it back. */
  onRemove: (id: string, onUndo?: () => void) => void;
  onReplace: (id: string, replacement: string) => void;
  /** Zone a click would put a removed widget back into, `null` if none is mounted. */
  restoreTargetOf: (id: string) => ZoneId | null;
  onRestore: (id: string, zone?: ZoneId) => void;
  /** Moves every card of a zone to the end of another, stacks kept. */
  onMergeZone: (from: ZoneId, to: ZoneId) => void;
  /** Height shares of a zone's stacks, by stack head id, in percent. `persist: false` while dragging. */
  onShares: (shares: ReadonlyArray<{ id: string; percent: number }>, persist: boolean) => void;
  onSelectTab: (id: string) => void;
  onDetach: (id: string) => void;
  /** `undefined` for a field removes the widget's own choice: it follows the site's again. */
  onStyle: (id: string, patch: { borderless?: boolean | undefined; transparent?: boolean | undefined; untitled?: boolean }) => void;
  /** Hides the header of the card this widget is on until it is pointed at; a stack takes the choice whole. */
  onHideHeader: (id: string, hidden: boolean) => void;
  /** Whether a side column may hold all of these widgets. */
  columnTakes: (ids: readonly string[], zone: ZoneId) => boolean;
  /** Puts the widgets of a tile in a side column of the page; `false` when it does not take them. */
  onPlaceInColumn: (ids: readonly string[], at: ColumnPlace) => boolean;
  /** The side columns the page has emptied, each with the way to bring it back. */
  emptyColumns: readonly EmptyColumn[];
  /** The page says which of its columns hold nothing (`page-columns.tsx`). */
  onEmptyColumns: (columns: readonly EmptyColumn[]) => void;
  /** Brings an emptied column back with the widgets it starts with (`rebuildColumn`). */
  onRebuildColumn: (zone: ZoneId) => void;
  /** The columns of a "Column" card, placed or shown by a tile. */
  columnsOf: (id: string) => CardColumns;
  /** A gesture on them (`widget-columns.ts`), written at once. */
  onColumns: (op: (layout: WidgetLayout[]) => WidgetLayout[]) => void;
  /** The workspace has a place to adopt the legacy placements. */
  setSideColumnsMounted: (mounted: boolean) => void;
  sideColumnMigration?: { columns: ReturnType<typeof legacyChatColumns>; occupied: ReadonlySet<string>; ready: boolean };
};

/** `open` unfolds a column that was collapsed before it was emptied. */
export type EmptyColumn = { zone: ZoneId; side: 'left' | 'right'; open?: () => void };

const NO_EMPTY_COLUMN: readonly EmptyColumn[] = [];

const WidgetHostContext = createContext<WidgetHostValue | null>(null);

export function useWidgetHost(): WidgetHostValue {
  const value = useContext(WidgetHostContext);
  if (!value) throw new Error('WidgetZone used outside of a WidgetHost');
  return value;
}

/** The same where a page may be painted without a host: `null` there. */
export const useOptionalWidgetHost = (): WidgetHostValue | null => useContext(WidgetHostContext);

/** Is a layout gesture under way (widget window open, widget in the hand)? False outside a host. */
export function useWidgetEditing(): boolean {
  return useContext(WidgetHostContext)?.editing ?? false;
}

/** What the hand holds: a copy of the widget's frame, shrunk so it never
 *  covers more than a third of the window, scaled around the grab point so the
 *  pointer stays on the spot it picked up. `dx`/`dy` place the frame relative to
 *  the dragged node (a tab, for a stack). */
type DragPreview = { node?: HTMLElement; tab?: boolean; /** Id of a widget that is not on screen (picked from the window): painted live. */ live?: string; w: number; h: number; dx: number; dy: number; gx: number; gy: number; scale: number };
const PREVIEW_MAX = 0.33;

/** A stack's body drags as `frame:<id>` (its active tab already owns `<id>`):
 *  both gestures move the same widget. */
export function widgetIdOfDrag(dragId: string): string {
  return dragId.startsWith('frame:') ? dragId.slice(6) : dragId;
}

function capturePreview(dragId: string, e: DragStartEvent): DragPreview | null {
  const id = widgetIdOfDrag(dragId);
  // The node dnd-kit dragged, which the overlay wrapper sits on: the tab for a
  // tab, the card itself for a lone card or a stack picked by its body.
  const tab = dragId === id ? document.getElementById(`tab-${id}`) : null;
  const frame = tab?.closest<HTMLElement>('.widget-frame')
    ?? Array.from(document.querySelectorAll<HTMLElement>('.widget-frame')).find((f) => f.dataset.widgetId === id);
  if (!frame) return null;
  const box = frame.getBoundingClientRect();
  const origin = (tab ?? frame).getBoundingClientRect();
  if (box.width < 1 || box.height < 1) return null;
  const ev = e.activatorEvent as Partial<PointerEvent>;
  const gx = typeof ev.clientX === 'number' ? ev.clientX - box.left : box.width / 2;
  const gy = typeof ev.clientY === 'number' ? ev.clientY - box.top : box.height / 2;
  const node = frame.cloneNode(true) as HTMLElement;
  // A stack's copy keeps only the tab of the widget in hand: its siblings stay
  // where they are, and showing them in the hand suggested they came along.
  const strip = node.querySelector(':scope > .widget-header [data-tile-tab-strip]');
  strip?.querySelectorAll('[data-tile-tab]').forEach((other) => {
    if (other.querySelector('[role="tab"]')?.id !== `tab-${id}`) other.remove();
  });
  strip?.removeAttribute('data-hidden-left');
  strip?.removeAttribute('data-hidden-right');
  // Duplicated ids would break `aria-controls` and the tab lookups; the copy
  // must not answer dnd-kit or the dock queries either.
  node.removeAttribute('data-widget-id');
  node.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  node.style.opacity = '1';
  node.style.margin = '0';
  const scale = Math.min(1, (PREVIEW_MAX * window.innerWidth) / box.width, (PREVIEW_MAX * window.innerHeight) / box.height);
  return { node, tab: tab !== null, w: box.width, h: box.height, dx: box.left - origin.left, dy: box.top - origin.top, gx, gy, scale };
}

const PREVIEW_CLASSES = 'pointer-events-none absolute overflow-hidden rounded-xl opacity-90 shadow-elev-2 ring-1 ring-primary/40';
const previewStyle = (a: DragPreview): React.CSSProperties => ({ left: a.dx, top: a.dy, width: a.w, height: a.h, transformOrigin: `${a.gx}px ${a.gy}px`, transform: `scale(${a.scale})` });

function WidgetPreview({ preview }: { preview: DragPreview }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !preview.node) return;
    el.replaceChildren(preview.node);
    return () => el.replaceChildren();
  }, [preview]);
  return <div ref={ref} aria-hidden className={PREVIEW_CLASSES} style={previewStyle(preview)} />;
}

/** The hand for a widget picked from the window: the widget itself, painted at
 *  its default size, exactly as it will be placed. A widget that paints nothing
 *  outside its own page (the chat's panels read the open conversation) falls
 *  back to a card with its name, so the hand is never empty. */
function LivePreview({ preview, id }: { preview: DragPreview; id: string }) {
  const { widget } = useWidgetHost();
  const entry = widget(id);
  const ref = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    // The scope a package paints in (`scopedToPackage`) is no content of its own.
    if (el && Array.from(el.children).every((child) => child.matches('[data-timon-plugin]:empty'))) setEmpty(true);
  }, []);
  if (!entry) return null;
  return <div ref={ref} aria-hidden className={cn(PREVIEW_CLASSES, 'bg-background')} style={previewStyle(preview)}>
    {empty ? (
      <div className="flex h-full flex-col gap-2 p-3">
        <span className="text-xs font-semibold text-foreground">{entry.catalogTitle ?? entry.title}</span>
        {[0, 1, 2, 3].map((n) => <span key={n} className="h-2 rounded-full bg-muted-foreground/15" style={{ width: `${90 - n * 12}%` }} />)}
      </div>
    ) : entry.render({ editing: false, handle: null, className: 'h-full', orientation: 'vertical', compact: false })}
  </div>;
}

/** Width of a column: what a widget from the window is painted at in the hand. */
const PREVIEW_WIDTH = 320;

function previewFromWindow(e: DragStartEvent, height: number): DragPreview {
  const cardRect = e.active.rect.current.initial;
  const ev = e.activatorEvent as Partial<PointerEvent>;
  const scale = Math.min(1, (PREVIEW_MAX * window.innerWidth) / PREVIEW_WIDTH, (PREVIEW_MAX * window.innerHeight) / height);
  // The pointer keeps the spot it picked on the thumbnail, now over the new
  // widget's title bar, wherever it is on the card.
  const px = cardRect && typeof ev.clientX === 'number' ? ev.clientX - cardRect.left : 0;
  const py = cardRect && typeof ev.clientY === 'number' ? ev.clientY - cardRect.top : 0;
  return { live: widgetIdOfDrag(String(e.active.id)), w: PREVIEW_WIDTH, h: height, dx: px - 28 * scale, dy: py - 14 * scale, gx: 0, gy: 0, scale };
}

const NONE_LENT: ReadonlySet<string> = new Set();

export function WidgetHost({ children }: { children: React.ReactNode }) {
  const catalog = useWidgetCatalog();

  // The STORED value, never merged: the catalog is live (a plugin registers
  // after the page loads), and checking it against the catalog of the moment
  // would drop the placements of plugins not there yet. The merge happens at
  // render, with the current catalog.
  //
  // First render on what the scope has already answered: the server seed, a
  // value already read in this document, or nothing. Until it has answered
  // (`known`), the board stays empty: painting the factory defaults would show
  // an arrangement that is nobody's, replaced a second later by the account's.
  const workspace = useWorkspaceLayout();
  const { raw: stored, update: updateLayout, ready, known } = useStoredLayout(
    workspace.key ? `${workspace.key}.widgets` : null,
    // On `/agents`, the cards the former `/projects` page held come next (`FORMER_VIEWS`).
    workspaceRowHandover(workspace.previousKey, 'widgets', 'cockpit', workspace.formerKey),
  );
  const [sideColumnsMounted, setSideColumnsMounted] = useState(false);
  const chatView = sideColumnsMounted && workspace.view === '/chat' && !!workspace.key;
  const agentsView = sideColumnsMounted && workspace.view === '/agents' && !!workspace.key;
  const legacy = useStoredLayout(chatView ? `${workspace.key}.columns` : null, workspaceRowHandover(workspace.previousKey, 'columns', 'chat.columns'));
  const legacyColumns = useMemo(() => {
    if (agentsView) return legacyAgentsColumns();
    return chatView && legacy.known ? legacyChatColumns(legacy.raw) : null;
  }, [agentsView, chatView, legacy.known, legacy.raw]);
  const chatPlacements = useMemo(() => legacyColumns && chatColumnPlacements(legacyColumns), [legacyColumns]);
  const [dragging, setDragging] = useState<string | null>(null);
  // The whole widget in the hand, not a label: a snapshot taken at pickup.
  const [preview, setPreview] = useState<DragPreview | null>(null);
  const draggingTab = dragging !== null && preview?.tab === true;
  const removedRef = useRef<ReadonlySet<string>>(new Set());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const editing = paletteOpen || dragging !== null;
  // One registration per call, not per id: a chat column tab is declared
  // hidden by its column while not shown, then by its own `WidgetZone` once
  // picked. If the first disposal erased the id, the second registrant would
  // lose its zone depending on the order React runs effects in.
  const [zoneRegistrations, setZoneRegistrations] = useState<ReadonlyArray<{ token: number; zone: WidgetZoneDef }>>([]);
  const nextToken = useRef(0);
  const mountedZones = useMemo<readonly WidgetZoneDef[]>(() => {
    const byId = new Map<ZoneId, WidgetZoneDef>();
    for (const { zone } of zoneRegistrations) {
      const existing = byId.get(zone.id);
      // The zone on screen wins over its hidden declaration.
      if (!existing || (existing.hidden && !zone.hidden)) byId.set(zone.id, zone);
    }
    return [...byId.values()];
  }, [zoneRegistrations]);

  // A chat open on a view that is not `/chat` starts from `/chat`'s places (Q14).
  const chatZonesMounted = useMemo(() => mountedZones.some((z) => isChatZone(z.id)), [mountedZones]);
  const layout = useMemo(
    () => {
      const placements = workspaceWidgets(stored, known, catalog.entries, workspace.view, chatZonesMounted);
      return chatPlacements?.read(placements) ?? placements;
    },
    [stored, known, catalog, workspace.view, chatZonesMounted, chatPlacements],
  );
  const sideColumnMigration = useMemo(() => {
    if (!known || !legacyColumns || !chatPlacements) return undefined;
    const occupied = new Set(layout.concat(chatPlacements.read(orphanPlacements(stored, catalog.entries))).flatMap((widget) => {
      const column = widget.removed ? null : columnOfZone(widget.rail);
      return column ? [column.widget] : [];
    }));
    if (chatView && stored === null) for (const id of LEGACY_CHAT_COLUMN_IDS.slice(0, 2)) occupied.add(id);
    return { columns: legacyColumns, occupied, ready: ready && (!chatView || legacy.ready) };
  }, [known, legacyColumns, chatPlacements, layout, stored, catalog, ready, chatView, legacy.ready]);
  // A "Column" of this page paints nothing behind another tab, yet its widgets
  // are placed: without its zones they would be offered in the widget window.
  const zones = useMemo<readonly WidgetZoneDef[]>(() => {
    const ids = new Set(mountedZones.map((z) => z.id));
    const unseen = layout.filter((w) => isColumnWidget(w.id) && !w.removed && ids.has(w.rail))
      .flatMap((w) => {
        const { columns } = columnsIn(layout, w.id);
        return columns.map((c) => ({ id: columnZoneOf(w.id, c.id), slot: COLUMN_WIDGET_SLOT, label: columnTitle(columns, c.id), hidden: true }));
      })
      .filter((zone) => !ids.has(zone.id));
    return unseen.length === 0 ? mountedZones : [...mountedZones, ...unseen];
  }, [mountedZones, layout]);

  /**
   * The only write path of the placement. `op` receives the merged layout,
   * never the raw stored value, which still holds the entries of a plugin
   * missing from the catalog. These orphans are put back at the end of what
   * is written: losing them would erase for good the place of a plugin still
   * loading, or of a plugin just turned off.
   */
  const mutate = useCallback(
    (op: (l: WidgetLayout[]) => WidgetLayout[], write: boolean) => {
      updateLayout((raw: unknown) => {
        const merged = mergeWorkspaceWidgets(raw, catalog.entries, workspace.view, chatZonesMounted);
        return [
          ...(chatPlacements ? chatPlacements.write(op(chatPlacements.read(merged))) : op(merged)),
          ...orphanPlacements(raw, catalog.entries),
        ];
      }, write);
    },
    [catalog, updateLayout, workspace.view, chatZonesMounted, chatPlacements],
  );

  /** Slots a widget declares, i.e. where admission will let it land. */
  const declaredSlotsOf = useCallback(
    (widgetId: string): readonly string[] =>
      catalog.byId.get(widgetId)?.slots ?? DEFAULT_WIDGET_SLOTS,
    [catalog],
  );

  /**
   * Admission of one widget into one zone: its slots, its flat form, and no
   * "Column" in another. The side columns of a chat are some too; a card
   * already placed in one stays there, it is only not taken any more.
   */
  const admissible = useCallback(
    (widgetId: string, zone: WidgetZoneDef): boolean =>
      !nestsColumns(widgetId, zone.id) && !(isColumnWidget(widgetId) && isChatZone(zone.id))
      && zoneAcceptsWidget(declaredSlotsOf(widgetId), zone, catalog.byId.get(widgetId)?.bar === true),
    [declaredSlotsOf, catalog],
  );

  const titleOf = useCallback(
    (widgetId: string | null): string =>
      (widgetId && catalog.byId.get(widgetId)?.title) || '',
    [catalog],
  );

  const widget = useCallback(
    (id: string) => catalog.byId.get(id),
    [catalog],
  );
  const namedIds = useMemo(
    () => new Set(Array.isArray(stored) ? stored.map((item: unknown) => (item as { id?: unknown } | null)?.id) : []),
    [stored],
  );
  const named = useCallback((id: string) => namedIds.has(id), [namedIds]);
  const placement = useCallback((id: string) => layout.find((w) => w.id === id && !w.removed), [layout]);

  const registerZone = useCallback((zone: WidgetZoneDef) => {
    const token = nextToken.current++;
    setZoneRegistrations((list) => [...list, { token, zone }]);
    return () => setZoneRegistrations((list) => list.filter((i) => i.token !== token));
  }, []);

  const sensors = useSensors(
    // A 4 px threshold: without it, a plain click on the handle would start a
    // drag and steal the focus from the neighbouring header buttons.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    // The keyboard goes through the same path as the mouse: the handle is already
    // a `<button>`, dnd-kit sets its listeners on it, and the arrows move the drag
    // cursor from one card to the next, hence from one zone to the next, since
    // the collision detection is the same.
    useSensor(KeyboardSensor, {
      coordinateGetter: widgetKeyboardCoordinates,
      keyboardCodes: { start: ['Space', 'Enter', 'KeyM'], cancel: ['Escape'], end: ['Space', 'Enter', 'Tab'] },
    }),
  );

  // A widget whose module is not running is removed from the layout BEFORE
  // placement: keeping it would show a card permanently in error, and removing
  // it at render would leave a hole in the column. The persisted layout is not
  // rewritten: turning the module back on brings the card back to its place.
  const caps = useCapabilities();
  const layoutVisible = useMemo(
    () => widgetsAllowedByConfig(layout, (id) => isZoneVisible(caps, `cockpit.${id}`)),
    [layout, caps],
  );
  removedRef.current = useMemo(() => new Set(removedWidgets(layout).map((w) => w.id)), [layout]);

  // What an agent's `widgets_get` reads, and its `widgets_propose` is checked against.
  const isVisible = useCallback((id: string) => isZoneVisible(caps, `cockpit.${id}`), [caps]);
  const publishedZones = useMemo(
    () => zones.map((z) => ({ id: z.id, slot: z.slot, ...(z.orientation ? { orientation: z.orientation } : {}) })),
    [zones],
  );
  const publishedEntries = useMemo(() => withChatRailCards(catalog.entries, caps), [catalog, caps]);
  usePublishWidgetSnapshot({
    owner: workspace.owner, entries: publishedEntries, visible: isVisible, view: workspace.view, zones: publishedZones,
  });

  const [lent, setLent] = useState<ReadonlySet<string>>(NONE_LENT);
  const lend = useCallback((ids: readonly string[]) => {
    setLent((old) => (old.size === ids.length && ids.every((id) => old.has(id)) ? old : new Set(ids)));
  }, []);
  const layoutInZones = useMemo(
    () => (lent.size === 0 ? layoutVisible : layoutVisible.filter((w) => !lent.has(w.id))),
    [layoutVisible, lent],
  );

  const widgetsOf = useCallback(
    (zone: ZoneId) => widgetsOfZone(layoutInZones, zone),
    [layoutInZones],
  );

  const accepts = useCallback(
    (zone: WidgetZoneDef) => (dragging === null ? true : admissible(dragging, zone)),
    [dragging, admissible],
  );

  // Removing and putting back write right away: they are one-off gestures, not
  // a stream of pixels like resizing.
  // The toast brings the widget back exactly where it was — zone, rank, stack —
  // from the placement read before the removal. A removal is one click in a
  // menu, so the way back has to be as cheap as the way out. Skipped when the
  // widget has been put back by other means in the meantime. Only that widget
  // goes back (`restoreWidget`): writing the whole placement from before
  // would undo, too, whatever another window changed since (TODO #647).
  const storedRef = useRef(stored);
  storedRef.current = stored;
  const onRemove = useCallback(
    (id: string, onUndo?: () => void) => {
      const before = mergeWorkspaceWidgets(storedRef.current, catalog.entries, workspace.view, chatZonesMounted);
      mutate((l) => removeWidget(l, id), true);
      toast(t('widgets.removed', { title: catalog.byId.get(id)?.title ?? id }), {
        action: {
          label: t('widgets.undo'),
          onClick: () => { if (!removedRef.current.has(id)) return; mutate((l) => restoreWidget(l, before, id), true); onUndo?.(); },
        },
      });
    },
    [mutate, catalog, workspace.view, chatZonesMounted],
  );
  const onReplace = useCallback(
    (id: string, replacement: string) => mutate((l) => replaceWidget(l, id, replacement), true),
    [mutate],
  );

  const canDrop = useCallback(
    (widgetId: string, zoneId: ZoneId) => {
      const zone = zones.find((z) => z.id === zoneId);
      return zone ? admissible(widgetId, zone) : false;
    },
    [zones, admissible],
  );

  // The inventory only shows what the host would display: `layoutVisible` has
  // already dropped the widgets hidden by `ui.hidden` and those whose module is
  // not running. A single visibility predicate, and the palette is a subset of
  // it, never a second list to keep in agreement with the first.
  //
  // The list is recomputed DURING the gesture: a widget pulled out of the
  // palette stops being removed as soon as it is hovered, its row leaves the
  // inventory and the card appears in the zone under the SAME dnd-kit id. That
  // is the usual cross-container move, which follows its node from one parent
  // to another; freezing the inventory during the drag would render it twice,
  // hence two nodes registered under a single id.
  const paletteWidgets = useMemo(() => availableWidgets(layoutInZones, zones.map(z => z.id)).filter(({ id }) => (
    !LEGACY_CHAT_COLUMN_IDS.includes(id) || sideColumnMigration?.occupied.has(id)
  )), [layoutInZones, zones, sideColumnMigration]);

  /** Mounted zone that would take the widget back, its default zone by preference. */
  const restoreTargetOf = useCallback(
    (id: string): ZoneId | null => {
      // The page's own places: a "Column" is filled by hand.
      const allowed = zones.filter((z) => columnOfZone(z.id) === null && admissible(id, z));
      const preferred = catalog.byId.get(id)?.defaultZone;
      // A click putting the card into a hidden tab would make it vanish
      // before the eyes of whoever just asked for it.
      return (allowed.find((z) => z.id === preferred && !z.hidden)
        ?? allowed.find((z) => !z.hidden)
        ?? allowed[0])?.id ?? null;
    },
    [zones, admissible, catalog],
  );

  // The pointer-free path: put the widget back in a zone that is REALLY
  // mounted. Putting it on its default zone without checking would make it
  // vanish from a page that does not mount that zone: out of the inventory, and
  // visible nowhere.
  const onRestore = useCallback(
    (id: string, destination?: ZoneId) => {
      const zone = destination ?? restoreTargetOf(id);
      if (!zone || !canDrop(id, zone)) return;
      mutate((l) => moveWidget(l, id, zone, null), true);
    },
    [restoreTargetOf, canDrop, mutate],
  );

  const onMergeZone = useCallback(
    (from: ZoneId, to: ZoneId) => mutate((l) => pourZone(l, from, to), true),
    [mutate],
  );

  // Navigation invalidates any gesture started in the previous workspace.
  useEffect(() => { setDragging(null); }, [workspace.key]);
  const onDragStart = useCallback((e: DragStartEvent) => {
    if (!ready) return;
    setDragging(widgetIdOfDrag(String(e.active.id)));
    const id = widgetIdOfDrag(String(e.active.id));
    setPreview(capturePreview(String(e.active.id), e) ?? previewFromWindow(e, catalog.byId.get(id)?.defaultHeight ?? 260));
  }, [ready, catalog]);

  useEffect(() => { setPaletteOpen(false); }, [workspace.owner]);

  // Docking and insertion have distinct targets. Hover never mutates the
  // layout: a disappearing source must not displace the target under the pointer.
  const onDragEnd = useCallback((e: DragEndEvent) => {
    setDragging(null);
    const id = widgetIdOfDrag(String(e.active.id));
    const over = e.over ? String(e.over.id) : null;
    if (!over || dragging === null) return;
    const drop = (l: WidgetLayout[]): WidgetLayout[] => {
      // Drop after the last tab: the only way to put a widget from elsewhere at the
      // end of the stack, since a tab only orders around itself.
      if (over.startsWith('tab-end:')) {
        const target = l.find((w) => w.id === over.slice(8) && !w.removed);
        const source = l.find((w) => w.id === id && !w.removed);
        if (!target) return l;
        const sameStack = !!source?.group && source.group === target.group && source.rail === target.rail;
        return sameStack || canDrop(id, target.rail) ? placeAtStackEnd(l, id, target.id) : l;
      }
      // Drop on a tab: reorder if it is the same stack, dock otherwise. It is the
      // same gesture from the user's side, "put it here".
      if (over.startsWith('tab:')) {
        const tabId = over.slice(4);
        const source = l.find((w) => w.id === id && !w.removed);
        const target = l.find((w) => w.id === tabId && !w.removed);
        if (!target || tabId === id) return l;
        if (source?.group && source.group === target.group && source.rail === target.rail) {
          return moveStackTab(l, id, tabId);
        }
        // From elsewhere: dock, then move BEFORE the hovered tab. `dockWidget` alone
        // would put the new tab at the head of the stack, far from the line the user
        // saw under the pointer.
        return canDrop(id, target.rail) ? moveStackTab(dockWidget(l, id, target.id), id, tabId, 'avant') : l;
      }
      const docking = over.startsWith('dock:');
      const insertion = over.startsWith('insert:');
      const targetId = docking ? over.slice(5) : insertion ? over.slice(7) : over;
      const target = l.find((w) => w.id === targetId && !w.removed);
      const zone = /^(rail|zone|column):/.exec(over) ? over.slice(over.indexOf(':') + 1) : target?.rail;
      if (!zone || !canDrop(id, zone) || targetId === id) return l;
      if (docking && target) {
        const grouped = dockWidget(l, id, target.id);
        const group = grouped.find((w) => w.id === id)?.group;
        const minimum = Math.max(...grouped.filter((w) => w.group === group && w.rail === zone).map((w) => catalog.byId.get(w.id)?.minHeight ?? 0)) + 36;
        return resizeWidget(grouped, id, Math.max(target.hauteur, minimum), minimum);
      }
      return moveWidget(l, id, zone, target?.id ?? null);
    };
    mutate((l) => {
      const next = drop(l);
      // Let go on the dash of a column, or in one opened on the way: it comes to the front, or the widget would vanish.
      const column = next === l ? null : columnOfZone(next.find((w) => w.id === id)?.rail ?? '');
      return column ? showColumn(next, column.widget, column.column) : next;
    }, true);
    // The columns of a page keep the one in front in a row of their own (`chat-rails.tsx`).
    const landed = drop(layout).find((w) => w.id === id && !w.removed)?.rail;
    if (landed && columnOfZone(landed) === null) zones.find((z) => z.id === landed)?.bring?.();
  }, [mutate, canDrop, dragging, catalog, layout, zones]);

  const onShares = useCallback((shares: ReadonlyArray<{ id: string; percent: number }>, persist: boolean) =>
    mutate((l) => distributeHeights(l, shares), persist), [mutate]);


  const onSelectTab = useCallback((id: string) => mutate((l) => selectWidgetTab(l, id), true), [mutate]);
  const onDetach = useCallback((id: string) => mutate((l) => {
    const entry = l.find((w) => w.id === id);
    return entry ? moveWidget(l, id, entry.rail, null) : l;
  }, true), [mutate]);
  const onStyle = useCallback((id: string, patch: { borderless?: boolean | undefined; transparent?: boolean | undefined; untitled?: boolean }) =>
    mutate((l) => l.map((w) => {
      if (w.id !== id) return w;
      const next = { ...w, ...patch };
      // A choice is dated: it outranks the site's style only if made after the
      // style's last change. Removing the choice removes its date.
      if ('borderless' in patch) { if (patch.borderless === undefined) delete next.borderlessAt; else next.borderlessAt = Date.now(); }
      if ('transparent' in patch) { if (patch.transparent === undefined) delete next.transparentAt; else next.transparentAt = Date.now(); }
      return next;
    }), true), [mutate]);
  const onHideHeader = useCallback((id: string, hidden: boolean) => mutate((l) => hideWidgetHeader(l, id, hidden), true), [mutate]);

  // The column may be off screen, being empty: its slot, which is its own zone, answers for it.
  const columnTakes = useCallback((ids: readonly string[], zone: ZoneId) => (
    ready && ids.length > 0 && ids.every((id) => catalog.byId.has(id) && admissible(id, { id: zone, slot: columnOfZone(zone) ? COLUMN_WIDGET_SLOT : zone.split('#')[0]! }))
  ), [ready, catalog, admissible]);
  const columnsOf = useCallback((id: string) => columnsIn(layout, id), [layout]);
  const onColumns = useCallback((op: (l: WidgetLayout[]) => WidgetLayout[]) => mutate(op, true), [mutate]);
  const onPlaceInColumn = useCallback((ids: readonly string[], at: ColumnPlace) => {
    if (!columnTakes(ids, at.zone)) return false;
    const column = columnOfZone(at.zone);
    mutate((l) => {
      const placed = placeInColumn(l, ids, at);
      return column ? showColumn(placed, column.widget, column.column) : placed;
    }, true);
    if (!column) zones.find((z) => z.id === at.zone)?.bring?.();
    return true;
  }, [columnTakes, mutate, zones]);
  const [emptyColumns, onEmptyColumns] = useState<readonly EmptyColumn[]>(NO_EMPTY_COLUMN);
  const onRebuildColumn = useCallback((zone: ZoneId) => {
    mutate((l) => rebuildColumn(l, workspace.view, zone, chatZonesMounted || isChatZone(zone), isVisible), true);
  }, [mutate, workspace.view, chatZonesMounted, isVisible]);

  // Hover has not changed state, so Escape only dismisses the preview.
  const onDragCancel = useCallback(() => setDragging(null), []);

  // The closed hand follows the whole gesture, over any element: the pointer
  // is captured by the drag, so a per-element cursor would flicker.
  useEffect(() => {
    if (dragging === null) { setPreview(null); return; }
    document.documentElement.classList.add('widget-dragging');
    return () => document.documentElement.classList.remove('widget-dragging');
  }, [dragging]);

  const draggingTitle = dragging ? titleOf(dragging) : null;

  // Without these messages, a keyboard user hears "button" and nothing else:
  // neither where the widget is, nor what the next arrow will do.
  const instructions = useMemo<ScreenReaderInstructions>(
    () => ({ draggable: t('widgets.a11y.instructions') }),
    [],
  );
  // What the screen reader names: a widget by its title, a zone by its label.
  // Never the drop id, which means nothing to the ear.
  const targetName = useCallback(
    (id: string) => {
      if (id.startsWith('tab-end:')) return t('widgets.lastTabWith', { title: titleOf(id.slice(8)) });
      if (id.startsWith('tab:')) return t('widgets.groupWith', { title: titleOf(id.slice(4)) });
      if (id.startsWith('dock:')) return t('widgets.groupWith', { title: titleOf(id.slice(5)) });
      if (id.startsWith('insert:')) return t('widgets.insertBefore', { title: titleOf(id.slice(7)) });
      const dash = id.startsWith(COLUMN_DROP_PREFIX);
      if (!dash && !isZoneDropId(id)) return titleOf(id);
      const zone = zones.find((z) => (dash ? `${COLUMN_DROP_PREFIX}${z.id}` : zoneDropId(z.id)) === id);
      return zone?.label ?? '';
    },
    [zones, titleOf],
  );

  const announcements = useMemo<Announcements>(
    () => ({
      onDragStart: ({ active }) => t('widgets.a11y.picked', { title: titleOf(widgetIdOfDrag(String(active.id))) }),
      onDragOver: ({ active, over }) => {
        const target = over ? targetName(String(over.id)) : '';
        return target
          ? t('widgets.a11y.over', { title: titleOf(widgetIdOfDrag(String(active.id))), target })
          : undefined;
      },
      onDragEnd: ({ active }) => t('widgets.a11y.dropped', { title: titleOf(widgetIdOfDrag(String(active.id))) }),
      onDragCancel: ({ active }) => t('widgets.a11y.cancelled', { title: titleOf(widgetIdOfDrag(String(active.id))) }),
    }),
    [targetName, titleOf],
  );

  const value = useMemo<WidgetHostValue>(
    () => ({
      editing, paletteOpen, setPaletteOpen, zones,
      widgetsOf,
      lent,
      lend,
      registerZone,
      dragging,
      draggingTab,
      accepts,
      palette: paletteWidgets,
      widget,
      named,
      placement,
      known,
      ready,
      onRemove,
      onReplace,
      restoreTargetOf,
      onRestore,
      onMergeZone,
      onShares,
      onSelectTab, onDetach, onStyle, onHideHeader,
      columnTakes, onPlaceInColumn, emptyColumns, onEmptyColumns, onRebuildColumn, columnsOf, onColumns, setSideColumnsMounted, sideColumnMigration,
    }),
    [
      known,
      ready,
      editing, paletteOpen, zones,
      widgetsOf,
      lent,
      lend,
      registerZone,
      dragging,
      draggingTab,
      accepts,
      paletteWidgets,
      widget,
      named,
      placement,
      onRemove,
      onReplace,
      restoreTargetOf,
      onRestore,
      onMergeZone,
      onShares,
      onSelectTab, onDetach, onStyle, onHideHeader,
      columnTakes, onPlaceInColumn, emptyColumns, onEmptyColumns, onRebuildColumn, columnsOf, onColumns, sideColumnMigration,
    ],
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={widgetCollision}
      accessibility={{ announcements, screenReaderInstructions: instructions }}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <WidgetHostContext.Provider value={value}>
        {children}
        {paletteOpen && <WidgetPalette />}
      </WidgetHostContext.Provider>

      <DragOverlay dropAnimation={null}>
        {preview?.live ? <WidgetHostContext.Provider value={value}><LivePreview preview={preview} id={preview.live} /></WidgetHostContext.Provider> : preview ? <WidgetPreview preview={preview} /> : draggingTitle ? (
          <div
            className={cn(
              'flex items-center gap-2 rounded-2xl border px-4 py-2.5 shadow-lg',
              HUD_SURFACE,
            )}
          >
            <GripVertical className="size-3.5 text-primary/70" />
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {draggingTitle}
            </span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
