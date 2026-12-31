/**
 * The "Column" widget (`widget-host/column-widget.ts`): what its gestures do
 * to the stored row, then the card itself in the real host, with real drags:
 * jsdom lays nothing out, so each test says where things are.
 */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { ReactElement } from 'react';
import { waitUntil } from './test-wait';
import { COLUMN_WIDGET_IDS, columnOfZone, columnZoneOf, MAX_COLUMNS } from '../components/widget-host/column-widget';
import { addColumn, columnsOf, removeColumn, renameColumn, showColumn } from '../components/widget-host/widget-columns';
import { dockWidget, mergeLayout, moveWidget, removeWidget, widgetsOfZone, type WidgetLayout } from '../components/widget-host/widget-layout';

const [COLUMN, SECOND] = COLUMN_WIDGET_IDS as [string, string];
const zone = (n: number, widget = COLUMN) => columnZoneOf(widget, String(n));
const at = (id: string, rail: string, rang = 0, more: Partial<WidgetLayout> = {}): WidgetLayout => ({ id, rail, rang, hauteur: 200, ...more });
const ids = (layout: WidgetLayout[], rail: string) => widgetsOfZone(layout, rail).map((w) => w.id);
const columns = (layout: WidgetLayout[]) => columnsOf(layout, COLUMN).columns.map((c) => c.id);
const CONSTRAINTS = [COLUMN, SECOND, 'a', 'b', 'c'].map((id) => ({ id, defaultHeight: 200, minHeight: 80 }));
/** What the daemon keeps of the row, read back. */
const reload = (layout: unknown) => mergeLayout(JSON.parse(JSON.stringify(layout)), CONSTRAINTS as never);

test('columns are added, named, shown and removed, and survive a reload', () => {
  let l = [at(COLUMN, 'droite'), at('a', zone(1)), at('b', zone(1), 1)];
  assert.deepEqual(columnsOf(l, COLUMN), { columns: [{ id: '1' }], front: '1' }, 'one column to begin with');
  l = addColumn(l, COLUMN);
  assert.deepEqual(columnsOf(l, COLUMN), { columns: [{ id: '1' }, { id: '2' }], front: '2' }, 'a new one is shown');
  l = renameColumn(l, COLUMN, '2', '  Follow   up ');
  l = reload(moveWidget(l, 'b', zone(2), null));
  assert.deepEqual(columnsOf(l, COLUMN), { columns: [{ id: '1' }, { id: '2', name: 'Follow up' }], front: '2' });
  assert.deepEqual([ids(l, zone(1)), ids(l, zone(2))], [['a'], ['b']]);
  assert.equal(columnsOf(showColumn(l, COLUMN, '1'), COLUMN).front, '1');
  assert.equal(showColumn(l, COLUMN, '9'), l, 'a column that does not exist is not shown');
  assert.equal(columnsOf(renameColumn(l, COLUMN, '2', ' '), COLUMN).columns[1]!.name, undefined, 'an empty name gives the number back');

  l = removeColumn(l, COLUMN, '2');
  assert.deepEqual(columnsOf(l, COLUMN), { columns: [{ id: '1' }], front: '1' });
  assert.deepEqual(ids(l, zone(1)), ['a', 'b'], 'its widgets join the column beside it');
  assert.equal(removeColumn(l, COLUMN, '1'), l, 'the last column stays');
  for (let n = 0; n < 12; n += 1) l = addColumn(l, COLUMN);
  assert.equal(columns(l).length, MAX_COLUMNS);
});

test('a new column never takes the id a widget taken out still names', () => {
  let l = [at(COLUMN, 'droite', 0, { columns: [{ id: '1' }], column: '1' }), at('a', zone(2))];
  l = addColumn(removeWidget(l, 'a').map((w) => (w.id === COLUMN ? { ...w, columns: [{ id: '1' }] } : w)), COLUMN);
  assert.deepEqual(columns(l), ['1', '3']);
});

test('a row written by a version that does not know the columns loses no widget', () => {
  const l = [at(COLUMN, 'droite', 0, { columns: [{ id: '1' }, { id: '3', name: 'Later' }], column: '3' }), at('a', zone(1)), at('b', zone(3))];
  const older = l.map(({ columns: _columns, column: _column, ...known }) => known);
  assert.deepEqual(columns(reload(older)), ['1', '3']);
  assert.deepEqual(ids(reload(older), zone(3)), ['b']);
  const junk = reload([{ ...at(COLUMN, 'droite'), columns: [null, { id: 'NOPE!' }, { id: '2', name: 4 }, { id: '2' }], column: {} }]);
  assert.deepEqual(columnsOf(junk, COLUMN), { columns: [{ id: '2' }], front: '2' });
});

