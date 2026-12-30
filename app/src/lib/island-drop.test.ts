import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addTab,
  collectLeaves,
  floatOf,
  floatRectAt,
  defaultIslandTree,
  insertAt,
  insertAtRoot,
  layoutRects,
  ISLAND_LIMITS,
  type IslandContent,
  type IslandNode,
  type IslandSplit,
  type IslandTree,
} from './island-tree';
import {
  betweenPreviewRect,
  dropLabelKey,
  dropPreviewRect,
  planIslandDrop,
  popupTargetAt,
  rootPreviewRect,
  sameDropTarget,
  tabInsertIndex,
  type ResolvedContent,
} from './island-drop';

const TERM = '@timon/terminal-web:session';
const term = (sessionId: string): IslandContent => ({ type: TERM, params: { sessionId } });

/** The registry as the workspace would answer it: terminals only, one tab per session. */
function resolve(content: IslandContent): ResolvedContent | null {
  if (content.type !== TERM || typeof content.params.sessionId !== 'string') return null;
  return { content, options: { existing: (other) => other.params.sessionId === content.params.sessionId } };
}

function shape(node: IslandNode): string {
  if (node.kind === 'leaf') {
    return node.tabs.map((tab) => (tab.content.type === 'host:route' ? 'route' : String(tab.content.params.sessionId))).join('+');
  }
  return `${node.dir}(${node.children.map(shape).join(',')})`;
}

function ok(plan: { tree: IslandTree; refused: unknown }): IslandTree {
  assert.equal(plan.refused, null);
  return plan.tree;
}

const leafIds = (tree: IslandTree) => collectLeaves(tree.root).map((leaf) => leaf.id);

test('a content dropped on the four edges and the centre of an island: column, stack, tab', () => {
  const base = defaultIslandTree();
  const route = leafIds(base)[0]!;
  const at = (region: 'left' | 'right' | 'top' | 'bottom' | 'center') =>
    shape(ok(planIslandDrop(base, { kind: 'content', content: term('a') }, { kind: 'island', islandId: route, region }, resolve)).root);
  assert.equal(at('right'), 'row(route,a)');
  assert.equal(at('left'), 'row(a,route)');
  assert.equal(at('bottom'), 'column(route,a)');
  assert.equal(at('top'), 'column(a,route)');
  assert.equal(at('center'), 'route+a');
});

test('a content no type takes is refused, and so is one past the limits', () => {
  const base = defaultIslandTree();
  const route = leafIds(base)[0]!;
  const unknown = planIslandDrop(base, { kind: 'content', content: { type: 'acme:x', params: {} } }, { kind: 'island', islandId: route, region: 'right' }, resolve);
  assert.equal(unknown.refused, 'unknownType');
  assert.equal(unknown.tree, base, 'the tree is untouched');
  let full = base;
  for (let i = 0; i < ISLAND_LIMITS.islands - 1; i += 1) full = ok(insertAtRoot(full, 'right', term(`c${i}`)));
  const over = planIslandDrop(full, { kind: 'content', content: term('x') }, { kind: 'root', edge: 'left' }, resolve);
  assert.equal(over.refused, 'maxIslands');
});

test('a singleton content already open moves instead of opening twice', () => {
  const base = defaultIslandTree();
  const route = leafIds(base)[0]!;
  const one = ok(insertAt(base, route, 'right', term('a')));
  const moved = ok(planIslandDrop(one, { kind: 'content', content: term('a') }, { kind: 'island', islandId: route, region: 'bottom' }, resolve));
  assert.equal(shape(moved.root), 'column(route,a)');
});

test('a tab dragged to an edge founds an island; to the centre of another it joins it; to a band, a full column', () => {
  const base = defaultIslandTree();
  const route = leafIds(base)[0]!;
  // route | a+b
  const split = ok(insertAt(base, route, 'right', term('a')));
  const right = leafIds(split)[1]!;
  const tabs = ok(addTab(split, right, term('b')));
  const b = collectLeaves(tabs.root)[1]!.tabs[1]!.id;
  assert.equal(shape(ok(planIslandDrop(tabs, { kind: 'tab', tabId: b }, { kind: 'island', islandId: route, region: 'bottom' }, resolve)).root), 'row(column(route,b),a)');
  assert.equal(shape(ok(planIslandDrop(tabs, { kind: 'tab', tabId: b }, { kind: 'island', islandId: route, region: 'center' }, resolve)).root), 'row(route+b,a)');
  assert.equal(shape(ok(planIslandDrop(tabs, { kind: 'tab', tabId: b }, { kind: 'island', islandId: route, region: 'center', index: 0 }, resolve)).root), 'row(b+route,a)');
  assert.equal(shape(ok(planIslandDrop(tabs, { kind: 'tab', tabId: b }, { kind: 'root', edge: 'left' }, resolve)).root), 'row(b,route,a)');
  // Reordered within its own island, through the tab bar.
  assert.equal(shape(ok(planIslandDrop(tabs, { kind: 'tab', tabId: b }, { kind: 'island', islandId: right, region: 'center', index: 0 }, resolve)).root), 'row(route,b+a)');
});

