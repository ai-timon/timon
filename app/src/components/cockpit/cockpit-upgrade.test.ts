/**
 * Updating from a published version (0.1.7 to 0.1.18), whose cockpit was a page
 * of three columns beside a right sidebar.
 *
 * What it stored, per account, view and project: `<key>.widgets` (which card,
 * in which column, at which rank and height), `<key>.islands` once something
 * was opened beside the page, and named layouts holding a copy of those rows.
 * All of it must show in the grid, none of it may be written before a gesture,
 * and what a gesture writes must still read in the version one goes back to.
 */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { waitUntil } from '@/lib/test-wait';
import { mergeWorkspaceWidgets } from '../widget-host/widget-defaults';
import { widgetStacks, widgetsOfZone, type WidgetConstraints, type WidgetLayout, type ZoneId } from '../widget-host/widget-layout';
import {
  HOST_ROUTE, activateTab, allLeaves, collectLeaves, defaultIslandTree, insertAt, layoutRects, openFloat, readIslandTree, setFloatPinned,
  type IslandLeaf, type IslandNode, type IslandTree, type Rect,
} from '../../lib/island-tree';
import { mergeAmbient, readAmbient } from '../../lib/island-ambient';
import { BOARD_ZONES, RIGHT_SIDEBAR, WIDGET_CARD_TYPE, boardTree, boardWidgets, closedCards, holdsGrid, widgetOfTab } from './cockpit-bento';

const SHELL = 'acme:shell';
const id = (key: string) => `plugin:acme:${key}`;
const KEYS = ['bell', 'chat', 'jobs', 'tasks', 'todo', 'issues', 'git', 'spare'];
const CATALOG: WidgetConstraints[] = KEYS.map((key, i) => ({
  id: id(key), defaultHeight: 200, minHeight: 80, defaultZone: 'gauche', defaultRank: i,
}));