test('a column card never goes in a column, its own or another one\'s', () => {
  const l = [at(COLUMN, 'droite'), at(SECOND, 'droite', 1), at('a', zone(1))];
  assert.equal(moveWidget(l, SECOND, zone(1), null), l);
  assert.equal(moveWidget(l, COLUMN, zone(1), null), l);
  assert.equal(dockWidget(l, SECOND, 'a'), l, 'nor in a stack of one');
  assert.equal(reload([at(COLUMN, zone(1))]).find((w) => w.id === COLUMN)!.removed, true, 'a row that says so is put right');
  assert.deepEqual(columnOfZone(zone(2, SECOND)), { widget: SECOND, column: '2' });
  assert.equal(columnOfZone('columns.other.1'), null);
});

test('moving the card moves none of the widgets it holds', () => {
  const l = moveWidget([at(COLUMN, 'droite'), at('a', zone(1)), at('b', zone(2))], COLUMN, 'gauche', null);
  assert.deepEqual([ids(l, 'gauche'), ids(l, zone(1)), ids(l, zone(2))], [[COLUMN], ['a'], ['b']]);
});

type Box = [x: number, y: number, width: number, height: number];

/**
 * The host over a row kept like the daemon's: `mount` again with the same
 * `store` is a reload. `tiles` puts the page in a workspace, with the first
 * "Column" as the tile or the popup it says.
 */
