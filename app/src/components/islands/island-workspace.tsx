'use client';

/**
 * The island workspace (`docs/ISLAND-WORKSPACE.md`): the content area of a
 * view, split into islands, each a stack of tabs.
 *
 * Contents are rendered FLAT, keyed by tab, and positioned over rectangles
 * computed from the tree (§8): if the DOM followed the tree, splitting an
 * island would re-parent — and remount — what it holds (a terminal would lose
 * its screen, the route's page its state). The route's page is keyed by a
 * constant: its tab id is minted when the tree is, and a tree read from
 * storage must not remount the page the default tree was showing.
 *
 * One island holding only the route paints nothing of its own: the page sits
 * in the frame it always had, with the classes the host passes. That is the
 * guarantee that the screen does not change until something is opened.
 */

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { AppWindow, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Move, Plus, X } from 'lucide-react';
import { Picto } from '@/components/picto';
import { ChatTabIcon } from '@/plugins-client/missions/chat-tab-icon';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { t } from '@/lib/i18n';
import { migrateSideColumnIslands } from '@/lib/chat-column-migration';
import { accessOfIsland, accessOfRoute, computerAccess } from '@/lib/computer-access';
import { cn } from '@/lib/utils';
import { PluginBoundary } from '@/lib/plugin-host/plugin-boundary';
import { useSlotEntry } from '@/lib/plugin-host/render';
import {
  HOST_ROUTE,
  activateTab,
  addTab,
  allLeaves,
  collectLeaves,
  columnOf,
  floatLeaf,
  resizeFloatRect,
  type FloatEdges,
  floatOf,
  floatRectAt,
  openFloat,
  moveLeafToRoot,
  moveTab,
  setFloatPinned,
  setLeafGlassScope,
  setLeafHeaderHidden,
  shownIslandTree,
  expandIslandFromGrid,
  findLeaf,
  fitsMinimums,
  focusLeaf,
  insertAt,
  insertAtShare,
  isDefaultIslandTree,
  isSlotLeaf,
  layoutRects,
  leafOfTab,
  lentCardOf,
  onPixelGrid,
  readIslandTree,
  removeLeaf,
  withIslandIds,
  type DropRegion,
  type IslandContent,
  type IslandLayout,
  type IslandLeaf,
  type IslandParams,
  type IslandResult,
  type IslandTab,
  type IslandTree,
  type MinSize,
  type Rect,
  type TabId,
  type TabLook,
  sameContentAs,
  setRouteParams,
  setTabLook,
  setTabParams,
  tabsLeaving,
} from '@/lib/island-tree';
import { usePathname, useSearchParams } from 'next/navigation';
import { useWorkspaceLayout } from '@/components/workspace-layout-provider';
import { useStoredLayout } from '@/hooks/use-stored-layout';
import { workspaceRowHandover } from '@/lib/workspace-route';
import { useMobile } from '@/hooks/use-mobile';
import { usePreviousScope } from '@/hooks/use-previous-scope';
import { rowHandover } from '@/lib/layout-handover';
import { mergeAmbient, readAmbient, splitAmbient, type AmbientIslands } from '@/lib/island-ambient';
import { sharedPinnedIslandsScope } from '@/lib/workspace-scope';
import { navLabelOf } from '@/lib/nav-labels';
import { routeChatOfUrl } from '@/lib/chat-island-params';
import { setPhonePanel, usePhoneBarHost, usePhoneTabs } from '@/lib/phone-bar';
import { announceIslandWorkspace, publishIslandTabs, type IslandWorkspaceHandle } from '@/lib/island-bus';
import { mayCloseTabs } from '@/lib/island-close';
import { settingsOverlayOpen, subscribeSettingsOverlay } from '@/lib/secondary-poll';
import { BESIDE_SETTINGS, cutoutOf, publishCutouts } from '@/lib/settings-cutout';
import { columnOfZone, columnZoneOf, isColumnWidget } from '@/components/widget-host/column-widget';
import { ColumnIslandZones } from '@/components/widget-host/column-widget-card';
import { ColumnAddButton, columnBarClasses, columnBarHover, columnFocus, useColumnBarHost, useColumnBarShown } from '@/components/widget-host/column-bar';
import { COLUMN_STRIP_PX, holdColumnStrip } from '@/components/widget-host/column-strip';
import { aimAtColumns, aimAtColumnWidget } from './column-drop';
import { IslandDropLayer, IslandDropPreview, pageFrameRect, StageLayer } from './island-drop-layer';
import { PageColumnsContext, useHeldColumns, type PageColumnsApi } from './page-columns';
import { IslandWidgetDrop, LentWidgets, type WidgetOrigin } from './island-widget-drop';
import { IslandBottomEdge } from './island-bottom-edge';
import { IslandCrossing, IslandGutter } from './island-gutter';
import { revealClasses, revealZone, useIslandReveal, useIslandRevealed, type IslandReveal } from './island-reveal';
import { IslandSlotPlace } from './island-slot-place';
import { SWIPE_AREA, useTabSwipe } from './use-tab-swipe';
import { gridHandles, type GridStage, type IslandBoundary } from '@/lib/island-grid';
import { snapShortened } from '@/lib/island-snap';
import { isAddWidgetPlaceholder } from '@/components/widget-host/add-widget';
import { isChatZone } from '@/components/widget-host/widget-defaults';
import { useWidgetCatalog } from '@/components/widget-host/use-widget-catalog';
import { boardWidgets, closedCards, holdsGrid, WIDGET_CARD_TYPE, widgetOfTab } from '@/components/cockpit/cockpit-bento';
import { useCockpitBoardValue, type IslandBoard } from '@/components/cockpit/use-cockpit-board';
import { beginIslandDrag, setIslandWindowMoving, useIslandDrag, type IslandDrag } from '@/lib/island-drag';
import { exclusiveOwner, type ExclusiveCandidate } from '@/lib/island-exclusive';
import { IslandUnderPopupContext, islandsUnderPopups, useIslandUnderPopup } from '@/lib/island-cover';
import { dropLabelKey, type ColumnSpot, type IslandDragSource, type IslandDropRefusal, type IslandDropTarget, type ResolvedContent } from '@/lib/island-drop';
import { closeColumn, columnsAway, columnsBeside, gestureTree, holdsOfPage, lentCards, planDropWithColumns, vacantColumnAt, widgetsCarried, withoutColumns, type PageColumns } from '@/lib/page-columns';
import {
  tileDropOf,
  wholeSlot,
  closeBesidePage,
  closeInPlace,
  detachTab,
  dockInSlot,
  foldIsland,
  placeHeldFor,
  shortenIsland,
  slotsLeft,
  unfoldIsland,
  type TileDrop,
} from '@/lib/island-slot';
import {
  arrowDirection,
  cycleIsland,
  dropOfMove,
  initialMoveTarget,
  islandInDirection,
  isIslandFocusKey,
  moveKeyOf,
  nextRegion,
  tabForKey,
  type MoveTarget,
} from '@/lib/island-keyboard';
import { GlassClear, IslandGlassScopeProvider, useGlassScope } from '@/components/glass-scope';
import { type GlassScope } from '@/lib/glass-scope';
import { TileProblemMark } from '@/components/tile-header/tile-about';
import { TILE_HEADER_PX, TileHeader, TileTitle } from '@/components/tile-header/tile-header';
import { TILE_BUTTON, TileMenuItems, TilePointerMenu, useTileMenu } from '@/components/tile-header/tile-menu';
import { TileTab, TileTabStrip } from '@/components/tile-header/tile-tabs';
import { useIslandAbout } from '@/components/widget-host/widget-about';
import { useOptionalWidgetHost } from '@/components/widget-host/widget-host';
import { shownLook, useTabLooks } from './tab-look';
import { publishPageGlass } from './page-glass';
import {
  ISLAND_MIN_HEIGHT,
  ISLAND_MIN_WIDTH,
  IslandContentContext,
  pluginOfType,
  useIslandContentTypes,
  type IslandContentType,
  type IslandContentValue,
} from './island-content';
import { usePublishIslandDisplay, usePublishIslandSnapshot } from './use-island-snapshot';
import { useIslandWindowMove, type IslandAim, type IslandStage, type IslandWindowMove } from './use-island-window-move';
import { ISLANDS_SUFFIX } from '@/lib/island-presets';
import { arrangementIdOf } from '@/lib/island-arrangements';
import { useArrangementName } from '@/lib/island-arrangements-store';

/** Height of an island's header (tabs or title). */
const HEADER_PX = TILE_HEADER_PX;
/**
 * What an island that hides its header keeps of it: the strip that is pointed
 * at to bring it back. Kept clear of the content, so that a frame, a terminal
 * or the desktop's native browser view never swallows the pointer there.
 */
const HEADER_EDGE_PX = 8;
/** Height of the tab picker of the stacked (narrow) rendering. */
const PICKER_PX = 40;
/** Fallback of `--timon-island-gap` when it cannot be read. */
const DEFAULT_GAP = 8;
/** Below it, nothing splits (§10). */
const NARROW_VIEWPORT = 768;
/** Below it, a page folds its columns into panels: those moved out of it go back there. */
const COLUMNS_MIN_VIEWPORT = 1024;
/** Where a pinned popup opens (fractions of the workspace): the bottom-right corner. */
const PINNED_FLOAT_RECT = { x: 0.56, y: 0.16, width: 0.42, height: 0.82 };
const NONE_UNDER_POPUPS: ReadonlySet<string> = new Set();
/** An empty place holds nothing to read: only its close and what lands on it need room. */
const SLOT_MIN: MinSize = { width: 80, height: 64 };
/** What the stacked strip is called for its controls (`useIslandReveal`): it speaks for every island. */
const STACK_REVEAL = 'stack';

/** Variables the page bodies offset themselves with, zeroed inside a painted workspace (§1). */
const CONFINED_VARS = {
  '--timon-nav-w': '0px',
  '--timon-topbar-h': '0px',
} as CSSProperties;

function isNarrowViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < NARROW_VIEWPORT
    || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
}

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useIsomorphicLayoutEffect(() => {
    const read = () => setNarrow(isNarrowViewport());
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);
  return narrow;
}

type Box = { x: number; y: number; width: number; height: number; gap: number; measured: boolean };

/**
 * The container's content box. Its padding is the host's way to keep the
 * islands off the nav rail and the chrome's edges (the chat, which paints
 * edge to edge): absolute children are placed from the padding edge, so the
 * rectangles start at the padding.
 */
function useBoxSize(ref: React.RefObject<HTMLDivElement | null>, painted: boolean): Box {
  const [size, setSize] = useState<Box>({ x: 0, y: 0, width: 0, height: 0, gap: DEFAULT_GAP, measured: false });
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const style = getComputedStyle(el);
      const px = (name: string) => {
        const value = parseFloat(style.getPropertyValue(name));
        return Number.isFinite(value) && value >= 0 ? value : 0;
      };
      const raw = parseFloat(style.getPropertyValue('--timon-island-gap'));
      const next: Box = {
        x: px('padding-left'),
        y: px('padding-top'),
        width: Math.max(0, el.clientWidth - px('padding-left') - px('padding-right')),
        height: Math.max(0, el.clientHeight - px('padding-top') - px('padding-bottom')),
        gap: Number.isFinite(raw) && raw >= 0 ? raw : DEFAULT_GAP,
        // `display: contents` (the page alone) has no box: a size of zero is
        // "not measured", or the first painted frame lays the page out in
        // nothing and flashes the backdrop before the observer catches up.
        measured: el.clientWidth > 0 && el.clientHeight > 0,
      };
      setSize((old) => (old.measured === next.measured && old.x === next.x && old.y === next.y && old.width === next.width
        && old.height === next.height && old.gap === next.gap ? old : next));
    };
    read();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', read);
      return () => window.removeEventListener('resize', read);
    }
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
    // `painted` flips the container between `contents` and a real box: read
    // again in the same commit, before paint, rather than a frame later.
  }, [ref, painted]);
  return size;
}

/**
 * Whether the workspace around the route's page paints islands. The page
 * reads it to drop what stood in for an island while it was alone (the chat's
 * `IslandUnderlay`).
 */
const IslandPaintedContext = createContext(false);
export const useIslandWorkspacePainted = (): boolean => useContext(IslandPaintedContext);

/**
 * Whether the route's page is the primary instance of the `exclusive` group
 * its host enrolled it in (`routeExclusive`, Q10). `true` outside a workspace,
 * and while nothing is split: alone, the page is the only instance.
 */
const IslandRoutePrimaryContext = createContext(true);
export const useIslandRoutePrimary = (): boolean => useContext(IslandRoutePrimaryContext);

/**
 * Whether the route's page sits in the focused island. `true` outside a
 * workspace and while nothing is split. What only one content may answer —
 * a key held for push-to-talk — follows the focus, not the group.
 */
const IslandRouteFocusedContext = createContext(true);
export const useIslandRouteFocused = (): boolean => useContext(IslandRouteFocusedContext);

/**
 * Whether the route's page is on screen: `false` while another tab of its
 * island, a folded island or the stacked picker hides it (the page stays
 * mounted). `true` outside a workspace. Two islands side by side are both
 * visible, focused or not: a page's background reads follow this, not the focus.
 */
const IslandRouteVisibleContext = createContext(true);
export const useIslandRouteVisible = (): boolean => useContext(IslandRouteVisibleContext);

/**
 * The view's tree and a writer for the route tab's params, for the page that
 * keeps something of its own in the view (the chat's page panel, TIM-0140).
 * `setParams` is `null` while the view's own row would not be stored (the page
 * alone, or with popups pinned elsewhere only): nothing to keep it in.
 */
export type IslandRouteTab = { tree: IslandTree; setParams: ((next: IslandParams) => void) | null };
const IslandRouteTabContext = createContext<IslandRouteTab | null>(null);
export const useIslandRouteTab = (): IslandRouteTab | null => useContext(IslandRouteTabContext);

/** For a page body whose decisions are taken above the route node it hands the workspace. */
export function IslandRoutePrimary({ children }: { children: (primary: boolean) => ReactNode }): ReactElement {
  return <>{children(useIslandRoutePrimary())}</>;
}

/**
 * The size of the route's island while the workspace paints, `null` while the
 * page is alone. A page that switches its layout on the viewport's width
 * (`/agents`' rails) reads it: an island narrower than its breakpoint is a
 * narrow screen for it, whatever the window.
 */
const IslandRouteSizeContext = createContext<{ width: number; height: number } | null>(null);
export const useIslandRouteSize = (): { width: number; height: number } | null => useContext(IslandRouteSizeContext);
/** Whether two contents of one type are the same live tab (§5): by the `singletonBy` params, else by all of them. */
export function sameIslandIdentity(singletonBy: string | readonly string[] | undefined, a: IslandParams, b: IslandParams): boolean {
  return sameContentAs(b, singletonBy)({ type: '', params: a });
}

const HIDDEN_TAB_ATTRS = { inert: true, 'aria-hidden': true } as const;

const rectStyle = (rect: Rect): CSSProperties => ({ left: rect.x, top: rect.y, width: rect.width, height: rect.height });

/** What the type of the tab in front asked of its island. */
const optionsOfShown = (leaf: IslandLeaf, types: ReturnType<typeof useIslandContentTypes>) =>
  types.get((leaf.tabs.find((tab) => tab.id === leaf.active) ?? leaf.tabs[0])?.content.type ?? '')?.options;

/** The colour a content gives its island: a variable, so the glass still replaces it (`globals.css`). */
const fillStyle = (fill: string | undefined): CSSProperties => (fill === undefined ? {} : { '--timon-island-fill': fill } as CSSProperties);

/**
 * The tab an open just showed `content` in: every open focuses its island and
 * activates the tab, a new one or the open one moved. Looked up by identity
 * when the focus says otherwise.
 */
function openedTab(tree: IslandTree, content: IslandContent, existing: ((other: IslandContent) => boolean) | undefined): TabId | null {
  const focused = tree.focus ? findLeaf(tree, tree.focus) : null;
  const active = focused?.tabs.find((tab) => tab.id === focused.active);
  if (active && active.content.type === content.type) return active.id;
  const same = existing ?? sameContentAs(content.params, undefined);
  return allLeaves(tree).flatMap((leaf) => leaf.tabs).find((tab) => tab.content.type === content.type && same(tab.content))?.id ?? null;
}

/** What stays of the page around a popup opened at a size of its own. */
const POPUP_MARGIN = { width: 80, height: 16 };

/** The size a popup opens at, in fractions of the workspace; `wanted` is in px. */
function popupSizeIn(container: HTMLElement | null, wanted: { width: number; height: number } | undefined): { width: number; height: number } {
  if (!wanted) return { width: 0.5, height: 0.55 };
  // A page alone is painted without a box: its frame has the size the popup will be laid in.
  let frame = container;
  while (frame && !(frame.clientWidth > 0 && frame.clientHeight > 0)) frame = frame.parentElement;
  const room = { width: frame?.clientWidth || window.innerWidth, height: frame?.clientHeight || window.innerHeight };
  const part = (side: 'width' | 'height') => Math.min(wanted[side], room[side] - POPUP_MARGIN[side]) / room[side];
  return { width: part('width'), height: part('height') };
}

/** The rectangles of a tree in `box`, its popups included: a fraction of the box each, above whatever the tree lays out. */
function layoutOf(tree: IslandTree, floats: IslandTree['floats'], box: Rect & { gap: number }): IslandLayout {
  const exact = layoutRects(tree, { x: box.x, y: box.y, width: box.width, height: box.height }, box.gap);
  const islands = Object.fromEntries(Object.entries(exact.islands).map(([id, rect]) => [id, onPixelGrid(rect)]));
  for (const f of floats ?? []) {
    islands[f.leaf.id] = {
      x: box.x + f.rect.x * box.width,
      y: box.y + f.rect.y * box.height,
      width: f.rect.width * box.width,
      height: f.rect.height * box.height,
    };
  }
  return { islands, gutters: exact.gutters.map((gutter) => ({ ...gutter, rect: onPixelGrid(gutter.rect) })) };
}

