/**
 * The lines of the island workspace, as the user sees them rather than as the
 * tree stores them (`docs/ISLAND-WORKSPACE.md` §8).
 *
 * Four tiles in a grid are stored either as two rows or as two columns, and
 * the tree only lets the inner boundaries of that choice move one by one. On
 * screen nothing tells the two apart. So a gap crossed by another line is cut
 * into portions: dragging one turns the grid the other way first, in place,
 * and moves that portion alone. The crossing moves both whole lines.
 */

import {
  ISLAND_LIMITS,
  collectLeaves,
  findNode,
  fitsMinimums,
  layoutRects,
  minFractions,
  neighbourLevels,
  newIslandId,
  normalizeIslandTree,
  onPixelGrid,
  replaceNode,
  resizeAt,
  setSplitRatios,
  splitDepth,
  type GutterRect,
  type IslandId,
  type IslandLeaf,
  type IslandNode,
  type IslandResult,
  type IslandSplit,
  type IslandTree,
  type MinSize,
  type Rect,
} from './island-tree';
import { snapBoundary } from './island-snap';

type Dir = IslandSplit['dir'];

/** Two cuts this close, as a share of the split, are one: half a pixel on a thousand. */
const SAME_CUT = 5e-4;
/** The same on rectangles, in pixels, for the boundaries that make one line. */
const SAME_LINE_PX = 1.5;

/**
 * A boundary named by the islands on either side of it: the last one before,
 * the first one after. Split ids do not survive a grid turned the other way;
 * these do, so a drag keeps its handle and its gesture replays on a tree
 * another window rewrote.
 */
export type IslandBoundary = { dir: Dir; before: IslandId; after: IslandId };

export type BoundaryHandle = {
  key: string;
  boundary: IslandBoundary;
  dir: Dir;
  rect: Rect;
  /** What the tile before it holds of the split, for assistive technology. */
  share: number;
};

/** Where two lines cross: four tiles meet there. */
export type LineCrossing = {
  key: string;
  rect: Rect;
  /** The whole line of each direction through this point, boundary by boundary. */
  lines: Record<Dir, GutterRect[]>;
};

/** What a gesture on a line needs to know of the screen. */
export type GridStage = { box: Rect; gap: number; minOf: (leaf: IslandLeaf) => MinSize };

/** One line taken in hand, as it was when the gesture began. */
export type LineGrab = {
  /** The length its shares are counted over. */
  whole: number;
  /** Where a move of `px` really goes: within the minimums, and to the magnet unless `free`. */
  hold: (px: number, free: boolean) => number;
  /** The move as an op, from the shares of the start: moves do not add up. */
  op: (px: number) => (tree: IslandTree) => IslandResult;
  /** The same move with the other side of a page of three columns in mirror, the middle one absorbing both. */
  mirror?: Pick<LineGrab, 'hold' | 'op'>;
};

const across = (dir: Dir): Dir => (dir === 'row' ? 'column' : 'row');
const sum = (values: readonly number[]): number => values.reduce((total, v) => total + v, 0);
const same = (a: number, b: number): boolean => Math.abs(a - b) <= SAME_CUT;

// ---------------------------------------------------------------- cuts

/** Where the inner boundaries of a child of a `dir` split meet its edges. */
function cutsOf(child: IslandNode, dir: Dir): number[] {
  if (child.kind === 'leaf' || child.dir === dir) return [];
  let at = 0;
  return child.ratios.slice(0, -1).map((ratio) => (at += ratio));
}

/** The cuts all these siblings have in common. */
function sharedCuts(siblings: readonly IslandNode[], dir: Dir): number[] {
  const [first, ...others] = siblings.map((child) => cutsOf(child, dir));
  return (first ?? []).filter((cut) => others.every((cuts) => cuts.some((c) => same(c, cut))));
}

/** What a child holds between two cuts: one tile, or a smaller split of the same direction. */
function between(child: IslandNode, lo: number, hi: number): IslandNode {
  if (child.kind === 'leaf') return child;
  let at = 0;
  const kept = child.children.map((node, i) => {
    const ratio = child.ratios[i] ?? 0;
    const middle = at + ratio / 2;
    at += ratio;
    return { node, ratio, inside: middle > lo && middle < hi };
  }).filter((part) => part.inside);
  if (kept.length === child.children.length) return child;
  if (kept.length === 1) return kept[0]!.node;
  return {
    id: newIslandId(), kind: 'split', dir: child.dir, children: kept.map((part) => part.node), ratios: kept.map((part) => part.ratio),
  };
}