async function mount(t: TestContext, store: { row: unknown }, tiles?: 'tile' | 'popup') {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
  const from = dom.window as unknown as Record<string, unknown>;
  const install = (key: string, value: unknown) => { Object.defineProperty(globalThis, key, { value, configurable: true, writable: true }); };
  for (const key of ['document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'KeyboardEvent', 'MouseEvent', 'FocusEvent', 'CustomEvent', 'getComputedStyle',
    'MutationObserver', 'HTMLInputElement', 'HTMLButtonElement', 'DocumentFragment', 'DOMRect']) install(key, from[key]);
  install('window', dom.window);
  install('self', dom.window);
  install('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  dom.window.ResizeObserver = globalThis.ResizeObserver;
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const boxes: { of: (el: Element) => Box | null } = { of: () => null };
  dom.window.HTMLElement.prototype.getBoundingClientRect = function rect(this: HTMLElement) {
    const [x, y, width, height] = boxes.of(this) ?? [0, 0, 0, 0];
    return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height, toJSON() {} } as DOMRect;
  };
  const React = await import('react');
  install('React', React);
  install('fetch', async (input: string, init?: RequestInit) => {
    const url = String(input);
    if (url === '/api/ui/auth/me') return Response.json({ user: { id: 'owner' } });
    if (!url.startsWith('/api/ui/layout')) return new Response(null, { status: 404 });
    const widgets = decodeURIComponent(url).includes('.widgets');
    if (init?.method === 'PUT') {
      if (widgets) store.row = (JSON.parse(String(init.body)) as { layout: unknown }).layout;
      return Response.json({ ok: true, updatedAt: null });
    }
    return Response.json({ layout: widgets ? store.row : null });
  });

  const { declareSlot, register, resetSlotsForTests } = await import('./plugin-host/slots');
  const { createRoot } = await import('react-dom/client');
  const { PathnameContext, SearchParamsContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { WorkspaceLayoutProvider } = await import('../components/workspace-layout-provider');
  const { WidgetHost, useWidgetHost } = await import('../components/widget-host/widget-host');
  const { WidgetZone } = await import('../components/widget-host/widget-zone');
  const { ColumnWidget } = await import('../components/widget-host/column-widget-card');
  const { COLUMN_WIDGET_KEYS, COLUMN_WIDGET_MODULE } = await import('../components/widget-host/column-widget');

  resetSlotsForTests();
  declareSlot('cockpit.widget', 'list');
  let around = (page: ReactElement): ReactElement => page;
  if (tiles) {
    install('innerWidth', 1200);
    dom.window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;
    for (const [key, value] of [['clientWidth', 1200], ['clientHeight', 800]] as const) Object.defineProperty(dom.window.HTMLElement.prototype, key, { get: () => value, configurable: true });
    const tree = await import('./island-tree');
    const { IslandWorkspaceView } = await import('../components/islands/island-workspace');
    const { WidgetCardIsland, parseWidgetCardParams } = await import('../components/islands/widget-card-island');
    declareSlot('island.content', 'list');
    register({ slot: 'island.content', pluginId: '@timon/ui-layout', key: 'widget-card', island: { title: 'Widget', parseParams: parseWidgetCardParams, singletonBy: ['widget'] } }, WidgetCardIsland);
    const base = tree.defaultIslandTree();
    const content = { type: '@timon/ui-layout:widget-card', params: { widget: COLUMN } };
    const first = tiles === 'popup'
      ? tree.openFloat(base, content, { x: 0.25, y: 0.25, width: 0.5, height: 0.5 }).tree
      : tree.insertAt(base, base.root.id, 'right', content).tree;
    const Workspace = ({ page }: { page: ReactElement }) => {
      const [value, set] = React.useState(first);
      return React.createElement(IslandWorkspaceView, { tree: value, onTree: set, route: page, routeTitle: 'Page', announce: true });
    };
    around = (page) => React.createElement(Workspace, { page });
  }
  for (const key of COLUMN_WIDGET_KEYS) {
    register({ slot: 'cockpit.widget', pluginId: COLUMN_WIDGET_MODULE, key, widget: { title: 'Column', frame: 'none' } }, ColumnWidget as never);
  }
  // As a third-party package registers one: no word of the columns.
  const mounts: Record<string, number> = {};
  for (const key of ['notes', 'bell']) {
    const Body = () => {
      React.useEffect(() => { mounts[key] = (mounts[key] ?? 0) + 1; }, []);
      return React.createElement('p', { 'data-body': key }, key);
    };
    register({ slot: 'cockpit.widget', pluginId: 'fixture', key, widget: { title: key } }, Body);
  }
  // As a package's card with nothing to say: its scope, and no more (`scopedToPackage`).
  register({ slot: 'cockpit.widget', pluginId: 'fixture', key: 'empty', widget: { title: 'empty' } }, () => React.createElement('div', { 'data-timon-plugin': 'fixture' }));
  const { SandboxedDocument } = await import('../components/chat/ui-document-block');
  register({ slot: 'cockpit.widget', pluginId: 'fixture', key: 'page', widget: { title: 'page' } }, () => (
    React.createElement(SandboxedDocument, { id: 'page', title: 'page', src: '/api/ui/blank-widgets/page/document?v=1' })));

  const seen = { host: null as unknown as ReturnType<typeof useWidgetHost> };
  function Probe() { seen.host = useWidgetHost(); return null; }
  const root = createRoot(document.getElementById('root')!);
  const until = (condition: () => boolean, what: string) => waitUntil(React.act, condition, what);
  const act = (what: () => void) => React.act(async () => { what(); });
  await act(() => {
    root.render(React.createElement(PathnameContext.Provider, { value: '/' },
      React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams() as never },
        React.createElement(WorkspaceLayoutProvider, null,
          React.createElement(WidgetHost, null, around(React.createElement(React.Fragment, null,
            React.createElement(WidgetZone, { zone: 'gauche', slot: 'cockpit.widget', label: 'Left' }),
            React.createElement(WidgetZone, { zone: 'droite', slot: 'cockpit.widget', label: 'Right' }),
            React.createElement(Probe))))))));
  });
  await until(() => seen.host.ready, 'the row to be read');
  let open = true;
  const cleanup = async () => {
    if (!open) return;
    open = false;
    await act(() => root.unmount());
    resetSlotsForTests();
    dom.window.close();
  };
  t.after(cleanup);

  const pointer = (type: string, x: number, y: number) => {
    const e = new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
    Object.defineProperties(e, { isPrimary: { value: true }, pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
    return e;
  };
  /** Lifts a card by its header and lets it go at a point, `rest` first if it waits there. */
  const drag = async (card: string, x: number, y: number, rest?: () => Promise<void>) => {
    const header = document.querySelector(`[data-widget-id="${card}"] > .widget-header`)!;
    await act(() => { header.dispatchEvent(pointer('pointerdown', 5, 5)); });
    await act(() => { document.dispatchEvent(pointer('pointermove', 15, 15)); });
    await until(() => seen.host.dragging === card, `${card} to be lifted`);
    await act(() => { document.dispatchEvent(pointer('pointermove', x, y)); });
    await until(() => true, 'the collisions');
    await rest?.();
    await act(() => { document.dispatchEvent(pointer('pointerup', x, y)); });
    await until(() => seen.host.dragging === null, 'the card to be let go');
    // dnd-kit swallows the click of the release for 50 ms.
    await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 60)); });
  };
  const dashes = () => Array.from(document.querySelectorAll<HTMLElement>('[data-column-dash]'));
  const shown = () => dashes().findIndex((dash) => dash.getAttribute('aria-selected') === 'true') + 1;
  const row = () => store.row as WidgetLayout[];
  return { act, until, cleanup, boxes, drag, seen, mounts, dashes, shown, row };
}

