'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { columnOfZone } from '@/components/widget-host/column-widget';
import { useWidgetCatalog } from '@/components/widget-host/use-widget-catalog';
import { useWidgetHost } from '@/components/widget-host/widget-host';
import { widgetStacks } from '@/components/widget-host/widget-layout';
import { useWorkspaceLayout } from '@/components/workspace-layout-provider';
import { useStoredLayout } from '@/hooks/use-stored-layout';
import { t } from '@/lib/i18n';
import type { IslandTree } from '@/lib/island-tree';
import { pluginsSynced, subscribePluginSync } from '@/lib/plugin-host/loader';
import { BOARD_ZONES, RIGHT_SIDEBAR, boardTree } from './cockpit-bento';
import { COCKPIT_COLUMNS_SUFFIX, readCockpitColumns } from './cockpit-columns';
import { COCKPIT_CENTER, COCKPIT_LEFT_RAIL, COCKPIT_SLOT } from './cockpit-zones';

/** What a view hands the island workspace when its page is a board of cards. */
export type IslandBoard = {
  /**
   * The placements, their widths and the plugins have all answered. Before
   * that a card still on its way would find its place taken, and push the
   * others as it lands: nothing is painted but the islands themselves.
   */
  settled: boolean;
  /** The placements can be written: a card taken out now stays out. */
  ready: boolean;
  /** The stored tree with the cards of the view in it. */
  read: (tree: IslandTree) => IslandTree;
  /** A gesture took these cards out of the grid; `undo` puts the grid back as it was. */
  removed: (widgets: readonly string[], undo: () => void) => void;
  /** These cards are in the grid: the ones no zone of the view holds yet are placed. A `lent` one keeps the place it has in a "Column". */
  shown: (widgets: Iterable<string>, lent?: readonly string[]) => void;
};

const COCKPIT_VIEW = '/';
const nothingSynced = () => false;

/** Read by what the board paints: the empty cockpit, and a card replacing itself. */
export type CockpitBoardValue = {
  settled: boolean;
  replace: (widget: string, replacement: string) => void;
  /** The name of a card: its tab says it before the card is first painted. */
  titleOf: (widget: string) => string | undefined;
};
const CockpitBoardContext = createContext<CockpitBoardValue | null>(null);
export const CockpitBoardProvider = CockpitBoardContext.Provider;
/** `null` outside the cockpit, and under a layout that hosts no island workspace. */
export const useCockpitBoardValue = (): CockpitBoardValue | null => useContext(CockpitBoardContext);

/** The cockpit's cards as the workspace's grid (`cockpit-bento.ts`); `null` on any other view. */
export function useCockpitBoard(): { board: IslandBoard; value: CockpitBoardValue } | null {
  const here = usePathname() === COCKPIT_VIEW;
  const host = useWidgetHost();
  const workspace = useWorkspaceLayout();
  // The workspace follows the route a render late: until it names this view,
  // the placements are those of the page just left.
  const current = here && workspace.view === COCKPIT_VIEW && !!workspace.key;
  const columns = useStoredLayout(current ? `${workspace.key}.${COCKPIT_COLUMNS_SUFFIX}` : null);
  const synced = useSyncExternalStore(subscribePluginSync, pluginsSynced, nothingSynced);
  const { registerZone, widgetsOf, widget, named, placement, onReplace } = host;
  const { lookup } = useWidgetCatalog();

  // No `WidgetZone` paints these zones here, and an unknown zone takes no
  // widget: the widget window and the agents would see a view without places.
  useEffect(() => {
    if (!here) return undefined;
    const labels: Record<string, string> = {
      [COCKPIT_LEFT_RAIL]: t('cockpit.board.leftRail'),
      [COCKPIT_CENTER]: t('cockpit.board.centerZone'),
      [RIGHT_SIDEBAR]: t('layout.rightWidgets'),
    };
    const disposers = BOARD_ZONES.map((id) => registerZone({
      id, slot: id === RIGHT_SIDEBAR ? id : COCKPIT_SLOT, label: labels[id] ?? t('cockpit.board.rightRail'),
    }));
    return () => { for (const dispose of disposers) dispose(); };
  }, [here, registerZone]);

  const settled = current && synced && host.known && columns.known;
  const latest = useRef(host);
  latest.current = host;
  // A card that puts another in its own place: the placements have already
  // swapped them, the grid's gesture that follows neither closes nor adds one.
  const swapped = useRef(new Set<string>());
  const board = useMemo<IslandBoard>(() => {
    const stacks = new Map(BOARD_ZONES.map((zone) => [zone, widgetStacks(widgetsOf(zone))]));
    const placed = new Set([...stacks.values()].flat(2).map((card) => card.id));
    const shares = readCockpitColumns(columns.raw);
    const inColumn = (id: string) => columnOfZone(placement(id)?.rail ?? '') !== null;
    return {
      settled,
      ready: settled && host.ready,
      read: (tree) => (settled ? boardTree(tree, {
        stacks, shares, known: (id) => widget(id) !== undefined && named(id), current: (id) => lookup(id)?.id ?? id, lent: inColumn,
      }) : tree),
      removed: (widgets, undo) => {
        for (const id of widgets) if (placed.has(id) && !swapped.current.delete(id)) latest.current.onRemove(id, undo);
      },
      shown: (widgets, lent = []) => {
        for (const id of widgets) {
          if (lent.includes(id) && inColumn(id)) continue;
          if (!placed.has(id) && widget(id) && !swapped.current.delete(id)) latest.current.onRestore(id, COCKPIT_CENTER);
        }
      },
    };
  }, [settled, host.ready, widgetsOf, widget, named, placement, lookup, columns.raw]);
  const value = useMemo<CockpitBoardValue>(() => ({
    settled,
    replace: (from, to) => { swapped.current = new Set([from, to]); onReplace(from, to); },
    titleOf: (id) => lookup(id)?.title,
  }), [settled, onReplace, lookup]);
  return here ? { board, value } : null;
}