type Span = { lo: number; hi: number };

const spansOf = (cuts: readonly number[]): Span[] => [0, ...cuts].map((lo, i) => ({ lo, hi: cuts[i] ?? 1 }));
const innerCuts = ({ lo, hi }: Span): number[] => [lo, hi].filter((cut) => cut > 0 && cut < 1);

function boundaryAt(a: IslandNode, b: IslandNode, dir: Dir, { lo, hi }: Span): IslandBoundary {
  return { dir, before: collectLeaves(between(a, lo, hi)).at(-1)!.id, after: collectLeaves(between(b, lo, hi))[0]!.id };
}

// ---------------------------------------------------------------- turning a grid

/** The children `from`..`to` of a split, turned from rows into columns (or back) along `cuts`. */
function turned(split: IslandSplit, from: number, to: number, cuts: readonly number[]): IslandNode {
  const run = split.children.slice(from, to + 1);
  const shares = split.ratios.slice(from, to + 1);
  const spans = spansOf(cuts);
  const grid: IslandSplit = {
    id: newIslandId(),
    kind: 'split',
    dir: across(split.dir),
    ratios: spans.map(({ lo, hi }) => hi - lo),
    children: spans.map(({ lo, hi }): IslandSplit => ({
      id: newIslandId(), kind: 'split', dir: split.dir, ratios: [...shares], children: run.map((child) => between(child, lo, hi)),
    })),
  };
  if (run.length === split.children.length) return grid;
  return {
    ...split,
    children: [...split.children.slice(0, from), grid, ...split.children.slice(to + 1)],
    ratios: [...split.ratios.slice(0, from), sum(shares), ...split.ratios.slice(to + 1)],
  };
}

/**
 * The tree with the siblings around boundary `index` turned the other way, so
 * that what lies between the cuts `needed` has a boundary of its own. A share
 * counts a tile with its gap (`childLength`), so no tile moves on screen.
 *
 * Several runs of siblings may do: the shallowest tree wins. `null` when even
 * that one would nest deeper than the workspace allows.
 */
function turnAround(tree: IslandTree, split: IslandSplit, index: number, needed: readonly number[]): IslandTree | null {
  let best: IslandTree | null = null;
  let least = Math.max(ISLAND_LIMITS.depth, splitDepth(tree.root)) + 1;
  for (let from = index; from >= 0; from -= 1) {
    for (let to = index + 1; to < split.children.length; to += 1) {
      const cuts = sharedCuts(split.children.slice(from, to + 1), split.dir);
      if (!needed.every((cut) => cuts.some((c) => same(c, cut)))) break;
      const next = normalizeIslandTree({ ...tree, root: replaceNode(tree.root, split.id, () => turned(split, from, to, cuts)) });
      const depth = splitDepth(next.root);
      if (depth < least) { best = next; least = depth; }
    }
  }
  return best;
}

/** The portions of boundary `index` that can move alone: one, the whole of it, when nothing crosses it. */
function portionsOf(tree: IslandTree, split: IslandSplit, index: number): Span[] {
  const cuts = sharedCuts([split.children[index]!, split.children[index + 1]!], split.dir);
  const spans = spansOf(cuts);
  const free = cuts.length > 0 && spans.every((span) => turnAround(tree, split, index, innerCuts(span)) !== null);
  return free ? spans : spansOf([]);
}

// ---------------------------------------------------------------- finding a boundary

type Place = { tree: IslandTree; split: IslandSplit; index: number };

/** The split where the two islands are on either side of one boundary. */
function placeOf(tree: IslandTree, { dir, before, after }: IslandBoundary): Place | null {
  let node = tree.root;
  while (node.kind === 'split') {
    const a = node.children.findIndex((child) => findNode(child, before));
    const b = node.children.findIndex((child) => findNode(child, after));
    if (a === -1 || b === -1) return null;
    if (a !== b) return node.dir === dir && b === a + 1 ? { tree, split: node, index: a } : null;
    node = node.children[a]!;
  }
  return null;
}

