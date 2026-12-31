import { activeTab, isCollapsed, readColumns, secondOf, tabsOf } from '@/components/chat/chat-columns';
import { columnZoneOf, LEGACY_CHAT_COLUMN_IDS } from '@/components/widget-host/column-widget';
import type { WidgetColumn, WidgetLayout } from '@/components/widget-host/widget-layout';
import { foldIsland } from './island-slot';
import { collectLeaves, columnOf, HOST_ROUTE, layoutRects, normalizeIslandTree, WIDGET_CARD_TYPE, withIslandIds, type IslandLeaf, type IslandNode, type IslandTree } from './island-tree';

/** The chat's two columns (`COLUMNS` in `chat-rails.tsx`). */
export const CHAT_COLUMN_ZONES = ['chat.left.widget', 'chat.right.widget'] as const;

type MigratedColumn = {
  id: string;
  legacyZone: string;
  side: 'left' | 'right';
  width: number | null;
  compactWidth?: number;
  collapsed: boolean;
  tabs: { zone: string; column: WidgetColumn }[];
  front: string;
};

export function legacyChatColumns(raw: unknown): MigratedColumn[] {
  const layout = readColumns(raw, CHAT_COLUMN_ZONES);
  return layout.ordre.flatMap((zone, sideIndex) => {
    const side = sideIndex === 0 ? 'left' : 'right';
    const index = CHAT_COLUMN_ZONES.findIndex((column) => column === zone);
    const second = secondOf(layout, zone);
    const make = (legacyZone: string, zones: string[], active: string, extra: boolean): MigratedColumn => {
      const tabs = zones.map((zone, index) => {
        const name = layout.noms?.[zone];
        return { zone, column: { id: String(index + 1), ...(name ? { name } : {}) } };
      });
      return {
        id: LEGACY_CHAT_COLUMN_IDS[index + (extra ? CHAT_COLUMN_ZONES.length : 0)]!,
        legacyZone, side, tabs,
        width: layout.largeurs?.[legacyZone] ?? (extra ? 300 : null),
        collapsed: isCollapsed(layout, zone),
        front: (tabs.find(({ zone }) => zone === active) ?? tabs[0]!).column.id,
      };
    };
    const main = make(zone, tabsOf(layout, zone).filter((tab) => tab !== second), activeTab(layout, zone), false);
    if (!second) return [main];
    const extra = make(second, [second], second, true);
    return side === 'left' ? [main, extra] : [extra, main];
  });
}

/** Projects and Canvas share the Agents workspace, whose old sides each held one zone. */
export function legacyAgentsColumns(): MigratedColumn[] {
  return ['agents.left.widget', 'agents.right.widget'].map((zone, index) => ({
    id: LEGACY_CHAT_COLUMN_IDS[index]!, legacyZone: zone, side: index === 0 ? 'left' : 'right',
    width: null, compactWidth: 280, collapsed: false, tabs: [{ zone, column: { id: '1' } }], front: '1',
  }));
}

/** Old and new clients can still read the same widget placements. Only the host sees the new zone ids. */
export function chatColumnPlacements(columns: readonly MigratedColumn[]) {
  const toColumn = new Map<string, string>();
  const toLegacy = new Map<string, string>();
  for (const { id, tabs } of columns) {
    for (const { zone, column } of tabs) {
      const target = columnZoneOf(id, column.id);
      toColumn.set(zone, target);
      toLegacy.set(target, zone);
    }
  }
  function move(widgets: readonly WidgetLayout[], zones: ReadonlyMap<string, string>): WidgetLayout[] {
    return widgets.map((widget) => {
      const rail = zones.get(widget.rail);
      return rail ? { ...widget, rail } : widget;
    });
  }
  return {
    read(widgets: WidgetLayout[]): WidgetLayout[] {
      const moved = move(widgets, toColumn);
      return moved.map((widget) => {
        const column = columns.find(({ id }) => id === widget.id);
        return column && !widget.columns ? { ...widget, columns: column.tabs.map(({ column }) => column), column: column.front } : widget;
      });
    },
    write(widgets: WidgetLayout[]): WidgetLayout[] {
      return move(widgets, toLegacy);
    },
  };
}

