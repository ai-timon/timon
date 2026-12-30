/**
 * A side column of the chat is a "Column" (`chat-columns.ts`, `sideColumns`),
 * read from the rows people already have. What must never happen on a real
 * install: a widget that lost its place, or a row rewritten by the mere fact of
 * opening the page, which an older version could then no longer read.
 */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { waitUntil } from './test-wait';
import { applyWidgetsProposal } from './widget-proposals';
import { activeTab, addSecond, addTab, closeColumn, defaultColumns, heirOf, nameTab, readColumns, secondOf, sideColumns, tabsOf, type ChatColumns } from '../components/chat/chat-columns';
import { COLUMN_WIDGET_IDS } from '../components/widget-host/column-widget';
import { widgetsOfZone, type WidgetLayout } from '../components/widget-host/widget-layout';

const LEFT = 'chat.left.widget';
const RIGHT = 'chat.right.widget';
const KNOWN = [LEFT, RIGHT] as const;
const of = (c: ChatColumns, column: string) => sideColumns(tabsOf(c, column), c.noms);

test('each tab of a side is one of its columns, in the same order and under the same name', () => {
  assert.deepEqual(of(readColumns(null, KNOWN), LEFT), [{ id: LEFT }], 'a fresh install: one column a side');
  const c = readColumns({
    ordre: [RIGHT, LEFT],
    onglets: { [LEFT]: [`${LEFT}#a`, `${LEFT}#b`], [RIGHT]: [`${RIGHT}#s`] },
    actifs: { [LEFT]: `${LEFT}#b` },
    secondes: { [RIGHT]: `${RIGHT}#s` },
    noms: { [LEFT]: 'Work', [`${LEFT}#b`]: 'Files' },
  }, KNOWN);
  assert.deepEqual(of(c, LEFT), [{ id: LEFT, name: 'Work' }, { id: `${LEFT}#a` }, { id: `${LEFT}#b`, name: 'Files' }]);
  assert.equal(activeTab(c, LEFT), `${LEFT}#b`);
  assert.deepEqual(of(c, RIGHT), [{ id: RIGHT }, { id: `${RIGHT}#s` }]);
});

test('closing a column says where its widgets go: before it, after it for the first', () => {
  let c = addTab(addTab(defaultColumns(KNOWN), LEFT, 'a'), LEFT, 'b');
  assert.deepEqual([LEFT, `${LEFT}#a`, `${LEFT}#b`].map((z) => heirOf(c, LEFT, z)), [`${LEFT}#a`, LEFT, `${LEFT}#a`]);
  assert.equal(heirOf(c, LEFT, `${LEFT}#gone`), null);
  assert.equal(heirOf(defaultColumns(KNOWN), LEFT, LEFT), null, 'the last one stays');

  c = nameTab(c, `${LEFT}#a`, 'Files');
  const first = closeColumn(c, LEFT, LEFT, `${LEFT}#a`);
  assert.deepEqual(of(first, LEFT), [{ id: LEFT, name: 'Files' }, { id: `${LEFT}#b` }], 'the zone of the side stays, as the column after it');
  assert.equal(activeTab(first, LEFT), `${LEFT}#b`, 'the one in front stays in front');
  assert.equal(closeColumn(first, LEFT, `${LEFT}#a`, LEFT).onglets?.[LEFT]?.join(), `${LEFT}#b`, 'closed twice, by two windows, is closed once');

  const beside = addSecond(addTab(defaultColumns(KNOWN), RIGHT, 'a'), RIGHT, 's');
  assert.equal(heirOf(beside, RIGHT, RIGHT), `${RIGHT}#a`, 'the column that stands beside is not asked');
  assert.equal(secondOf(closeColumn(beside, RIGHT, `${RIGHT}#a`, RIGHT), RIGHT), `${RIGHT}#s`, 'and stays beside');
});

const A = 'plugin:fixture:a';
const B = 'plugin:fixture:b';
const C = 'plugin:fixture:c';
const at = (id: string, rail: string, rang = 0, more: Partial<WidgetLayout> = {}): WidgetLayout => ({ id, rail, rang, hauteur: 200, ...more });