/** The portion with both islands of `boundary` on its sides; none when it names a longer stretch. */
function spanHolding(split: IslandSplit, index: number, spans: readonly Span[], { before, after }: IslandBoundary): Span | undefined {
  return spans.find(({ lo, hi }) => findNode(between(split.children[index]!, lo, hi), before)
    && findNode(between(split.children[index + 1]!, lo, hi), after));
}

/** The same boundary on a tree where it moves alone: turned around when it is a portion of a longer one. */
function isolate(tree: IslandTree, boundary: IslandBoundary): Place | null {
  const place = placeOf(tree, boundary);
  if (!place) return null;
  const { split, index } = place;
  const spans = portionsOf(tree, split, index);
  if (spans.length === 1) return place;
  const span = spanHolding(split, index, spans, boundary);
  const alone = span ? turnAround(tree, split, index, innerCuts(span)) : null;
  return alone ? placeOf(alone, boundary) : place;
}

/** Runs a split op on a boundary. An op that moves nothing leaves the tree as it was, not turned around. */
export function atBoundary(
  tree: IslandTree, boundary: IslandBoundary, op: (tree: IslandTree, splitId: IslandId, index: number) => IslandResult,
): IslandResult {
  const place = isolate(tree, boundary);
  if (!place) return { tree, refused: 'unknownTarget' };
  const result = op(place.tree, place.split.id, place.index);
  return result.refused || result.tree === place.tree ? { tree, refused: result.refused } : result;
}

// ---------------------------------------------------------------- what the screen shows

const startOf = (g: GutterRect): number => (g.dir === 'row' ? g.rect.y : g.rect.x);
const lengthOf = (g: GutterRect): number => (g.dir === 'row' ? g.rect.height : g.rect.width);
const levelOf = (g: GutterRect): number => (g.dir === 'row' ? g.rect.x : g.rect.y);

/** The part of a boundary between two cuts. */
function portionRect(gutter: GutterRect, { lo, hi }: Span, gap: number): Rect {
  const whole = lengthOf(gutter) + gap;
  const start = startOf(gutter) + lo * whole;
  const length = Math.max(0, (hi - lo) * whole - gap);
  return onPixelGrid(gutter.dir === 'row'
    ? { ...gutter.rect, y: start, height: length }
    : { ...gutter.rect, x: start, width: length });
}

/** Every boundary that prolongs `seed` at the same level, gap after gap: the line the eye sees. */
function lineOf(gutters: readonly GutterRect[], seed: GutterRect, gap: number): GutterRect[] {
  const level = gutters.filter((g) => g !== seed && g.dir === seed.dir && Math.abs(levelOf(g) - levelOf(seed)) <= SAME_LINE_PX);
  const line = [seed];
  for (let grown = true; grown;) {
    const lo = Math.min(...line.map(startOf)) - gap - SAME_LINE_PX;
    const hi = Math.max(...line.map((g) => startOf(g) + lengthOf(g))) + gap + SAME_LINE_PX;
    const next = level.filter((g) => !line.includes(g) && startOf(g) <= hi && startOf(g) + lengthOf(g) >= lo);
    line.push(...next);
    grown = next.length > 0;
  }
  return line;
}

/** The smallest rectangle around a line. */
export function lineRect(line: readonly GutterRect[]): Rect {
  const x = Math.min(...line.map((g) => g.rect.x));
  const y = Math.min(...line.map((g) => g.rect.y));
  return {
    x,
    y,
    width: Math.max(...line.map((g) => g.rect.x + g.rect.width)) - x,
    height: Math.max(...line.map((g) => g.rect.y + g.rect.height)) - y,
  };
}

const keyOf = ({ dir, before, after }: IslandBoundary): string => `${dir}:${before}:${after}`;

/**
 * The handles over the gaps of a laid out tree: one per portion, and one per
 * crossing. `held` is the boundary being dragged: turning a grid can bring
 * tiles face to face that cut it further, and its handle must stay under the
 * pointer until the release.
 */