/** What a drop that was done is said to be. */
function announceKeyOf(target: IslandDropTarget, onto: TileDrop | null): string {
  if (onto) return `islands.announce.${onto}`;
  if (target.kind !== 'island') return `islands.announce.${target.kind}`;
  return target.region === 'center' ? 'islands.announce.tab' : `islands.announce.${target.region}`;
}

export type IslandWorkspaceViewProps = {
  tree: IslandTree;
  /**
   * `persist: false` during a gesture (a gutter being dragged), `true` once it
   * ends. `replay` is the gesture itself: applied to a tree another window
   * rewrote, it gives what this gesture makes of it, or `null` when it no
   * longer applies (TODO #647).
   */
  onTree: (next: IslandTree, persist: boolean, replay: (tree: IslandTree) => IslandTree | null) => void;
  /** The page the URL names: the `host:route` tab. */
  route: ReactNode;
  /** Title of the route's tab, once there are headers to show it. */
  routeTitle?: string;
  /** The agent whose chat the page is: its avatar and name head the route's tab. */
  routeAgent?: string;
  /** Classes of the container while nothing is split: the frame the page always had. */
  className?: string;
  /** Classes of the container once islands are painted (it must fill the frame's place). */
  splitClassName?: string;
  /** Offer this workspace to the rest of the app (`openInIsland`). Only once its arrangement is read. */
  announce?: boolean;
  /**
   * The `exclusive` group the route's page belongs to: the chat page holds the
   * chat's widget zones like a chat island does (Q10).
   */
  routeExclusive?: string;
  /** The chat's phone pages are the tabs of its workspace. */
  swipeTabs?: boolean;
  /** While focusing on the conversation, other islands stay reachable as tabs. */
  focusChat?: boolean;
  /** The view this tree is stored under: a recall aimed at it releases the tabs it replaces. */
  viewKey?: string | null;
  /**
   * The view is a board of cards (the cockpit): it has no page of its own, its
   * islands are flat, a card closed keeps its place empty and a phone swipes
   * from one to the next. Every gesture on the tiles is the same without it
   * (`island-slot.ts`). `settled` false: its cards are still on their way,
   * nothing is said to be missing yet.
   */
  board?: { settled: boolean } | null;
};