/** The two sides of a chat over rows kept like the daemon's, `writes` being what the page sent to it. */
async function mount(t: TestContext, rows: { widgets: unknown; columns: unknown }) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/chat' });
  const install = (key: string, value: unknown) => { Object.defineProperty(globalThis, key, { value, configurable: true, writable: true }); };
  for (const key of ['document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'Event', 'FocusEvent', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'MutationObserver', 'DocumentFragment', 'getComputedStyle']) {
    install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('window', dom.window);
  install('self', dom.window);
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const React = await import('react');
  install('React', React);
  const writes: Array<{ row: 'widgets' | 'columns' }> = [];
  install('fetch', async (input: string, init?: RequestInit) => {
    const url = decodeURIComponent(String(input));
    if (url === '/api/ui/auth/me') return Response.json({ user: { id: 'owner' } });
    if (!url.startsWith('/api/ui/layout')) return new Response(null, { status: 404 });
    const row = url.includes('.columns') ? 'columns' : url.includes('.widgets') ? 'widgets' : null;
    if (init?.method === 'PUT') {
      if (row) { rows[row] = (JSON.parse(String(init.body)) as { layout: unknown }).layout; writes.push({ row }); }
      return Response.json({ ok: true, updatedAt: null });
    }
    return Response.json({ layout: row ? rows[row] : null });
  });

  const { declareSlot, register, resetSlotsForTests } = await import('./plugin-host/slots');
  const { createRoot } = await import('react-dom/client');
  const { PathnameContext, SearchParamsContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { WorkspaceLayoutProvider } = await import('../components/workspace-layout-provider');
  const { WidgetHost, useWidgetHost } = await import('../components/widget-host/widget-host');
  const { ChatWidgetRail, useChatColumns } = await import('../components/chat/chat-rails');
  resetSlotsForTests();
  declareSlot('cockpit.widget', 'list');
  // As a package written before this change registers one, in the slot of a side.
  for (const zone of KNOWN) declareSlot(zone, 'list');
  for (const [key, slot] of [['a', LEFT], ['b', 'cockpit.widget'], ['c', RIGHT]] as const) {
    register({ slot, pluginId: 'fixture', key, widget: { title: key.toUpperCase() } }, () => React.createElement('p', null, key));
  }
  // What a fresh install starts with, on each side (`widget-defaults.ts`).
  for (const [pluginId, key] of [['@timon/missions', 'Missions'], ['git', 'branches']] as const) {
    register({ slot: 'cockpit.widget', pluginId, key, widget: { title: key } }, () => React.createElement('p', null, key));
  }
  const { ColumnWidget } = await import('../components/widget-host/column-widget-card');
  const { COLUMN_WIDGET_KEYS, COLUMN_WIDGET_MODULE } = await import('../components/widget-host/column-widget');
  register({ slot: 'cockpit.widget', pluginId: COLUMN_WIDGET_MODULE, key: COLUMN_WIDGET_KEYS[0]!, widget: { title: 'Column', frame: 'none' } }, ColumnWidget as never);

  const seen = { host: null as unknown as ReturnType<typeof useWidgetHost> };
  function Page() {
    seen.host = useWidgetHost();
    const { columns, addTab: add, selectTab, renameTab, closeTab } = useChatColumns();
    return React.createElement(React.Fragment, null, KNOWN.map((zone) => React.createElement(ChatWidgetRail, {
      key: zone, zone, tabs: tabsOf(columns, zone), active: activeTab(columns, zone), names: columns.noms,
      side: zone === LEFT ? 'left' : 'right', label: zone === LEFT ? 'Left' : 'Right',
      onSelectTab: (z: string) => selectTab(zone, z), onAddTab: () => { add(zone); }, onCloseTab: (z: string) => { closeTab(zone, z); }, onRenameTab: renameTab,
    })));
  }
  const root = createRoot(document.getElementById('root')!);
  const until = (condition: () => boolean, what: string) => waitUntil(React.act, condition, what);
  const act = (what: () => void) => React.act(async () => { what(); });
  await act(() => {
    root.render(React.createElement(PathnameContext.Provider, { value: '/chat' },
      React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams() as never },
        React.createElement(WorkspaceLayoutProvider, null, React.createElement(WidgetHost, null, React.createElement(Page))))));
  });
  await until(() => seen.host.ready, 'the row to be read');
  let open = true;
  const close = async () => {
    if (!open) return;
    open = false;
    await act(() => root.unmount());
    resetSlotsForTests();
    dom.window.close();
  };
  t.after(close);
  const dashes = (zone: string) => Array.from(document.querySelectorAll<HTMLElement>(`[data-side-column="${zone}"] [data-column-dash]`));
  const cards = (zone: string) => Array.from(document.querySelectorAll(`[data-widget-zone="${zone}"] [data-widget-id]`)).map((el) => el.getAttribute('data-widget-id'));
  /** The dashes of a side as they read, the one in front marked. */
  const side = (zone: string) => dashes(zone).map((el) => `${el.getAttribute('aria-selected') === 'true' ? '*' : ''}${el.getAttribute('aria-label')}`);
  return { act, until, close, writes, dashes, cards, side, seen, click: (el: HTMLElement) => act(() => { el.click(); }) };
}