const NOTES = 'plugin:fixture:notes';
const BELL = 'plugin:fixture:bell';
const inside = (n: number, id: string) => document.querySelector(`[data-widget-columns] [data-widget-zone="${zone(n)}"] > [data-widget-id="${id}"]`);

test('the card adds columns and turns from one to another, by pointer and by keyboard, and a reload finds them', async (t) => {
  const store = { row: [at(COLUMN, 'droite'), at(NOTES, zone(1)), at(BELL, 'gauche')] as unknown };
  const w = await mount(t, store);
  await w.until(() => inside(1, NOTES) !== null, 'the widget in its column');
  assert.ok(inside(1, NOTES)!.querySelector(':scope > .widget-header'), 'with the header of any card');
  assert.equal(w.dashes()[0]!.getAttribute('aria-label'), 'Column 1');

  await w.act(() => document.querySelector<HTMLElement>('[data-column-add]')!.click());
  await w.until(() => w.shown() === 2, 'the new column');
  assert.equal(inside(1, NOTES), null);
  assert.ok(document.querySelector('[data-widget-columns] [data-add-widget]'), 'an empty column says what to do');
  assert.ok(!w.seen.host.palette.some((entry) => entry.id === NOTES), 'a widget of a column out of sight is not one to add');

  await w.act(() => w.dashes()[0]!.click());
  await w.until(() => w.shown() === 1 && inside(1, NOTES) !== null, 'the first column');
  await w.act(() => { w.dashes()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); });
  await w.until(() => w.shown() === 2, 'the second one, from the keyboard');
  assert.equal(document.activeElement, w.dashes()[1]);
  await w.until(() => columnsOf(w.row(), COLUMN).front === '2', 'the row to be written');

  await w.cleanup();
  const again = await mount(t, store);
  await again.until(() => again.dashes().length === 2, 'the columns after a reload');
  assert.equal(again.shown(), 2);
  await again.act(() => again.dashes()[0]!.click());
  await again.until(() => inside(1, NOTES) !== null, 'and what they hold');
});

test('a widget dropped in the column lands in it, and one let go on a dash goes to that column', async (t) => {
  const w = await mount(t, { row: [at(COLUMN, 'droite', 0, { columns: [{ id: '1' }, { id: '2' }], column: '1' }), at(NOTES, 'gauche'), at(BELL, 'gauche', 1)] });
  await w.until(() => w.dashes().length === 2, 'the card');
  const card = document.querySelector(`[data-widget-id="${COLUMN}"]`)!;
  w.boxes.of = (el) => {
    if (el.matches('[data-widget-insertion]') && el.closest('[data-widget-columns]')) return [600, 60, 300, 300];
    if (el === w.dashes()[1]) return [760, 34, 36, 24];
    // The place that groups with the whole card lies under all of them.
    return card.contains(el) && el.matches('.z-20') && !el.closest('[data-widget-columns]') ? [600, 0, 300, 400] : null;
  };
  await w.drag(NOTES, 700, 200);
  await w.until(() => inside(1, NOTES) !== null, 'the widget in the column');
  assert.equal(w.seen.host.placement(COLUMN)!.group, undefined, 'not a tab of the card');

  await w.drag(BELL, 770, 44);
  await w.until(() => w.shown() === 2 && inside(2, BELL) !== null, 'the column it was let go on');
  assert.equal(inside(1, BELL), null);
});