export function IslandWorkspaceView({
  tree: full,
  onTree,
  route,
  routeTitle,
  routeAgent,
  className,
  splitClassName = 'relative min-h-0 min-w-0 flex-1',
  announce = false,
  routeExclusive,
  swipeTabs = false,
  focusChat = false,
  viewKey = null,
  board = null,
}: IslandWorkspaceViewProps): ReactElement {
  const waiting = board !== null && !board.settled;
  const isBoard = board !== null;
  const cockpit = useCockpitBoardValue();
  const types = useIslandContentTypes();
  const pathname = usePathname();
  // What the view on screen asks of its workspace (`PageOptions`), from the page plugin registered on its route.
  const pageOptions = useSlotEntry('page', pathname ?? '')?.page;
  const narrow = useNarrow();
  const roomForColumns = !useMobile(`(max-width: ${COLUMNS_MIN_VIEWPORT - 1}px)`);
  const container = useRef<HTMLDivElement>(null);
  const treeRef = useRef(full);
  treeRef.current = full;
  // The page's columns that were moved out of it. Where they cannot stand (a
  // phone, a small window, focus mode) the view is shown without them and its
  // page paints them as it always did; the arrangement keeps them.
  const held = useHeldColumns(treeRef);
  // The widgets taken out of a column are in the same case.
  const movedColumns = useMemo(() => columnsAway(full), [full]);
  const ofPage = useMemo(() => !isBoard && allLeaves(full).some(holdsOfPage), [isBoard, full]);
  const [cramped, setCramped] = useState<{ tree: IslandTree; width: number; height: number } | null>(null);
  const columnsHome = ofPage && (narrow || !roomForColumns || held.aside || cramped?.tree === full);
  const tree = useMemo(() => (columnsHome ? withoutColumns(full) : full), [columnsHome, full]);
  // The scene leaves the folded popups out: the page alone with only folded
  // ones is painted as it always was, their tabs waiting in the corner. So is,
  // on a phone, a page with nothing but empty places beside it.
  const shown = useMemo(() => shownIslandTree(tree), [tree]);
  const shownLeaves = useMemo(() => allLeaves(shown), [shown]);
  const onlyPage = shownLeaves.every((leaf) => isSlotLeaf(leaf) || (leaf.tabs.length === 1 && leaf.tabs[0]!.content.type === HOST_ROUTE));
  const painted = !isDefaultIslandTree(shown) && !((narrow || columnsHome) && onlyPage);
  const box = useBoxSize(container, painted);
  const [titles, setTitles] = useState<Record<TabId, string>>({});
  const [announcement, setAnnouncement] = useState('');
  const [chatPick, setChatPick] = useState<{ viewKey: string | null; tabId: TabId } | null>(null);
  const chatPicker = useRef(false);

  // Every op is a function of the tree it is handed, never of the tree on
  // screen: it runs again, with the same ids, when its write is refused
  // because another window rewrote the row (TODO #647).
  const apply = useCallback((op: (current: IslandTree) => IslandResult, persist = true, force = false): IslandResult => {
    const current = treeRef.current;
    const ids: string[] = [];
    const result = withIslandIds(ids, () => op(current));
    if (result.refused) {
      if (result.refused !== 'unknownTarget') toast.error(t(`islands.refused.${result.refused}`), { id: 'islands-refused' });
      return result;
    }
    if (result.tree !== current || force) {
      treeRef.current = result.tree;
      onTree(result.tree, persist, (tree) => {
        const again = withIslandIds(ids, () => op(tree));
        return again.refused ? null : again.tree;
      });
    }
    return result;
  }, [onTree]);
  const selectTab = useCallback((tabId: TabId) => {
    // Looking at a phone page should preserve the desktop's active tabs and folds.
    if (chatPicker.current) setChatPick({ viewKey, tabId });
    else apply((tree) => activateTab(tree, tabId));
  }, [apply, viewKey]);

  // Stable per tab: a content that puts `setTitle` in an effect's dependencies
  // must not re-run it on every render of the workspace (a gutter drag is
  // dozens of them).
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const typesRef = useRef(types);
  typesRef.current = types;
  /** New params for a tab, cleaned by its type: why they did not land, `null` once they did. */
  const setParamsOf = (tabId: TabId, next: IslandParams): string | null => {
    const tab = allLeaves(treeRef.current).flatMap((leaf) => leaf.tabs).find((x) => x.id === tabId);
    const type = tab ? typesRef.current.get(tab.content.type) : undefined;
    const parsed = type ? type.options.parseParams(next) : null;
    const refused = parsed ? applyRef.current((tr) => setTabParams(tr, tabId, parsed)).refused : null;
    if (parsed && !refused) return null;
    return !tab ? 'unknown tab' : !type ? 'unknown type' : !parsed ? 'params refused by parseParams' : refused;
  };
  const setParamsRef = useRef(setParamsOf);
  setParamsRef.current = setParamsOf;
  const actions = useRef(new Map<TabId, TabActions>());
  const actionsOf = (tabId: TabId): TabActions => {
    let found = actions.current.get(tabId);
    if (!found) {
      found = {
        // A change that cannot land says so: a silent no-op left a popup's
        // View button dead for weeks (TIM-0127).
        setParams: (next) => {
          const why = setParamsOf(tabId, next);
          if (!why) return;
          const type = allLeaves(treeRef.current).flatMap((leaf) => leaf.tabs).find((x) => x.id === tabId)?.content.type;
          console.warn('[islands] setParams not applied', { tabId, type, why, next });
          toast.error(t('islands.paramsRefused'), { id: 'islands-params-refused' });
        },
        setTitle: (title) => setTitles((old) => {
          if ((old[tabId] ?? null) === title) return old;
          const next = { ...old };
          if (title === null) delete next[tabId];
          else next[tabId] = title;
          return next;
        }),
        close: () => { closeRef.current(tabId); },
      };
      actions.current.set(tabId, found);
    }
    return found;
  };

  /** The columns the page holds, as tiles; `null` where they are not to be moved. */
  const pageColumns = useCallback((): PageColumns | null => (
    isBoard || columnsHome || narrow || !roomForColumns ? null : held.read(box.gap)
  ), [isBoard, columnsHome, narrow, roomForColumns, held.read, box.gap]);
  const heldHost = held.host;
  const widgetHost = useOptionalWidgetHost();
  const widgetOf = widgetHost?.widget;
  const columnsOf = widgetHost?.columnsOf;
  const widgetsOf = widgetHost?.widgetsOf;

  const titleOf = useCallback((tab: IslandTab): string => {
    if (tab.content.type === HOST_ROUTE) return routeTitle || t('islands.page');
    const widget = widgetOfTab(tab);
    if (widget && isColumnWidget(widget)) {
      const columns = columnsOf?.(widget);
      const name = columns?.columns.find((column) => column.id === columns.front)?.name;
      const children = columns && widgetsOf?.(columnZoneOf(widget, columns.front));
      return name || children?.slice(0, 3).map(({ id }) => widgetOf?.(id)?.title).filter(Boolean).join(' · ')
        || widgetOf?.(widget)?.title || t('widgetCatalog.column.title');
    }
    const card = widget && (cockpit?.titleOf(widget) ?? widgetOf?.(widget)?.title);
    const column = columnOf(tab);
    const label = column === null ? undefined : heldHost.current?.columns.find((c) => c.zone === column)?.label;
    return titles[tab.id] ?? card ?? label ?? (waiting ? '' : types.get(tab.content.type)?.options.title ?? pluginOfType(tab.content.type));
  }, [routeTitle, titles, types, waiting, cockpit, heldHost, widgetOf, columnsOf, widgetsOf]);

  /** Closes a tab and says so (§11): otherwise it vanishes from under a screen reader. */
  const close = useCallback((tabId: TabId): IslandResult => {
    const tab = allLeaves(treeRef.current).flatMap((leaf) => leaf.tabs).find((x) => x.id === tabId);
    const page = pageColumns();
    const result = apply((tr) => (isBoard ? closeInPlace(tr, tabId) : closeColumn(tr, tabId, page)));
    if (tab && !result.refused) {
      setAnnouncement(t('islands.announce.closed', { title: titleOf(tab) }));
      typesRef.current.get(tab.content.type)?.options.onClose?.(tab.content.params, tab.id);
    }
    return result;
  }, [apply, titleOf, isBoard, pageColumns]);
  const closeRef = useRef(close);
  closeRef.current = close;

  const setRoute = useCallback((next: IslandParams) => { applyRef.current((tr) => setRouteParams(tr, next)); }, []);
  const keepsRoute = !isDefaultIslandTree(splitAmbient(tree).view);
  const routeTab = useMemo<IslandRouteTab>(() => ({ tree, setParams: keepsRoute ? setRoute : null }), [tree, keepsRoute, setRoute]);
  const titleOfRef = useRef(titleOf);
  titleOfRef.current = titleOf;

  /**
   * A close the user asked for: each type may veto it first (`beforeClose`:
   * unsaved changes). All tabs pass or none closes — an island whose close was
   * cancelled keeps every tab. A guard that throws keeps its tab too: it stands
   * for unsaved work, and a broken one must not throw that work away. `before`
   * runs once they all passed (a Detach
   * opens its window only then), `after` once they are closed. Stays
   * synchronous while no type answers with a promise, like the plain close it
   * stands for.
   */
  const asking = useRef(new Set<TabId>());
  const mayClose = useCallback((tabs: readonly IslandTab[]): Promise<boolean> => mayCloseTabs(
    tabs,
    (type) => typesRef.current.get(type)?.options,
    (tab) => titleOfRef.current(tab),
  ), []);
  const requestClose = useCallback(async (tabIds: readonly TabId[], { before, after }: { before?: () => void; after?: () => void } = {}): Promise<boolean> => {
    if (tabIds.some((id) => asking.current.has(id))) return false;
    for (const id of tabIds) asking.current.add(id);
    try {
      const all = allLeaves(treeRef.current).flatMap((leaf) => leaf.tabs);
      const tabs = tabIds.map((id) => all.find((x) => x.id === id)).filter((tab): tab is IslandTab => tab !== undefined);
      if (!await mayClose(tabs)) return false;
    } finally {
      for (const id of tabIds) asking.current.delete(id);
    }
    before?.();
    const closed = tabIds.map((tabId) => closeRef.current(tabId)).filter((result) => !result.refused);
    if (closed.length > 0) after?.();
    return true;
  }, [mayClose]);
  const userClose = useCallback((tabId: TabId, before?: () => void) => { void requestClose([tabId], { before }); }, [requestClose]);

  /** The "+" of an island: the type makes the params of one more tab, which joins that island. */
  const newTabIn = useCallback(async (leafId: string, from: IslandTab): Promise<void> => {
    const type = typesRef.current.get(from.content.type);
    const make = type?.options.newTab;
    if (!type || !make) return;
    const made = await make(from.content.params).catch(() => null);
    const parsed = made ? type.options.parseParams(made) : null;
    if (!parsed) return;
    applyRef.current((tr) => addTab(tr, leafId, { type: from.content.type, params: parsed }, undefined, {
      existing: sameContentAs(parsed, type.options.singletonBy),
    }));
  }, []);

  const minOf = useCallback((leaf: IslandLeaf): MinSize => {
    if (isSlotLeaf(leaf)) return SLOT_MIN;
    const tab = leaf.tabs.find((x) => x.id === leaf.active);
    const options = tab ? types.get(tab.content.type)?.options : undefined;
    return { width: options?.minWidth ?? ISLAND_MIN_WIDTH, height: options?.minHeight ?? ISLAND_MIN_HEIGHT };
  }, [types]);

  /**
   * A content from outside, checked against the registry: params cleaned by
   * the type, and what counts as "already open" (singleton, same identity).
   */
  const resolve = useCallback((content: IslandContent): ResolvedContent | null => {
    const type = types.get(content.type);
    if (!type) return null;
    const params = type.options.parseParams(content.params);
    if (!params) return null;
    const existing = sameContentAs(params, type.options.singletonBy);
    return { content: { type: content.type, params }, options: { existing } };
  }, [types]);

  // --------------------------------------------------- announced to the app
  /** Where the islands are laid out. The page alone may have no box of its own: the frame around it, less the nav rail. */
  const room = useCallback((): Rect => {
    if (box.measured || !container.current) return box;
    const frame = container.current.parentElement;
    const nav = parseFloat(getComputedStyle(container.current).getPropertyValue('--timon-nav-w')) || 0;
    return { x: 0, y: 0, width: Math.max(0, (frame?.clientWidth ?? 0) - nav - box.gap), height: Math.max(0, (frame?.clientHeight ?? 0) - box.gap) };
  }, [box]);

  const open = useCallback((content: IslandContent, edge: DropRegion | 'float', pinned = false, share?: number, beside?: TabId): TabId | null => {
    const resolved = resolve(content);
    const type = types.get(content.type);
    if (!resolved || !type) return null;
    const { content: clean, options } = resolved;
    const current = treeRef.current;
    const inTree = (id: string | null) => !!id && !floatOf(current, id);
    // Sides only exist in the tree: a focused popup stands for the route's island.
    const target = inTree(current.focus)
      ? current.focus!
      : (collectLeaves(current.root).find((leaf) => leaf.tabs.some((x) => x.content.type === HOST_ROUTE)) ?? collectLeaves(current.root)[0]!).id;
    // A content that belongs with others (a terminal of the same scope) joins their island.
    const groupKey = type.options.groupBy;
    const group = beside ? allLeaves(current).find((leaf) => leaf.tabs.some((x) => x.id === beside))
      : groupKey && (edge === 'float' || edge === 'center')
      ? allLeaves(current).find((leaf) => leaf.tabs.some((x) => x.content.type === clean.type && x.content.params[groupKey] === clean.params[groupKey]))
      : undefined;
    let result: IslandResult;
    if (group) result = apply((tr) => addTab(tr, group.id, clean, undefined, options));
    else if (edge === 'float' && !narrow) {
      // Pinned: the popup follows the user across pages (the guided tour's chat).
      result = apply((tr) => {
        // A pinned popup talks over pages the user is shown: it sits in the
        // bottom-right corner instead of covering the middle of the page.
        const rect = pinned ? PINNED_FLOAT_RECT : floatRectAt(0.5, 0.5, popupSizeIn(container.current, type.options.popupSize));
        const opened = openFloat(tr, clean, rect, options);
        const leafId = opened.tree.focus;
        return pinned && !opened.refused && leafId && floatOf(opened.tree, leafId)
          ? setFloatPinned(opened.tree, leafId, true)
          : opened;
      });
    }
    else if (edge === 'center' || edge === 'float' || narrow) result = apply((tr) => addTab(tr, target, clean, undefined, options));
    else if (share !== undefined) {
      const stage = { box: room(), gap: box.gap, minOf };
      result = apply((tr) => insertAtShare(tr, target, edge, clean, share, stage, options));
    }
    else result = apply((tr) => insertAt(tr, target, edge, clean, options));
    if (result.refused) return null;
    const targetLeaf = allLeaves(current).find((leaf) => leaf.id === (group?.id ?? target));
    const where = targetLeaf ? titleOf(targetLeaf.tabs.find((x) => x.id === targetLeaf.active) ?? targetLeaf.tabs[0]!) : '';
    setAnnouncement(t(group || edge === 'center' || narrow ? 'islands.announce.tab' : `islands.announce.${edge}`, {
      title: type.options.title,
      target: where,
    }));
    const opened = openedTab(result.tree, clean, options.existing);
    // This very opening may fold the screen into tabs: `chatPicker` only knows it after the next render.
    if (opened && share !== undefined && swipeTabs && !fitsMinimums(result.tree, room(), box.gap, minOf)) setChatPick({ viewKey, tabId: opened });
    else if (opened && chatPicker.current) selectTab(opened);
    return opened;
  }, [resolve, types, narrow, apply, titleOf, selectTab, swipeTabs, viewKey, room, box.gap, minOf]);

  const openRef = useRef(open);
  openRef.current = open;
  const viewKeyRef = useRef(viewKey);
  viewKeyRef.current = viewKey;
  const handle = useMemo<IslandWorkspaceHandle>(() => ({
    open: (content, edge, pinned, share, beside) => openRef.current(content, edge, pinned, share, beside) !== null,
    openTab: (content, edge, pinned) => openRef.current(content, edge, pinned),
    setParams: (tabId, params) => setParamsRef.current(tabId, params) === null,
    activate: selectTab,
    close: (tabId) => { closeRef.current(tabId); },
    openGrid: (grid, cells) => {
      const clean = cells.map((cell) => cell ? resolve(cell)?.content ?? null : null);
      // A missing plugin or invalid param must not silently lose a cell.
      if (cells.some((cell, index) => cell && !clean[index])) return false;
      const current = treeRef.current;
      const route = collectLeaves(current.root).find((leaf) => leaf.tabs.some((tab) => tab.content.type === HOST_ROUTE));
      if (!route) return false;
      const result = apply((tr) => expandIslandFromGrid(tr, route.id, grid, clean));
      if (result.refused) return false;
      setAnnouncement(t('multichat.grid.opened'));
      return true;
    },
    // A recall writes the stored row and the tree is read again: the tabs it
    // drops never went through `close`, and a terminal kept its shell.
    release: async (key, next) => {
      if (!viewKeyRef.current || key !== viewKeyRef.current) return () => {};
      const leaving = tabsLeaving(treeRef.current, next, (type) => typesRef.current.get(type)?.options.singletonBy);
      if (!await mayClose(leaving)) return null;
      return () => {
        for (const tab of leaving) typesRef.current.get(tab.content.type)?.options.onClose?.(tab.content.params, tab.id);
      };
    },
    owns: (key) => !!viewKeyRef.current && key === viewKeyRef.current,
  }), [apply, resolve, mayClose, selectTab]);

  useEffect(() => {
    if (!announce) return;
    return announceIslandWorkspace(handle);
  }, [announce, handle]);

  const leaves = useMemo(() => allLeaves(tree), [tree]);
  // An empty place is no tab to pick, to swipe to or to tell the app about.
  const allTabs = useMemo(() => {
    if (!swipeTabs) return leaves.filter((leaf) => !isSlotLeaf(leaf)).flatMap((leaf) => leaf.tabs);
    const parked = new Map(leaves.flatMap((leaf) => leaf.heldFor?.folded ? [[leaf.heldFor.island, leaf.id]] : []));
    return leaves.flatMap((leaf) => {
      if (leaf.heldFor?.folded) return leaves.find(({ id }) => id === leaf.heldFor!.island)?.tabs ?? [];
      return isSlotLeaf(leaf) || parked.has(leaf.id) ? [] : leaf.tabs;
    });
  }, [leaves, swipeTabs]);
  const columnWidgets = new Set(allTabs.map(widgetOfTab).filter((id): id is string => id !== null && isColumnWidget(id)));

  // ------------------------------------------------------------- geometry
  const folded = useMemo(() => new Set((tree.floats ?? []).filter((f) => f.minimized === true).map((f) => f.leaf.id)), [tree.floats]);
  // Not measured yet (first paint of a stored split): not "too small" either,
  // or every load would flash the stacked picker before the islands.
  const stacked = painted && (focusChat || narrow || (box.measured && !fitsMinimums(tree, box, box.gap, minOf)));
  chatPicker.current = swipeTabs && stacked;
  useEffect(() => {
    if (!stacked) setChatPick(null);
  }, [stacked]);
  // Too small with the moved columns: they go back to their page before
  // anything is folded into tabs. Tried again once the window grows, or the
  // arrangement changes.
  useIsomorphicLayoutEffect(() => {
    if (ofPage && stacked && !columnsHome) setCramped({ tree: full, width: window.innerWidth, height: window.innerHeight });
  }, [ofPage, stacked, columnsHome, full]);
  useEffect(() => {
    if (!cramped) return undefined;
    const read = () => { if (window.innerWidth > cramped.width || window.innerHeight > cramped.height) setCramped(null); };
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, [cramped]);
  // On a phone the tabs leave their strip for the sheet of the top bar, which
  // says the shown one; a screen that is only too small keeps the strip.
  const sheetHost = usePhoneBarHost('tabs');
  const tabsInSheet = stacked && narrow ? sheetHost : null;
  const layout = useMemo(() => (!painted || stacked ? null : layoutOf(tree, shown.floats, box)), [painted, stacked, tree, shown, box]);
  // The boundary under the pointer during a drag: its handle outlives the tree being turned around it.
  const [heldBoundary, setHeldBoundary] = useState<IslandBoundary | null>(null);
  const grid = useMemo(() => (layout ? gridHandles(tree, layout.gutters, box.gap, heldBoundary) : null), [tree, layout, box.gap, heldBoundary]);
  // Stacking of the popups: in their order, the focused one on top.
  const floatZ = useMemo(() => {
    const floats = tree.floats ?? [];
    const ordered = [...floats.filter((f) => f.leaf.id !== tree.focus), ...floats.filter((f) => f.leaf.id === tree.focus)];
    // Three layers each: chassis, content above it, resize handles above both.
    return new Map(ordered.map((f, i) => [f.leaf.id, 20 + i * 3]));
  }, [tree.floats, tree.focus]);
  // Settings, open over the page, leaves the popups their place. Read after
  // each render while it is open: a popup moves, resizes, opens or folds.
  const settingsOpen = useSyncExternalStore(subscribeSettingsOverlay, settingsOverlayOpen, () => false);
  const cutoutOwner = useRef(Symbol('island-workspace'));
  useLayoutEffect(() => {
    const popups = settingsOpen && layout ? container.current?.querySelectorAll('[data-island-float], [data-column-popup] [data-column-strip-bar]') : undefined;
    publishCutouts(cutoutOwner.current, Array.from(popups ?? [], cutoutOf));
  });
  useLayoutEffect(() => {
    const by = cutoutOwner.current;
    return () => publishCutouts(by, []);
  }, []);
  const underPopups = useMemo(() => layout ? islandsUnderPopups(layout.islands, floatZ) : NONE_UNDER_POPUPS, [layout, floatZ]);
  const selectedChatTab = chatPicker.current && (
    (chatPick?.viewKey === viewKey && allTabs.find(({ id }) => id === chatPick?.tabId))
    || allTabs.find((tab) => tab.content.type === HOST_ROUTE)
  );
  const focusLeafOf = (selectedChatTab ? leafOfTab(tree, selectedChatTab.id) : null)
    ?? shownLeaves.find((leaf) => leaf.id === tree.focus)
    ?? shownLeaves.find((leaf) => !isSlotLeaf(leaf))
    ?? leaves.find((leaf) => !isSlotLeaf(leaf))
    ?? shownLeaves[0]!;
  // The cards of a board hide theirs on a phone too; a page keeps there the buttons it always had.
  const reveal = useIslandReveal(container, painted && !tabsInSheet && (isBoard || !narrow), (el) => (stacked ? STACK_REVEAL : islandOfElement(treeRef.current, el, container.current)));
  const shownInStack = selectedChatTab ? selectedChatTab.id : focusLeafOf.active;
  const stackedTab = allTabs.find((tab) => tab.id === shownInStack);
  // The cards of a board on a phone: a swipe turns to the neighbour, in the
  // order of the tabs. Past the last one comes the first, so that a swipe
  // either way always shows another card.
  const phone = useMobile();
  const shownAt = allTabs.findIndex((tab) => tab.id === shownInStack);
  const swipes = (board !== null || swipeTabs) && phone && stacked && shownAt >= 0 && allTabs.length > 1;
  useTabSwipe(container, {
    enabled: swipes,
    shown: shownInStack,
    onTurn: (step) => {
      const position = swipeTabs ? shownAt + step : (shownAt + step + allTabs.length) % allTabs.length;
      const next = allTabs[position];
      if (!next) return;
      selectTab(next.id);
      setAnnouncement(t('islands.announce.shown', { title: titleOf(next), position: position + 1, count: allTabs.length }));
    },
  });
  usePhoneTabs(stacked && narrow && announce && stackedTab
    ? { count: allTabs.length, shown: titleOf(stackedTab), position: swipes ? shownAt : null }
    : null);
  const routeLeafId = leaves.find((leaf) => leaf.tabs.some((tab) => tab.content.type === HOST_ROUTE))?.id;
  const routeRect = routeLeafId ? layout?.islands[routeLeafId] : undefined;
  // Painted only for popups: the page keeps the frame it had alone. A "Page"
  // header over it would push the whole page down by the header's height.
  // Alone, the workspace is the frame the host gave it: an island when the
  // host says so (AppFrame), and then it lays the clear glass itself.
  const frameIsIsland = (className ?? '').split(/\s+/).includes('timon-island');
  const singleGlass = tree.root.kind === 'leaf' ? tree.root.glassScope ?? null : null;
  const routeBare = painted && !stacked && tree.root.kind === 'leaf' && tree.root.id === routeLeafId && tree.root.tabs.length === 1;
  // No header is painted for the page (alone, or alone under popups): its Glass
  // choice moves to the top bar's Appearance menu. Not before the arrangement
  // is read: a write would be refused.
  const pageGlassOffered = announce && tree.root.kind === 'leaf' && (!painted || routeBare);
  useEffect(() => {
    if (!pageGlassOffered) return undefined;
    return publishPageGlass({
      scope: singleGlass,
      // The route's island of the tree it is handed, so a replay on a row
      // another window rewrote still finds it (or is left alone).
      set: (scope) => {
        applyRef.current((tr) => setLeafGlassScope(tr, allLeaves(tr).find((leaf) => leaf.tabs.some((tab) => tab.content.type === HOST_ROUTE))?.id ?? '', scope));
      },
    });
  }, [pageGlassOffered, singleGlass]);
  // Docked islands whose only tab asks to be the whole island (`bare`): no header painted.
  const bareLeaves = new Set(
    painted && !stacked
      ? leaves.filter((leaf) => {
          if (leaf.tabs.length !== 1 || floatOf(tree, leaf.id)) return false;
          const content = leaf.tabs[0]!.content;
          if (content.type === HOST_ROUTE) return pageOptions?.bareRoute === true;
          return types.get(content.type)?.options.bare?.(content.params, { route: pathname ?? '' }) === true;
        }).map((leaf) => leaf.id)
      : [],
  );
  const headerOf = (leafId: string): number => ((routeBare && leafId === routeLeafId) || bareLeaves.has(leafId) ? 0 : HEADER_PX);
  // The page's island and the popups always show theirs.
  const mayHideHeader = (leafId: string): boolean => leafId !== routeLeafId && !floatOf(tree, leafId) && !bareLeaves.has(leafId);
  // A "Column" alone has a bar in place of one, popup or not (`column-bar.tsx`).
  const hidesHeader = (leaf: IslandLeaf): boolean => leaf.headerHidden === true && mayHideHeader(leaf.id) && columnAlone(leaf) === null;
  /** What the header takes from the content: a hidden one is laid over it, and a "Column" makes room for its bar itself. */
  const headerRoomOf = (leaf: IslandLeaf): number => (columnAlone(leaf) !== null ? 0 : hidesHeader(leaf) ? HEADER_EDGE_PX : headerOf(leaf.id));
  // Not measured yet: no size rather than a zero one, which would read as "narrow".
  const routeWidth = !painted || !box.measured ? null : stacked ? box.width : routeRect?.width ?? null;
  const routeHeight = !painted || !box.measured ? null : stacked ? Math.max(0, box.height - (tabsInSheet ? 0 : PICKER_PX)) : routeRect ? Math.max(0, routeRect.height - (routeLeafId ? headerOf(routeLeafId) : HEADER_PX)) : null;
  const routeSize = useMemo(
    () => (routeWidth === null || routeHeight === null ? null : { width: routeWidth, height: routeHeight }),
    [routeWidth, routeHeight],
  );

  const isVisible = (leaf: IslandLeaf, tab: IslandTab): boolean => (!painted
    ? tab.content.type === HOST_ROUTE
    : stacked ? tab.id === shownInStack : leaf.active === tab.id && !folded.has(leaf.id));
  const front = leaves.flatMap((leaf) => leaf.tabs.filter((tab) => isVisible(leaf, tab)).map((tab) => tab.id));
  const frontKey = front.join(' ');
  useEffect(() => {
    // Read live: the first render takes every screen for a wide one (the server
    // has none), and a popup offered a phone then would open as a second tab.
    if (announce) publishIslandTabs(handle, allTabs, narrow || isNarrowViewport(), front);
    // `front` is a new array at each render: its content decides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [announce, handle, allTabs, narrow, frontKey]);

  // ------------------------------------------------- exclusive contents (Q10)
  // Only what is mounted AND shown competes: a hidden tab holds nothing.
  const previousOwners = useRef(new Map<string, TabId | null>());
  const owners = useMemo(() => {
    const groups = new Map<string, ExclusiveCandidate[]>();
    for (const leaf of leaves) {
      for (const tab of leaf.tabs) {
        if (!isVisible(leaf, tab)) continue;
        const route = tab.content.type === HOST_ROUTE;
        const group = route ? routeExclusive : types.get(tab.content.type)?.options.exclusive;
        if (!group) continue;
        const list = groups.get(group) ?? [];
        list.push({ tabId: tab.id, leafId: leaf.id, route });
        groups.set(group, list);
      }
    }
    const out = new Map<string, TabId | null>();
    for (const [group, candidates] of groups) {
      out.set(group, exclusiveOwner(candidates, tree.focus, previousOwners.current.get(group) ?? null));
    }
    // A column of the page stacked in front of it: the page, still mounted, is what fills it.
    const page = leaves.flatMap((leaf) => leaf.tabs).find((tab) => tab.content.type === HOST_ROUTE);
    if (routeExclusive && page && !out.has(routeExclusive)
      && leaves.some((leaf) => leaf.tabs.some((tab) => columnOf(tab) !== null && isVisible(leaf, tab)))) out.set(routeExclusive, page.id);
    return out;
    // `isVisible` reads only `painted`, `stacked`, `shownInStack` and `folded`, listed.
  }, [leaves, painted, stacked, shownInStack, folded, routeExclusive, types, tree.focus]);
  useEffect(() => {
    for (const [group, owner] of owners) previousOwners.current.set(group, owner);
  }, [owners]);
  const isPrimary = (tab: IslandTab, group: string | undefined): boolean => (group ? owners.get(group) === tab.id : true);

  const focusIsland = useCallback((leafId: string) => { apply((tr) => focusLeaf(tr, leafId)); }, [apply]);

  // --------------------------------------------------------- drag & drop
  const drag = useIslandDrag();
  // Not before the arrangement is read (a write would be refused), never
  // below 768 px nor while stacked: no split there (§10).
  const canDrop = announce && !narrow && !stacked;
  const canDrag = canDrop && painted;
  const labelOf = useCallback((d: Pick<IslandDrag, 'source' | 'label'>): string => {
    if (d.label) return d.label;
    const source = d.source;
    if (source.kind === 'content') return types.get(source.content.type)?.options.title ?? pluginOfType(source.content.type);
    const tabs = allLeaves(treeRef.current).flatMap((leaf) => leaf.tabs.map((tab) => ({ leaf, tab })));
    const found = source.kind === 'tab'
      ? tabs.find((x) => x.tab.id === source.tabId)
      : tabs.find((x) => x.leaf.id === source.islandId && x.tab.id === x.leaf.active);
    return found ? titleOf(found.tab) : '';
  }, [types, titleOf]);
  /**
   * What a gesture looks at: the tiles on screen, and the page's own columns
   * among them. `null` when there is nothing to move. A page alone has a stage
   * too as soon as it has columns, laid over the place it paints in; or as
   * soon as something comes to join it (`joining`).
   */
  const stageOf = useCallback((source: IslandDragSource | null, joining = false): IslandStage | null => {
    const page = pageColumns();
    if (layout) {
      const seen = gestureTree(tree, source, page);
      // Without its columns, the view's gaps are not those of the arrangement the drop is planned on.
      const at = seen !== tree ? layoutOf(seen, shown.floats, box) : columnsHome ? { ...layout, gutters: [] } : layout;
      const origin = container.current?.getBoundingClientRect();
      return { tree: seen, layout: at, box, origin: { left: origin?.left ?? 0, top: origin?.top ?? 0 }, alone: false };
    }
    if (painted || (!page && !joining)) return null;
    const seen = gestureTree(tree, source, page);
    const frame = seen === tree && !joining ? null : pageFrameRect(container.current);
    if (!frame) return null;
    const own = { x: 0, y: 0, width: frame.width, height: frame.height, gap: box.gap };
    return { tree: seen, layout: layoutOf(seen, undefined, own), box: own, origin: { left: frame.x, top: frame.y }, alone: true };
  }, [pageColumns, layout, tree, shown.floats, box, columnsHome, painted]);
  const stageRef = useRef(stageOf);
  stageRef.current = stageOf;

  const leafTitle = useCallback((leafId: string): string => {
    const leaf = allLeaves(treeRef.current).find((x) => x.id === leafId)
      ?? allLeaves(stageRef.current(null)?.tree ?? treeRef.current).find((x) => x.id === leafId);
    const tab = leaf ? leaf.tabs.find((x) => x.id === leaf.active) ?? leaf.tabs[0] : undefined;
    return tab ? titleOf(tab) : '';
  }, [titleOf]);
  /** Whether a drop trades two tiles or fills an empty place. */
  const ontoOf = useCallback((current: IslandTree, source: IslandDragSource, target: IslandDropTarget): TileDrop | null => (
    tileDropOf(current, source, target, resolve)
  ), [resolve]);
  // A tab or a file dragged over a page alone aims at the page as one tile, columns included (`IslandDropLayer`).
  // A widget (`joining`) aims at the stage, where they are tiles.
  const pageFor = useCallback((source: IslandDragSource, joining = false): PageColumns | null => (
    layout || joining || source.kind !== 'content' ? pageColumns() : null
  ), [layout, pageColumns]);
  const refusalOf = useCallback((source: IslandDragSource, target: IslandDropTarget, joining = false): IslandDropRefusal | null => (
    // Aimed at only by what the column takes (`columnsTaking`).
    target.kind === 'column' ? null : planDropWithColumns(treeRef.current, source, target, pageFor(source, joining), resolve).refused
  ), [pageFor, resolve]);
  /** The page's columns that take what a gesture carries; `null` when it does not carry widgets. */
  const columnsTaking = (source: IslandDragSource): PageColumns | null => {
    const page = pageColumns();
    const widgets = page && widgetsCarried(treeRef.current, source);
    if (!page || !widgets || !widgetHost) return null;
    const takes = (zone: string) => widgetHost.columnTakes(widgets, zone);
    return {
      ...page,
      sides: Object.fromEntries(Object.entries(page.sides).filter(([zone]) => takes(zone))),
      vacant: page.vacant?.filter(({ zone }) => takes(zone)),
    };
  };
  const aim: IslandAim = (source, stage, clientX, clientY, tiles) => {
    const title = (id: string) => widgetHost?.widget(id)?.title ?? '';
    const widgets = widgetsCarried(treeRef.current, source);
    const takes = (zone: string) => !!widgets && !!widgetHost?.columnTakes(widgets, zone);
    return aimAtColumnWidget(source, stage, clientX, clientY, takes, title)
      ?? aimAtColumns(source, stage, clientX, clientY, columnsTaking(source), title, tiles);
  };
  /** For a card dragged out of a column: the cards of the others are the widget host's own places. */
  const aimAtVacant: IslandAim = (source, stage, _x, _y, tiles) => {
    const target = tiles();
    const page = columnsTaking(source);
    return (page && vacantColumnAt(stage, target, page)) ?? target;
  };
  const placeInColumn = widgetHost?.onPlaceInColumn;
  /** Widgets go back to being cards of a column, and leave the tiles they were in. */
  const dropInColumn = useCallback((source: IslandDragSource, spot: ColumnSpot, label: string): IslandTree | null => {
    const widgets = widgetsCarried(treeRef.current, source);
    if (!widgets || !placeInColumn?.(widgets, spot)) return null;
    // A board follows the placements: its own tiles leave with the zone that held them, and closing one would take the widget out.
    const leaves = (tab: IslandTab) => widgets.includes(widgetOfTab(tab) ?? '') && (!isBoard || lentCardOf(tab) !== null);
    const { tree: after } = apply((tr) => ({
      tree: allLeaves(tr).flatMap((leaf) => leaf.tabs).filter(leaves)
        .reduce((rest, tab) => (isBoard ? closeInPlace : closeBesidePage)(rest, tab.id).tree, tr),
      refused: null,
    }));
    heldHost.current?.columns.find((column) => column.zone === spot.zone.split('#')[0])?.open?.();
    setAnnouncement(t(columnOfZone(spot.zone) ? 'widgets.column.placed' : 'islands.announce.column', { title: label }));
    return after;
  }, [placeInColumn, apply, heldHost, isBoard]);
  /** Every drop, whatever carried it: done, then said. `null` when it was refused, else what the tree became. */
  const dropAt = useCallback((source: IslandDragSource, target: IslandDropTarget, label: string, joining = false): IslandTree | null => {
    if (target.kind === 'column') return dropInColumn(source, target, label);
    const page = pageFor(source, joining);
    const stage = stageRef.current(source, joining);
    const before = stage?.tree ?? treeRef.current;
    const plan = planDropWithColumns(treeRef.current, source, target, page, resolve);
    if (plan.refused) return null;
    // Read before the drop: it may be the last time the target is there to name.
    const vars = { title: label, target: target.kind === 'island' ? leafTitle(target.islandId) : '' };
    const onto = ontoOf(before, source, target);
    apply((tr) => {
      const again = planDropWithColumns(tr, source, target, page, resolve);
      // Quietly: a drop that no longer applies was already announced as done.
      return again.refused ? { tree: tr, refused: 'unknownTarget' } : { tree: again.tree, refused: null };
    });
    if (plan.moves && stage) {
      const host = heldHost.current;
      if (plan.moves.swapped) host?.swap?.();
      const placed = plan.moves.back.length > 0 ? layoutRects(plan.moves.placed, stage.box, stage.box.gap) : null;
      for (const { zone, islandId } of plan.moves.back) {
        const width = placed?.islands[islandId]?.width;
        if (width) host?.setRoom?.(zone, width + stage.box.gap);
      }
    }
    setAnnouncement(t(announceKeyOf(target, onto), vars));
    return plan.tree;
  }, [pageFor, resolve, leafTitle, ontoOf, apply, heldHost, dropInColumn]);
  const onDrop = useCallback((d: Pick<IslandDrag, 'source' | 'label' | 'onDropped'>, target: IslandDropTarget) => {
    if (dropAt(d.source, target, labelOf(d))) d.onDropped?.();
  }, [dropAt, labelOf]);

  const onWidgetDrop = (content: IslandContent, target: IslandDropTarget, origin: WidgetOrigin) => {
    const widget = typeof content.params.widget === 'string' ? content.params.widget : '';
    if (!isBoard) {
      // Placed in a zone of the page, it keeps its place there and the tile shows it: closed, it is back.
      const params: IslandParams = { widget, ...(origin.zone ? { lent: true } : {}) };
      const after = dropAt({ kind: 'content', content: { ...content, params } }, target, origin.title, true);
      if (!after) return;
      // A tile that already showed it has only moved: it now stands for the zone too.
      const tab = allLeaves(after).flatMap((leaf) => leaf.tabs).find((x) => widgetOfTab(x) === widget);
      if (tab && origin.zone && lentCardOf(tab) === null) apply((tr) => setTabParams(tr, tab.id, params));
      // The last widget of a column that is a tile, or became one with this drop: nothing is left to show there.
      const column = origin.zone && origin.last ? columnsAway(treeRef.current).get(origin.zone.split('#')[0]!) : undefined;
      if (column) apply((tr) => closeColumn(tr, column.id, pageColumns()));
      return;
    }
    const leaf = target.kind === 'island' && target.region === 'center' ? findLeaf(tree, target.islandId) : null;
    const free = leaf?.tabs.length === 1 ? leaf.tabs[0] : undefined;
    const placeholder = free ? widgetOfTab(free) : null;
    if (cockpit && free && placeholder && isAddWidgetPlaceholder(placeholder) && !boardWidgets(tree).has(widget)) {
      // On a free place, the widget takes it rather than a tab beside it.
      cockpit.replace(placeholder, widget);
      apply((tr) => setTabParams(tr, free.id, content.params));
      return;
    }
    onDrop({ source: { kind: 'content', content }, label: '' }, target);
  };

  // A content from outside that landed on nothing — the top bar, the nav rail,
  // another part of the page — is a popup, where the pointer let go (§12). Only
  // a drag nobody took (`dropEffect` none), released outside the workspace's own
  // layer: a refused drop over it stays refused, and Escape (which reports no
  // position) cancels. Never a tab of the page, which only Alt or its menu makes
  // a popup, nor on a board, whose cards have their own window to go back to.
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;
  const canDropRef = useRef(canDrop);
  canDropRef.current = canDrop;
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging || !canDropRef.current || isBoard) return;
    const onEnd = (e: DragEvent) => {
      const d = dragRef.current;
      if (!d || d.source.kind !== 'content' || e.dataTransfer?.dropEffect !== 'none') return;
      if (e.screenX === 0 && e.screenY === 0) return;
      const layer = document.querySelector('[data-island-drop-layer]');
      const r = layer?.getBoundingClientRect();
      if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return;
      if (!window.innerWidth || !window.innerHeight) return;
      onDropRef.current(d, { kind: 'float', rect: floatRectAt(e.clientX / window.innerWidth, e.clientY / window.innerHeight) });
    };
    window.addEventListener('dragend', onEnd);
    return () => window.removeEventListener('dragend', onEnd);
  }, [dragging, isBoard]);
  const startTabDrag = useCallback((e: React.DragEvent, tab: IslandTab) => {
    beginIslandDrag(e, { kind: 'tab', tabId: tab.id }, titleOf(tab));
  }, [titleOf]);

  /**
   * Stacked mode: a tab is reordered within its own island, never moved to
   * another — the stacked rendering never rewrites the tree's shape (§10).
   */
  const reorderStacked = useCallback((tabId: TabId, target: TabId, after = false) => {
    const leaf = allLeaves(treeRef.current).find((l) => l.tabs.some((x) => x.id === tabId));
    const tab = leaf?.tabs.find((x) => x.id === tabId);
    if (!leaf || !tab || tabId === target || !leaf.tabs.some((x) => x.id === target)) return;
    const others = leaf.tabs.filter((x) => x.id !== tabId);
    const result = apply((tr) => moveTab(tr, tabId, leaf.id, others.findIndex((x) => x.id === target) + (after ? 1 : 0)));
    if (!result.refused) setAnnouncement(t('islands.stack.moved', { title: titleOf(tab) }));
  }, [apply, titleOf]);

  // ------------------------------------------------------------- keyboard
  // A tab to give the focus to once the tree it lives in is on screen (after
  // an arrow key, a close, a move, the focus key).
  const [focusRequest, setFocusRequest] = useState<{ tabId: TabId } | null>(null);
  useIsomorphicLayoutEffect(() => {
    if (!focusRequest) return;
    setFocusRequest(null);
    const handle = Array.from(container.current?.querySelectorAll<HTMLElement>('[data-island-tab-handle]') ?? [])
      .find((el) => el.dataset.islandTabHandle === focusRequest.tabId);
    (handle?.querySelector<HTMLElement>('[role="tab"]') ?? handle)?.focus();
  }, [focusRequest]);
  const focusActiveOf = useCallback((next: IslandTree, leafId: string) => {
    const leaf = findLeaf(next, leafId) ?? findLeaf(next, next.focus ?? '') ?? collectLeaves(next.root)[0]!;
    setFocusRequest({ tabId: leaf.active });
  }, []);

  /** Delete on a tab of a bar: closed, and the focus stays in that bar (§11). */
  const closeFromKeyboard = useCallback((tabId: TabId) => {
    const leafId = leafOfTab(treeRef.current, tabId)?.id;
    void requestClose([tabId], { after: () => { if (leafId) focusActiveOf(treeRef.current, leafId); } });
  }, [requestClose, focusActiveOf]);
  const activateFromKeyboard = useCallback((tabId: TabId) => {
    selectTab(tabId);
    setFocusRequest({ tabId });
  }, [selectTab]);

  // F6 / Shift+F6: the focus goes to the next island's tab bar. Only while
  // islands are laid out; a key already handled (a terminal's) is left alone.
  const hasLayout = layout !== null;
  useEffect(() => {
    if (!hasLayout) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !isIslandFocusKey(e)) return;
      e.preventDefault();
      const current = treeRef.current;
      const from = islandOfElement(current, document.activeElement, container.current) ?? current.focus;
      const next = cycleIsland(current, from, e.shiftKey);
      const result = apply((tr) => focusLeaf(tr, next));
      focusActiveOf(result.tree, next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasLayout, apply, focusActiveOf]);

  // "Move…" (§11): the arrows pick the island, Tab the place, Enter drops,
  // Escape cancels. The target is a drop target: the plan, the preview and the
  // pill are the pointer's own.
  const [moving, setMoving] = useState<{ source: IslandDragSource; title: string; target: MoveTarget } | null>(null);
  const movingRef = useRef(moving);
  movingRef.current = moving;
  const startMove = useCallback((source: IslandDragSource) => {
    const stage = stageRef.current(source);
    if (!stage) return;
    const target = initialMoveTarget(stage.tree, stage.layout, source);
    if (!target) return;
    const title = source.kind === 'island' ? leafTitle(source.islandId)
      : source.kind === 'tab' ? titleOf(allLeaves(stage.tree).flatMap((leaf) => leaf.tabs).find((x) => x.id === source.tabId)!)
        : '';
    setMoving({ source, title, target });
    setAnnouncement(t('islands.move.start', { title }));
  }, [leafTitle, titleOf]);
  const isMoving = moving !== null;
  useEffect(() => {
    if (!isMoving) return;
    const end = (said: string | null) => {
      setMoving(null);
      if (said) setAnnouncement(said);
    };
    const onKey = (e: KeyboardEvent) => {
      const m = movingRef.current;
      const stage = m && stageRef.current(m.source);
      if (!m || !stage) return;
      const direction = arrowDirection(e.key);
      let target: MoveTarget | null = null;
      if (direction) target = { islandId: islandInDirection(stage.layout, m.target.islandId, direction) ?? m.target.islandId, region: m.target.region };
      else if (e.key === 'Tab') target = { islandId: m.target.islandId, region: nextRegion(m.target.region, e.shiftKey) };
      else if (e.key !== 'Enter' && e.key !== 'Escape') return;
      // The mode owns these keys: nothing under it (a terminal, the page) sees them.
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') { end(t('islands.move.cancelled')); return; }
      const drop = dropOfMove(stage.tree, m.target);
      if (e.key === 'Enter') {
        const refused = refusalOf(m.source, drop);
        if (refused) { setAnnouncement(t(`islands.refused.${refused}`)); return; }
        end(null);
        const after = dropAt(m.source, drop, m.title);
        if (!after) return;
        // An island merged into another is gone: the focus goes to where it went.
        const moved = m.source.kind === 'tab' ? m.source.tabId
          : (findLeaf(after, m.source.kind === 'island' ? m.source.islandId : '') ?? findLeaf(after, m.target.islandId))?.active ?? null;
        if (moved) setFocusRequest({ tabId: moved });
        return;
      }
      if (target) {
        setMoving({ ...m, target });
        const next = dropOfMove(stage.tree, target);
        const refused = refusalOf(m.source, next);
        const onto = ontoOf(stage.tree, m.source, next);
        setAnnouncement(refused
          ? t(`islands.refused.${refused}`)
          : t(onto ? `islands.drop.${onto}` : dropLabelKey(next), { target: leafTitle(target.islandId) }));
      }
    };
    // A click elsewhere is a change of mind.
    const onPointer = () => end(t('islands.move.cancelled'));
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [isMoving, dropAt, refusalOf, leafTitle, ontoOf]);
  // No layout any more (narrow, stacked): nothing to move among.
  useEffect(() => {
    const m = movingRef.current;
    if (!hasLayout && m && !stageRef.current(m.source)) setMoving(null);
  }, [hasLayout]);

  // An island moved by its handle, like a window (§12): no drop layer, the edges and the gaps between islands dock it.
  const windowMove = useIslandWindowMove({
    container,
    treeRef,
    stageOf,
    apply,
    refusalOf,
    drop: (leafId, target) => dropAt({ kind: 'island', islandId: leafId }, target, leafTitle(leafId)) !== null,
    headerOf,
    aim,
  });

  // --------------------------------------------------- the page's columns
  const columnsMovable = canDrop && !columnsHome && !waiting && roomForColumns && held.held;
  // Behind a ref: the page reads this context, and a chat must not render again for a title or a gap.
  const columnGestures = useRef({ start: windowMove.start, move: startMove, page: pageColumns });
  columnGestures.current = { start: windowMove.start, move: startMove, page: pageColumns };
  const awayKey = columnsHome ? '' : [...movedColumns.keys()].join('\n');
  const away = useMemo(() => new Set(awayKey ? awayKey.split('\n') : []), [awayKey]);
  // By value, for the same reason: a written arrangement is a new tree, not another order.
  const besideKey = columnsHome && narrow ? JSON.stringify(columnsBeside(full)) : '[]';
  const beside = useMemo(() => JSON.parse(besideKey) as PageColumnsApi['beside'], [besideKey]);
  const alone = tree.root.kind !== 'split' || tree.root.dir !== 'row';
  const columnsApi = useMemo<PageColumnsApi>(() => {
    const islandOf = (zone: string) => columnGestures.current.page()?.homes.find((home) => home.zone === zone)?.leafId;
    return {
      away,
      beside,
      places: held.places,
      held: held.held,
      alone,
      ...(columnsMovable ? {
        start: (e, zone) => { const id = islandOf(zone); if (id) columnGestures.current.start(e, id, true); },
        move: (zone) => { const id = islandOf(zone); if (id) columnGestures.current.move({ kind: 'island', islandId: id }); },
      } : {}),
      bringHome: (zone) => {
        const tab = columnsAway(treeRef.current).get(zone);
        if (tab) closeRef.current(tab.id);
      },
      hold: held.hold,
      setPlace: held.setPlace,
    };
  }, [away, beside, held.places, held.held, held.hold, held.setPlace, alone, columnsMovable]);

  // A popup carried past the workspace's edge is painted where the pointer is (see `IslandWindowMove.shift`).
  const moved = windowMove.state;
  const carrying = moved !== null;
  // A popup painted past the workspace's edge widens the scrollable area of
  // every ancestor and the document: bars appear and the whole UI shifts under
  // the pointer. Scrollers that have no bar yet are held at `overflow: hidden`
  // for the length of the move; one that already scrolls keeps its bar, so
  // nothing is added or taken away.
  useEffect(() => {
    if (!carrying || !container.current) return;
    const held: Array<[HTMLElement, string]> = [];
    const hold = (el: HTMLElement) => {
      const { overflowX, overflowY } = getComputedStyle(el);
      // `visible` only matters on the root, where it means "the viewport scrolls".
      const root = el === document.body || el === document.documentElement;
      const scrolls = (v: string) => v === 'auto' || v === 'scroll' || (root && v === 'visible');
      if (!scrolls(overflowX) && !scrolls(overflowY)) return;
      if (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight) return;
      held.push([el, el.style.overflow]);
      el.style.overflow = 'hidden';
    };
    for (let el = container.current.parentElement; el && el !== document.body; el = el.parentElement) hold(el);
    hold(document.body);
    hold(document.documentElement);
    return () => { for (const [el, previous] of held) el.style.overflow = previous; };
  }, [carrying]);
  // Over a place it would take, the popup lets it show through: near the top it
  // hangs from the pointer and would hide a single column entirely.
  const shiftStyle = (leafId: string): CSSProperties => (moved && moved.leafId === leafId
    ? {
      ...(moved.shift ? { transform: `translate(${moved.shift.x}px, ${moved.shift.y}px)` } : {}),
      ...(moved.target && !moved.outline ? { opacity: 0.55 } : {}),
    }
    : {});

  // ------------------------------------------------------------- folding
  // The pressed button goes away with its popup: the focus follows it to its
  // tab in the corner, and back into the popup when it is shown again.
  const [foldedFocus, setFoldedFocus] = useState<string | null>(null);
  useIsomorphicLayoutEffect(() => {
    if (!foldedFocus) return;
    setFoldedFocus(null);
    document.querySelector<HTMLElement>(`[data-island-minimized="${foldedFocus}"]`)?.focus();
  }, [foldedFocus]);
  const minimize = useCallback((leafId: string) => {
    const result = apply((tr) => foldIsland(tr, leafId, floatRectAt(0.5, 0.5)));
    if (result.refused) return;
    setAnnouncement(t('islands.announce.minimized', { title: leafTitle(leafId) }));
    setFoldedFocus(leafId);
  }, [apply, leafTitle]);
  const restore = useCallback((leafId: string) => {
    // Folded from the grid, it goes back to the place kept for it.
    const result = apply((tr) => unfoldIsland(tr, leafId));
    if (!result.refused) focusActiveOf(result.tree, leafId);
  }, [apply, focusActiveOf]);

  /** An empty place closed: the neighbours take its room. */
  const closeSlot = useCallback((leafId: string) => {
    const result = apply((tr) => removeLeaf(tr, leafId));
    if (result.refused) return;
    setAnnouncement(t('islands.slot.closed'));
    if (result.tree.focus) focusActiveOf(result.tree, result.tree.focus);
  }, [apply, focusActiveOf]);

  const hideHeader = useCallback((leafId: string, hidden: boolean) => {
    const result = apply((tr) => setLeafHeaderHidden(tr, leafId, hidden));
    // The header is painted elsewhere from now on: the focus follows it.
    if (!result.refused) focusActiveOf(result.tree, leafId);
  }, [apply, focusActiveOf]);

  // ------------------------------------------------------------- chassis
  const chassis: ReactElement[] = [];
  /** The headers that hide, painted after the contents they are laid over. */
  const hiddenHeaders: ReactElement[] = [];
  if (layout) {
    for (const leaf of leaves) {
      const rect = layout.islands[leaf.id];
      if (!rect) continue;
      if (isSlotLeaf(leaf)) {
        chassis.push(
          <IslandSlotPlace
            key={leaf.id}
            id={leaf.id}
            rect={rect}
            reveal={reveal}
            inviting={drag !== null || moved !== null}
            onClose={canDrop ? () => closeSlot(leaf.id) : undefined}
          />,
        );
        continue;
      }
      const popup = floatOf(tree, leaf.id);
      const hides = hidesHeader(leaf);
      const alone = columnAlone(leaf);
      const plate = plateOf(leaf, rect);
      const layer = popup ? floatZ.get(leaf.id) : undefined;
      if (plate !== rect) {
        chassis.push(
          <ColumnStripPlace
            key={`${leaf.id}:strip`}
            leaf={leaf}
            popup={popup !== null}
            style={{ ...rectStyle({ ...rect, height: COLUMN_STRIP_PX }), ...(layer !== undefined ? { zIndex: layer + 1 } : {}), ...shiftStyle(leaf.id) }}
            onFocusIsland={() => focusIsland(leaf.id)}
          />,
        );
      }
      // The page alone keeps no header, only the island's own fill.
      const header = !(routeBare && leaf.id === routeLeafId) && !bareLeaves.has(leaf.id) && (
        <IslandHeader
          leaf={leaf}
          types={types}
          // In the bar of a "Column", they come with the bar.
          reveal={alone === null ? reveal : null}
          column={alone}
          titleOf={titleOf}
          onDragTab={canDrag ? startTabDrag : undefined}
          onMoveWindow={canDrag ? windowMove.start : undefined}
          dockHint={moved?.leafId === leaf.id ? moved.hint : null}
          onActivate={(tabId) => apply((tr) => activateTab(tr, tabId))}
          onClose={userClose}
          onKeyActivate={activateFromKeyboard}
          onKeyClose={closeFromKeyboard}
          onMove={canDrop ? startMove : undefined}
          canMoveIsland={shownLeaves.length > 1}
          floating={!!popup}
          pinned={popup?.pinned === true}
          onNewTab={(tab) => { void newTabIn(leaf.id, tab); }}
          onPopup={canDrop ? (tabId) => {
            const type = leaf.tabs.find((tab) => tab.id === tabId)?.content.type;
            const size = popupSizeIn(container.current, type === undefined ? undefined : types.get(type)?.options.popupSize);
            apply((tr) => detachTab(tr, tabId, floatRectAt(0.5, 0.5, size)));
          } : undefined}
          onDock={canDrop && popup ? () => {
            apply((tr) => {
              const place = placeHeldFor(tr, leaf.id);
              return place ? dockInSlot(tr, leaf.id, place.id) : moveLeafToRoot(tr, leaf.id, 'right');
            });
          } : undefined}
          // A column belongs to the page of its view: kept everywhere, it would be empty elsewhere.
          onPin={canDrop && popup && !holdsOfPage(leaf) ? () => { apply((tr) => setFloatPinned(tr, leaf.id, popup.pinned !== true)); } : undefined}
          // The island holding the page can neither fold nor close: the view must always paint it.
          onMinimize={canDrop && popup && leaf.id !== routeLeafId ? () => { minimize(leaf.id); } : undefined}
          // Tab by tab, so each type hears its own close and the screen reader each title.
          onCloseIsland={leaf.id !== routeLeafId ? () => { void requestClose(leaf.tabs.map((tab) => tab.id)); } : undefined}
          onGlassScope={(scope) => { apply((tr) => setLeafGlassScope(tr, leaf.id, scope)); }}
          headerHidden={hides}
          onHideHeader={mayHideHeader(leaf.id) && alone === null ? (hidden) => { hideHeader(leaf.id, hidden); } : undefined}
          onLook={(tabId, patch) => { apply((tr) => setTabLook(tr, tabId, patch)); }}
          routeAgent={routeAgent}
        />
      );
      if (alone !== null && header) {
        hiddenHeaders.push(
          <ColumnBar
            key={leaf.id}
            widget={alone}
            islandId={leaf.id}
            rect={plate}
            // Over the popup's content, as its frame is.
            style={{ ...(layer !== undefined ? { zIndex: layer + 2 } : {}), ...shiftStyle(leaf.id) }}
            onFocusIsland={() => focusIsland(leaf.id)}
          >
            {header}
          </ColumnBar>,
        );
      } else if (hides && header) {
        hiddenHeaders.push(
          <HiddenIslandHeader
            key={leaf.id}
            islandId={leaf.id}
            tab={leaf.tabs.find((tab) => tab.id === leaf.active) ?? leaf.tabs[0]}
            rect={plate}
            reveal={reveal}
            // A gesture under way aims at title bars.
            wanted={drag !== null || moved !== null || moving !== null}
            onFocusIsland={() => focusIsland(leaf.id)}
          >
            {header}
          </HiddenIslandHeader>,
        );
      }
      chassis.push(
        <IslandPlate
          key={leaf.id}
          leaf={leaf}
          popup={popup ? (popup.pinned ? 'pinned' : 'view') : undefined}
          // A board's popup stands out by its shadow alone until asked for a border.
          bordered={!board}
          style={{ ...rectStyle(plate), ...CONFINED_VARS, ...fillStyle(optionsOfShown(leaf, types)?.fill?.(plate.width)), ...(popup ? { zIndex: layer } : {}), ...shiftStyle(leaf.id) }}
          onFocusIsland={() => focusIsland(leaf.id)}
        >
          {!hides && alone === null && header}
        </IslandPlate>,
      );
      if (popup && canDrop) {
        chassis.push(
          <FloatResizeFrame
            key={`${leaf.id}:resize`}
            rect={popup.rect}
            at={plate}
            zIndex={layer !== undefined ? layer + 2 : undefined}
            shift={shiftStyle(leaf.id)}
            box={box}
            onResize={(next, persist) => { apply((tr) => floatLeaf(tr, leaf.id, next), persist); }}
          />,
        );
      }
    }
  } else if (stacked) {
    const picker = (
      <StackPicker
        sheet={tabsInSheet !== null}
        reveal={reveal}
        tabs={allTabs}
        shown={shownInStack}
        titleOf={titleOf}
        detachOf={(tab) => (tab.content.type === HOST_ROUTE ? undefined : types.get(tab.content.type)?.options.detach)}
        onActivate={(tabId) => { selectTab(tabId); setPhonePanel(null); }}
        onClose={userClose}
        onKeyActivate={activateFromKeyboard}
        onKeyClose={closeFromKeyboard}
        onReorder={reorderStacked}
        islandOf={(tabId) => leaves.find((leaf) => leaf.tabs.some((x) => x.id === tabId))?.id}
        canDrag={!narrow}
        glassOf={(leafId) => leaves.find((leaf) => leaf.id === leafId)?.glassScope ?? null}
        onGlassScope={(leafId, scope) => { apply((tr) => setLeafGlassScope(tr, leafId, scope)); }}
      />
    );
    chassis.push(tabsInSheet ? createPortal(picker, tabsInSheet, 'stack') : (
      // In the flow, not placed from the measured box: a phone's top bar folds
      // and unfolds while the thread scrolls, and a box measured one frame
      // late made the content jump under it at every frame of the animation.
      <div key="stack" className="timon-island flex shrink-0 flex-col rounded-b-none" style={CONFINED_VARS}>
        {picker}
      </div>
    ));
    // One frame, tabs and content: the dashes are over the whole of it.
    if (columnKeyOf(stackedTab ?? undefined) !== null) {
      chassis.unshift(<ColumnStripPlace key="stack:strip" leaf={{ ...focusLeafOf, active: shownInStack }} popup={false} />);
    }
  }

  // ------------------------------------------------------------- contents
  const contents: ReactElement[] = [];
  for (const leaf of leaves) {
    if (isSlotLeaf(leaf)) continue;
    for (const tab of leaf.tabs) {
      const isRoute = tab.content.type === HOST_ROUTE;
      const type = isRoute ? undefined : types.get(tab.content.type);
      const visible = isVisible(leaf, tab);
      if (!visible && !isRoute && !type?.options.keepMounted) continue;
      let style: CSSProperties | undefined;
      let wrapperClass: string;
      if (!visible) {
        // Before the frame's own case: a kept tab of a folded popup must not
        // lay out in the page while nothing else is painted.
        wrapperClass = 'hidden';
      } else if (!painted) {
        // No box of its own: the page lays out in the host's frame exactly as before.
        wrapperClass = 'contents';
      } else if (routeBare && isRoute) {
        // The page alone, over popups: the whole container, nav and edge
        // gutters included, as it had when the workspace was `contents`. A
        // narrower box centres the chat's thread a few pixels off.
        wrapperClass = 'absolute inset-0 isolate flex flex-col overflow-hidden';
      } else if (stacked) {
        // Under the picker, in the flow (see the picker's chassis).
        wrapperClass = cn('timon-island relative flex min-h-0 flex-1 flex-col overflow-hidden', !tabsInSheet && 'rounded-t-none');
      } else {
        const whole = layout?.islands[leaf.id];
        const rect = whole && plateOf(leaf, whole);
        wrapperClass = 'absolute flex flex-col overflow-hidden';
        style = rect ? {
          left: rect.x,
          top: rect.y + headerRoomOf(leaf),
          width: rect.width,
          height: Math.max(0, rect.height - headerRoomOf(leaf)),
        } : undefined;
      }
      if (painted && visible && !(routeBare && isRoute)) {
        const above = floatZ.get(leaf.id);
        style = {
          ...style,
          ...(above !== undefined ? { zIndex: above + 1 } : {}),
          ...shiftStyle(leaf.id),
          // The page bodies offset themselves by the nav and the docks; in an
          // island there is neither. Set here and not on the container, whose
          // own padding may use the real values (§1).
          ...CONFINED_VARS,
          // A `fixed` element of the page resolves against this box, not the viewport (§1).
          contain: 'layout paint',
          borderBottomLeftRadius: 'var(--timon-island-radius)',
          borderBottomRightRadius: 'var(--timon-island-radius)',
          // Without a header above it, the content holds the island's top corners too.
          ...(bareLeaves.has(leaf.id) || columnAlone(leaf) !== null ? { borderTopLeftRadius: 'var(--timon-island-radius)', borderTopRightRadius: 'var(--timon-island-radius)' } : {}),
        };
      }
      contents.push(
        <div
          key={isRoute ? HOST_ROUTE : tab.id}
          // The route's tab id is minted per render of a default tree: on the
          // server and in the browser alike, a constant keeps hydration quiet.
          data-island-tab={isRoute ? HOST_ROUTE : tab.id}
          {...computerAccess(isRoute ? accessOfRoute(pathname) : accessOfIsland(tab.content.type))}
          // The chassis is a sibling, not a parent: the contents carry the
          // island's glass themselves, for the widgets they hold.
          data-glass-scope={painted ? leaf.glassScope : undefined}
          className={wrapperClass}
          style={style}
          // `inert` hides a kept-mounted tab from the keyboard and assistive
          // tech. A boolean: React 19 drops the attribute for an empty string.
          {...(!visible ? HIDDEN_TAB_ATTRS : {})}
          {...(visible && layout && floatZ.has(leaf.id) ? BESIDE_SETTINGS : {})}
          // On the click, not on the press: focusing an island can reshape
          // its content (a passive chat gets its columns back, a card moves
          // to another column). React repaints only once the click has reached
          // its button; on a press, the button moved or was remounted before
          // its click, which never came.
          onClickCapture={painted && !stacked ? () => focusIsland(leaf.id) : undefined}
        >
          <IslandGlassScopeProvider value={leaf.glassScope ?? null}>
          {isRoute ? (
            <IslandPaintedContext.Provider value={painted}>
              <IslandRouteSizeContext.Provider value={routeSize}>
              <IslandRoutePrimaryContext.Provider value={!painted || isPrimary(tab, routeExclusive)}>
                <IslandRouteFocusedContext.Provider value={!painted || leaf.id === (stacked ? focusLeafOf.id : tree.focus)}>
                <IslandRouteVisibleContext.Provider value={visible}>
                  <IslandRouteTabContext.Provider value={routeTab}>{route}</IslandRouteTabContext.Provider>
                </IslandRouteVisibleContext.Provider>
                </IslandRouteFocusedContext.Provider>
              </IslandRoutePrimaryContext.Provider>
              </IslandRouteSizeContext.Provider>
            </IslandPaintedContext.Provider>
          ) : (
            <IslandUnderPopupContext.Provider value={underPopups.has(leaf.id)}>
            <UnderHiddenHeader islandId={leaf.id} reveal={reveal} hides={!stacked && hidesHeader(leaf)}>
              <IslandTabBody
                islandId={leaf.id}
                tab={tab}
                type={type}
                waiting={waiting}
                focused={leaf.id === (stacked ? focusLeafOf.id : tree.focus)}
                active={visible}
                primary={isPrimary(tab, type?.options.exclusive)}
                actions={actionsOf(tab.id)}
              />
            </UnderHiddenHeader>
            </IslandUnderPopupContext.Provider>
          )}
          </IslandGlassScopeProvider>
        </div>,
      );
    }
  }

  // ------------------------------------------------------------- gutters
  const stage: GridStage = { box, gap: box.gap, minOf };
  const gutters: ReactElement[] = !layout || !grid ? [] : [
    ...grid.handles.map((handle) => (
      <IslandGutter key={handle.key} handle={handle} tree={tree} stage={stage} apply={apply} others={grid.handles} onHold={setHeldBoundary} />
    )),
    // After the gaps, so the crossing of two of them is on top.
    ...grid.crossings.map((crossing) => (
      <IslandCrossing key={crossing.key} crossing={crossing} tree={tree} stage={stage} apply={apply} others={grid.handles} />
    )),
  ];
  if (layout && grid && !waiting && canDrag && !routeBare && slotsLeft(tree) > 0) {
    for (const leaf of collectLeaves(tree.root)) {
      const rect = layout.islands[leaf.id];
      if (!rect || Math.abs(rect.y + rect.height - box.y - box.height) > 1) continue;
      // A free place gives no room to another free place.
      if (isSlotLeaf(leaf) || leaf.tabs.every((tab) => isAddWidgetPlaceholder(widgetOfTab(tab) ?? ''))) continue;
      gutters.push(
        <IslandBottomEdge
          key={`${leaf.id}:bottom`}
          rect={rect}
          gap={box.gap}
          min={ISLAND_MIN_HEIGHT}
          others={grid.handles}
          snap={(share, least) => snapShortened(tree, leaf.id, share, least)}
          onShorten={(share) => { apply((tr) => shortenIsland(tr, leaf.id, share)); }}
        />,
      );
    }
  }

  const dragStage = drag && layout ? stageOf(drag.source) : null;
  const moveStage = moving ? stageOf(moving.source) : null;
  const carried = windowMove.state;
  const carryStage = carried ? stageOf({ kind: 'island', islandId: carried.leafId }) : null;
  const carryZ = carried ? floatZ.get(carried.leafId) ?? 41 : 41;
  return (
    <PageColumnsContext.Provider value={columnsApi}>
    <div
      ref={container}
      data-island-workspace={painted ? (stacked ? 'stacked' : 'split') : 'single'}
      {...(swipes ? SWIPE_AREA : {})}
      // Alone, the page keeps the glass its island chose before the others closed.
      data-glass-scope={painted ? undefined : singleGlass ?? undefined}
      // `isolate`: the islands' own layers (popups, resize handles)
      // stack among themselves, never above the nav rail or the top bar.
      className={painted ? cn('timon-island-backdrop isolate', splitClassName, stacked && 'flex flex-col', swipes && 'overflow-x-clip') : className}
    >
      {!painted && frameIsIsland && <IslandGlassScopeProvider value={singleGlass}><GlassClear /></IslandGlassScopeProvider>}
      {chassis}
      {contents}
      {hiddenHeaders}
      {gutters}
      {moving && moveStage && (() => {
        const target = wholeSlot(moveStage.tree, dropOfMove(moveStage.tree, moving.target));
        return (
          <StageLayer stage={moveStage} name="island-move-layer" zIndex={40}>
            <IslandDropPreview
              tree={moveStage.tree}
              target={target}
              refused={refusalOf(moving.source, target)}
              onto={ontoOf(moveStage.tree, moving.source, target)}
              layout={moveStage.layout}
              box={moveStage.box}
              headerOf={headerOf}
              leafTitle={leafTitle}
            />
            <div className="absolute inset-x-0 bottom-3 grid place-items-center" style={{ paddingLeft: moveStage.box.x }}>
              <span aria-hidden className="rounded-full bg-popover/95 px-3 py-1 text-xs text-muted-foreground shadow-elev-2 backdrop-blur-sm">
                {t('islands.move.hint')}
              </span>
            </div>
          </StageLayer>
        );
      })()}
      {carried && carryStage && (carried.target || carried.outline) && (
        // Under the moved popup, above everything else: the window passes over the place it would take.
        <StageLayer stage={carryStage} name="island-window-snap" zIndex={carryZ - 1}>
          {carried.outline && (
            <div
              data-island-window-outline=""
              className="absolute rounded-[var(--timon-island-radius)] bg-primary/20 backdrop-blur-md"
              style={rectStyle(carried.outline)}
            />
          )}
          {carried.target && (
            <IslandDropPreview
              tree={carryStage.tree}
              target={carried.target}
              refused={carried.refused}
              onto={ontoOf(carryStage.tree, { kind: 'island', islandId: carried.leafId }, carried.target)}
              layout={carryStage.layout}
              box={carryStage.box}
              headerOf={headerOf}
              leafTitle={leafTitle}
              part="place"
            />
          )}
        </StageLayer>
      )}
      {carried?.target && carryStage && (
        // The whole width or one column: said above the popup, which would cover it.
        <StageLayer stage={carryStage} name="island-window-snap-label" zIndex={carryZ + 2}>
          <IslandDropPreview
            tree={carryStage.tree}
            target={carried.target}
            refused={carried.refused}
            onto={ontoOf(carryStage.tree, { kind: 'island', islandId: carried.leafId }, carried.target)}
            layout={carryStage.layout}
            box={carryStage.box}
            headerOf={headerOf}
            leafTitle={leafTitle}
            part="label"
          />
        </StageLayer>
      )}
      {windowMove.state && typeof document !== 'undefined' && createPortal(
        // Above any iframe or canvas that would swallow the pointer on its way.
        <div data-island-window-move="" className="timon-window-layer fixed inset-0 z-[70] cursor-grabbing" />,
        document.body,
      )}
      {drag && canDrop && (
        <IslandDropLayer
          drag={drag}
          tree={dragStage?.tree ?? tree}
          layout={dragStage?.layout ?? null}
          box={box}
          frame={container}
          headerPx={HEADER_PX}
          headerOf={headerOf}
          aim={aim}
          resolve={resolve}
          refusalOf={refusalOf}
          leafTitle={leafTitle}
          onDrop={onDrop}
        />
      )}
      {/* A board's cards are tiles already: only those of a "Column" on it are lent. */}
      <LentWidgets ids={isBoard ? lentCards(tree).filter((id) => columnOfZone(widgetHost?.placement(id)?.rail ?? '') !== null) : [
        ...lentCards(tree), ...columnWidgets,
      ]} />
      {widgetHost && [...columnWidgets].map((id) => <ColumnIslandZones key={id} id={id} />)}
      {/* Where the columns cannot be tiles, a widget would go straight back to its column. */}
      {(board ? board.settled && announce : canDrop && roomForColumns && !columnsHome) && (
        <IslandWidgetDrop
          tree={tree}
          stageOf={(source) => stageOf(source, !isBoard)}
          soloId={isBoard ? focusLeafOf.id : null}
          frame={container}
          headerOf={headerOf}
          aim={aimAtVacant}
          resolve={resolve}
          refusalOf={(source, target) => refusalOf(source, target, true)}
          leafTitle={leafTitle}
          onDrop={onWidgetDrop}
        />
      )}
      {announce && !stacked && folded.size > 0 && typeof document !== 'undefined' && createPortal(
        <MinimizedPopups tree={tree} settingsOpen={settingsOpen} titleOf={titleOf} onRestore={restore} />,
        document.body,
      )}
      <div aria-live="polite" className="sr-only">{announcement}</div>
    </div>
    </PageColumnsContext.Provider>
  );
}

/** The island an element of the workspace belongs to: its chassis (header), or the body of one of its tabs. */
function islandOfElement(tree: IslandTree, el: Element | null, root: HTMLElement | null): string | null {
  if (!el || !root?.contains(el)) return null;
  const chassis = el.closest('[data-island], [data-island-header], [data-island-strip]');
  if (chassis) return chassis.getAttribute('data-island') ?? chassis.getAttribute('data-island-header') ?? chassis.getAttribute('data-island-strip');
  const tabId = el.closest('[data-island-tab]')?.getAttribute('data-island-tab');
  if (!tabId) return null;
  if (tabId === HOST_ROUTE) {
    return collectLeaves(tree.root).find((leaf) => leaf.tabs.some((tab) => tab.content.type === HOST_ROUTE))?.id ?? null;
  }
  return leafOfTab(tree, tabId)?.id ?? null;
}

type TabActions = Pick<IslandContentValue, 'setParams' | 'setTitle' | 'close'>;

/** The content of one tab, or what stands in for it while its type is missing. */
function IslandTabBody({
  islandId,
  tab,
  type,
  waiting,
  focused,
  active,
  primary,
  actions,
}: {
  islandId: string;
  tab: IslandTab;
  type: IslandContentType | undefined;
  /** Its plugin may still register: blank rather than "unavailable". */
  waiting: boolean;
  focused: boolean;
  active: boolean;
  primary: boolean;
  actions: TabActions;
}): ReactElement {
  const valid = useMemo(() => (type ? type.options.parseParams(tab.content.params) !== null : false), [type, tab.content.params]);
  const value = useMemo<IslandContentValue>(() => ({
    islandId,
    tabId: tab.id,
    type: tab.content.type,
    params: tab.content.params,
    ...actions,
    focused,
    active,
    primary,
  }), [islandId, tab, focused, active, primary, actions]);
  const onClose = actions.close;
  if (!type && waiting) return <div className="h-full" />;
  if (!type || !valid) {
    // Kept in the tree: it comes back as soon as its plugin registers again (§2).
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
        <p>{t('islands.unavailable', { plugin: pluginOfType(tab.content.type) })}</p>
        <button type="button" onClick={onClose} className="rounded-md bg-muted px-3 py-1.5 text-foreground hover:bg-muted/70">
          {t('islands.close')}
        </button>
      </div>
    );
  }
  const Component = type.entry.Component;
  return (
    <IslandContentContext.Provider value={value}>
      <PluginBoundary pluginId={type.entry.pluginId}><Component /></PluginBoundary>
    </IslandContentContext.Provider>
  );
}