const CUSTOM = {
  widgets: [at(A, LEFT, 0, { heightMode: 'fill', fillPercent: 60 }), at(B, `${LEFT}#f`), at(C, `${LEFT}#f`, 1, { hauteur: 340 })],
  columns: { ordre: [LEFT, RIGHT], masquees: [], onglets: { [LEFT]: [`${LEFT}#f`, `${LEFT}#e`] }, actifs: { [LEFT]: `${LEFT}#f` }, largeurs: { [LEFT]: 340 }, noms: { [`${LEFT}#f`]: 'Files' } },
};

test('a layout made with tabs opens as columns, and opening it writes nothing', async (t) => {
  const rows = structuredClone(CUSTOM) as { widgets: unknown; columns: unknown };
  const w = await mount(t, rows);
  await w.until(() => w.cards(`${LEFT}#f`).length === 2, 'the column in front');
  assert.deepEqual(w.side(LEFT), ['Column 1', '*Files', 'Column 3']);
  assert.deepEqual(w.dashes(LEFT).map((el) => el.title), ['Column 1 — A', 'Files — B, C', 'Column 3']);
  assert.deepEqual(w.cards(`${LEFT}#f`), [B, C]);
  assert.ok(!w.seen.host.palette.some(({ id }) => [A, B, C].includes(id)), 'no widget is without a place');
  await w.close();
  // Twice: what the first opening left is what the second one reads.
  const again = await mount(t, rows);
  await again.until(() => again.cards(`${LEFT}#f`).length === 2, 'the column in front, again');
  assert.deepEqual([...w.writes, ...again.writes], []);
  assert.deepEqual(rows, CUSTOM, 'what an older version would read is what it left');
});

test('no stored layout, an empty one and a damaged one all open, and write nothing', async (t) => {
  const cases: Record<string, { rows: { widgets: unknown; columns: unknown }; left: string[]; right: string[] }> = {
    fresh: { rows: { widgets: null, columns: null }, left: ['*Column 1'], right: ['*Column 1'] },
    // Every widget taken out: the sides are not there, as before.
    empty: { rows: { widgets: [A, B, C].map((id, n) => at(id, LEFT, n, { removed: true })), columns: { ordre: [LEFT, RIGHT], masquees: [] } }, left: [], right: [] },
    damaged: {
      rows: {
        widgets: [at(A, LEFT), at(B, `${LEFT}#t`), at(C, RIGHT)],
        columns: { ordre: [LEFT, LEFT, 'gone'], masquees: 'no', onglets: { [LEFT]: [`${LEFT}#t`, `${LEFT}#t`, `${RIGHT}#t`, 4, LEFT], [RIGHT]: 'no' }, actifs: { [LEFT]: `${LEFT}#gone` }, secondes: [], noms: { [`${LEFT}#t`]: '  ', [LEFT]: 3 } },
      },
      left: ['*Column 1', 'Column 2'],
      right: ['*Column 1'],
    },
    // More than a "Column" lets one add: they are all there.
    many: {
      rows: { widgets: [at(A, LEFT), at(C, RIGHT)], columns: { onglets: { [LEFT]: Array.from({ length: 10 }, (_, n) => `${LEFT}#${n}`) } } },
      left: ['*Column 1', ...Array.from({ length: 10 }, (_, n) => `Column ${n + 2}`)],
      right: ['*Column 1'],
    },
  };
  for (const [name, { rows, left, right }] of Object.entries(cases)) {
    const before = structuredClone(rows);
    const w = await mount(t, rows);
    await w.until(() => w.side(LEFT).length === left.length && w.side(RIGHT).length === right.length, `the sides of: ${name}`);
    assert.deepEqual([w.side(LEFT), w.side(RIGHT)], [left, right], name);
    if (name === 'many') assert.equal(document.querySelector(`[data-side-column="${LEFT}"] [data-column-add]`), null, 'no room for one more');
    assert.deepEqual(w.writes, [], name);
    assert.deepEqual(rows, before, name);
    await w.close();
  }
});