test('a widget that rests on a dash opens the column, and nothing is written if it goes back', async (t) => {
  const w = await mount(t, { row: [at(COLUMN, 'droite', 0, { columns: [{ id: '1' }, { id: '2' }], column: '1' }), at(NOTES, zone(1)), at(BELL, zone(2))] });
  await w.until(() => inside(1, NOTES) !== null, 'the card');
  w.boxes.of = (el) => (el === w.dashes()[1] ? [760, 34, 36, 24] : null);
  await w.drag(NOTES, 770, 44, async () => {
    await w.until(() => w.shown() === 2 && inside(2, BELL) !== null, 'the column to open');
    assert.ok(inside(1, NOTES), 'the one it comes from stays under the hand');
    assert.equal(w.seen.host.columnsOf(COLUMN).front, '1');
    await w.act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true })); });
    await w.until(() => w.seen.host.dragging === null, 'the gesture to be given up');
  });
  await w.until(() => w.shown() === 1, 'the column to come back');
  assert.ok(inside(1, NOTES));

  await w.drag(NOTES, 770, 44, () => w.until(() => w.shown() === 2, 'the column to open again'));
  await w.until(() => w.shown() === 2 && inside(2, NOTES) !== null, 'let go on the same dash, it stays there');
});

test('the widgets of a column are reordered and removed like any card', async (t) => {
  const w = await mount(t, { row: [at(COLUMN, 'droite'), at(NOTES, zone(1)), at(BELL, zone(1), 1)] });
  await w.until(() => inside(1, BELL) !== null, 'the card');
  w.boxes.of = (el) => (el.getAttribute('data-widget-insertion') === NOTES ? [600, 60, 300, 40] : null);
  await w.drag(BELL, 700, 80);
  await w.until(() => ids(w.row(), zone(1)).join() === [BELL, NOTES].join(), 'the new order');
  await w.act(() => inside(1, BELL)!.querySelector<HTMLElement>(':scope > .widget-header [data-tile-close]')!.click());
  await w.until(() => inside(1, BELL) === null, 'the widget taken out');
  assert.ok(w.seen.host.palette.some((entry) => entry.id === BELL), 'it can be put back');
});

test('a column card in the hand finds no place in a column', async (t) => {
  const w = await mount(t, { row: [at(COLUMN, 'droite'), at(SECOND, 'gauche'), at(NOTES, zone(1))] });
  await w.until(() => inside(1, NOTES) !== null, 'the cards');
  w.boxes.of = (el) => (el.matches('[data-widget-insertion]') && el.closest('[data-widget-columns]') ? [600, 60, 300, 300] : null);
  await w.drag(SECOND, 700, 200);
  assert.equal(w.seen.host.placement(SECOND)!.rail, 'gauche');
  assert.equal(w.seen.host.columnTakes([SECOND], zone(1)), false);
  assert.equal(w.seen.host.columnTakes([BELL], zone(1)), true);
});

test('the whole card moves, leaves and comes back with what it holds', async (t) => {
  const w = await mount(t, { row: [at(COLUMN, 'droite', 0, { columns: [{ id: '1' }, { id: '2' }], column: '1' }), at(NOTES, zone(1)), at(BELL, zone(2))] });
  await w.until(() => inside(1, NOTES) !== null, 'the card');
  await w.act(() => w.seen.host.onRestore(COLUMN, 'gauche'));
  await w.until(() => document.querySelector(`[data-widget-zone="gauche"] > [data-widget-id="${COLUMN}"]`) !== null, 'the card on the other side');
  assert.ok(inside(1, NOTES));
  assert.equal(w.dashes().length, 2);

  await w.act(() => w.seen.host.onRemove(COLUMN));
  await w.until(() => document.querySelector('[data-widget-columns]') === null, 'the card taken out');
  await w.act(() => w.seen.host.setPaletteOpen(true));
  await w.until(() => document.querySelector('[role="dialog"]') !== null, 'the widget window');
  assert.equal(Array.from(document.querySelectorAll('[role="dialog"] li')).filter((li) => li.textContent?.startsWith('Column')).length, 1, 'one "Column" to pick, not four');
  await w.act(() => w.seen.host.onRestore(COLUMN, 'droite'));
  await w.until(() => inside(1, NOTES) !== null, 'the card back, with its widgets');
});

