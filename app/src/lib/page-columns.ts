/**
 * The side columns of a page as tiles (`docs/ISLAND-WORKSPACE.md`).
 *
 * A page paints its own columns beside what it is about: the chat's two are
 * the case at hand. They stay there, painted by the page exactly as before,
 * for as long as nobody moves them. What a gesture needs is to see them as
 * tiles: `withHomes` lends them to the tree beside their page, the gesture
 * runs on that tree with the plan of every other tile, and `settle` takes
 * back the ones that are still at home. Only a column that LEFT its page is
 * therefore stored, as a tab like any other: an arrangement saved before
 * columns could move reads as it always did, and nothing is written until a
 * column is moved.
 *
 * What a column holds never changes here: its cards stay in its zone
 * (`<view>.widgets`), its tabs and its width in `<view>.columns`.
 */

import { closeBesidePage, planTileDrop, tileDropOf, wholeAgain, TILE_EDGE_PX } from './island-slot';
import type { IslandDragSource, IslandDropTarget, IslandDropRefusal, ResolvedContent } from './island-drop';
import {
  allLeaves,
  collectLeaves,
  columnOf,
  commit,
  findLeaf,
  findNode,
  isSlotLeaf,
  isSlotTab,
  layoutRects,
  lentCardOf,
  mapLeaves,
  normalizeIslandTree,
  removeLeaf,
  replaceNode,
  HOST_ROUTE,
  PAGE_COLUMN_TYPE,
  WIDGET_CARD_TYPE,
  type IslandContent,
  type IslandId,
  type IslandLayout,
  type IslandLeaf,
  type IslandNode,
  type IslandResult,
  type IslandSplit,
  type IslandTab,
  type IslandTree,
  type Rect,
  type TabId,
} from './island-tree';


export type PageSide = 'left' | 'right';

/** The columns of the page on screen, for a gesture. */
export type PageColumns = {
  /** The tab whose content paints them: the page's (`null`), or an island's of its own. */
  tabId: TabId | null;
  /** Those it paints right now, the shares being of its own place. */
  homes: readonly { zone: string; side: PageSide; share: number; leafId: IslandId; tabId: TabId }[];
  /** The side each column has, painted there or moved away. */
  sides: Readonly<Record<string, PageSide>>;
  /** Its columns have a side each for good: traded, they are tiles like any other. */
  fixed?: boolean;
  /** Those that hold no widget: the page paints nothing for them, and a widget dropped on their side brings them back. */
  vacant?: readonly { zone: string; side: PageSide }[];
};

/** What a gesture did, past the tree itself. */
export type ColumnMoves = {
  /** The two columns traded their sides. */
  swapped: boolean;
  /** Columns that came back to their page, and the island each was in `placed`. */
  back: { zone: string; islandId: IslandId }[];
  /** The tree as it was dropped, before the columns at home went back into their page. */
  placed: IslandTree;
};


/** The columns out of their page. */
export function columnsAway(tree: IslandTree): Map<string, IslandTab> {
  const out = new Map<string, IslandTab>();
  for (const leaf of allLeaves(tree)) {
    for (const tab of leaf.tabs) {
      const zone = columnOf(tab);
      if (zone !== null && !out.has(zone)) out.set(zone, tab);
    }
  }
  return out;
}

/** What its page shows itself when the tile cannot: one of its columns, or a widget taken out of one. */
const ofPage = (tab: IslandTab): boolean => columnOf(tab) !== null || lentCardOf(tab) !== null;

/** Whether an island holds something of its page, in the grid or as a popup: it belongs to its view. */
export const holdsOfPage = (leaf: IslandLeaf): boolean => leaf.tabs.some(ofPage);

/** The widgets shown by a tile instead of the zone they are placed in. */
export function lentCards(tree: IslandTree): string[] {
  return allLeaves(tree).flatMap((leaf) => leaf.tabs).map(lentCardOf).filter((id): id is string => id !== null);
}

