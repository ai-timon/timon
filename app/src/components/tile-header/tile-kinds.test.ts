/**
 * A widget's card, an island and a popup are three things to the code and one
 * to whoever uses them: the same header, the same menu, the same looks. This
 * mounts the three on one page and compares them.
 */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { WidgetAbout } from '@/components/widget-host/widget-self';
import type { IslandTree } from '@/lib/island-tree';
import { waitUntil } from '@/lib/test-wait';

const ZONE = 'chat.right.widget';
const CARD = 'plugin:fixture:notes';
const BOARD = 'fixture:board';

const SILENT: WidgetAbout = { facts: [], problems: [], actions: [] };

async function mount(ctx: TestContext, look: Record<string, unknown> = {}, about: WidgetAbout = SILENT) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    if (!saved.has(key)) saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'Event', 'CustomEvent', 'FocusEvent', 'MouseEvent', 'KeyboardEvent', 'DocumentFragment', 'getComputedStyle', 'MutationObserver']) {
    install(key, key === 'window' ? dom.window : Reflect.get(dom.window, key));
  }
  install('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(dom.window, 'innerWidth', { value: 1200, configurable: true });
  dom.window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientWidth', { get: () => 1200, configurable: true });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientHeight', { get: () => 800, configurable: true });
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const placed = [{ id: CARD, rail: ZONE, rang: 0, hauteur: 200, ...look }];
  install('fetch', async (input: string) => {
    const url = String(input);
    if (url === '/api/ui/auth/me') return Response.json({ user: { id: 'owner' } });
    if (url.startsWith('/api/ui/layout?scope=')) return Response.json({ layout: placed });
    return new Response(null, { status: 404 });
  });
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { PathnameContext, SearchParamsContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const slots = await import('@/lib/plugin-host/slots');
  const tree = await import('@/lib/island-tree');
  const { WorkspaceLayoutProvider } = await import('@/components/workspace-layout-provider');
  const { WidgetHost, useWidgetHost } = await import('@/components/widget-host/widget-host');
  const { WidgetZone } = await import('@/components/widget-host/widget-zone');
  const { useWidgetAbout } = await import('@/components/widget-host/widget-self');
  const { IslandWorkspaceView } = await import('@/components/islands/island-workspace');
  const { WidgetCardIsland, parseWidgetCardParams } = await import('@/components/islands/widget-card-island');
  const h = React.createElement;

  let speak: (about: WidgetAbout) => void = () => {};
  slots.resetSlotsForTests();
  slots.declareSlot('island.content', 'list');
  slots.declareSlot(ZONE, 'list');
  slots.register({ slot: ZONE, pluginId: 'fixture', key: 'notes', widget: { title: 'Notes', icon: '<svg/>' } }, () => {
    const [said, say] = React.useState(about);
    speak = say;
    useWidgetAbout(said);
    return h('p', { 'data-notes': '' }, 'notes');
  });
  slots.register({
    slot: 'island.content', pluginId: '@timon/ui-layout', key: 'widget-card',
    island: { title: 'Widget', parseParams: parseWidgetCardParams, singletonBy: ['widget'] },
  }, WidgetCardIsland);
  slots.register({
    slot: 'island.content', pluginId: 'fixture', key: 'board',
    island: { title: 'Board', parseParams: (raw) => ({ id: String((raw as { id?: unknown }).id) }), singletonBy: 'id' },
  }, () => h('p', null, 'board'));

  const base = tree.defaultIslandTree();
  const split = tree.insertAt(base, base.root.id, 'right', { type: BOARD, params: { id: 'docked' } }).tree;
  const initial = tree.openFloat(split, { type: BOARD, params: { id: 'popup' } }, { x: 0.25, y: 0.25, width: 0.5, height: 0.5 }).tree;
  let current: IslandTree = initial;
  let placement: ReturnType<typeof useWidgetHost>['placement'] = () => undefined;
  function Page() {
    placement = useWidgetHost().placement;
    return h('main', null, h(WidgetZone, { zone: ZONE, slot: ZONE, label: 'Right column' }));
  }
  function Harness() {
    const [value, set] = React.useState(initial);
    current = value;
    return h(IslandWorkspaceView, { tree: value, onTree: (next: IslandTree) => { set(next); }, route: h(Page), routeTitle: 'Chat', announce: true });
  }
  const root = createRoot(document.getElementById('root')!);
  const act = (fn: () => void) => React.act(async () => { fn(); });
  const until = (condition: () => boolean, what: string) => waitUntil(React.act, condition, what);
  await act(() => {
    root.render(h(PathnameContext.Provider, { value: '/' },
      h(SearchParamsContext.Provider, { value: new URLSearchParams() as never },
        h(WorkspaceLayoutProvider, null, h(WidgetHost, null, h(Harness))))));
  });
  const card = () => document.querySelector<HTMLElement>(`[data-widget-zone] [data-widget-id="${CARD}"]`);
  await until(() => card() !== null, 'the card to be painted');
  ctx.after(async () => {
    // A Radix menu gives the focus back in a timer after it unmounts.
    await React.act(async () => { root.unmount(); await new Promise((resolve) => { setTimeout(resolve, 0); }); });
    slots.resetSlotsForTests();
    dom.window.close();
    for (const [key, d] of saved) { if (d) Object.defineProperty(globalThis, key, d); else Reflect.deleteProperty(globalThis, key); }
  });

  const tabOf = (match: (params: Record<string, unknown>) => boolean) => tree.allLeaves(current).flatMap((leaf) => leaf.tabs.map((tab) => ({ leaf, tab }))).find(({ tab }) => match(tab.content.params));
  const island = (match: (params: Record<string, unknown>) => boolean) => document.querySelector<HTMLElement>(`[data-island="${tabOf(match)?.leaf.id}"]`);
  const entries = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menu"] [data-tile-menu]')).map((item) => item.dataset.tileMenu);
  const item = (key: string) => document.querySelector<HTMLElement>(`[data-tile-menu="${key}"], [data-tile-look="${key}"]`)!;
  return {
    act, until, card, entries, item,
    say: (next: WidgetAbout) => act(() => { speak(next); }),
    board: (id: string) => island((params) => params.id === id)!,
    lent: () => island((params) => params.widget === CARD),
    lookOf: (id: string) => tabOf((params) => params.id === id)?.tab.look,
    lentLook: () => tabOf((params) => params.widget === CARD)?.tab.look,
    placement: () => placement(CARD),
    openMenu: async (holder: HTMLElement) => {
      await until(() => document.querySelectorAll('[role="menu"]').length === 0, 'the previous menu to close');
      const header = holder.querySelector('[data-tile-header]')!;
      await act(() => { header.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 12, clientY: 34 })); });
      await until(() => entries().length > 0, 'the menu to open');
    },
    openAppearance: async () => {
      const trigger = item('appearance');
      await act(() => {
        trigger.focus();
        trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      });
      await until(() => !!document.querySelector('[data-tile-look]'), 'the Appearance submenu to open');
    },
    pick: (key: string) => act(() => { item(key).click(); }),
  };
}