test('a page an agent wrote stays shown when its card moves, and when its column is turned away and back', async (t) => {
  const PAGE = 'plugin:fixture:page';
  const w = await mount(t, { row: [at(COLUMN, 'droite', 0, { columns: [{ id: '1' }, { id: '2' }], column: '1' }), at(PAGE, zone(1))] });
  // A browser loads a frame each time its node is put somewhere; jsdom leaves the `load` to us.
  const windows = new WeakMap<HTMLIFrameElement, unknown>();
  const shows = async (what: string) => {
    await w.until(() => inside(1, PAGE)?.querySelector('iframe') != null, what);
    const frame = inside(1, PAGE)!.querySelector('iframe')!;
    if (windows.get(frame) !== frame.contentWindow) {
      windows.set(frame, frame.contentWindow);
      await w.act(() => { frame.dispatchEvent(new Event('load')); });
    }
    assert.ok(inside(1, PAGE)!.querySelector('iframe'), what);
    assert.doesNotMatch(document.body.textContent ?? '', /left its page/, what);
  };
  await shows('the page');
  for (const side of ['gauche', 'droite']) {
    await w.act(() => w.seen.host.onRestore(COLUMN, side));
    await w.until(() => document.querySelector(`[data-widget-zone="${side}"] > [data-widget-id="${COLUMN}"]`) !== null, side);
    await shows(`the card moved to ${side}`);
  }
  await w.act(() => { w.dashes()[1]!.click(); });
  await w.until(() => w.shown() === 2 && inside(1, PAGE) === null, 'the other column');
  await w.act(() => { w.dashes()[0]!.click(); });
  await shows('its column again');
});