/**
 * The tree with every column back in its page, and every widget in its
 * column, their places given back with them: what a screen too small for them
 * shows. It is only shown: gestures keep running on the stored tree, so none
 * of them can lose a column.
 */
export function withoutColumns(tree: IslandTree): IslandTree {
  if (!allLeaves(tree).some(holdsOfPage)) return tree;
  const gone = new Set<IslandId>();
  const strip = (leaf: IslandLeaf): IslandLeaf => {
    const tabs = leaf.tabs.filter((tab) => !ofPage(tab));
    if (tabs.length === 0) gone.add(leaf.id);
    return tabs.length === leaf.tabs.length ? leaf : { ...leaf, tabs };
  };
  const root = mapLeaves(tree.root, strip);
  const floats = (tree.floats ?? []).map((f) => ({ ...f, leaf: strip(f.leaf) }));
  // An island without a tab goes with the normalisation, and so does the place held for it.
  return normalizeIslandTree({
    ...tree,
    root: mapLeaves(root, (leaf) => (leaf.heldFor && gone.has(leaf.heldFor.island) ? { ...leaf, tabs: [] } : leaf)),
    floats,
  });
}

/** The docked island whose content paints the columns. */
export function pageLeaf(tree: IslandTree, tabId: TabId | null): IslandLeaf | null {
  return collectLeaves(tree.root).find((leaf) => leaf.tabs.some((tab) => (
    tabId === null ? tab.content.type === HOST_ROUTE : tab.id === tabId))) ?? null;
}

/**
 * The moved columns that stand beside the view's page, from left to right:
 * what a phone, which shows them one at a time, keeps of the arrangement. One
 * above, below, in the page's own island or in a popup has no side of its own
 * and is left out: it has that of its home.
 */
export function columnsBeside(tree: IslandTree): { zone: string; side: PageSide }[] {
  const page = pageLeaf(tree, null);
  if (!page) return [];
  const { islands } = layoutRects(tree, { x: 0, y: 0, width: 1000, height: 1000 }, 0);
  const at = islands[page.id]!;
  const EPSILON = 0.5;
  return collectLeaves(tree.root)
    .flatMap((leaf) => leaf.tabs.map((tab) => ({ zone: columnOf(tab), rect: islands[leaf.id]! })))
    .flatMap(({ zone, rect }) => {
      const side: PageSide | null = rect.x + rect.width <= at.x + EPSILON ? 'left' : rect.x >= at.x + at.width - EPSILON ? 'right' : null;
      return zone !== null && side ? [{ zone, side, rect }] : [];
    })
    .sort((a, b) => a.rect.x - b.rect.x || a.rect.y - b.rect.y)
    .map(({ zone, side }) => ({ zone, side }));
}

/** What the preview of a column that comes back is wide. */
const REBUILT_PX = 300;

/**
 * The widgets a gesture carries, when it carries nothing else: they can go in
 * a column. `null` for anything a column does not hold: a file, a chat, a
 * column, an empty place.
 */
export function widgetsCarried(tree: IslandTree, source: IslandDragSource): string[] | null {
  const tabs = source.kind === 'content' ? [{ id: '', content: source.content }]
    : allLeaves(tree).flatMap((leaf) => (source.kind === 'island' && leaf.id !== source.islandId ? []
      : leaf.tabs.filter((tab) => source.kind === 'island' || tab.id === source.tabId)));
  const widgets = tabs.map((tab) => (tab.content.type === WIDGET_CARD_TYPE && !isSlotTab(tab) && typeof tab.content.params.widget === 'string'
    ? tab.content.params.widget : null));
  return widgets.length > 0 && widgets.every((id): id is string => id !== null) ? widgets : null;
}

/**
 * The emptied column a drop on the side of the page brings back, instead of
 * the tile it would make there. `target` is what the tiles alone answer. The
 * border of the workspace counts when nothing stands between it and the page.
 */