/**
 * The keys of a tab bar (ARIA tabs pattern, §11): arrows and Home/End move to
 * a tab and show it, Delete closes the focused one (never the page's), the
 * menu key opens its menu.
 */
function tabBarKeyDown(
  e: ReactKeyboardEvent<HTMLElement>,
  tabs: readonly IslandTab[],
  onKeyActivate: (tabId: TabId) => void,
  onKeyClose: (tabId: TabId) => void,
  onMenu?: (tabId: TabId, anchor: HTMLElement) => void,
  onMoveKey?: (tabId: TabId, what: 'tab' | 'island') => void,
): void {
  const current = (e.target as HTMLElement).closest<HTMLElement>('[data-island-tab-handle]')?.dataset.islandTabHandle;
  if (!current) return;
  if (e.key === 'Delete') {
    const tab = tabs.find((x) => x.id === current);
    if (!tab || tab.content.type === HOST_ROUTE) return;
    e.preventDefault();
    onKeyClose(current);
    return;
  }
  if (onMenu && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) {
    e.preventDefault();
    onMenu(current, e.target as HTMLElement);
    return;
  }
  const move = onMoveKey ? moveKeyOf(e) : null;
  if (move) {
    e.preventDefault();
    onMoveKey!(current, move);
    return;
  }
  const next = tabForKey(tabs.map((x) => x.id), current, e.key);
  if (!next) return;
  e.preventDefault();
  onKeyActivate(next);
}