export function gridHandles(
  tree: IslandTree, gutters: readonly GutterRect[], gap: number, held: IslandBoundary | null = null,
): { handles: BoundaryHandle[]; crossings: LineCrossing[] } {
  const handles: BoundaryHandle[] = [];
  const crossings: LineCrossing[] = [];
  const heldAt = held && placeOf(tree, held);
  for (const gutter of gutters) {
    const split = findNode(tree.root, gutter.splitId);
    if (split?.kind !== 'split') continue;
    const { dir, index } = gutter;
    const a = split.children[index]!;
    const b = split.children[index + 1]!;
    const portions = portionsOf(tree, split, index);
    const whole = heldAt?.split.id === split.id && heldAt.index === index && !spanHolding(split, index, portions, held!);
    const spans = whole ? spansOf([]) : portions;
    for (const span of spans) {
      const boundary = whole ? held! : boundaryAt(a, b, dir, span);
      handles.push({
        key: keyOf(boundary),
        boundary,
        dir,
        rect: spans.length === 1 ? gutter.rect : portionRect(gutter, span, gap),
        share: split.ratios[index] ?? 0,
      });
    }
    const line = lineOf(gutters, gutter, gap);
    for (const cut of sharedCuts([a, b], dir)) {
      const at = cutsOf(a, dir).findIndex((c) => same(c, cut));
      const seed = gutters.find((g) => g.splitId === a.id && g.index === at);
      if (!seed) continue;
      const other = lineOf(gutters, seed, gap);
      crossings.push({
        key: `cross:${split.id}:${index}:${a.id}:${at}`,
        rect: dir === 'row'
          ? { ...gutter.rect, y: seed.rect.y, height: seed.rect.height }
          : { ...gutter.rect, x: seed.rect.x, width: seed.rect.width },
        lines: dir === 'row' ? { row: line, column: other } : { row: other, column: line },
      });
    }
  }
  return { handles, crossings };
}

// ---------------------------------------------------------------- moving a line

/** Takes one boundary, or one portion of it, in hand. `null` when the tree no longer has it. */
export function grabBoundary(tree: IslandTree, boundary: IslandBoundary, { box, gap, minOf }: GridStage): LineGrab | null {
  const place = isolate(tree, boundary);
  if (!place) return null;
  // A grid too small for its minimums already: turned, it could ask for more
  // room than there is, and the whole workspace would fold into tabs.
  if (place.tree !== tree && !fitsMinimums(place.tree, box, gap, minOf)) return null;
  const { split, index } = place;
  const gutter = layoutRects(place.tree, box, gap).gutters.find((g) => g.splitId === split.id && g.index === index);
  if (!gutter) return null;
  const { ratios } = split;
  const whole = Math.max(1, gutter.size + gap);
  const mins = minFractions(split, gutter.size, gap, minOf);
  // Read on the turned tree: the portions left behind are levels to come back to.
  const levels = neighbourLevels(place.tree, split.id);
  const mirror = grabMirror(tree, boundary, place, { box, gap, minOf });
  return {
    whole,
    hold: (px, free) => snapBoundary(ratios, index, px / whole, mins, levels, !free) * whole,
    // The mirror first undone: its key may have been let go on the way.
    op: (px) => (current) => atBoundary(mirror?.restore(current) ?? current, boundary, (tr, id, at) =>
      resizeAt(setSplitRatios(tr, id, ratios), id, at, px / whole, mins)),
    ...(mirror ? { mirror } : {}),
  };
}

/**
 * The mirror of a boundary on a page of exactly three columns: what one side
 * gains the other gains too. A portion of a grid moves its own row of three
 * when it has one, the three whole columns otherwise.
 */