test('a card, an island and a popup wear one header, with its controls at the right in one order', async (t) => {
  const w = await mount(t);
  for (const [holder, buttons] of [
    [w.card()!, ['tileMenuButton', 'tileClose']],
    [w.board('docked'), ['tileMenuButton', 'tileMinimize', 'tileClose']],
    [w.board('popup'), ['tileMenuButton', 'tileMinimize', 'tileClose']],
  ] as const) {
    const header = holder.querySelector<HTMLElement>('[data-tile-header]')!;
    assert.ok(header.querySelector('[data-tile-title]')?.textContent);
    const [handle, controls] = Array.from(header.children).slice(-2) as HTMLElement[];
    assert.ok(handle!.hasAttribute('data-tile-handle'), 'the handle, between the title and the buttons');
    assert.ok(handle!.classList.contains('opacity-0'), 'unseen until the header is pointed at');
    assert.deepEqual(Array.from(controls!.querySelectorAll('button')).map((button) => Object.keys(button.dataset).find((key) => key.startsWith('tile'))), buttons);
    await w.act(() => { header.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })); });
    assert.ok(!handle!.classList.contains('opacity-0'));
  }
});

test('their menu opens under the pointer, says the same things in the same order, and keeps the looks one level down', async (t) => {
  const w = await mount(t);
  for (const [holder, expected, looks] of [
    [w.card()!, ['popup', 'hide-header', 'appearance', 'delete'], ['borderless', 'transparent', 'untitled']],
    [w.board('docked'), ['popup', 'hide-header', 'appearance', 'close'], ['borderless', 'transparent', 'untitled']],
    [w.board('popup'), ['dock', 'pin', 'minimize', 'appearance', 'close'], ['borderless', 'transparent', 'untitled']],
  ] as const) {
    await w.openMenu(holder);
    const anchor = document.querySelector<HTMLElement>('[data-menu-pointer][data-state="open"]')!;
    assert.deepEqual([anchor.style.left, anchor.style.top], ['12px', '34px']);
    assert.deepEqual(w.entries(), expected);
    assert.ok(!document.querySelector('[data-tile-look]'));
    await w.openAppearance();
    assert.deepEqual(Array.from(document.querySelectorAll<HTMLElement>('[data-tile-look]')).map((el) => el.dataset.tileLook), looks);
    // Picking closes the menu, for the next kind.
    await w.pick('untitled');
  }
});