test('its menu adds, names and removes a column', async (t) => {
  const w = await mount(t, { row: [at(COLUMN, 'droite'), at(NOTES, zone(1))] });
  await w.until(() => inside(1, NOTES) !== null, 'the card');
  const pick = async (key: string) => {
    const button = document.querySelector<HTMLElement>(`[data-widget-id="${COLUMN}"] > .widget-header [data-tile-menu-button]`)!;
    await w.act(() => { button.focus(); button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    await w.until(() => document.querySelector(`[data-tile-menu="${key}"]`) !== null, `${key} in the menu`);
    await w.act(() => document.querySelector<HTMLElement>(`[data-tile-menu="${key}"]`)!.click());
  };
  await pick('add-column');
  await w.until(() => w.shown() === 2, 'the new column');
  await pick('rename-column');
  await w.until(() => document.activeElement?.tagName === 'INPUT', 'the name to be asked');
  const field = document.activeElement as HTMLInputElement;
  await w.act(() => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(field, 'Later');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await w.act(() => { field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  await w.until(() => w.dashes()[1]?.textContent === 'Later', 'the name in the strip');
  await pick('remove-column');
  await w.until(() => w.dashes().length === 1 && inside(1, NOTES) !== null, 'the column gone');
});

const bar = () => document.querySelector<HTMLElement>(`[data-column-bar="${COLUMN}"]`)!;
const strip = () => document.querySelector<HTMLElement>(`[data-column-strip="${COLUMN}"]`)!;
const barSeen = () => !bar().classList.contains('opacity-0');
const room = () => document.querySelector<HTMLElement>('[data-column-bar-room]')!.style.height;
const TWO = [{ id: '1' }, { id: '2' }];

for (const where of ['a side column', 'tile', 'popup'] as const) {
  test(`in ${where}, the command bar waits for a still pointer on a dash or a right click`, async (t) => {
    const tiles = where === 'a side column' ? undefined : where;
    const w = await mount(t, { row: [at(COLUMN, tiles ? 'elsewhere' : 'droite', 0, { columns: TWO, column: '1' }), at(NOTES, zone(1)), at(BELL, zone(2))] }, tiles);
    await w.until(() => inside(1, NOTES) !== null && strip() !== null, 'the card');
    const pointer = (el: Element, type: string, init?: MouseEventInit) => w.act(() => {
      el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
    });

    assert.ok(!barSeen() && bar().classList.contains('pointer-events-none'), 'away at rest');
    assert.equal(room(), '0px');
    assert.equal(bar().querySelector('[data-tile-title]')!.className, 'sr-only', 'its name is for a screen reader');
    assert.ok(!bar().querySelector('[data-tile-picto]'));
    assert.ok(!strip().querySelector('[data-column-add]'), 'the "+" is not beside the dashes');
    if (tiles) {
      const place = strip().closest<HTMLElement>('[data-island-strip]')!;
      const plate = document.querySelector<HTMLElement>(`[data-island="${place.dataset.islandStrip}"]`)!;
      assert.ok(!plate.contains(strip()) && !strip().closest('[data-island-tab]'));
      assert.equal(parseFloat(plate.style.top) - parseFloat(place.style.top), 28, 'the frame starts under them');
      assert.equal(place.hasAttribute('data-column-popup'), where === 'popup');
      assert.ok(!plate.querySelector('[data-tile-header]'));
      assert.equal(bar().style.top, plate.style.top);
    } else {
      assert.ok(strip().classList.contains('bottom-full'));
      const card = document.querySelector<HTMLElement>(`[data-widget-id="${COLUMN}"]`)!;
      assert.ok(card.hasAttribute('data-column-card') && !card.classList.contains('overflow-hidden'), 'what is above the frame is not cut');
    }

    t.mock.timers.enable({ apis: ['setTimeout'] });
    const tick = (ms: number) => w.act(() => t.mock.timers.tick(ms));
    await pointer(document.querySelector('[data-body="notes"]')!, 'pointermove');
    await tick(1000);
    assert.ok(!barSeen(), 'the pointer on what the column holds brings nothing');
    await pointer(w.dashes()[0]!, 'pointermove', { buttons: 1 });
    await tick(1000);
    assert.ok(!barSeen(), 'nothing moves while a button is held');
    await pointer(strip(), 'pointermove');
    await tick(1000);
    assert.ok(!barSeen(), 'the empty part of the strip does not reveal the bar');

    await pointer(w.dashes()[0]!, 'pointermove', { clientX: 10 });
    await tick(700);
    await pointer(w.dashes()[0]!, 'pointermove', { clientX: 11 });
    await tick(999);
    assert.ok(!barSeen(), 'movement restarts the full second');
    await pointer(w.dashes()[0]!, 'pointerout', { relatedTarget: strip() });
    await tick(1000);
    assert.ok(!barSeen(), 'passing over a dash does not reveal the bar');

    const other = w.dashes()[1]!;
    await pointer(other, 'pointermove', { clientX: 35 });
    await tick(900);
    await pointer(other, 'pointerdown', { buttons: 1 });
    await tick(1000);
    assert.ok(!barSeen(), 'pressing a dash cancels the dwell before release');
    await pointer(other, 'pointerup');
    await pointer(other, 'click');
    await pointer(other, 'pointerover');
    await tick(1000);
    assert.equal(w.shown(), 2);
    assert.ok(!barSeen(), 'switching tabs does not arm a new dwell');

    await pointer(w.dashes()[1]!, 'pointermove', { clientX: 36 });
    await tick(999);
    assert.ok(!barSeen());
    await tick(1);
    assert.ok(barSeen(), 'a full second on the dash reveals the bar');
    assert.equal(room(), '32px', 'the content makes room for it');
    const order = Array.from(bar().querySelectorAll('[data-column-add], [data-tile-handle], [data-tile-menu-button], [data-tile-minimize], [data-tile-close]'))
      .map((el) => Object.keys((el as HTMLElement).dataset).find((key) => key.startsWith('tile') || key === 'columnAdd'));
    assert.deepEqual(order, ['columnAdd', 'tileHandle', 'tileMenuButton', ...(tiles ? ['tileMinimize'] : []), 'tileClose']);

    await pointer(w.dashes()[1]!, 'pointerout', { relatedTarget: bar() });
    await pointer(bar(), 'pointerover');
    await tick(300);
    assert.ok(barSeen(), 'the pointer that goes to it keeps it');
    await w.act(() => bar().querySelector<HTMLElement>('[data-column-add]')!.click());
    assert.equal(w.dashes().length, 3, 'the bar is usable');
    assert.equal(w.shown(), 3);
    await pointer(bar(), 'pointerout', { relatedTarget: document.body });
    await tick(300);
    assert.ok(!barSeen() && room() === '0px', 'leaving puts the bar away');

    await pointer(w.dashes()[0]!, 'contextmenu', { button: 2 });
    assert.ok(barSeen(), 'a right click opens immediately');
    assert.equal(w.shown(), 3, 'a right click leaves the selected tab in place');
    assert.ok(!document.querySelector('[role="menu"]'));
  });
}

test('the keyboard on the dashes brings the bar, and a finger by a tap on the one in front', async (t) => {
  const w = await mount(t, { row: [at(COLUMN, 'droite', 0, { columns: TWO, column: '1' }), at(NOTES, zone(1))] });
  await w.until(() => inside(1, NOTES) !== null, 'the card');
  const dash = w.dashes()[0]!;
  // jsdom never matches `:focus-visible` on its own terms: the keyboard is said here.
  const matches = dash.matches.bind(dash);
  dash.matches = (selector: string) => selector === ':focus-visible' || matches(selector);
  await w.act(() => dash.focus());
  assert.ok(barSeen());
  await w.act(() => dash.blur());
  assert.ok(!barSeen());

  const tap = (el: Element) => w.act(() => {
    el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    const click = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(click, 'pointerType', { value: 'touch' });
    el.dispatchEvent(click);
  });
  await tap(w.dashes()[1]!);
  await w.until(() => w.shown() === 2, 'the other column');
  assert.ok(!barSeen(), 'a tap on another dash only turns to it');
  await tap(w.dashes()[1]!);
  assert.ok(barSeen());
  await tap(document.body);
  assert.ok(!barSeen(), 'a tap elsewhere puts it away');
});

test('its menu offers neither to hide its header nor its title, and keeps the bar while it is open', async (t) => {
  const w = await mount(t, { row: [at(COLUMN, 'droite'), at(NOTES, zone(1))] });
  await w.until(() => inside(1, NOTES) !== null, 'the card');
  await w.act(() => { bar().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 9, clientY: 9 })); });
  await w.until(() => document.querySelector('[role="menu"]') !== null, 'the menu');
  assert.ok(document.querySelector('[data-tile-menu="add-column"]'));
  assert.ok(!document.querySelector('[data-tile-menu="hide-header"]'));
  assert.ok(barSeen());
});

test('eight columns stay on one line that slides, the dash in front in view', async (t) => {
  const many = Array.from({ length: MAX_COLUMNS }, (_, n) => ({ id: String(n + 1) }));
  const w = await mount(t, { row: [at(COLUMN, 'droite', 0, { columns: many, column: '1' }), at(NOTES, zone(1))] });
  await w.until(() => w.dashes().length === MAX_COLUMNS, 'the dashes');
  const list = strip().querySelector<HTMLElement>('[role="tablist"]')!;
  assert.ok(list.classList.contains('overflow-x-auto'));
  assert.ok(w.dashes().every((dash) => dash.classList.contains('shrink-0')));
  assert.ok(!bar().querySelector('[data-column-add]'), 'none to add past the limit');
  w.boxes.of = (el) => (el === list ? [600, 0, 96, 24] : w.dashes().includes(el as HTMLElement) ? [600 + w.dashes().indexOf(el as HTMLElement) * 24 - list.scrollLeft, 0, 24, 24] : null);
  await w.act(() => { w.dashes()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true })); });
  await w.until(() => w.shown() === MAX_COLUMNS, 'the last one');
  assert.equal(list.scrollLeft, 96);
  await w.act(() => { w.dashes()[7]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true })); });
  await w.until(() => w.shown() === 1, 'the first one');
  assert.equal(list.scrollLeft, 0);
});