/** A `<key>.widgets` row as 0.1.18 wrote it: shares, a stack of tabs, a height in pixels, looks, a card taken out. */
const WIDGETS = [
  { id: id('chat'), rail: 'gauche', rang: 0, hauteur: 520, heightMode: 'fill', fillPercent: 70, borderless: true, transparent: true },
  { id: id('spare'), rail: 'gauche', rang: 1, hauteur: 160, heightMode: 'fill', fillPercent: 30 },
  { id: id('jobs'), rail: 'centre', rang: 0, hauteur: 520, heightMode: 'fill', untitled: true },
  { id: id('tasks'), rail: 'droite', rang: 0, hauteur: 300, heightMode: 'fill', fillPercent: 25 },
  { id: id('todo'), rail: 'droite', rang: 1, hauteur: 300, heightMode: 'fill', fillPercent: 75, group: 'stack:t:1' },
  { id: id('issues'), rail: 'droite', rang: 2, hauteur: 300, heightMode: 'fill', fillPercent: 75, group: 'stack:t:1', activeTab: true },
  { id: id('bell'), rail: RIGHT_SIDEBAR, rang: 0, hauteur: 200 },
  { id: id('git'), rail: 'gauche', rang: 9, hauteur: 333, removed: true },
  // Placed by a plugin that is not on this install right now.
  { id: 'plugin:gone:card', rail: 'centre', rang: 4, hauteur: 410, heightMode: 'fill', fillPercent: 40 },
];
const SHOWN = ['chat', 'spare', 'jobs', 'tasks', 'todo', 'issues', 'bell'].map(id);

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const sorted = (ids: Iterable<string>) => [...ids].sort();
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} is not ${b}`);

/** The grid a row of placements and a row of islands show, as the cockpit reads them. */
function gridOf(widgets: unknown, islands: unknown, { catalog = CATALOG, pinned = null }: { catalog?: WidgetConstraints[]; pinned?: unknown } = {}): IslandTree {
  const layout = mergeWorkspaceWidgets(widgets, catalog, '/');
  const named = new Set((widgets as { id: string }[] | null ?? []).map((w) => w.id));
  const exists = new Set(catalog.map((c) => c.id));
  const stacks = new Map<ZoneId, WidgetLayout[][]>(BOARD_ZONES.map((zone) => [zone, widgetStacks(widgetsOfZone(layout, zone))]));
  return boardTree(mergeAmbient(readIslandTree(islands, { board: true }), readAmbient(pinned)), {
    stacks, shares: {}, known: (widget) => exists.has(widget) && named.has(widget), current: (widget) => widget,
  });
}

const leafOf = (tree: IslandTree, widget: string): IslandLeaf =>
  collectLeaves(tree.root).find((leaf) => leaf.tabs.some((tab) => widgetOfTab(tab) === widget))!;
function rectOf(tree: IslandTree, widget: string): Rect {
  return layoutRects(tree, { x: 0, y: 0, width: 1, height: 1 }, 0).islands[leafOf(tree, widget).id]!;
}
const typesOf = (tree: IslandTree) => allLeaves(tree).flatMap((leaf) => leaf.tabs.map((tab) => tab.content.type));

test('every card of the columns is in the grid, in its column, at its rank and height', () => {
  const tree = gridOf(WIDGETS, null);
  assert.deepEqual(sorted(boardWidgets(tree)), sorted(SHOWN), 'nothing lost, the removed one still out');
  near(rectOf(tree, id('chat')).height, 0.7, 'the share of a card');
  near(rectOf(tree, id('spare')).height, 0.3, 'the share of its neighbour');
  near(rectOf(tree, id('tasks')).height, 0.25, 'the short card on the right');
  near(rectOf(tree, id('issues')).height, 0.75, 'the stack under it');
  near(rectOf(tree, id('jobs')).height, 1, 'a card alone fills its column');
  const x = (key: string) => rectOf(tree, id(key)).x;
  assert.ok(x('chat') < x('jobs') && x('jobs') < x('tasks') && x('tasks') < x('bell'), 'the columns keep their order');
  assert.ok(rectOf(tree, id('chat')).y < rectOf(tree, id('spare')).y, 'the cards of a column keep theirs');
  const stack = leafOf(tree, id('issues'));
  assert.deepEqual(stack.tabs.map(widgetOfTab), [id('todo'), id('issues')], 'a stack is one tile with its tabs');
  assert.equal(widgetOfTab(stack.tabs.find((tab) => tab.id === stack.active)!), id('issues'), 'its front tab in front');
});

test('heights saved in pixels keep their proportions', () => {
  const tree = gridOf([
    { id: id('chat'), rail: 'gauche', rang: 0, hauteur: 600 },
    { id: id('jobs'), rail: 'gauche', rang: 1, hauteur: 200 },
  ], null);
  near(rectOf(tree, id('chat')).height, 0.75, 'the tall one');
  near(rectOf(tree, id('jobs')).height, 0.25, 'the short one');
});

test('more cards than a screen of islands may hold are all kept, and still rearranged', () => {
  const catalog = Array.from({ length: 20 }, (_, i): WidgetConstraints => ({ id: id(`w${i}`), defaultHeight: 200, minHeight: 80, defaultZone: 'gauche', defaultRank: i }));
  const rails = ['gauche', 'centre', 'droite', RIGHT_SIDEBAR];
  const row = catalog.map((c, i) => ({ id: c.id, rail: rails[i % 4], rang: Math.floor(i / 4), hauteur: 200 }));
  const tree = gridOf(row, null, { catalog });
  assert.equal(boardWidgets(tree).size, 20);
  assert.equal(boardWidgets(gridOf(row, clone(tree), { catalog })).size, 20, 'stored and read back');
  const leaf = leafOf(tree, id('w0'));
  assert.equal(activateTab(tree, leaf.tabs[0]!.id).refused, null);
});

/** An `<key>.islands` row of 0.1.18: a terminal beside the page, a card under it, a popup. */
function publishedIslands(card = id('git')): IslandTree {
  const page = defaultIslandTree();
  const shell = insertAt(page, page.root.id, 'right', { type: SHELL, params: { session: 's1' } }).tree;
  const withCard = insertAt(shell, shell.focus!, 'bottom', { type: WIDGET_CARD_TYPE, params: { widget: card } }).tree;
  return clone(openFloat(withCard, { type: SHELL, params: { session: 's2' } }, { x: 0.2, y: 0.2, width: 0.4, height: 0.4 }).tree);
}

test('islands opened beside the page of columns stay, at the size they had', () => {
  const stored = publishedIslands();
  assert.equal(holdsGrid(readIslandTree(stored, { board: true })), false, 'a published row is not a grid yet');
  const tree = gridOf(WIDGETS, stored);
  assert.deepEqual(sorted(boardWidgets(tree)), sorted([...SHOWN, id('git')]), 'the card opened as an island is there too');
  assert.equal(typesOf(tree).filter((type) => type === SHELL).length, 2, 'the terminal and the popup');
  assert.deepEqual(tree.floats?.[0]?.rect, stored.floats![0]!.rect);
  assert.ok(!typesOf(tree).includes(HOST_ROUTE), 'no empty page');
  near(rectOf(tree, id('git')).width, 0.5, 'the islands beside the page keep their half');
  near(rectOf(tree, id('chat')).height, 0.7, 'and the columns their heights');
});

test('a popup kept everywhere neither hides a card of the columns nor passes for a grid', () => {
  // Popped out of another project's grid, it carries the id of a grid's card.
  const elsewhere = gridOf(WIDGETS, null);
  const tab = leafOf(elsewhere, id('chat')).tabs[0]!;
  const pinned = { v: 1, floats: [{ pinned: true, rect: { x: 0.1, y: 0.1, width: 0.3, height: 0.3 }, leaf: { id: 'popup', kind: 'leaf', tabs: [tab], active: tab.id } }] };
  const tree = gridOf(WIDGETS, null, { pinned });
  assert.deepEqual(sorted(collectLeaves(tree.root).flatMap((leaf) => leaf.tabs).map((t) => widgetOfTab(t)!)), sorted(SHOWN));
  near(rectOf(tree, id('chat')).height, 0.7, 'the columns are still turned into a grid at their sizes');
  near(rectOf(tree, id('tasks')).height, 0.25, 'the right one too');
  assert.equal(tree.floats?.length, 1);
  const closed: IslandTree = { ...tree, floats: [] };
  assert.deepEqual(closedCards(tree, closed), [], 'closing the popup takes no card out of the cockpit');
});

test('a card popped out and kept everywhere is not taken out; one closed is', () => {
  const tree = gridOf(WIDGETS, null);
  const leaf = leafOf(tree, id('tasks'));
  const without = (node: IslandNode): IslandNode => (node.kind === 'leaf' ? node
    : { ...node, children: node.children.filter((child) => child.id !== leaf.id).map(without), ratios: node.ratios.filter((_, i) => node.children[i]!.id !== leaf.id) });
  const root = without(tree.root);
  const rect = { x: 0.1, y: 0.1, width: 0.3, height: 0.3 };
  const popped: IslandTree = { ...tree, root, floats: [{ leaf, rect }] };
  assert.deepEqual(closedCards(tree, popped), []);
  assert.deepEqual(closedCards(popped, setFloatPinned(popped, leaf.id, true).tree), []);
  assert.deepEqual(closedCards(tree, { ...tree, root }), [id('tasks')]);
});

test('a card whose plugin was off when the grid was first arranged is there when the plugin comes back', () => {
  const off = CATALOG.filter((c) => c.id !== id('git'));
  const stored = publishedIslands();
  const row = WIDGETS.filter((w) => w.id !== id('git'));
  const arranged = clone(gridOf(row, stored, { catalog: off }));
  assert.ok(boardWidgets(gridOf(row, arranged)).has(id('git')));
});

test('the row a gesture wrote reads in the version one goes back to, page of columns included', () => {
  // The published reader knows no board: it asks for none.
  const older = readIslandTree(clone(gridOf(WIDGETS, publishedIslands())));
  assert.equal(typesOf(older).filter((type) => type === HOST_ROUTE).length, 1, 'the page is back, with its columns');
  assert.deepEqual(sorted(boardWidgets(older)), sorted([...SHOWN, id('git')]));
  assert.equal(typesOf(older).filter((type) => type === SHELL).length, 2);
  // Rewritten there without the flag, then updated again: the same grid.
  const again = gridOf(WIDGETS, clone(older));
  assert.equal(holdsGrid(readIslandTree(clone(older), { board: true })), true);
  assert.deepEqual(sorted(boardWidgets(again)), sorted([...SHOWN, id('git')]));
  near(rectOf(again, id('tasks')).height, 0.25, 'a height');
  assert.ok(!typesOf(again).includes(HOST_ROUTE));
});

// ------------------------------------------------- the cockpit, mounted

const OWNER = 'ada';
const VIEW = '/';

/** The real cockpit (widget host, board, island workspace) over a daemon holding `rows`, by suffix. */
async function mountCockpit(t: TestContext, project: string, given: Record<string, unknown>, shared?: Map<string, unknown>) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    if (!saved.has(key)) saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'getComputedStyle', 'MutationObserver']) {
    install(key, key === 'window' ? dom.window : Reflect.get(dom.window, key));
  }
  Object.defineProperty(dom.window, 'innerWidth', { value: 2400, configurable: true });
  dom.window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientWidth', { get: () => 2400, configurable: true });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientHeight', { get: () => 1600, configurable: true });
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const React = await import('react');
  install('React', React);

  const { workspaceScope, sharedPinnedIslandsScope } = await import('@/lib/workspace-scope');
  const { islandDisplayScope } = await import('@/components/islands/use-island-snapshot');
  const key = await workspaceScope(OWNER, VIEW, project);
  const pinnedScope = await sharedPinnedIslandsScope(OWNER);
  const rows = shared ?? new Map<string, unknown>();
  for (const [suffix, layout] of Object.entries(given)) rows.set(suffix === 'pinned' ? pinnedScope : `${key}.${suffix}`, clone(layout));
  const writes: { method: string; scope: string }[] = [];
  const read = new Set<string>();
  install('fetch', async (input: string, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    if (url.pathname === '/api/ui/auth/me') return Response.json({ user: { id: OWNER } });
    if (url.pathname !== '/api/ui/layout') return new Response(null, { status: 404 });
    const method = init?.method ?? 'GET';
    const prefix = url.searchParams.get('prefix');
    if (method === 'GET' && prefix !== null) {
      return Response.json({ prefix, layouts: [...rows].filter(([s]) => s.startsWith(prefix)).map(([scope, layout]) => ({ scope, layout, updatedAt: 1 })) });
    }
    const scope = url.searchParams.get('scope') ?? '';
    if (method === 'GET') { read.add(scope); return Response.json({ layout: rows.get(scope) ?? null }); }
    // The view derived from the arrangement is published on a timer, which a slow machine lets fire: nobody's choice is in it.
    if (scope.startsWith(islandDisplayScope(''))) return Response.json({ ok: true });
    writes.push({ method, scope });
    if (method === 'DELETE') rows.delete(scope);
    else rows.set(scope, (JSON.parse(String(init?.body)) as { layout: unknown }).layout);
    return Response.json({ ok: true });
  });

  const slots = await import('@/lib/plugin-host/slots');
  const { WIDGET_CARD_KEY, WidgetCardIsland, parseWidgetCardParams } = await import('@/components/islands/widget-card-island');
  slots.resetSlotsForTests();
  slots.declareSlot('cockpit.widget', 'list');
  slots.declareSlot('island.content', 'list');
  for (const name of KEYS) {
    slots.register({ slot: 'cockpit.widget', pluginId: 'acme', key: name, widget: { title: name } },
      () => React.createElement('p', { 'data-card': name }, name));
  }
  slots.register({ slot: 'island.content', pluginId: '@timon/ui-layout', key: WIDGET_CARD_KEY, island: { title: 'Widget', parseParams: parseWidgetCardParams, singletonBy: 'widget' } }, WidgetCardIsland);
  slots.register({ slot: 'island.content', pluginId: 'acme', key: 'shell', island: { title: 'Shell', parseParams: (raw) => ({ session: String((raw as { session?: unknown } | null)?.session) }) } },
    () => React.createElement('p', { 'data-shell': '' }, 'shell'));
  const { syncClientPlugins } = await import('@/lib/plugin-host/loader');
  await syncClientPlugins();

  const { createRoot } = await import('react-dom/client');
  const { PathnameContext, SearchParamsContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { WorkspaceLayoutProvider } = await import('@/components/workspace-layout-provider');
  const { WidgetHost } = await import('@/components/widget-host/widget-host');
  const { IslandWorkspace } = await import('@/components/islands/island-workspace');
  const { CockpitBoardProvider, useCockpitBoard } = await import('./use-cockpit-board');
  // What `AppFrame` does with the cockpit, without the bars around it.
  function Frame() {
    const cockpit = useCockpitBoard();
    return React.createElement(CockpitBoardProvider, { value: cockpit?.value ?? null },
      React.createElement(IslandWorkspace, { route: React.createElement('div', { id: 'route' }), board: cockpit?.board ?? null }));
  }
  const root = createRoot(document.getElementById('root')!);
  const act = (fn: () => void | Promise<void>) => React.act(async () => { await fn(); });
  const until = (condition: () => boolean, what: string) => waitUntil(React.act, condition, what);
  await act(() => {
    root.render(React.createElement(PathnameContext.Provider, { value: VIEW },
      React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams({ project }) as never },
        React.createElement(WorkspaceLayoutProvider, null, React.createElement(WidgetHost, null, React.createElement(Frame))))));
  });
  t.after(async () => {
    await act(() => root.unmount());
    slots.resetSlotsForTests();
    dom.window.close();
    for (const [name, d] of saved) { if (d) Object.defineProperty(globalThis, name, d); else Reflect.deleteProperty(globalThis, name); }
  });
  await until(() => ['widgets', 'islands', 'cockpit-columns'].every((suffix) => read.has(`${key}.${suffix}`)) && read.has(pinnedScope), 'the stored rows to be read');
  const cards = () => sorted(new Set(Array.from(document.querySelectorAll('[data-card]')).map((node) => node.getAttribute('data-card')!)));
  /** Long enough for a write nobody asked for to leave: writes go out as soon as they are made. */
  const settle = async () => { for (let i = 0; i < 10; i += 1) await until(() => true, 'the page to rest'); };
  /** The smallest gesture there is: one step of a column's edge, from the keyboard. */
  const resize = async () => {
    const edge = document.querySelector<HTMLElement>('[role="separator"][aria-orientation="vertical"]');
    assert.ok(edge, 'the grid has an edge between two columns');
    const before = writes.length;
    await act(() => { edge.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
    await until(() => writes.length > before, 'the gesture to be written');
  };
  return { key, rows, writes, cards, settle, resize, act, until, row: (suffix: string) => rows.get(`${key}.${suffix}`) };
}

const VISIBLE = sorted(['chat', 'spare', 'jobs', 'tasks', 'issues', 'bell']);

test('opening an updated cockpit shows every card and writes nothing', async (t) => {
  const s = await mountCockpit(t, 'open', { widgets: WIDGETS });
  await s.until(() => s.cards().length >= VISIBLE.length, 'the cards to be painted');
  await s.settle();
  assert.deepEqual(s.cards(), VISIBLE);
  assert.deepEqual(s.writes, []);
});

test('opening one with islands beside the page writes nothing either', async (t) => {
  const islands = publishedIslands();
  const s = await mountCockpit(t, 'islands', { widgets: WIDGETS, islands });
  await s.until(() => s.cards().includes('git'), 'the card opened as an island');
  await s.settle();
  assert.deepEqual(s.cards(), sorted([...VISIBLE, 'git']));
  assert.ok(document.querySelector('[data-shell]'), 'the terminal is there');
  assert.deepEqual(s.writes, [], 'the published row is left as it was');
  assert.deepEqual(s.row('islands'), islands);
});

test('the first gesture keeps every card, and every placement the older version reads', async (t) => {
  const s = await mountCockpit(t, 'gesture', { widgets: WIDGETS, islands: publishedIslands() });
  await s.until(() => s.cards().includes('git'), 'the grid');
  await s.resize();
  await s.settle();
  assert.deepEqual(s.cards(), sorted([...VISIBLE, 'git']), 'nothing left the screen');
  const after = s.row('widgets') as WidgetLayout[];
  for (const before of WIDGETS) {
    if (before.id === id('git')) continue;
    assert.deepEqual(after.find((w) => w.id === before.id), before, `${before.id} keeps its column, rank, height and look`);
  }
  assert.equal(after.find((w) => w.id === id('git'))?.removed, undefined, 'the card opened as an island is now a card of the cockpit');
  const older = readIslandTree(clone(s.row('islands')));
  assert.equal(typesOf(older).filter((type) => type === HOST_ROUTE).length, 1);
  assert.equal(typesOf(older).filter((type) => type === SHELL).length, 2);
});

test('a card the placements never heard of stays in the grid, and joins them at the next gesture', async (t) => {
  // Arranged while the plugin of `git` was off: the grid holds the card, the row of placements does not name it.
  const widgets = WIDGETS.filter((w) => w.id !== id('git'));
  const islands = gridOf(widgets, publishedIslands(), { catalog: CATALOG.filter((c) => c.id !== id('git')) });
  const s = await mountCockpit(t, 'plugin-back', { widgets, islands });
  await s.until(() => s.cards().includes('git'), 'the card of the plugin that is back');
  await s.settle();
  assert.deepEqual(s.writes, []);
  await s.resize();
  await s.settle();
  assert.ok(s.cards().includes('git'));
  const placed = (s.row('widgets') as WidgetLayout[]).find((w) => w.id === id('git'));
  assert.ok(placed && !placed.removed);
});

test('each project keeps its own arrangement', async (t) => {
  const rows = new Map<string, unknown>();
  const { workspaceScope } = await import('@/lib/workspace-scope');
  const other = `${await workspaceScope(OWNER, VIEW, 'other')}.widgets`;
  rows.set(other, clone(WIDGETS));
  const mine = [{ id: id('jobs'), rail: 'centre', rang: 0, hauteur: 300 }, { id: id('bell'), rail: 'droite', rang: 0, hauteur: 300 }];
  const s = await mountCockpit(t, 'mine', { widgets: mine }, rows);
  await s.until(() => s.cards().length === 2, 'the cards of this project');
  await s.resize();
  await s.settle();
  assert.deepEqual(s.cards(), ['bell', 'jobs']);
  assert.ok(s.writes.every((w) => w.scope.startsWith(s.key)), 'a gesture writes this project only');
  assert.deepEqual(rows.get(other), WIDGETS);
});

test('a layout named in the older version brings the columns back over a grid', async (t) => {
  const s = await mountCockpit(t, 'recall', { widgets: [{ id: id('jobs'), rail: 'centre', rang: 0, hauteur: 300 }, { id: id('bell'), rail: 'droite', rang: 0, hauteur: 300 }] });
  await s.until(() => s.cards().length === 2, 'the grid');
  await s.resize();
  assert.ok(s.row('islands'), 'the grid is stored');
  const { captureView, recallView } = await import('@/lib/layout-presets-io');
  const preset = { id: 'p', name: 'Mine', createdAt: 1, scopes: { widgets: clone(WIDGETS) } };
  const current = (await captureView(s.key))!;
  await s.act(async () => { assert.equal(await recallView(s.key, preset, current), 'recalled'); });
  await s.until(() => s.cards().length === VISIBLE.length, 'the recalled cards');
  await s.settle();
  assert.deepEqual(s.cards(), VISIBLE);
  assert.deepEqual(s.row('widgets'), WIDGETS);
  assert.equal(s.row('islands'), undefined, 'the columns of the layout, not the grid it replaced');
});