test('a drop that would change nothing is refused as "self"', () => {
  const base = defaultIslandTree();
  const route = leafIds(base)[0]!;
  const split = ok(insertAt(base, route, 'right', term('a')));
  const right = leafIds(split)[1]!;
  const aTab = collectLeaves(split.root)[1]!.tabs[0]!.id;
  // The only tab of an island, against its own island.
  assert.equal(planIslandDrop(split, { kind: 'tab', tabId: aTab }, { kind: 'island', islandId: right, region: 'left' }, resolve).refused, 'self');
  // Back on its own body.
  assert.equal(planIslandDrop(split, { kind: 'tab', tabId: aTab }, { kind: 'island', islandId: right, region: 'center' }, resolve).refused, 'self');
  // An island on itself, whatever the region.
  for (const region of ['left', 'center', 'bottom'] as const) {
    assert.equal(planIslandDrop(split, { kind: 'island', islandId: right }, { kind: 'island', islandId: right, region }, resolve).refused, 'self');
  }
  // Already the last column: the band on its side changes nothing.
  assert.equal(planIslandDrop(split, { kind: 'island', islandId: right }, { kind: 'root', edge: 'right' }, resolve).refused, 'self');
  // The only island of the view has nowhere to go.
  assert.equal(planIslandDrop(base, { kind: 'island', islandId: route }, { kind: 'root', edge: 'left' }, resolve).refused, 'self');
});

test('a whole island: against an edge it moves, in the centre its tabs join the target', () => {
  const base = defaultIslandTree();
  const route = leafIds(base)[0]!;
  const split = ok(insertAt(base, route, 'right', term('a')));
  const right = leafIds(split)[1]!;
  const moved = ok(planIslandDrop(split, { kind: 'island', islandId: right }, { kind: 'island', islandId: route, region: 'top' }, resolve));
  assert.equal(shape(moved.root), 'column(a,route)');
  assert.ok(leafIds(moved).includes(right), 'it keeps its id');
  const merged = ok(planIslandDrop(split, { kind: 'island', islandId: right }, { kind: 'island', islandId: route, region: 'center' }, resolve));
  assert.equal(shape(merged.root), 'route+a');
});

/** Two columns: `a`, `b`, `c` stacked on the left at equal heights, the route alone on the right. */
function column() {
  const base = defaultIslandTree();
  const route = leafIds(base)[0]!;
  let tree = ok(insertAt(base, route, 'left', term('a')));
  const a = leafIds(tree)[0]!;
  tree = ok(insertAt(tree, a, 'bottom', term('b')));
  const b = leafIds(tree)[1]!;
  tree = ok(insertAt(tree, b, 'bottom', term('c')));
  const root = tree.root as IslandSplit;
  const stack = { ...(root.children[0] as IslandSplit), ratios: [1 / 3, 1 / 3, 1 / 3] };
  tree = { ...tree, root: { ...root, children: [stack, root.children[1]!] } };
  const [, , c] = leafIds(tree) as [string, string, string];
  return { tree, route, a, b, c, stack: stack.id, row: root.id };
}

test('the place between two tiles of a column: their width, astride the gap', () => {
  const { tree, stack } = column();
  // Each column is 500 wide; each of the three tiles 200 high, 8 px apart.
  const layout = layoutRects(tree, { x: 0, y: 0, width: 1008, height: 616 }, 8);
  const preview = betweenPreviewRect(tree, layout, { splitId: stack, index: 0, dir: 'column' })!;
  assert.equal(preview.width, 500, 'the width of the column only');
  assert.ok(Math.abs(preview.y - (200 - 200 / 3)) < 1e-6 && Math.abs(preview.height - (400 / 3 + 8)) < 1e-6, 'astride the gap');
  assert.equal(betweenPreviewRect(tree, layout, { splitId: 'gone', index: 0, dir: 'column' }), null);
});