test('a column is added, turned to and closed in the row the tabs were kept in, no widget lost', async (t) => {
  const rows = structuredClone(CUSTOM) as { widgets: unknown; columns: unknown };
  const w = await mount(t, rows);
  await w.until(() => w.dashes(LEFT).length === 3, 'the columns');
  await w.click(document.querySelector<HTMLElement>(`[data-side-column="${LEFT}"] [data-column-add]`)!);
  await w.until(() => w.side(LEFT).at(-1) === '*Column 4', 'the new column in front');
  await w.click(w.dashes(LEFT)[0]!);
  await w.until(() => w.cards(LEFT).join() === A, 'the first column');
  const button = document.querySelector<HTMLElement>(`[data-side-column="${LEFT}"] [data-tile-menu-button]`)!;
  await w.act(() => { button.focus(); button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  await w.until(() => document.querySelector('[data-tile-menu="remove-column"]') !== null, 'its menu');
  await w.click(document.querySelector<HTMLElement>('[data-tile-menu="remove-column"]')!);
  await w.until(() => w.cards(LEFT).length === 3, 'the widgets of the two columns in one');
  assert.deepEqual([...w.cards(LEFT)].sort(), [A, B, C]);
  assert.deepEqual(w.side(LEFT), ['*Files', 'Column 2', 'Column 3']);
  await w.until(() => tabsOf(readColumns(rows.columns, KNOWN), LEFT).length === 3, 'the row to be written');
  const kept = widgetsOfZone(rows.widgets as WidgetLayout[], LEFT);
  assert.equal(kept.length, 3);
  assert.equal(kept.find(({ id }) => id === A)!.fillPercent, 60, 'each with its size');
});

test('a side takes any widget but a "Column", and one already in it stays', async (t) => {
  const [column] = COLUMN_WIDGET_IDS as [string];
  const w = await mount(t, { widgets: [at(A, LEFT), at(column, LEFT, 1), at(C, RIGHT)], columns: null });
  await w.until(() => w.cards(LEFT).includes(column), 'the card somebody had put there');
  assert.deepEqual([w.seen.host.columnTakes([column], RIGHT), w.seen.host.columnTakes([B], RIGHT), w.seen.host.columnTakes([B], `${LEFT}#f`)], [false, true, true]);
  assert.deepEqual(w.writes, []);
});

test('a widget put in a column out of sight brings it in front', async (t) => {
  const w = await mount(t, structuredClone(CUSTOM));
  await w.until(() => w.side(LEFT)[1] === '*Files', 'the columns');
  await w.act(() => { assert.ok(w.seen.host.onPlaceInColumn([A], { zone: `${LEFT}#e`, place: 'end', card: null })); });
  await w.until(() => w.side(LEFT)[2] === '*Column 3', 'the column it went to');
  assert.deepEqual(w.cards(`${LEFT}#e`), [A]);
});

test('an arrangement an agent proposes in tabs opens as columns', async (t) => {
  const constraints = [A, B, C].map((id) => ({ id, defaultHeight: 200, minHeight: 100, defaultZone: RIGHT, defaultRank: 0 }));
  const applied = applyWidgetsProposal({
    proposal: { view: '/chat', zones: { [LEFT]: [C], 'new:1': [B, A] }, columns: { tabs: { [LEFT]: ['new:1'] }, active: { [LEFT]: 'new:1' }, names: { 'new:1': 'Ops' } } },
    widgetsRaw: null, columnsRaw: null, constraints, suffix: (n) => `p${n}`,
  });
  const w = await mount(t, { widgets: applied.widgets, columns: applied.columns });
  await w.until(() => w.cards(`${LEFT}#p1`).length === 2, 'the column it asks for in front');
  assert.deepEqual(w.side(LEFT), ['Column 1', '*Ops']);
  assert.deepEqual(w.cards(`${LEFT}#p1`), [B, A]);
});