test('an island and a popup keep the look chosen in their menu, and show it', async (t) => {
  const w = await mount(t);
  await w.openMenu(w.board('docked'));
  await w.openAppearance();
  assert.equal(w.item('borderless').getAttribute('aria-checked'), 'true', 'a docked island has no edge of its own');
  await w.pick('borderless');
  assert.deepEqual(w.lookOf('docked'), { borderless: false });
  assert.match(w.board('docked').className, /ring-1/, 'unchecked, it has one');

  await w.openMenu(w.board('popup'));
  await w.openAppearance();
  assert.equal(w.item('borderless').getAttribute('aria-checked'), 'false', 'a popup is a window: it has an edge');
  await w.pick('transparent');
  assert.deepEqual(w.lookOf('popup'), { transparent: true });
  assert.ok(w.board('popup').hasAttribute('data-transparent'));
  await w.openMenu(w.board('popup'));
  await w.openAppearance();
  await w.pick('untitled');
  assert.ok(w.board('popup').querySelector('[data-tile-title]')!.classList.contains('sr-only'), 'its name leaves, for the eye alone');
  assert.deepEqual(w.lookOf('docked'), { borderless: false }, 'the other island is left as it was');
});

test('the page\'s own island has the menu too: its header and its look, nothing that takes the page away', async (t) => {
  const w = await mount(t);
  const page = Array.from(document.querySelectorAll<HTMLElement>('[data-island]')).find((el) => el !== w.board('docked') && el !== w.board('popup'))!;
  await w.openMenu(page);
  assert.deepEqual(w.entries(), ['appearance']);
});