test('a drop between two tiles inserts there, from outside, from the stack, from another column or from a popup', () => {
  const { tree, a, c, route, stack, row } = column();
  const seam = (index: number) => ({ kind: 'between', splitId: stack, index, dir: 'column' }) as const;
  const inserted = ok(planIslandDrop(tree, { kind: 'content', content: term('n') }, seam(0), resolve));
  assert.equal(shape(inserted.root), 'row(column(a,n,b,c),route)');
  const ratios = ((inserted.root as IslandSplit).children[0] as IslandSplit).ratios;
  [2 / 9, 2 / 9, 2 / 9, 1 / 3].forEach((r, i) => assert.ok(Math.abs(ratios[i]! - r) < 1e-9, 'only its two neighbours give room'));
  const within = ok(planIslandDrop(tree, { kind: 'island', islandId: c }, seam(0), resolve));
  assert.equal(shape(within.root), 'row(column(a,c,b),route)');
  assert.ok(leafIds(within).includes(c), 'it keeps its id');
  assert.equal(shape(ok(planIslandDrop(tree, { kind: 'island', islandId: a }, seam(1), resolve)).root), 'row(column(b,a,c),route)');
  assert.equal(shape(ok(planIslandDrop(tree, { kind: 'island', islandId: route }, seam(1), resolve)).root), 'column(a,b,route,c)');
  assert.equal(shape(ok(planIslandDrop(tree, { kind: 'content', content: term('c') }, { kind: 'between', splitId: row, index: 0, dir: 'row' }, resolve)).root), 'row(column(a,b),c,route)');
  const popup = ok(planIslandDrop(tree, { kind: 'island', islandId: c }, { kind: 'float', rect: floatRectAt(0.5, 0.5) }, resolve));
  const docked = ok(planIslandDrop(popup, { kind: 'island', islandId: c }, seam(0), resolve));
  assert.equal(shape(docked.root), 'row(column(a,c,b),route)');
  assert.equal(docked.floats, undefined);
  const tabbed = ok(addTab(tree, c, term('t')));
  const t = collectLeaves(tabbed.root).find((leaf) => leaf.id === c)!.tabs[1]!.id;
  assert.equal(shape(ok(planIslandDrop(tabbed, { kind: 'tab', tabId: t }, seam(0), resolve)).root), 'row(column(a,t,b,c),route)');
  // Beside its own place, or in a split that is gone.
  assert.equal(planIslandDrop(tree, { kind: 'island', islandId: a }, seam(0), resolve).refused, 'self');
  assert.equal(planIslandDrop(tree, { kind: 'content', content: term('n') }, { ...seam(0), splitId: 'gone' }, resolve).refused, 'unknownTarget');
});

test('a tab lands after the tabs whose middle is left of the pointer, the dragged one left out', () => {
  const tabs = [{ id: 'a', left: 0, width: 100 }, { id: 'b', left: 100, width: 100 }, { id: 'c', left: 200, width: 100 }];
  assert.equal(tabInsertIndex(tabs, 10), 0);
  assert.equal(tabInsertIndex(tabs, 160), 2);
  assert.equal(tabInsertIndex(tabs, 400), 3);
  // `a` dragged past `b`: its final place is 1, not 2.
  assert.equal(tabInsertIndex(tabs, 160, 'a'), 1);
});

test('the preview covers the place the content will take', () => {
  const rect = { x: 100, y: 0, width: 400, height: 300 };
  assert.deepEqual(dropPreviewRect(rect, 'right', 32), { x: 300, y: 0, width: 200, height: 300 });
  assert.deepEqual(dropPreviewRect(rect, 'top', 32), { x: 100, y: 0, width: 400, height: 150 });
  assert.deepEqual(dropPreviewRect(rect, 'center', 32), { x: 100, y: 32, width: 400, height: 268 }, 'the body, under the tab bar');
  const base = defaultIslandTree();
  const box = { x: 0, y: 0, width: 900, height: 600 };
  assert.deepEqual(rootPreviewRect(base, box, 'left'), { x: 0, y: 0, width: 450, height: 600 });
  const two = ok(insertAtRoot(base, 'right', term('a')));
  assert.deepEqual(rootPreviewRect(two, box, 'right'), { x: 600, y: 0, width: 300, height: 600 }, 'one more third of the row');
  assert.deepEqual(rootPreviewRect(two, box, 'bottom'), { x: 0, y: 300, width: 900, height: 300 });
});