/**
 * Tells the content of an island that its hidden header is out over it, the way
 * a popup above it does: the desktop's native browser view, painted above the
 * whole DOM, would cover the title and the buttons.
 */
function UnderHiddenHeader({ islandId, reveal, hides, children }: {
  islandId: string;
  reveal: IslandReveal | null;
  hides: boolean;
  children: ReactNode;
}): ReactElement {
  const underPopup = useIslandUnderPopup();
  const shown = useIslandRevealed(reveal, islandId);
  return <IslandUnderPopupContext.Provider value={underPopup || (hides && shown)}>{children}</IslandUnderPopupContext.Provider>;
}

/**
 * What an island is painted on: its fill, its edge and its frost, as its shown
 * tab was asked to look (`tab-look.ts`). Its content is a sibling, laid over.
 */
function IslandPlate({ leaf, popup, bordered, style, onFocusIsland, children }: {
  leaf: IslandLeaf;
  popup: 'pinned' | 'view' | undefined;
  /** Whether a popup nobody restyled has a line around it. */
  bordered: boolean;
  style: CSSProperties;
  onFocusIsland: () => void;
  children: ReactNode;
}): ReactElement {
  const own = useTabLooks().own(leaf.tabs.find((tab) => tab.id === leaf.active) ?? leaf.tabs[0]!);
  const look = shownLook(own, popup !== undefined);
  const ring = own.borderless === false || (popup !== undefined && bordered && !look.borderless);
  return (
    <div
      data-island={leaf.id}
      data-island-float={popup}
      data-borderless={look.borderless || undefined}
      data-transparent={look.transparent || undefined}
      {...(popup ? BESIDE_SETTINGS : {})}
      // The island's own glass (its menu); absent, it follows <html>'s.
      data-glass-scope={leaf.glassScope}
      className={cn(
        'timon-island absolute flex flex-col',
        popup && !look.borderless && 'shadow-elev-2',
        ring && 'ring-1 ring-border',
        // Over another content, a popup with no fill at all could not be read.
        look.transparent && (popup ? 'bg-background/50 backdrop-blur-md' : 'bg-transparent'),
      )}
      style={style}
      onPointerDownCapture={onFocusIsland}
    >
      {!look.transparent && <IslandGlassScopeProvider value={leaf.glassScope ?? null}><GlassClear /></IslandGlassScopeProvider>}
      {children}
    </div>
  );
}

