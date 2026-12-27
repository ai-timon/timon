/**
 * The cockpit as a bento: each of its cards is an island of the view's
 * workspace, resized both ways and moved like any island.
 *
 * Two stored rows, one job each. The widget placements (`<key>.widgets`) say
 * WHICH cards the cockpit shows, so everything that places a widget (the
 * widget window, an agent's proposal, a saved layout) keeps working as it is.
 * The island tree (`<key>.islands`) says WHERE each one sits and how big it
 * is. `boardTree` reconciles the two at each read:
 *
 *  - no tree yet, or one saved while the cockpit was a page of columns: the
 *    columns become the bento, at the widths and heights they had. Nothing is
 *    rewritten by reading, the old rows stay as they were;
 *  - a card placed since joins the grid on the side of its zone;
 *  - a card taken out leaves it.
 *
 * Pure, and its ids come from the cards: the same rows give the same tree in
 * every window and at every render, or each read would remount the cards.
 */

import { ADD_WIDGET_IDS } from '@/components/widget-host/add-widget';
import type { WidgetLayout, ZoneId } from '@/components/widget-host/widget-layout';
import {
  HOST_ROUTE,
  allLeaves,
  collectLeaves,
  findNode,
  insertAt,
  layoutRects,
  mapLeaves,
  normalizeIslandTree,
  placeAgainst,
  replaceNode,
  withIslandIds,
  type IslandLeaf,
  type IslandNode,
  type IslandResult,
  type IslandTab,
  type IslandTree,
} from '@/lib/island-tree';
import { COCKPIT_CENTER, COCKPIT_LEFT_RAIL, COCKPIT_RIGHT_RAIL } from './cockpit-zones';
import type { CockpitColumns } from './cockpit-columns';

export const WIDGET_CARD_TYPE = '@timon/ui-layout:widget-card';

/** The app's right sidebar: on the cockpit, its cards are part of the grid. */
export const RIGHT_SIDEBAR: ZoneId = 'sidebar.right.widget';

/** The zones whose cards make the bento, in screen order. */
export const BOARD_ZONES = [COCKPIT_LEFT_RAIL, COCKPIT_CENTER, COCKPIT_RIGHT_RAIL, RIGHT_SIDEBAR] as const;

export type BoardCards = {
  /** The cards of each zone, a stack of tabs being one entry of several. */
  stacks: ReadonlyMap<ZoneId, readonly (readonly WidgetLayout[])[]>;
  /** The widths the columns had, in percent of their row. */
  shares: CockpitColumns;
  /**
   * The placements can say this card was taken out: its widget exists on this
   * install right now, and the stored row names it. One whose plugin is off
   * keeps its place, and so does one whose plugin came back since: no one took
   * it out, the row just never heard of it.
   */
  known: (widget: string) => boolean;
  /** The id a widget goes by now: one saved under a former id is the same card, not a second one. */
  current: (widget: string) => string;
};

/** Widths, in percent, of what had none stored: what 320, 340 and 288 px took of an ordinary window. */
const LEFT_SHARE = 22;
const RIGHT_SHARE = 23;
const SIDEBAR_SHARE = 18;
const CENTRE_MIN_SHARE = 20;
/** The height a card saved in pixels is weighed against: a column of an ordinary window. */
const COLUMN_HEIGHT = 900;