export function vacantColumnAt(stage: { tree: IslandTree; layout: IslandLayout; box: Rect }, target: IslandDropTarget | null, page: PageColumns): IslandDropTarget | null {
  const { tree, layout, box } = stage;
  const leaf = pageLeaf(tree, page.tabId);
  if (!leaf || !target || (target.kind !== 'root' && target.kind !== 'island')) return null;
  const away = columnsAway(tree);
  for (const { zone, side } of page.vacant ?? []) {
    // Painted empty for the length of a drag, it is a tile beside its page.
    const own = collectLeaves(tree.root).find((l) => l.home && l.tabs.some((tab) => columnOf(tab) === zone));
    const at = layout.islands[(own ?? leaf).id];
    if (!at || (!own && away.has(zone))) continue;
    const border = side === 'left' ? at.x <= box.x + 1 : at.x + at.width >= box.x + box.width - 1;
    const hit = target.kind === 'root' ? target.edge === side && border
      : own ? target.islandId === own.id : target.islandId === leaf.id && target.region === side;
    if (!hit) continue;
    const width = own ? at.width : Math.min(REBUILT_PX, at.width / 2);
    return {
      kind: 'column', zone, side, place: 'rebuild', card: null, title: '',
      rect: { ...at, width, x: side === 'left' ? at.x : at.x + at.width - width },
    };
  }
  return null;
}

/** The part of a card, from its top and from its foot, that puts what is dropped above or below it. */
const CARD_EDGE_SHARE = 0.25;

/**
 * What a card of a column does under a pointer at `y`: the same as a tile
 * (`tileMiddleAt`), above and below from its edges, a tab from the upper half
 * of its middle. `null` in the lower half: there a tile trades places with the
 * column. One that has no place to trade (`trades` false) stacks there too.
 */
export function cardPlaceAt(rect: Rect, y: number, trades: boolean): 'before' | 'after' | 'stack' | null {
  const edge = Math.min(TILE_EDGE_PX, rect.height * CARD_EDGE_SHARE);
  if (y < rect.y + edge) return 'before';
  if (y > rect.y + rect.height - edge) return 'after';
  return !trades || y < rect.y + rect.height / 2 ? 'stack' : null;
}

/** An id no node of the tree has: the same for the same tree, so that a gesture may look twice. */
function freeId(tree: IslandTree, base: string): IslandId {
  for (let n = 0; ; n += 1) {
    const id = `${base}${n || ''}`.slice(-16);
    if (!findNode(tree.root, id) && !findLeaf(tree, id)) return id;
  }
}

/** The tree with the columns painted by their page as tiles beside it. The same tree when there is none. */
export function withHomes(tree: IslandTree, page: PageColumns | null): IslandTree {
  const leaf = page && pageLeaf(tree, page.tabId);
  if (!page || !leaf) return tree;
  const away = columnsAway(tree);
  const homes = page.homes.filter((home) => !away.has(home.zone) && home.share > 0);
  const taken = homes.reduce((sum, home) => sum + home.share, 0);
  if (homes.length === 0 || taken >= 1) return tree;
  const tile = (home: PageColumns['homes'][number]): IslandLeaf => ({
    id: home.leafId,
    kind: 'leaf',
    tabs: [{ id: home.tabId, content: { type: PAGE_COLUMN_TYPE, params: { zone: home.zone } } }],
    active: home.tabId,
    home: true,
  });
  const left = homes.filter((home) => home.side === 'left');
  const right = homes.filter((home) => home.side === 'right');
  const row: IslandSplit = {
    id: freeId(tree, `h${leaf.id}`),
    kind: 'split',
    dir: 'row',
    children: [...left.map(tile), leaf, ...right.map(tile)],
    ratios: [...left.map((home) => home.share), 1 - taken, ...right.map((home) => home.share)],
  };
  return normalizeIslandTree({ ...tree, root: replaceNode(tree.root, leaf.id, () => row) });
}