/** What a tab says of itself goes by its widget, or by the zone of the side column it shows. */
const aboutKeyOf = (tab: IslandTab): string | null => widgetOfTab(tab) ?? columnOf(tab);

/** The "Column" a tab shows: the widget, or a side column of a chat, moved out of it. */
const columnKeyOf = (tab: IslandTab | undefined): string | null => {
  const key = tab ? aboutKeyOf(tab) : null;
  return key !== null && (isColumnWidget(key) || isChatZone(key)) ? key : null;
};

/** The "Column" that is all a tile shows: it has a bar of commands, and no header. */
const columnAlone = (leaf: IslandLeaf): string | null => (leaf.tabs.length === 1 ? columnKeyOf(leaf.tabs[0]) : null);

/** The place of the bar of a "Column", at the top of its tile, over the room its content makes for it. */
function ColumnBar({ widget, islandId, rect, style, onFocusIsland, children }: {
  widget: string;
  islandId: string;
  rect: Rect;
  style: CSSProperties;
  onFocusIsland: () => void;
  children: ReactNode;
}): ReactElement {
  const shown = useColumnBarShown(widget);
  return (
    <div
      data-island-header={islandId}
      data-column-bar={widget}
      {...(style.zIndex !== undefined ? BESIDE_SETTINGS : {})}
      {...columnBarHover(widget)}
      {...columnFocus(widget)}
      className={cn('absolute z-[5]', columnBarClasses(shown))}
      style={{ ...rectStyle(rect), ...CONFINED_VARS, height: HEADER_PX, ...style }}
      onPointerDownCapture={onFocusIsland}
    >
      {children}
    </div>
  );
}

/** The frame of a tile: lower than its place when it holds a "Column", whose dashes are above it, whatever tab is in front. */
const plateOf = (leaf: IslandLeaf, rect: Rect): Rect => (leaf.tabs.some((tab) => columnKeyOf(tab) !== null)
  ? { ...rect, y: rect.y + COLUMN_STRIP_PX, height: Math.max(0, rect.height - COLUMN_STRIP_PX) }
  : rect);

/** Where a tile's "Column" draws its dashes (`column-strip.ts`). Placed by `style`; without it, in the flow. */
function ColumnStripPlace({ leaf, popup, style, onFocusIsland }: {
  leaf: IslandLeaf;
  popup: boolean;
  style?: CSSProperties;
  onFocusIsland?: () => void;
}): ReactElement {
  const place = useRef<HTMLDivElement>(null);
  const shown = columnKeyOf(leaf.tabs.find((tab) => tab.id === leaf.active));
  useLayoutEffect(() => (place.current && shown !== null ? holdColumnStrip(shown, place.current) : undefined), [shown]);
  return (
    <div
      ref={place}
      data-island-strip={leaf.id}
      data-column-popup={popup || undefined}
      {...(popup ? BESIDE_SETTINGS : {})}
      data-glass-scope={leaf.glassScope}
      className={cn('group/strip', style ? 'pointer-events-none absolute' : 'shrink-0')}
      style={{ height: COLUMN_STRIP_PX, ...style }}
      onClickCapture={onFocusIsland}
    />
  );
}

/** The mark of a widget that has a problem to tell (`useWidgetAbout`), on its tab or its title. */
function TabProblem({ tab, onOpen, className }: { tab: IslandTab; onOpen?: React.MouseEventHandler<HTMLButtonElement>; className?: string }): ReactElement {
  return <TileProblemMark about={useIslandAbout(aboutKeyOf(tab))} onOpen={onOpen} className={className} />;
}

/**
 * The header of an island that hides it: over the content, whose place does not
 * move, and seen with the pointer on the island's top edge, the keyboard in it,
 * a long press on the island, or its menu open. Under the popups and gutters.
 */
function HiddenIslandHeader({ islandId, tab, rect, reveal, wanted, onFocusIsland, children }: {
  islandId: string;
  /** The tab it shows. */
  tab: IslandTab | undefined;
  rect: Rect;
  reveal: IslandReveal | null;
  wanted: boolean;
  onFocusIsland: () => void;
  children: ReactNode;
}): ReactElement {
  const shown = useIslandRevealed(reveal, islandId) || wanted;
  // The keyboard shows it by CSS alone: said too, for what lies under it.
  useEffect(() => () => { if (reveal?.kept() === islandId) reveal.keep(null); }, [reveal, islandId]);
  return (
    <div
      data-island-header={islandId}
      {...revealZone(islandId)}
      className="pointer-events-none absolute z-[5]"
      style={{ ...rectStyle(rect), ...CONFINED_VARS, height: HEADER_PX }}
      onPointerDownCapture={onFocusIsland}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) reveal?.keep(islandId); }}
      // Gone into the header's own menu, the focus has not left it.
      onBlur={(e) => { if (!e.currentTarget.querySelector('[data-tile-menu-open]')) reveal?.keep(null); }}
    >
      <div aria-hidden data-island-header-edge="" className="pointer-events-auto absolute inset-x-0 top-0" style={{ height: HEADER_EDGE_PX }} />
      {/* The header is away, what is wrong is not: pointed at, it brings the header back. */}
      {!shown && tab && <TabProblem tab={tab} className="pointer-events-auto absolute right-2 top-2 rounded bg-card p-0.5" />}
      <div
        data-island-header-bar=""
        className={cn(
          'relative rounded-t-[var(--timon-island-radius)] bg-popover shadow-elev-2',
          revealClasses(true, shown),
          // The frame around it lets the pointer through, and that is inherited:
          // without this the pointer falls on the content, which hides the bar.
          shown && 'pointer-events-auto',
          'has-[[aria-haspopup][aria-expanded=true]]:pointer-events-auto has-[[aria-haspopup][aria-expanded=true]]:opacity-100',
        )}
      >
        {children}
      </div>
    </div>
  );
}