test('a card opened as a popup is the same widget: it brings its look, and what is chosen there is the card\'s', async (t) => {
  // Chosen by the person, in the menu cards had before this one.
  const w = await mount(t, { transparent: true, transparentAt: 5 });
  assert.ok(w.card()!.hasAttribute('data-transparent'));
  await w.openMenu(w.card()!);
  await w.pick('popup');
  await w.until(() => w.lent() !== null, 'the widget to open in a popup');
  assert.ok(w.lent()!.hasAttribute('data-island-float'));
  assert.equal(w.card(), null, 'its zone does not show it twice');
  assert.ok(w.lent()!.hasAttribute('data-transparent'), 'the look it had in its zone');

  await w.openMenu(w.lent()!);
  // No pin: it belongs to this page, whose zone waits for it.
  assert.deepEqual(w.entries(), ['dock', 'minimize', 'appearance', 'close', 'delete'], 'closed it goes back to its zone, deleted it leaves it');
  await w.openAppearance();
  await w.pick('untitled');
  assert.equal(w.placement()?.untitled, true);
  assert.equal(w.lentLook(), undefined, 'kept in one place, not two');

  await w.openMenu(w.lent()!);
  await w.pick('close');
  await w.until(() => w.card() !== null, 'the widget to be back in its zone');
  assert.ok(w.card()!.hasAttribute('data-untitled') && w.card()!.hasAttribute('data-transparent'));

  await w.openMenu(w.card()!);
  await w.pick('popup');
  await w.until(() => w.lent() !== null, 'the widget to open again');
  await w.openMenu(w.lent()!);
  await w.pick('delete');
  await w.until(() => w.lent() === null, 'the popup to close');
  assert.equal(w.placement(), undefined, 'and out of its zone too');
  assert.equal(w.card(), null);
});

test('what a widget says of itself is in its menu, wherever it is shown, and only a problem marks its header', async (t) => {
  const renamed: string[] = [];
  const about: WidgetAbout = {
    facts: [{ text: 'Filled by Atlas · 5 min ago', title: 'December 30' }, { text: 'Live' }],
    problems: [],
    actions: [{ key: 'edit', label: 'Rename', onSelect: () => { renamed.push('asked'); } }],
  };
  const broken: WidgetAbout = { ...about, facts: about.facts.slice(0, 1), problems: ['“Channel” isn\'t answering.'] };
  const w = await mount(t, {}, about);
  const said = () => Array.from(document.querySelectorAll('[role="menu"] [data-tile-about] > span')).map((line) => line.textContent);
  const mark = (holder: HTMLElement) => holder.querySelector<HTMLElement>('[data-tile-header] [data-tile-problem]');

  const check = async (holder: () => HTMLElement, place: string) => {
    assert.equal(mark(holder()), null, `${place}: nothing at rest`);
    assert.doesNotMatch(holder().textContent ?? '', /Atlas|Live/);
    await w.openMenu(holder());
    assert.deepEqual(said(), ['Filled by Atlas · 5 min ago', 'Live'], place);
    assert.equal(w.entries()[0], 'edit', 'then what can be done to it');
    await w.pick('edit');

    await w.say(broken);
    await w.until(() => mark(holder()) !== null, `${place}: the mark`);
    assert.equal(mark(holder())!.getAttribute('title'), '“Channel” isn\'t answering.');
    // A finger has no tooltip: the mark opens the menu that spells it out.
    await w.until(() => document.querySelectorAll('[role="menu"]').length === 0, 'the menu to close');
    await w.act(() => { mark(holder())!.click(); });
    await w.until(() => said().length > 0, 'the menu to open');
    assert.deepEqual(said(), ['“Channel” isn\'t answering.', 'Filled by Atlas · 5 min ago']);
    await w.pick('edit');
    await w.say(about);
    await w.until(() => mark(holder()) === null, `${place}: the mark to leave with the problem`);
  };

  await check(() => w.card()!, 'a card');
  await w.openMenu(w.card()!);
  await w.pick('popup');
  await w.until(() => w.lent() !== null, 'the widget to open in a popup');
  await check(() => w.lent()!, 'a popup');
  assert.equal(renamed.length, 4);
});

test('a problem still shows on a card whose header is hidden', async (t) => {
  const w = await mount(t, { headerHidden: true }, { ...SILENT, problems: ['“Channel” isn\'t answering.'] });
  const alone = () => Array.from(w.card()!.querySelectorAll<HTMLElement>('[data-tile-problem]')).filter((mark) => !mark.closest('[data-tile-header]'));
  await w.until(() => alone().length === 1, 'the mark over the content');
  assert.equal(alone()[0]!.getAttribute('aria-label'), '“Channel” isn\'t answering.');
  await w.say(SILENT);
  assert.equal(alone().length, 0);
});