test('labels and target identity', () => {
  assert.equal(dropLabelKey({ kind: 'root', edge: 'left' }), 'islands.drop.root.left');
  assert.equal(dropLabelKey({ kind: 'island', islandId: 'x', region: 'center' }), 'islands.drop.center');
  assert.equal(dropLabelKey({ kind: 'island', islandId: 'x', region: 'center', index: 0 }), 'islands.drop.stack');
  assert.ok(sameDropTarget({ kind: 'island', islandId: 'x', region: 'left' }, { kind: 'island', islandId: 'x', region: 'left' }));
  assert.ok(!sameDropTarget({ kind: 'island', islandId: 'x', region: 'center', index: 1 }, { kind: 'island', islandId: 'x', region: 'center', index: 2 }));
  assert.ok(!sameDropTarget({ kind: 'root', edge: 'left' }, null));
});

// ---------------------------------------------------------------- popups

const point = floatRectAt(0.5, 0.5);

test('a content dropped with no island named opens as a popup, and an open one moves out', () => {
  const base = defaultIslandTree();
  const popup = ok(planIslandDrop(base, { kind: 'content', content: term('a') }, { kind: 'float', rect: point }, resolve));
  assert.equal(popup.floats?.length, 1);
  assert.equal(shape(popup.root), 'route');
  const open = ok(planIslandDrop(base, { kind: 'content', content: term('b') }, { kind: 'island', islandId: leafIds(base)[0]!, region: 'right' }, resolve));
  const moved = ok(planIslandDrop(open, { kind: 'content', content: term('b') }, { kind: 'float', rect: point }, resolve));
  assert.equal(moved.floats?.length, 1);
  assert.equal(shape(moved.root), 'route');
});

test('a tab or an island dropped with no island named becomes a popup; a popup keeps its size', () => {
  const base = ok(insertAtRoot(defaultIslandTree(), 'right', term('a')));
  const leaf = collectLeaves(base.root).find((l) => l.tabs[0]?.content.type !== 'host:route')!;
  const asIsland = ok(planIslandDrop(base, { kind: 'island', islandId: leaf.id }, { kind: 'float', rect: point }, resolve));
  assert.equal(floatOf(asIsland, leaf.id)?.rect.width, point.width);
  const resized = { ...floatOf(asIsland, leaf.id)!.rect, width: 0.7 };
  const big = { ...asIsland, floats: [{ ...asIsland.floats![0]!, rect: resized }] };
  const moved = ok(planIslandDrop(big, { kind: 'island', islandId: leaf.id }, { kind: 'float', rect: floatRectAt(0.3, 0.3) }, resolve));
  assert.equal(floatOf(moved, leaf.id)?.rect.width, 0.7);
  const asTab = ok(planIslandDrop(base, { kind: 'tab', tabId: leaf.tabs[0]!.id }, { kind: 'float', rect: point }, resolve));
  assert.equal(asTab.floats?.length, 1);
});

test('the route\'s island cannot become a popup', () => {
  const base = defaultIslandTree();
  const plan = planIslandDrop(base, { kind: 'island', islandId: leafIds(base)[0]! }, { kind: 'float', rect: point }, resolve);
  assert.equal(plan.refused, 'routeTab');
});

test('a popup has a title bar and a centre, no sides', () => {
  const base = ok(insertAtRoot(defaultIslandTree(), 'right', term('a')));
  const leaf = collectLeaves(base.root).find((l) => l.tabs[0]?.content.type !== 'host:route')!;
  const popup = ok(planIslandDrop(base, { kind: 'island', islandId: leaf.id }, { kind: 'float', rect: point }, resolve));
  const box = { x: 0, y: 0, width: 1000, height: 600 };
  const layout = layoutRects(popup, box, 8);
  const rect = floatOf(popup, leaf.id)!.rect;
  const islands = { ...layout.islands, [leaf.id]: { x: rect.x * 1000, y: rect.y * 600, width: rect.width * 1000, height: rect.height * 600 } };
  const at = (down: number) => popupTargetAt({ ...layout, islands }, rect.x * 1000 + 3, rect.y * 600 + down, new Set([leaf.id]), { headerPx: 32, tabIndexAt: () => 1 });
  assert.deepEqual(at(100), { kind: 'island', islandId: leaf.id, region: 'center', index: undefined });
  assert.deepEqual(at(10), { kind: 'island', islandId: leaf.id, region: 'center', index: 1 });
});

test('popup targets: same place is the same target, and the pill has its own label', () => {
  assert.equal(sameDropTarget({ kind: 'float', rect: point }, { kind: 'float', rect: { ...point, x: point.x + 0.001 } }), true);
  assert.equal(sameDropTarget({ kind: 'float', rect: point }, { kind: 'float', rect: { ...point, x: point.x + 0.2 } }), false);
  assert.equal(dropLabelKey({ kind: 'float', rect: point }), 'islands.drop.float');
});