function IslandHeader({
  leaf,
  types,
  reveal,
  titleOf,
  onActivate,
  onClose,
  onKeyActivate,
  onKeyClose,
  onDragTab,
  onMoveWindow,
  dockHint,
  onMove,
  canMoveIsland,
  onNewTab,
  floating,
  pinned,
  onPopup,
  onDock,
  onPin,
  onMinimize,
  onCloseIsland,
  onGlassScope,
  headerHidden,
  onHideHeader,
  onLook,
  routeAgent,
  column,
}: {
  /** The "Column" this is the bar of: its "+" in place of a title. */
  column: string | null;
  leaf: IslandLeaf;
  types: ReadonlyMap<string, IslandContentType>;
  /** The controls at its right end hide at rest; `null`, or on a popup: they always show. */
  reveal: IslandReveal | null;
  titleOf: (tab: IslandTab) => string;
  onActivate: (tabId: TabId) => void;
  /** A close the user asked for; `before` runs once no content vetoed it. */
  onClose: (tabId: TabId, before?: () => void) => void;
  onKeyActivate: (tabId: TabId) => void;
  onKeyClose: (tabId: TabId) => void;
  /** Set while tabs and islands may be dragged (§6). */
  onDragTab?: (e: React.DragEvent, tab: IslandTab) => void;
  /** The island's handle pressed: it moves like a window (§12). */
  onMoveWindow?: (e: React.PointerEvent<HTMLElement>, leafId: string) => void;
  /** Said beside the title while this popup is dragged. */
  dockHint: IslandWindowMove['hint'];
  /** The keyboard's "Move…" (§11), keys M / Shift+M on a tab; absent while nothing may move. */
  onMove?: (source: IslandDragSource) => void;
  canMoveIsland: boolean;
  /** The "+" of a type that makes its own tabs (`newTab`): asked with the shown tab. */
  onNewTab?: (tab: IslandTab) => void;
  /** A popup: it docks, and it can be kept everywhere (§12). */
  floating?: boolean;
  pinned?: boolean;
  onPopup?: (tabId: TabId) => void;
  onDock?: () => void;
  onPin?: () => void;
  /** Folds the popup into its tab in the corner, beside its close; absent for a docked island. */
  onMinimize?: () => void;
  /** A popup's own close, at its right end like a window's. */
  onCloseIsland?: () => void;
  /** Where this island's glass sits; `null` follows the Appearance setting. */
  onGlassScope?: (scope: GlassScope | null) => void;
  /** This whole header hides at rest (`HiddenIslandHeader`). */
  headerHidden?: boolean;
  /** Absent where a header may not hide: a popup, the page's island. */
  onHideHeader?: (hidden: boolean) => void;
  /** What a tab looks like, changed from its menu (`tab-look.ts`). */
  onLook?: (tabId: TabId, patch: TabLook) => void;
  /** The agent the page is the chat of: the route's tab wears its avatar. */
  routeAgent?: string;
}): ReactElement {
  const active = leaf.tabs.find((tab) => tab.id === leaf.active) ?? leaf.tabs[0]!;
  const detach = active.content.type === HOST_ROUTE ? undefined : types.get(active.content.type)?.options.detach;
  const single = leaf.tabs.length === 1;
  // The menu is the header's, and also each tab's context menu: it then
  // speaks of that tab rather than the active one.
  const [menuTabId, setMenuTabId] = useState<TabId | null>(null);
  const menu = useTileMenu(() => setMenuTabId(null));
  const menuOpen = menu.open;
  // The pointer is then on the menu, off the header: a hidden one stays out all the same.
  useEffect(() => {
    if (!reveal || !headerHidden || !menuOpen) return undefined;
    reveal.keep(leaf.id);
    return () => { reveal.keep(null); };
  }, [reveal, headerHidden, menuOpen, leaf.id]);
  const revealed = useIslandRevealed(reveal, leaf.id);
  useColumnBarHost(column, menuOpen);
  const menuTab =leaf.tabs.find((tab) => tab.id === menuTabId) ?? active;
  const openMenuFor = onMove ? (tabId: TabId, anchor: HTMLElement) => {
    setMenuTabId(tabId);
    if (single) menu.openFromButton();
    else menu.openFromAnchor(anchor);
  } : undefined;
  const canMoveTab = !single || canMoveIsland;
  const onMoveKey = onMove ? (tabId: TabId, what: 'tab' | 'island') => {
    if (what === 'island' ? canMoveIsland : canMoveTab) onMove(what === 'island' ? { kind: 'island', islandId: leaf.id } : { kind: 'tab', tabId });
  } : undefined;
  const dragHint = t(floating ? 'islands.drag.popup' : 'islands.drag.island');
  const moveKeys = onMove ? t('islands.move.keys') : undefined;
  // A popup docks with Shift only: its tooltip says so before the drag, `dockHint` during it.
  const moveHint = floating && onMoveWindow ? [dragHint, moveKeys].filter(Boolean).join('\n') : moveKeys;
  // A single title is what the island is moved by: it says so, docked or not.
  const titleHint = onMoveWindow ? [dragHint, moveKeys].filter(Boolean).join('\n') : moveKeys;
  // With the glass on, every island's menu says where its glass sits.
  const glassOn = useGlassScope() !== null;
  const looks = useTabLooks();
  const host = useOptionalWidgetHost();
  // Anywhere on the header: about the tab under the pointer, else the shown one.
  const onHeaderContextMenu = onMove ? (e: ReactMouseEvent<HTMLElement>) => {
    // The menu itself bubbles through here, from its portal.
    if (!(e.target instanceof Element) || !e.currentTarget.contains(e.target)) return;
    const id = e.target.closest<HTMLElement>('[data-island-tab-handle]')?.dataset.islandTabHandle;
    const tab = leaf.tabs.find((x) => x.id === id) ?? active;
    e.preventDefault();
    setMenuTabId(tab.id);
    menu.openAt({ x: e.clientX, y: e.clientY });
  } : undefined;
  const menuIsRoute = menuTab.content.type === HOST_ROUTE;
  const menuDetach = !menuIsRoute ? types.get(menuTab.content.type)?.options.detach : undefined;
  const menuLook = shownLook(looks.own(menuTab), floating === true);
  // A widget lent by a zone goes back to it when closed: taking it out for good is another entry.
  const menuCard = lentCardOf(menuTab);
  const menuAbout = useIslandAbout(aboutKeyOf(menuTab));
  const menuItems = onMove ? (
    <TileMenuItems
      title={titleOf(menuTab)}
      about={menuAbout}
      extra={[
        ...menuAbout?.actions ?? [],
        // A docked header keeps the menu and the close button only: what else it could do is here.
        ...((!single || !floating) && menuDetach ? [{
          key: 'detach', label: t('islands.detach'), icon: <ExternalLink className="size-4" aria-hidden />,
          onSelect: () => onClose(menuTab.id, () => menuDetach(menuTab.content.params)),
        }] : []),
        // A popup alone is moved by hand, or by M on its title: its menu has no "Move…".
        ...((!single || !floating) && canMoveIsland ? [{
          key: 'move-island', label: t('islands.move.island'), icon: <Move className="size-4" aria-hidden />,
          onSelect: () => onMove({ kind: 'island', islandId: leaf.id }),
        }] : []),
      ]}
      onPopup={onPopup && !floating && !menuIsRoute ? () => onPopup(menuTab.id) : undefined}
      onDock={floating ? onDock : undefined}
      onPin={floating ? onPin : undefined}
      pinned={pinned}
      onMinimize={onMinimize}
      glass={glassOn && onGlassScope ? { value: leaf.glassScope ?? null, onChange: onGlassScope } : undefined}
      header={onHideHeader ? { hidden: headerHidden === true, onChange: onHideHeader } : undefined}
      appearance={onLook ? {
        borderless: menuLook.borderless,
        transparent: menuLook.transparent,
        ...(single && column === null ? { untitled: menuLook.untitled } : {}),
        onChange: (patch) => { if (!looks.writeCard(menuTab, patch)) onLook(menuTab.id, patch); },
      } : undefined}
      onClose={menuIsRoute ? undefined : () => onClose(menuTab.id)}
      closeGroup={!single && onCloseIsland ? { label: t(floating ? 'islands.popup.close' : 'islands.closeIsland'), onSelect: onCloseIsland } : undefined}
      onDelete={menuCard !== null && host?.placement(menuCard) ? () => onClose(menuTab.id, () => host.onRemove(menuCard)) : undefined}
    />
  ) : undefined;
  const closeLabel = leaf.tabs.every((tab) => columnOf(tab) !== null) ? t('islands.pageColumn.home')
    : column !== null && !floating ? t('islands.closeTab', { title: titleOf(menuTab) }) : t('islands.popup.close');
  // Right after the last tab, not at the far end of the bar: it adds to that row.
  const newTabButton = onNewTab && active.content.type !== HOST_ROUTE && types.get(active.content.type)?.options.newTab ? (
    <button
      type="button"
      aria-label={t('islands.newTab')}
      title={t('islands.newTab')}
      onClick={() => onNewTab(active)}
      // Inside the window handle of a single tab: a click is not a move.
      onPointerDown={(e) => e.stopPropagation()}
      className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      <Plus className="size-3.5" />
    </button>
  ) : null;
  return (
    <TileHeader
      zone={leaf.id}
      revealed={revealed}
      hides={reveal !== null && !floating}
      menu={menu}
      menuLabel={t('widgets.settingsFor', { title: titleOf(menuTab) })}
      menuItems={menuItems}
      menuButton={single}
      onContextMenu={onHeaderContextMenu}
      // A stack has no title to take it by: the free room of its header moves the whole island, never a tab.
      onPointerDown={!single && onMoveWindow ? (e) => {
        // The menu bubbles through here too, from its portal.
        if (!(e.target instanceof Element) || !e.currentTarget.contains(e.target) || e.target.closest('[data-tile-tab]')) return;
        onMoveWindow(e, leaf.id);
      } : undefined}
      className={!single && onMoveWindow ? 'cursor-move touch-none select-none' : undefined}
      dockHint={dockHint}
      buttons={single && detach && (floating || !menuItems) && (
        <button
          type="button"
          aria-label={t('islands.detach')}
          title={t('islands.detach')}
          onClick={() => { onClose(active.id, () => detach(active.content.params)); }}
          className={TILE_BUTTON}
        >
          <ExternalLink className="size-3.5" />
        </button>
      )}
      onMinimize={single ? onMinimize : undefined}
      onClose={single ? onCloseIsland : undefined}
      closeLabel={closeLabel}
    >
      {single ? (
        <div
          className={cn('flex min-w-0 flex-1 items-center gap-1.5 self-stretch pl-0 outline-none', onMoveWindow && 'cursor-move touch-none select-none')}
          data-island-tab-handle={active.id}
          // Reached by the focus key (F6), not by Tab: it is a title.
          tabIndex={-1}
          // The island's handle: the whole island moved like a window (§12).
          onPointerDown={onMoveWindow ? (e) => onMoveWindow(e, leaf.id) : undefined}
          aria-keyshortcuts={onMove ? 'M Shift+M' : undefined}
          title={titleHint}
          onKeyDown={openMenuFor ? (e) => {
            if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); openMenuFor(active.id, e.currentTarget); return; }
            const move = moveKeyOf(e);
            if (move && onMoveKey) { e.preventDefault(); onMoveKey(active.id, move); }
          } : undefined}
        >
          {column !== null ? <ColumnAddButton actions={menuAbout?.actions} /> : <TabGlyph tab={active} types={types} routeAgent={routeAgent} />}
          <TileTitle hidden={column !== null || shownLook(looks.own(active), floating === true).untitled}>{titleOf(active)}</TileTitle>
          <TabProblem tab={active} onOpen={menuItems && menu.openFromButton} />
          {active.content.type !== HOST_ROUTE && !onCloseIsland && (
            <CloseTabButton title={titleOf(active)} onClick={() => onClose(active.id)} />
          )}
          {newTabButton}
        </div>
      ) : (
        <TileTabStrip
          active={leaf.active}
          aria-label={t('islands.tabs')}
          onKeyDown={(e) => tabBarKeyDown(e, leaf.tabs, onKeyActivate, onKeyClose, openMenuFor, onMoveKey)}
        >
          {leaf.tabs.map((tab) => {
            const title = titleOf(tab);
            return (
              <TileTab
                key={tab.id}
                data-island-tab-handle={tab.id}
                selected={tab.id === leaf.active}
                label={title}
                close={tab.content.type !== HOST_ROUTE ? { onClick: () => onClose(tab.id) } : undefined}
                draggable={!!onDragTab}
                onDragStart={onDragTab ? (e) => onDragTab(e, tab) : undefined}
                button={{
                  className: onDragTab ? 'cursor-move' : undefined,
                  'aria-keyshortcuts': onMove ? 'M Shift+M' : undefined,
                  title: moveHint,
                  onClick: () => onActivate(tab.id),
                }}
              >
                <TabGlyph tab={tab} types={types} routeAgent={routeAgent} />
                <span data-tab-title="">{title}</span>
                <TabProblem tab={tab} />
              </TileTab>
            );
          })}
          {newTabButton}
        </TileTabStrip>
      )}
    </TileHeader>
  );
}

/**
 * The folded popups, one tab each in the bottom-right corner, above the
 * chrome: the workspace is `isolate`, so they are carried to `<body>`. A click
 * (or Enter) brings the popup back where it was.
 */
