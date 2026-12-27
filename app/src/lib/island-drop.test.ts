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
  islandDropTargetAt,
  windowSnapEdgeAt,
  windowSnapEdgesAt,
  windowSnapTargetsAt,
  planIslandDrop,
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

test('the target under the pointer: bands first, the tab bar is a tab, the body has edges, a gutter has nothing', () => {
  const base = defaultIslandTree();
  const route = leafIds(base)[0]!;
  const split = ok(insertAt(base, route, 'right', term('a')));
  const box = { x: 0, y: 0, width: 1008, height: 600 };
  const layout = layoutRects(split, box, 8);
  const [left, right] = leafIds(split) as [string, string];
  const options = { headerPx: 32, rootBand: 24, tabIndexAt: () => 1 };
  assert.deepEqual(islandDropTargetAt(layout, box, 10, 300, options), { kind: 'root', edge: 'left' });
  assert.deepEqual(islandDropTargetAt(layout, box, 500, 590, options), { kind: 'root', edge: 'bottom' });
  assert.deepEqual(islandDropTargetAt(layout, box, 250, 3, options), { kind: 'root', edge: 'top' }, 'a sliver above the tab bars');
  assert.deepEqual(islandDropTargetAt(layout, box, 250, 12, options), { kind: 'island', islandId: left, region: 'center', index: 1 }, 'the tab bar wins below it');
  assert.deepEqual(islandDropTargetAt(layout, box, 250, 40, options), { kind: 'island', islandId: left, region: 'top' }, 'just under the header');
  assert.deepEqual(islandDropTargetAt(layout, box, 250, 30, options), { kind: 'island', islandId: left, region: 'center', index: 1 }, 'over the tab bar');
  assert.deepEqual(islandDropTargetAt(layout, box, 250, 300, options), { kind: 'island', islandId: left, region: 'center' });
  assert.deepEqual(islandDropTargetAt(layout, box, 480, 300, options), { kind: 'island', islandId: left, region: 'right' });
  assert.deepEqual(islandDropTargetAt(layout, box, 560, 300, options), { kind: 'island', islandId: right, region: 'left' });
  assert.equal(islandDropTargetAt(layout, box, 503, 300, options), null, 'the gutter');
  assert.equal(islandDropTargetAt(layout, box, 2000, 300, options), null, 'outside');
  // One island, no header and no band: the frame itself, by its regions.
  const single = layoutRects(base, box, 8);
  assert.deepEqual(islandDropTargetAt(single, box, 5, 300, { headerPx: 0, rootBand: 0 }), { kind: 'island', islandId: route, region: 'left' });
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

test('between two tiles of a column: the gap, below the upper one and above the lower one name the same place', () => {
  const { tree, a, b, route, stack, row } = column();
  // Each column is 500 wide; each of the three tiles 200 high, 8 px apart.
  const box = { x: 0, y: 0, width: 1008, height: 616 };
  const layout = layoutRects(tree, box, 8);
  const at = (x: number, y: number) => islandDropTargetAt(layout, box, x, y, { headerPx: 32, rootBand: 24, tabIndexAt: () => 0, tree });
  const first = { kind: 'between', splitId: stack, index: 0, dir: 'column' };
  assert.deepEqual(at(250, 204), first, 'the gap');
  assert.deepEqual(at(250, 180), first, 'the bottom of the upper tile');
  assert.deepEqual(at(250, 212), first, 'the top of the lower header');
  assert.deepEqual(at(250, 250), first, 'under the lower header');
  assert.deepEqual(at(250, 412), { ...first, index: 1 }, 'the next gap');
  assert.deepEqual(at(250, 228), { kind: 'island', islandId: b, region: 'center', index: 0 }, 'the tab bar is still a tab');
  assert.deepEqual(at(250, 320), { kind: 'island', islandId: b, region: 'center' }, 'the middle too');
  assert.deepEqual(at(250, 36), { kind: 'island', islandId: a, region: 'top' }, 'above the first tile: nothing to insert between');
  assert.deepEqual(at(504, 300), { kind: 'between', splitId: row, index: 0, dir: 'row' }, 'between the two columns');
  assert.deepEqual(at(530, 300), { kind: 'between', splitId: row, index: 0, dir: 'row' });
  assert.deepEqual(at(480, 320), { kind: 'island', islandId: b, region: 'right' }, 'beside one tile of the stack only');
  assert.deepEqual(at(250, 612), { kind: 'root', edge: 'bottom' }, 'the border still spans the workspace');
  assert.deepEqual(at(750, 300), { kind: 'island', islandId: route, region: 'center' });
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

test('a moved window docks around the gap between two tiles, and stays a popup in their middle', () => {
  const { tree, a, b, stack, row } = column();
  const box = { x: 0, y: 0, width: 1008, height: 616 };
  const viewport = { x: -60, y: -48, width: 1100, height: 700 };
  const layout = layoutRects(tree, box, 8);
  const at = (x: number, y: number) => windowSnapTargetsAt(layout, box, x, y, viewport, new Set(), tree);
  const first = { kind: 'between', splitId: stack, index: 0, dir: 'column' };
  assert.deepEqual(at(250, 204), [first]);
  assert.deepEqual(at(250, 170), [first], 'the bottom of the upper tile');
  assert.deepEqual(at(250, 240), [first], 'the top of the lower one');
  assert.deepEqual(at(250, 308), [], 'the middle of a tile: a popup');
  assert.deepEqual(at(250, 20), [{ kind: 'island', islandId: a, region: 'top' }], 'above the first tile');
  assert.deepEqual(at(504, 308), [{ kind: 'between', splitId: row, index: 0, dir: 'row' }]);
  assert.deepEqual(at(480, 308), [{ kind: 'island', islandId: b, region: 'right' }]);
  assert.deepEqual(at(250, 645), [{ kind: 'root', edge: 'bottom' }], 'the border still spans the workspace');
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

test('a popup answers before what is under it, with its centre only', () => {
  const base = ok(insertAtRoot(defaultIslandTree(), 'right', term('a')));
  const leaf = collectLeaves(base.root).find((l) => l.tabs[0]?.content.type !== 'host:route')!;
  const popup = ok(planIslandDrop(base, { kind: 'island', islandId: leaf.id }, { kind: 'float', rect: point }, resolve));
  const box = { x: 0, y: 0, width: 1000, height: 600 };
  const layout = layoutRects(popup, box, 8);
  const rect = floatOf(popup, leaf.id)!.rect;
  const islands = { ...layout.islands, [leaf.id]: { x: rect.x * 1000, y: rect.y * 600, width: rect.width * 1000, height: rect.height * 600 } };
  const hit = islandDropTargetAt({ ...layout, islands }, box, rect.x * 1000 + 3, rect.y * 600 + 100, {
    headerPx: 32,
    rootBand: 24,
    floatIds: new Set([leaf.id]),
  });
  assert.deepEqual(hit, { kind: 'island', islandId: leaf.id, region: 'center', index: undefined });
});

test('popup targets: same place is the same target, and the pill has its own label', () => {
  assert.equal(sameDropTarget({ kind: 'float', rect: point }, { kind: 'float', rect: { ...point, x: point.x + 0.001 } }), true);
  assert.equal(sameDropTarget({ kind: 'float', rect: point }, { kind: 'float', rect: { ...point, x: point.x + 0.2 } }), false);
  assert.equal(dropLabelKey({ kind: 'float', rect: point }), 'islands.drop.float');
});

test('the screen\'s border a moved window is pressed against', () => {
  const view = { width: 1440, height: 900 };
  assert.equal(windowSnapEdgeAt(720, 450, view), null, 'the middle of the page: nothing');
  assert.equal(windowSnapEdgeAt(200, 450, view), null, 'near a split, far from the border: nothing');
  assert.equal(windowSnapEdgeAt(4, 450, view), 'left');
  assert.equal(windowSnapEdgeAt(1439, 450, view), 'right');
  assert.equal(windowSnapEdgeAt(720, 2, view), 'top');
  assert.equal(windowSnapEdgeAt(720, 890, view), 'bottom');
  assert.equal(windowSnapEdgeAt(2, 10, view), 'left', 'a corner: the nearest edge');
  assert.equal(windowSnapEdgeAt(-30, 450, view), 'left', 'a pointer past the border still counts');
  assert.equal(windowSnapEdgeAt(4, 450, { width: 0, height: 0 }), null);
});

test('near an edge: the whole workspace against the screen\'s border, one column a little further in', () => {
  // A 48 px top bar and a 60 px nav rail around the workspace; `viewport` in its coordinates.
  const box = { x: 0, y: 0, width: 1200, height: 800 };
  const viewport = { x: -60, y: -48, width: 1268, height: 856 };
  const layout = { islands: { page: { x: 0, y: 0, width: 596, height: 800 }, term: { x: 604, y: 0, width: 596, height: 800 }, pop: { x: 300, y: 300, width: 400, height: 400 } }, gutters: [] };
  const at = (x: number, y: number) => windowSnapTargetsAt(layout, box, x, y, viewport, new Set(['pop']));
  const under = (islandId: string, region: 'top' | 'bottom') => [{ kind: 'island', islandId, region }];
  assert.deepEqual(at(600, 800), [{ kind: 'root', edge: 'bottom' }]);
  assert.deepEqual(at(50, 800), [{ kind: 'root', edge: 'bottom' }], 'wherever along the edge');
  assert.deepEqual(at(1150, 750), under('term', 'bottom'), 'further in: the column');
  assert.deepEqual(at(640, 750), under('term', 'bottom'), 'near the middle of the edge too');
  assert.deepEqual(at(500, 750), under('page', 'bottom'));
  assert.deepEqual(at(600, 700), [], 'deeper: nothing');
  assert.deepEqual(at(300, -40), [{ kind: 'root', edge: 'top' }]);
  assert.deepEqual(at(300, -10), under('page', 'top'), 'over the top bar: already the column');
  assert.deepEqual(at(300, 60), under('page', 'top'));
  assert.deepEqual(at(1150, 400), [], 'one island along that edge: only the border docks');
  assert.deepEqual(at(1205, 400), [{ kind: 'root', edge: 'right' }]);
  assert.deepEqual(windowSnapEdgesAt(1190, 795, { width: 1200, height: 800 }), ['bottom', 'right'], 'a corner: both, nearest first');

  // The same on the sides: the whole height, or the height of one row.
  const rows = { islands: { a: { x: 0, y: 0, width: 1200, height: 396 }, b: { x: 0, y: 404, width: 1200, height: 396 } }, gutters: [] };
  assert.deepEqual(windowSnapTargetsAt(rows, box, -50, 500, viewport), [{ kind: 'root', edge: 'left' }]);
  assert.deepEqual(windowSnapTargetsAt(rows, box, 40, 500, viewport), [{ kind: 'island', islandId: 'b', region: 'left' }]);
});