/** Adopt old moved columns in place, and dock the other occupied columns beside the route. */
export function migrateSideColumnIslands(
  tree: IslandTree, columns: readonly MigratedColumn[], occupied: ReadonlySet<string>, measuredWidth: number, gap: number,
): IslandTree {
  if (tree.sideColumnsMigrated) return tree;
  const known = new Map(columns.map((column) => [column.legacyZone, column]));
  const existing = new Set<string>();
  const ids = new Set<string>();
  const replace = (leaf: IslandLeaf): IslandLeaf => {
    ids.add(leaf.id);
    return { ...leaf, tabs: leaf.tabs.map((tab) => {
      ids.add(tab.id);
      const widget = tab.content.params.widget;
      if (tab.content.type === WIDGET_CARD_TYPE && typeof widget === 'string') existing.add(widget);
      const column = known.get(columnOf(tab) ?? '');
      if (!column) return tab;
      existing.add(column.id);
      return { ...tab, content: { type: WIDGET_CARD_TYPE, params: { widget: column.id } } };
    }) };
  };
  const visit = (node: IslandNode): IslandNode => {
    if (node.kind === 'leaf') return replace(node);
    ids.add(node.id);
    return { ...node, children: node.children.map(visit) };
  };
  let root = visit(tree.root);
  const floats = tree.floats?.map((float) => ({ ...float, leaf: replace(float.leaf) }));
  const nextId = (name: string): string => {
    let suffix = 0;
    while (ids.has(`${name}${suffix}`)) suffix++;
    const id = `${name}${suffix}`;
    ids.add(id);
    return id;
  };
  const added = columns.filter(({ id }) => occupied.has(id) && !existing.has(id));
  const route = collectLeaves(root).find((leaf) => leaf.tabs.some((tab) => tab.content.type === HOST_ROUTE));
  if (!route || added.length === 0) return { ...tree, root, floats, sideColumnsMigrated: true };

  const widths = added.map(({ width, side, compactWidth }) => width ?? (measuredWidth < 1280 ? compactWidth ?? (side === 'left' ? 280 : 300) : 300));
  const routeWidth = layoutRects(tree, { x: 0, y: 0, width: measuredWidth, height: 1 }, gap).islands[route.id]?.width ?? measuredWidth;
  // Keep the remembered widths even when the first visit is on a phone. The
  // workspace can show these same islands as pages until they fit side by side.
  const available = Math.max(routeWidth, 480 + widths.reduce((total, width) => total + width + gap, 0));
  const makeLeaf = (widget: string): IslandLeaf => {
    const id = nextId('column');
    const tab = nextId('columntab');
    return { kind: 'leaf', id, active: tab, tabs: [{ id: tab, content: { type: WIDGET_CARD_TYPE, params: { widget } } }] };
  };
  const leaves = added.map((column, i) => ({ ...column, leaf: makeLeaf(column.id), share: (widths[i]! + gap) / (available + gap) }));
  const left = leaves.filter(({ side }) => side === 'left');
  const right = leaves.filter(({ side }) => side === 'right');
  const place = (node: IslandNode): IslandNode => {
    if (node.id === route.id) return {
      kind: 'split', dir: 'row', id: nextId('chatrow'),
      children: [...left.map(({ leaf }) => leaf), node, ...right.map(({ leaf }) => leaf)],
      ratios: [...left.map(({ share }) => share), 1 - leaves.reduce((sum, { share }) => sum + share, 0), ...right.map(({ share }) => share)],
    };
    return node.kind === 'split' ? { ...node, children: node.children.map(place) } : node;
  };
  root = place(root);
  let migrated = normalizeIslandTree({ ...tree, root, floats, sideColumnsMigrated: true });
  for (const { collapsed, leaf, share, side } of leaves) {
    if (!collapsed) continue;
    const slotIds = [nextId('foldtab'), nextId('foldslot')];
    migrated = withIslandIds(slotIds, () => foldIsland(migrated, leaf.id, { x: side === 'left' ? 0 : 1 - share, y: 0, width: share, height: 1 })).tree;
  }
  return { ...migrated, focus: tree.focus };
}