function MinimizedPopups({
  tree,
  settingsOpen,
  titleOf,
  onRestore,
}: {
  tree: IslandTree;
  settingsOpen: boolean;
  titleOf: (tab: IslandTab) => string;
  onRestore: (leafId: string) => void;
}): ReactElement {
  const folded = (tree.floats ?? []).filter((f) => f.minimized === true);
  return (
    <div
      role="group"
      aria-label={t('islands.popup.minimized')}
      data-island-minimized-group=""
      {...BESIDE_SETTINGS}
      // Over Settings while it is open: a popup folded there must come back.
      className={cn('fixed bottom-4 right-4', settingsOpen ? 'z-[51]' : 'z-40', 'flex flex-col items-end gap-2')}
    >
      {folded.map(({ leaf }) => {
        const active = leaf.tabs.find((tab) => tab.id === leaf.active) ?? leaf.tabs[0]!;
        const title = titleOf(active);
        return (
          <button
            key={leaf.id}
            type="button"
            data-island-minimized={leaf.id}
            onClick={() => onRestore(leaf.id)}
            aria-label={t('islands.popup.restore', { title })}
            title={t('islands.popup.restore', { title })}
            className="flex max-w-60 items-center gap-2 rounded-full bg-card px-3 py-2 text-xs font-medium text-card-foreground shadow-elev-2 ring-1 ring-border transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <AppWindow className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{title}</span>
            {leaf.tabs.length > 1 && <span className="tabular-nums text-muted-foreground">{leaf.tabs.length}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** The eight handles of a popup, straddling its border so they never cover its content. */
const FLOAT_RESIZE_HANDLES: { key: string; edges: FloatEdges; className: string }[] = [
  { key: 'n', edges: { n: true }, className: 'inset-x-3 -top-1 h-2 cursor-ns-resize' },
  { key: 's', edges: { s: true }, className: 'inset-x-3 -bottom-1 h-2 cursor-ns-resize' },
  { key: 'w', edges: { w: true }, className: 'inset-y-3 -left-1 w-2 cursor-ew-resize' },
  { key: 'e', edges: { e: true }, className: 'inset-y-3 -right-1 w-2 cursor-ew-resize' },
  { key: 'nw', edges: { n: true, w: true }, className: '-left-1 -top-1 size-4 cursor-nwse-resize' },
  { key: 'ne', edges: { n: true, e: true }, className: '-right-1 -top-1 size-4 cursor-nesw-resize' },
  { key: 'sw', edges: { s: true, w: true }, className: '-bottom-1 -left-1 size-4 cursor-nesw-resize' },
  { key: 'se', edges: { s: true, e: true }, className: '-bottom-1 -right-1 size-4 cursor-nwse-resize' },
];

/**
 * The edges and corners of a popup: dragging one resizes it, the opposite
 * sides staying put. A frame of its own above the popup's content (which is
 * painted over its chassis), so the handles stay reachable. `box` turns the
 * pointer's pixels into the fractions the model stores.
 */
function FloatResizeFrame({
  rect,
  at,
  zIndex,
  shift,
  box,
  onResize,
}: {
  /** The popup's place in the model (fractions). */
  rect: Rect;
  /** The same, on screen (pixels of the workspace). */
  at: Rect;
  zIndex: number | undefined;
  /** Follows the popup carried past the workspace's edge. */
  shift: CSSProperties;
  box: Box;
  onResize: (next: Rect, persist: boolean) => void;
}): ReactElement {
  const start = useRef<{ x: number; y: number; rect: Rect; edges: FloatEdges } | null>(null);
  const move = (e: ReactPointerEvent<HTMLDivElement>, persist: boolean) => {
    const from = start.current;
    if (!from || box.width <= 0 || box.height <= 0) return;
    onResize(resizeFloatRect(from.rect, from.edges, (e.clientX - from.x) / box.width, (e.clientY - from.y) / box.height), persist);
  };
  const end = (e: ReactPointerEvent<HTMLDivElement>, persist: boolean) => {
    if (!start.current) return;
    move(e, persist);
    start.current = null;
    setIslandWindowMoving(false);
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  return (
    <div data-island-float-resize="" {...BESIDE_SETTINGS} className="pointer-events-none absolute" style={{ ...rectStyle(at), zIndex, ...shift }}>
      {FLOAT_RESIZE_HANDLES.map(({ key, edges, className }) => (
        <div
          key={key}
          data-island-float-resize-handle={key}
          aria-hidden
          title={t('islands.resize')}
          className={cn('pointer-events-auto absolute touch-none', className)}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.setPointerCapture?.(e.pointerId);
            start.current = { x: e.clientX, y: e.clientY, rect, edges };
            // The native browser view, above the DOM, would swallow the pointer on its way.
            setIslandWindowMoving(true);
          }}
          onPointerMove={(e) => move(e, false)}
          onPointerUp={(e) => end(e, true)}
          onPointerCancel={(e) => end(e, true)}
        />
      ))}
    </div>
  );
}

/**
 * What says, at the left of a tab, which kind of island it is: the type's own
 * drawing (`tabIcon` — an agent's chat wears its avatar — or `icon`), the
 * page's, or a generic window for a type that declares none.
 */
function TabGlyph({ tab, types, routeAgent }: { tab: IslandTab; types: ReadonlyMap<string, IslandContentType>; routeAgent?: string }): ReactElement | null {
  const cls = 'size-4 shrink-0 text-muted-foreground';
  // The page's island is told by what it cannot do (no close, no fold), not by a picto;
  // only an agent's chat page wears that agent's avatar.
  if (tab.content.type === HOST_ROUTE) return routeAgent ? <ChatTabIcon params={{ agent: routeAgent }} className={cls} /> : null;
  // The widget's own drawing, never the content type's: one shared by every card
  // says nothing, and reads as a second handle beside the grip.
  if (tab.content.type === WIDGET_CARD_TYPE) return <WidgetGlyph widget={tab.content.params.widget} className={cls} />;
  const options = types.get(tab.content.type)?.options;
  if (options?.tabIcon) {
    const Icon = options.tabIcon;
    return <Icon params={tab.content.params} className={cls} />;
  }
  if (options?.icon) return <Picto icon={options.icon} className={cls} />;
  return <AppWindow aria-hidden className={cls} />;
}

function WidgetGlyph({ widget, className }: { widget: unknown; className: string }): ReactElement | null {
  const { lookup } = useWidgetCatalog();
  const icon = typeof widget === 'string' ? lookup(widget)?.icon : undefined;
  return icon ? <Picto icon={icon} className={className} /> : null;
}

function CloseTabButton({ title, onClick, tabIndex }: { title: string; onClick: () => void; tabIndex?: number }): ReactElement {
  return (
    <button
      type="button"
      aria-label={t('islands.closeTab', { title })}
      title={t('islands.closeTab', { title })}
      onClick={onClick}
      tabIndex={tabIndex}
      className="shrink-0 rounded p-0.5 opacity-60 hover:bg-muted hover:opacity-100"
    >
      <X className="size-3" />
    </button>
  );
}

/**
 * french-ok: §12 is quoted by its heading in the French maintainers' note.
 * The narrow (or too small) rendering's header: every tab of every island in
 * one row. It keeps the gestures of an island's header that still mean
 * something when only one content shows (§12, "Un seul en-tête") — close,
 * Detach, the tab menu (right click, Menu key, the arrow in the phone list) and
 * dragging a tab to reorder it, with its keyboard twin in the menu. A tab only
 * moves within its own island: the shape of the tree is the desktop's and is
 * never rewritten from here (§10). There is no drop layer: no island is
 * painted to split or to float over. Below 768 px nothing is draggable (§10).
 */
function StackPicker({
  sheet,
  reveal,
  tabs,
  shown,
  titleOf,
  detachOf,
  onActivate,
  onClose,
  onKeyActivate,
  onKeyClose,
  onReorder,
  islandOf,
  canDrag,
  glassOf,
  onGlassScope,
}: {
  /** In the sheet of a phone's top bar: one tab per line. */
  sheet: boolean;
  /** The buttons of the tabs hide at rest; `null`: they always show. */
  reveal: IslandReveal | null;
  tabs: readonly IslandTab[];
  shown: TabId;
  titleOf: (tab: IslandTab) => string;
  /** The "Detach" of a tab's content type, if it has one: stacked, no header offers it otherwise. */
  detachOf: (tab: IslandTab) => ((params: IslandTab['content']['params']) => void) | undefined;
  onActivate: (tabId: TabId) => void;
  onClose: (tabId: TabId, before?: () => void) => void;
  onKeyActivate: (tabId: TabId) => void;
  onKeyClose: (tabId: TabId) => void;
  /** Puts `tabId` before (or after) `target`, a tab of the same island. */
  onReorder: (tabId: TabId, target: TabId, after?: boolean) => void;
  islandOf: (tabId: TabId) => string | undefined;
  /** Too small but wide: a pointer that drags. Narrow: a touch screen, nothing is draggable (§10). */
  canDrag: boolean;
  /** The glass an island chose; `null` follows the Appearance setting. */
  glassOf: (leafId: string) => GlassScope | null;
  /** Stacked, no island header offers its Glass menu: the tab's menu does, for the tab's island. */
  onGlassScope: (leafId: string, scope: GlassScope | null) => void;
}): ReactElement {
  const [menuTabId, setMenuTabId] = useState<TabId | null>(null);
  const menu = useTileMenu(() => setMenuTabId(null));
  const showMenu = (tabId: TabId, anchor: HTMLElement) => {
    setMenuTabId(tabId);
    menu.openFromAnchor(anchor);
  };
  const [dragged, setDragged] = useState<TabId | null>(null);
  const [over, setOver] = useState<TabId | null>(null);
  const menuTab = tabs.find((tab) => tab.id === menuTabId) ?? null;
  const menuAbout = useIslandAbout(menuTab && aboutKeyOf(menuTab));
  const step = (tab: IslandTab, delta: -1 | 1): (() => void) | undefined => {
    const neighbour = tabs[tabs.findIndex((x) => x.id === tab.id) + delta];
    return neighbour && islandOf(neighbour.id) === islandOf(tab.id) ? () => onReorder(tab.id, neighbour.id, delta > 0) : undefined;
  };
  const accepts = (tabId: TabId): boolean => dragged !== null && dragged !== tabId && islandOf(dragged) === islandOf(tabId);
  const menuDetach = menuTab ? detachOf(menuTab) : undefined;
  const earlier = menuTab ? step(menuTab, -1) : undefined;
  const later = menuTab ? step(menuTab, 1) : undefined;
  const glassOn = useGlassScope() !== null;
  const menuIsland = menuTab ? islandOf(menuTab.id) : undefined;
  const revealed = useIslandRevealed(reveal, STACK_REVEAL);
  const controls = revealClasses(reveal !== null, revealed || menuTab !== null);
  const keys = (e: ReactKeyboardEvent<HTMLDivElement>) => tabBarKeyDown(e, tabs, onKeyActivate, onKeyClose, showMenu);
  const showPickerButtons = sheet || tabs.length === 1;
  const pills = tabs.map((tab) => {
    const selected = tab.id === shown;
    const detach = selected ? detachOf(tab) : undefined;
    const title = titleOf(tab);
    return (
      <TileTab
        key={tab.id}
        data-island-tab-handle={tab.id}
        label={title}
        selected={selected}
        vertical={sheet}
        close={tab.content.type !== HOST_ROUTE ? { onClick: () => onClose(tab.id) } : undefined}
        button={{ onClick: () => onActivate(tab.id) }}
        data-stack-drop={over === tab.id && accepts(tab.id) ? '' : undefined}
        draggable={canDrag || undefined}
        onDragStart={canDrag ? (e) => {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', title);
          setDragged(tab.id);
        } : undefined}
        onDragEnd={() => { setDragged(null); setOver(null); }}
        onDragOver={(e) => {
          if (!accepts(tab.id)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (over !== tab.id) setOver(tab.id);
        }}
        onDragLeave={() => { if (over === tab.id) setOver(null); }}
        onDrop={(e) => {
          if (!dragged || !accepts(tab.id)) return;
          e.preventDefault();
          const { left, width } = e.currentTarget.getBoundingClientRect();
          onReorder(dragged, tab.id, e.clientX > left + width / 2);
          setDragged(null);
          setOver(null);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuTabId(tab.id);
          menu.openAt({ x: e.clientX, y: e.clientY });
        }}
        className={cn(sheet && 'min-w-max rounded-lg', over === tab.id && accepts(tab.id) && 'ring-2 ring-primary')}
        trailing={<>
          <TabProblem tab={tab} onOpen={(event) => showMenu(tab.id, event.currentTarget)} />
          {showPickerButtons && <span className={cn('flex shrink-0 items-center gap-1 empty:hidden', controls)}>
            {detach && (
              <button
                type="button"
                aria-label={t('islands.detach')}
                title={t('islands.detach')}
                tabIndex={-1}
                onClick={() => { onClose(tab.id, () => detach(tab.content.params)); }}
                className={TILE_BUTTON}
              >
                <ExternalLink className="size-3.5" />
              </button>
            )}
            {selected && (
              <button
                type="button"
                data-stack-menu=""
                aria-label={t('widgets.settingsFor', { title })}
                title={t('widgets.settingsFor', { title })}
                tabIndex={-1}
                onClick={(event) => showMenu(tab.id, event.currentTarget)}
                className={TILE_BUTTON}
              >
                <ChevronDown className="size-3.5" />
              </button>
            )}
          </span>}
        </>}
      >
        <span data-tab-title="">{title}</span>
      </TileTab>
    );
  });
  return (
    <div {...revealZone(STACK_REVEAL)} className={sheet ? undefined : 'flex shrink-0 px-1.5'} style={sheet ? undefined : { height: PICKER_PX }}>
      {sheet ? (
        <div role="tablist" aria-label={t('islands.tabs')} aria-orientation="vertical" className="flex flex-col gap-1 overflow-x-auto" onKeyDown={keys}>{pills}</div>
      ) : (
        <TileTabStrip active={shown} aria-label={t('islands.tabs')} onKeyDown={keys}>{pills}</TileTabStrip>
      )}
      {menuTab && (
        <TilePointerMenu menu={menu} modal={false}>
          <TileMenuItems
            title={titleOf(menuTab)}
            about={menuAbout}
            extra={[
              ...menuAbout?.actions ?? [],
              ...(earlier ? [{ key: 'earlier', label: t('islands.stack.earlier', { title: titleOf(menuTab) }), icon: <ChevronLeft className="size-4" aria-hidden />, onSelect: earlier }] : []),
              ...(later ? [{ key: 'later', label: t('islands.stack.later', { title: titleOf(menuTab) }), icon: <ChevronRight className="size-4" aria-hidden />, onSelect: later }] : []),
              ...(menuDetach ? [{
                key: 'detach', label: t('islands.detach'), icon: <ExternalLink className="size-4" aria-hidden />,
                onSelect: () => onClose(menuTab.id, () => menuDetach(menuTab.content.params)),
              }] : []),
            ]}
            glass={glassOn && menuIsland ? { value: glassOf(menuIsland), onChange: (scope) => { onGlassScope(menuIsland, scope); } } : undefined}
            // No Appearance: a single content fills the screen, with no edge nor plate of its own to change.
            onClose={menuTab.content.type !== HOST_ROUTE ? () => onClose(menuTab.id) : undefined}
          />
        </TilePointerMenu>
      )}
    </div>
  );
}

/** Lives with the preset rule (`lib/island-presets.ts`), which a lib must reach without this component. */
export { ISLANDS_SUFFIX };

/** The docked islands and their sizes, as text. Rounded: each read normalises the shares, which moves their last digits. */
const shapeOf = (tree: IslandTree): string =>
  JSON.stringify(tree.root, (_key, value: unknown) => (typeof value === 'number' ? Math.round(value * 1e6) : value));

/**
 * The workspace of the view on screen, stored per account, view and project
 * under `<workspaceKey>.islands`. The default tree is never stored: going back
 * to it hands `null` to `useStoredLayout`, which erases the row (a `DELETE`) —
 * the daemon refuses to store `null` itself.
 */
export function IslandWorkspace({ board = null, sideColumnsWidth, sideColumnsGap = DEFAULT_GAP, ...props }: Omit<IslandWorkspaceViewProps, 'tree' | 'onTree' | 'announce' | 'routeTitle' | 'viewKey' | 'board'> & {
  /** The view's page is a board: its cards are islands of this workspace. */
  board?: IslandBoard | null;
  /** The room the chat's old columns had, without the window chrome. */
  sideColumnsWidth?: number;
  sideColumnsGap?: number;
}): ReactElement {
  const { key, owner, previousKey, previousOwner } = useWorkspaceLayout();
  const pathname = usePathname();
  // What an agent's `islands_get` lists, and its `islands_propose` is checked against.
  usePublishIslandSnapshot(owner, useIslandContentTypes());
  const { raw, update, ready } = useStoredLayout(
    key ? `${key}.${ISLANDS_SUFFIX}` : null,
    workspaceRowHandover(previousKey, ISLANDS_SUFFIX),
  );
  // The popups the user keeps everywhere: one row for the account, read by
  // every view, merged into the view's tree and split back before writing.
  const [pinnedScope, setPinnedScope] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!owner) { setPinnedScope(null); return; }
    void sharedPinnedIslandsScope(owner).then((scope) => { if (alive) setPinnedScope(scope); });
    return () => { alive = false; };
  }, [owner]);
  const previousPinned = usePreviousScope(previousOwner, sharedPinnedIslandsScope);
  const { raw: pinnedRaw, update: pinnedUpdate } = useStoredLayout(
    previousPinned === undefined ? null : pinnedScope,
    rowHandover(previousPinned),
  );
  const ambient = useMemo(() => readAmbient(pinnedRaw), [pinnedRaw]);
  const isBoard = board !== null;
  const legacy = useOptionalWidgetHost()?.sideColumnMigration;
  const migrate = useCallback((tree: IslandTree) => (
    sideColumnsWidth && legacy ? migrateSideColumnIslands(tree, legacy.columns, legacy.occupied, sideColumnsWidth, sideColumnsGap) : tree
  ), [sideColumnsWidth, sideColumnsGap, legacy]);
  const storedView = useMemo(() => readIslandTree(raw, { board: isBoard, workspaceKey: key }), [raw, isBoard, key]);
  const view = useMemo(() => migrate(storedView), [storedView, migrate]);
  const canAnnounce = ready && (board === null || board.ready)
    && (sideColumnsWidth === undefined || (sideColumnsWidth > 0 && legacy?.ready === true));
  const display = useMemo(() => board ? board.read(view) : view, [board, view]);
  usePublishIslandDisplay(key, raw, canAnnounce ? display : null);
  const migrateRef = useRef(migrate);
  migrateRef.current = migrate;
  const tree = useMemo(() => {
    const merged = mergeAmbient(view, ambient);
    return board ? board.read(merged) : merged;
  }, [view, ambient, board]);
  const boardRef = useRef(board);
  boardRef.current = board;
  // The last tree the user's gestures left, told apart from the next one for the cards it lost.
  const lastTree = useRef(tree);
  lastTree.current = tree;
  const ambientRef = useRef(ambient);
  ambientRef.current = ambient;
  const viewRef = useRef(view);
  viewRef.current = view;
  // A replay on an empty row starts from the same default tree as the gesture.
  const defaultView = useRef<IslandTree | null>(null);
  if (raw === null) defaultView.current = storedView;
  /**
   * Each row gets the gesture's result the first time — the tree on screen it
   * was computed from — and the gesture itself afterwards: replayed on a row
   * another window rewrote (TODO #647), on the merged tree that row makes
   * with the other one as this window holds it now. A gesture that no longer
   * applies there leaves the row as it is.
   */
  const write = useCallback((next: IslandTree, persist: boolean, replay: (tree: IslandTree) => IslandTree | null) => {
    const onBoard = boardRef.current !== null;
    const read = (merged: IslandTree) => boardRef.current?.read(merged) ?? merged;
    const split = splitAmbient(next);
    // A lone page whose island chose its glass keeps its row: nothing is
    // painted around it, but the choice outlives the other islands.
    const viewRow = (view: IslandTree) => (isDefaultIslandTree(view) && !view.sideColumnsMigrated && !(view.root.kind === 'leaf' && view.root.glassScope) ? null : view);
    const ambientRow = (pinned: AmbientIslands) => (pinned.floats.length > 0 ? pinned : null);
    let firstView = true;
    void update((stored) => {
      if (firstView) { firstView = false; return viewRow(split.view); }
      const current = stored === null && defaultView.current ? defaultView.current : readIslandTree(stored, { board: onBoard });
      const tree = replay(read(mergeAmbient(migrateRef.current(current), ambientRef.current)));
      return tree ? viewRow(splitAmbient(tree).view) : stored;
    }, persist);
    if (JSON.stringify(split.ambient) !== JSON.stringify(ambientRef.current)) {
      let firstPinned = true;
      void pinnedUpdate((stored) => {
        if (firstPinned) { firstPinned = false; return ambientRow(split.ambient); }
        const tree = replay(read(mergeAmbient(viewRef.current, readAmbient(stored))));
        return tree ? ambientRow(splitAmbient(tree).ambient) : stored;
      }, persist);
    }
  }, [update, pinnedUpdate]);
  /**
   * A gesture on a board also says which cards it shows: the ones it closed
   * leave the placements, the ones it brought in join them. A popup kept
   * everywhere belongs to the account, not to this board.
   */
  const onTree = useCallback((next: IslandTree, persist: boolean, replay: (tree: IslandTree) => IslandTree | null) => {
    write(next, persist, replay);
    const onBoard = boardRef.current;
    if (!onBoard?.ready || !persist) return;
    const before = lastTree.current;
    lastTree.current = next;
    const closed = closedCards(before, next);
    if (closed.length > 0) {
      // Undone: back where they were, unless the grid was rearranged since.
      const left = shapeOf(next);
      onBoard.removed(closed, () => {
        if (shapeOf(lastTree.current) !== left) return;
        write(before, true, (tree) => (shapeOf(tree) === left ? before : tree));
      });
    }
    const { view } = splitAmbient(next);
    onBoard.shown(boardWidgets(view), lentCards(view));
  }, [write]);

  // An arrangement of the grid recalled here comes without the board's flag:
  // its cards are placed once and the row says so, or a card taken out later
  // by other means would stay in it. A row saved while the cockpit was a page
  // of columns is not one: it is shown as a grid and left as it is until a
  // gesture, so that going back to the older version finds it untouched.
  const adopted = useRef('');
  const adopting = raw !== null && ready && board?.ready === true && view.pageless !== true && holdsGrid(view)
    ? `${key}:${JSON.stringify(raw)}` : '';
  useEffect(() => {
    if (!adopting || adopted.current === adopting) return;
    adopted.current = adopting;
    onTree(lastTree.current, true, (tree) => tree);
  }, [adopting, onTree]);
  const search = useSearchParams();
  const navLabel = pathname ? navLabelOf(pathname) : null;
  // `/chat?agent=…` is that agent's chat: its tab says who, not "Page". In a
  // split, the page's panel may keep another agent's conversation: the tab
  // names the agent it shows, as the panel reads it (TIM-0140).
  const routeAgent = pathname === '/chat' && search
    ? (routeChatOfUrl(tree, search)?.agent ?? search.get('agent')) || undefined
    : undefined;
  // `/islands/<id>` is a named arrangement's page: its tab carries that name.
  const arrangementName = useArrangementName(arrangementIdOf(pathname));
  const routeTitle = routeAgent ?? arrangementName ?? (navLabel ?? (pathname === '/chat' ? t('islands.chat.title') : undefined));
  return (
    <IslandWorkspaceView
      {...props}
      tree={tree}
      onTree={onTree}
      announce={canAnnounce}
      board={board}
      routeTitle={routeTitle}
      routeAgent={routeAgent}
      viewKey={key}
    />
  );
}