/** A stable id of the tree's own grammar (`[a-z0-9]{1,16}`), from a text (cyrb53). */
function stableId(prefix: string, text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${prefix}${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}`;
}

/** The id of the tab a placement makes: it tells a grid of cards from an island opened beside the page of columns. */
export const cardTabId = (widget: string): string => stableId('c', widget);

/** The widget a tab shows, `null` when the tab is not a card. */
export function widgetOfTab(tab: IslandTab): string | null {
  const { widget } = tab.content.params;
  return tab.content.type === WIDGET_CARD_TYPE && typeof widget === 'string' ? widget : null;
}

/** Every widget shown as a card, popups included. */
export function boardWidgets(tree: IslandTree): Set<string> {
  return cardsOf(allLeaves(tree));
}

/** The view's own islands: a popup kept everywhere belongs to the account, and shows on every project's cockpit. */
const ownLeaves = (tree: IslandTree): IslandLeaf[] =>
  [...collectLeaves(tree.root), ...(tree.floats ?? []).filter((float) => !float.pinned).map((float) => float.leaf)];

const cardsOf = (leaves: readonly IslandLeaf[]): Set<string> =>
  new Set(leaves.flatMap((leaf) => leaf.tabs).map(widgetOfTab).filter((id): id is string => id !== null));

/**
 * The tree holds the grid's own cards. True without the `pageless` flag for a
 * named arrangement of the grid, and for a grid an older version rewrote:
 * neither keeps the flag. False for what a published version stored while the
 * cockpit was a page of columns.
 */
export function holdsGrid(tree: IslandTree): boolean {
  return tree.pageless === true || ownLeaves(tree).some((leaf) => leaf.tabs.some((tab) => {
    const widget = widgetOfTab(tab);
    return widget !== null && tab.id === cardTabId(widget);
  }));
}

/**
 * The cards a gesture closed: neither in the view any more, nor kept
 * everywhere by that same gesture. Closing a popup kept everywhere closes no
 * card of the board: the board's own one stays placed.
 */
export function closedCards(before: IslandTree, after: IslandTree): string[] {
  const shown = cardsOf(ownLeaves(after));
  const tabs = new Set(allLeaves(after).flatMap((leaf) => leaf.tabs.map((tab) => tab.id)));
  return [...new Set(ownLeaves(before).flatMap((leaf) => leaf.tabs).flatMap((tab) => {
    const widget = widgetOfTab(tab);
    return widget === null || shown.has(widget) || tabs.has(tab.id) ? [] : [widget];
  }))];
}

type Pending = { zone: ZoneId; leaf: IslandLeaf; weight: number };

export function boardTree(tree: IslandTree, { stacks, shares, known, current }: BoardCards): IslandTree {
  const placed = new Set([...stacks.values()].flat(2).map((card) => card.id));
  const isBento = holdsGrid(tree);
  // Only a tree this view wrote says what was taken out since: writing it
  // places every card it shows. A recalled arrangement brings its cards back,
  // and a popup kept everywhere is the account's, not this board's.
  const gone = (tab: IslandTab): boolean => {
    const widget = widgetOfTab(tab);
    return tree.pageless === true && widget !== null && known(widget) && !placed.has(widget);
  };
  const renamed = (tab: IslandTab): IslandTab => {
    const widget = widgetOfTab(tab);
    return widget === null || current(widget) === widget ? tab
      : { ...tab, content: { ...tab.content, params: { ...tab.content.params, widget: current(widget) } } };
  };
  const keep = (leaf: IslandLeaf): IslandLeaf => ({ ...leaf, tabs: leaf.tabs.map(renamed).filter((tab) => !gone(tab)) });
  let next: IslandTree = normalizeIslandTree({
    ...tree,
    root: mapLeaves(tree.root, keep),
    ...(tree.floats ? { floats: tree.floats.map((float) => (float.pinned ? float : { ...float, leaf: keep(float.leaf) })) } : {}),
  });

  const taken = new Set(allLeaves(next).flatMap((leaf) => [leaf.id, ...leaf.tabs.map((tab) => tab.id)]));
  const free = (wanted: string): string => {
    let id = wanted;
    for (let n = 1; taken.has(id) || findNode(next.root, id); n += 1) id = `${wanted.slice(0, 13)}x${n.toString(36)}`;
    taken.add(id);
    return id;
  };

  // The columns showed a card whether or not a popup kept everywhere did too:
  // it is in the grid they become. Popped out of a grid, it has left it.
  const shown = isBento ? boardWidgets(next) : cardsOf(ownLeaves(next));
  const pending: Pending[] = [];
  for (const zone of BOARD_ZONES) {
    for (const cards of stacks.get(zone) ?? []) {
      const missing = cards.filter((card) => !shown.has(card.id));
      if (missing.length === 0) continue;
      for (const card of missing) shown.add(card.id);
      const tabs = missing.map((card): IslandTab => ({
        id: free(cardTabId(card.id)), content: { type: WIDGET_CARD_TYPE, params: { widget: card.id } },
      }));
      // A card stacked with one already in the grid is one more tab of its island.
      const mates = new Set(cards.map((card) => card.id));
      const pinned = new Set((next.floats ?? []).filter((float) => float.pinned).map((float) => float.leaf.id));
      const home = allLeaves(next).find((leaf) => !pinned.has(leaf.id) && leaf.tabs.some((tab) => mates.has(widgetOfTab(tab) ?? '')));
      if (home) {
        const join = (leaf: IslandLeaf): IslandLeaf => (leaf.id === home.id ? { ...leaf, tabs: [...leaf.tabs, ...tabs] } : leaf);
        next = {
          ...next,
          root: mapLeaves(next.root, join),
          ...(next.floats ? { floats: next.floats.map((float) => ({ ...float, leaf: join(float.leaf) })) } : {}),
        };
        continue;
      }
      const front = Math.max(0, missing.findIndex((card) => card.activeTab));
      pending.push({
        zone,
        weight: heightOf(missing[front]!),
        leaf: { id: free(stableId('l', cards[0]!.id)), kind: 'leaf', tabs, active: tabs[front]!.id },
      });
    }
  }

  const board = (root: IslandNode): IslandTree => normalizeIslandTree({ ...next, root, pageless: true });
  if (pending.length === 0) return board(next.root);

  if (!isBento) {
    // The columns take the place of the page they were in. What the user had
    // opened beside that page stays beside it; what shared its tab bar joins
    // the first card.
    const page = collectLeaves(next.root).find((leaf) => leaf.tabs.some((tab) => tab.content.type === HOST_ROUTE))!;
    const others = page.tabs.filter((tab) => tab.content.type !== HOST_ROUTE);
    const grid = mapLeaves(gridOf(pending, shares), (leaf, index) => ({
      ...leaf,
      ...(index === 0 ? { tabs: [...leaf.tabs, ...others] } : {}),
      ...(page.glassScope ? { glassScope: page.glassScope } : {}),
    }));
    return board(replaceNode(next.root, page.id, () => grid));
  }

  for (const { zone, leaf } of pending) {
    const { target, edge } = placeFor(next.root, zone);
    const root = withIslandIds([free(stableId('w', leaf.id))], () => placeAgainst(next.root, target, edge, leaf));
    next = board(root);
  }
  return next;
}

/**
 * A card at the foot of the grid has nothing under it to trade height with:
 * pulled up by its bottom edge, it leaves the room to a "Your widget here"
 * card. `null` when both of those are already in the grid.
 */
export function freePlaceholder(tree: IslandTree): string | null {
  const shown = boardWidgets(tree);
  return ADD_WIDGET_IDS.find((id) => !shown.has(id)) ?? null;
}

/** `leafId` keeps `share` of the height it has, `widget` takes the rest, under it. */
export function shortenIsland(tree: IslandTree, leafId: string, widget: string, share: number): IslandResult {
  const result = insertAt(tree, leafId, 'bottom', { type: WIDGET_CARD_TYPE, params: { widget } });
  if (result.refused) return result;
  const added = result.tree.focus;
  const resize = (node: IslandNode): IslandNode => {
    if (node.kind === 'leaf') return node;
    const at = node.children.findIndex((child) => child.id === leafId);
    if (at < 0 || node.children[at + 1]?.id !== added) return { ...node, children: node.children.map(resize) };
    const pair = node.ratios[at]! + node.ratios[at + 1]!;
    return { ...node, ratios: node.ratios.map((ratio, i) => (i === at ? pair * share : i === at + 1 ? pair * (1 - share) : ratio)) };
  };
  return { tree: { ...result.tree, root: resize(result.tree.root), focus: leafId }, refused: null };
}

/** What a card weighs in its column: its share, or its height for one saved in pixels. */
function heightOf(card: WidgetLayout): number {
  if (card.heightMode === 'fill') return card.fillPercent ?? 100;
  return Math.max(5, (card.hauteur / COLUMN_HEIGHT) * 100);
}

/** The columns as they were: side by side at their widths, their cards stacked at their heights. */
function gridOf(pending: readonly Pending[], shares: CockpitColumns): IslandNode {
  const columns = BOARD_ZONES
    .map((zone) => ({ zone, cards: pending.filter((card) => card.zone === zone) }))
    .filter(({ cards }) => cards.length > 0);
  const nodes = columns.map(({ zone, cards }): IslandNode => (cards.length === 1 ? cards[0]!.leaf : {
    id: stableId('s', zone),
    kind: 'split',
    dir: 'column',
    children: cards.map((card) => card.leaf),
    ratios: cards.map((card) => card.weight),
  }));
  if (nodes.length === 1) return nodes[0]!;
  const widths = columnWidths(columns.map(({ zone }) => zone), shares);
  return { id: stableId('s', 'row'), kind: 'split', dir: 'row', children: nodes, ratios: widths };
}

/** The weights of the columns that hold a card. One of them takes what the others leave, as on the page of columns. */
export function columnWidths(zones: readonly ZoneId[], shares: CockpitColumns): number[] {
  const inner = zones.filter((zone) => zone !== RIGHT_SIDEBAR);
  const filling = [COCKPIT_CENTER, COCKPIT_RIGHT_RAIL, COCKPIT_LEFT_RAIL].find((zone) => inner.includes(zone));
  const own = (zone: ZoneId): number => (zone === COCKPIT_LEFT_RAIL ? shares.left ?? LEFT_SHARE : shares.right ?? RIGHT_SHARE);
  const sides = inner.filter((zone) => zone !== filling).reduce((sum, zone) => sum + own(zone), 0);
  // The sidebar was outside the row the shares are counted in.
  const row = zones.length > inner.length ? 100 - SIDEBAR_SHARE : 100;
  return zones.map((zone) => {
    if (zone === RIGHT_SIDEBAR) return SIDEBAR_SHARE;
    return ((zone === filling ? Math.max(CENTRE_MIN_SHARE, 100 - sides) : own(zone)) * row) / 100;
  });
}

/** Where a newcomer goes: at the foot of the column on its zone's side, or under the largest island. */
function placeFor(root: IslandNode, zone: ZoneId): { target: string; edge: 'left' | 'right' | 'bottom' } {
  if (zone === COCKPIT_CENTER) {
    const { islands } = layoutRects({ v: 1, root, focus: null }, { x: 0, y: 0, width: 1, height: 1 }, 0);
    const [largest] = Object.entries(islands).sort(([, a], [, b]) => b.width * b.height - a.width * a.height);
    return { target: largest![0], edge: 'bottom' };
  }
  const left = zone === COCKPIT_LEFT_RAIL;
  // A single column has no side of its own yet.
  if (root.kind === 'leaf' || root.dir !== 'row') return { target: root.id, edge: left ? 'left' : 'right' };
  let node: IslandNode = root;
  while (node.kind === 'split') node = (node.dir === 'row' && left ? node.children[0] : node.children[node.children.length - 1])!;
  return { target: node.id, edge: 'bottom' };
}