function rowOf(node: IslandNode, id: IslandId): { row: IslandSplit; index: number } | null {
  if (node.kind === 'leaf') return null;
  const index = node.children.findIndex((child) => child.id === id);
  if (index >= 0) return node.dir === 'row' ? { row: node, index } : null;
  for (const child of node.children) {
    const found = rowOf(child, id);
    if (found) return found;
  }
  return null;
}

/**
 * Takes back the columns that are at home: against their page, alone in their
 * tile, on their own side, or each on the side of the other (`swapped`). A
 * column that was already out comes home the same way when it is the one just
 * moved (`moved`), not when a neighbour happened to leave it there. The others
 * stay where they were dropped, the place they left held for them.
 */
export function settle(tree: IslandTree, page: PageColumns, moved: string | null): { tree: IslandTree } & ColumnMoves {
  const leaf = pageLeaf(tree, page.tabId);
  const at = leaf && rowOf(tree.root, leaf.id);
  const back: ColumnMoves['back'] = [];
  let root = tree.root;
  let swapped = false;
  if (at) {
    const { row, index } = at;
    const columnAt = (i: number): string | null => {
      const child = row.children[i];
      const zone = child?.kind === 'leaf' && child.tabs.length === 1 ? columnOf(child.tabs[0]!) : null;
      return zone !== null && ((child as IslandLeaf).home || zone === moved) ? zone : null;
    };
    const left = columnAt(index - 1);
    const right = columnAt(index + 1);
    swapped = !page.fixed && left !== null && right !== null && page.sides[left] === 'right' && page.sides[right] === 'left';
    const folds = new Map<number, string>();
    if (left !== null && (swapped || page.sides[left] === 'left')) folds.set(index - 1, left);
    if (right !== null && (swapped || page.sides[right] === 'right')) folds.set(index + 1, right);
    for (const [i, zone] of folds) {
      const child = row.children[i] as IslandLeaf;
      if (!child.home) back.push({ zone, islandId: child.id });
    }
    const width = [...folds.keys()].reduce((sum, i) => sum + (row.ratios[i] ?? 0), row.ratios[index] ?? 0);
    // The place an outgoing column left beside its page waits for it: closed, it takes the place with it.
    const held = (child: IslandNode, i: number): IslandNode => {
      if (child.kind !== 'leaf' || !isSlotLeaf(child) || child.heldFor || Math.abs(i - index) !== 1) return child;
      const side: PageSide = i < index ? 'left' : 'right';
      const gone = page.homes.find((home) => home.side === side && ![...folds.values()].includes(home.zone));
      const holder = gone && allLeaves(tree).find((l) => l.tabs.some((tab) => tab.id === gone.tabId));
      return holder ? { ...child, heldFor: { island: holder.id } } : child;
    };
    root = replaceNode(root, row.id, () => ({
      ...row,
      children: row.children.flatMap((child, i) => (folds.has(i) ? [] : [held(child, i)])),
      ratios: row.ratios.flatMap((ratio, i) => (folds.has(i) ? [] : [i === index ? width : ratio])),
    }));
  }
  const own = (l: IslandLeaf): IslandLeaf => {
    if (!l.home) return l;
    const { home: _lent, ...rest } = l;
    return rest;
  };
  const settled = normalizeIslandTree({
    ...tree,
    root: mapLeaves(root, own),
    ...(tree.floats ? { floats: tree.floats.map((f) => ({ ...f, leaf: own(f.leaf) })) } : {}),
  });
  return {
    // Everything back in the page: no empty place is left beside it.
    tree: back.length > 0 ? wholeAgain(settled) : settled,
    swapped,
    back,
    placed: tree,
  };
}

/**
 * A column closed goes home, and the empty place beside its page goes with
 * it: the page paints the column where that place was.
 */