function grabMirror(
  tree: IslandTree, boundary: IslandBoundary, alone: Place, { box, gap, minOf }: GridStage,
): (NonNullable<LineGrab['mirror']> & { restore: (tree: IslandTree) => IslandTree }) | null {
  const threeColumns = (place: Place | null): number | null => {
    if (!place || place.split.dir !== 'row' || place.split.children.length !== 3) return null;
    const size = layoutRects(place.tree, box, gap).gutters.find((g) => g.splitId === place.split.id)?.size;
    return size !== undefined && Math.abs(size - box.width) <= SAME_LINE_PX ? size : null;
  };
  const portion = threeColumns(alone);
  const place = portion !== null ? alone : placeOf(tree, boundary);
  const size = portion ?? threeColumns(place);
  if (!place || size === null) return null;
  const { split, index } = place;
  const [left, middle, right] = split.ratios as [number, number, number];
  const mins = minFractions(split, size, gap, minOf);
  const whole = Math.max(1, size + gap);
  const levels = neighbourLevels(place.tree, split.id);
  // The right boundary goes left for its column to grow.
  const towards = index === 0 ? 1 : -1;
  const least = -Math.max(0, Math.min(left - (mins[0] ?? 0), right - (mins[2] ?? 0)));
  const most = Math.max(0, (middle - (mins[1] ?? 0)) / 2);
  const at = (current: IslandTree, op: (tr: IslandTree, id: IslandId) => IslandResult): IslandResult => {
    if (portion !== null) return atBoundary(current, boundary, op);
    const found = placeOf(current, boundary);
    return found ? op(found.tree, found.split.id) : { tree: current, refused: 'unknownTarget' };
  };
  const put = (tr: IslandTree, id: IslandId, ratios: readonly number[]): IslandResult => {
    const found = findNode(tr.root, id);
    return found?.kind === 'split' && found.dir === 'row' && found.children.length === 3
      ? { tree: setSplitRatios(tr, id, ratios), refused: null }
      : { tree: tr, refused: 'unknownTarget' };
  };
  return {
    hold: (px, free) => {
      const moved = snapBoundary(split.ratios, index, px / whole, mins, levels, !free);
      return towards * Math.max(least, Math.min(most, towards * moved)) * whole;
    },
    op: (px) => (current) => {
      const gain = Math.max(least, Math.min(most, towards * px / whole));
      return at(current, (tr, id) => put(tr, id, [left + gain, middle - 2 * gain, right + gain]));
    },
    // Its own row is set back by the move itself; the whole columns are not.
    restore: (current) => (portion !== null ? current : setSplitRatios(current, split.id, split.ratios)),
  };
}

/**
 * Several moves as one op, refused as a whole when one of them is. The two
 * lines of a crossing never share a split, nor does moving one change the
 * lengths the other is counted over: their order does not matter.
 */
export function together(ops: readonly ((tree: IslandTree) => IslandResult)[]): (tree: IslandTree) => IslandResult {
  return (current) => {
    let tree = current;
    for (const op of ops) {
      const result = op(tree);
      if (result.refused) return { tree: current, refused: result.refused };
      tree = result.tree;
    }
    return { tree, refused: null };
  };
}

/** Takes a whole line in hand: every boundary along it moves by the same distance. */
export function grabLine(tree: IslandTree, line: readonly GutterRect[], { gap, minOf }: GridStage): LineGrab | null {
  const parts = line.flatMap((gutter) => {
    const split = findNode(tree.root, gutter.splitId);
    if (split?.kind !== 'split') return [];
    const { index } = gutter;
    const whole = Math.max(1, gutter.size + gap);
    const mins = minFractions(split, gutter.size, gap, minOf);
    const a = split.ratios[index] ?? 0;
    const b = split.ratios[index + 1] ?? 0;
    const half = (a + b) / 2;
    return [{
      id: split.id, ratios: split.ratios, index, whole, mins,
      // The floor of `resizeAt`, in a pair too small for both minimums.
      back: (Math.min(mins[index] ?? 0, half) - a) * whole,
      forth: (b - Math.min(mins[index + 1] ?? 0, half)) * whole,
    }];
  });
  const lead = parts[0];
  if (!lead) return null;
  const back = Math.max(...parts.map((part) => part.back));
  const forth = Math.min(...parts.map((part) => part.forth));
  const levels = neighbourLevels(tree, lead.id, parts.map((part) => part.id));
  return {
    whole: lead.whole,
    hold: (px, free) => (back > forth ? 0 : Math.min(forth, Math.max(back,
      snapBoundary(lead.ratios, lead.index, px / lead.whole, lead.mins, levels, !free) * lead.whole))),
    op: (px) => together(parts.map((part) => (current) =>
      resizeAt(setSplitRatios(current, part.id, part.ratios), part.id, part.index, px / part.whole, part.mins))),
  };
}