test('a stack that holds a column card keeps its tabs, and the room of the dashes under any of them', async (t) => {
  const group = 'stack:t:1';
  const w = await mount(t, { row: [at(COLUMN, 'droite', 0, { group, activeTab: true }), at(BELL, 'droite', 1, { group }), at(NOTES, zone(1))] });
  await w.until(() => inside(1, NOTES) !== null, 'the card');
  const card = () => document.querySelector<HTMLElement>('.widget-stack')!;
  assert.equal(card().querySelectorAll('.widget-tabbar [role="tab"]').length, 2);
  assert.ok(!bar(), 'its commands are in the header of the stack');
  assert.ok(card().hasAttribute('data-column-card') && !card().classList.contains('overflow-hidden'));
  await w.act(() => w.seen.host.onSelectTab(BELL));
  await w.until(() => card().dataset.widgetId === BELL, 'the other tab');
  assert.ok(card().hasAttribute('data-column-card'), 'the card does not jump');
});

test('a widget with nothing to show keeps its title in a column, not a share of its height', async (t) => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../styles/globals.css', import.meta.url), 'utf8');
  const rule = /(\[data-widget-columns\] \.widget-zone > \.widget-framed[^{]+)\{ flex: none !important;/.exec(css)?.[1];
  assert.ok(rule, 'the rule is there');
  const EMPTY = 'plugin:fixture:empty';
  const w = await mount(t, { row: [at(COLUMN, 'droite'), at(NOTES, zone(1)), at(EMPTY, zone(1), 1), at(BELL, 'gauche')] });
  await w.until(() => inside(1, EMPTY) !== null && inside(1, NOTES) !== null, 'the cards');
  const folded = Array.from(document.querySelectorAll<HTMLElement>(rule!)).map((el) => el.dataset.widgetId);
  assert.deepEqual(folded, [EMPTY]);
  assert.ok(Number(inside(1, NOTES)!.getAttribute('style')!.match(/flex: ([\d.]+)/)![1]) >= 1, 'the others take the rest whole');
});