export function closeColumn(tree: IslandTree, tabId: TabId, page: PageColumns | null): IslandResult {
  const zone = allLeaves(tree).flatMap((leaf) => leaf.tabs).filter((tab) => tab.id === tabId).map(columnOf)[0];
  const closed = closeBesidePage(tree, tabId);
  const leaf = page && pageLeaf(closed.tree, page.tabId);
  const at = leaf && rowOf(closed.tree.root, leaf.id);
  if (closed.refused || !zone || !page || !at) return closed;
  const place = at.row.children[at.index + (page.sides[zone] === 'right' ? 1 : -1)];
  if (place?.kind !== 'leaf' || !isSlotLeaf(place)) return closed;
  const rest = removeLeaf(closed.tree, place.id);
  return rest.refused ? closed : { tree: wholeAgain(rest.tree), refused: null };
}

/** Whether `source` carries the page itself: its columns then go along, being part of it. */
function carriesPage(tree: IslandTree, source: IslandDragSource, page: PageColumns): boolean {
  const leaf = pageLeaf(tree, page.tabId);
  if (!leaf || source.kind === 'content') return false;
  return source.kind === 'island' ? source.islandId === leaf.id : leaf.tabs.some((tab) => tab.id === source.tabId);
}

/** The column a gesture carries, if it is one alone in its tile. */
function columnMoved(tree: IslandTree, source: IslandDragSource): string | null {
  if (source.kind === 'content') return null;
  const leaf = allLeaves(tree).find((l) => (source.kind === 'island' ? l.id === source.islandId : l.tabs.some((tab) => tab.id === source.tabId)));
  if (!leaf) return null;
  const tab = source.kind === 'tab' ? leaf.tabs.find((x) => x.id === source.tabId) : leaf.tabs.length === 1 ? leaf.tabs[0] : undefined;
  return tab ? columnOf(tab) : null;
}

/** The tree a gesture looks at: with the columns as tiles, unless it carries their page. */
export function gestureTree(tree: IslandTree, source: IslandDragSource | null, page: PageColumns | null): IslandTree {
  return page && source && carriesPage(tree, source, page) ? tree : withHomes(tree, page);
}

/**
 * `planTileDrop` on a page with columns. `tree` is the stored one, the target
 * was aimed at on `gestureTree`'s. Another tile that trades places with the
 * page trades with the whole of it, columns included.
 */
export function planDropWithColumns(
  tree: IslandTree,
  source: IslandDragSource,
  target: IslandDropTarget,
  page: PageColumns | null,
  resolve: (content: IslandContent) => ResolvedContent | null,
): { tree: IslandTree; refused: IslandDropRefusal | null; moves: ColumnMoves | null } {
  const seen = gestureTree(tree, source, page);
  const plain = (): { tree: IslandTree; refused: IslandDropRefusal | null; moves: null } => ({ ...planTileDrop(tree, source, target, resolve), moves: null });
  if (!page || carriesPage(tree, source, page)) return plain();
  const moved = columnMoved(seen, source);
  const leaf = pageLeaf(tree, page.tabId);
  if (moved === null && leaf && target.kind === 'island' && target.islandId === leaf.id
    && tileDropOf(seen, source, target, resolve) === 'swap') return plain();
  // Against an edge of the page, a tile docks against the whole of it: its columns stay in it, beside the page.
  if (moved === null && leaf && target.kind === 'island' && target.islandId === leaf.id && target.region !== 'center') return plain();
  const plan = planTileDrop(seen, source, target, resolve);
  if (plan.refused) return { tree, refused: plan.refused, moves: null };
  const { tree: settled, ...moves } = settle(plan.tree, page, moved);
  // The columns that left count from now on.
  const done = commit(tree, settled);
  if (done.refused) return { tree, refused: done.refused, moves: null };
  return { tree: sameTree(tree, done.tree) ? tree : done.tree, refused: null, moves };
}

/** Two trees that show the same: a gesture that only traded the columns wrote nothing here. */
function sameTree(a: IslandTree, b: IslandTree): boolean {
  const round = (tree: IslandTree) => JSON.stringify({ root: tree.root, floats: tree.floats ?? [] }, (key, value: unknown) => (
    typeof value === 'number' ? Math.round(value * 1e9) / 1e9 : value));
  return round(a) === round(b);
}
