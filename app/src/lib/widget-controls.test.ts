import assert from 'node:assert/strict';
import { waitUntil } from './test-wait';
import test from 'node:test';

/**
 * The controls of a widget, with no layout mode: a card wears the header of an
 * island (`tile-header.tsx`), is lifted by it at any time, and shows its handle,
 * its menu and its close button with the pointer on it. The menu's last item
 * deletes (red, undoable), a right click on the header opens the same menu, and
 * the body stays live.
 */
async function mountZones(stored: Array<{ id: string; removed?: boolean } & Record<string, unknown>>) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
  const install = (key: string, value: unknown) => {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'KeyboardEvent', 'getComputedStyle']) {
    install(key, key === 'window' ? dom.window : (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('self', dom.window);
  install('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  install('DOMRect', (dom.window as unknown as Record<string, unknown>).DOMRect);
  install('MouseEvent', dom.window.MouseEvent);
  for (const key of ['MutationObserver', 'HTMLInputElement', 'HTMLButtonElement', 'FocusEvent', 'CustomEvent', 'DocumentFragment']) install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const React = await import('react');
  install('React', React);
  install('fetch', async (input: string) => {
    const url = String(input);
    if (url === '/api/ui/auth/me') return Response.json({ user: { id: 'owner' } });
    if (url.startsWith('/api/ui/layout?scope=')) return Response.json({ layout: stored });
    return new Response(null, { status: 404 });
  });

  const { declareSlot, register, resetSlotsForTests } = await import('./plugin-host/slots');
  const { useDndContext } = await import('@dnd-kit/core');
  const { createRoot } = await import('react-dom/client');
  const { PathnameContext, SearchParamsContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { WorkspaceLayoutProvider } = await import('../components/workspace-layout-provider');
  const { WidgetHost, useWidgetHost } = await import('../components/widget-host/widget-host');
  const { WidgetZone } = await import('../components/widget-host/widget-zone');
  type Props = { orientation?: string; compact?: boolean; handle?: unknown };

  resetSlotsForTests();
  declareSlot('cockpit.widget', 'list');
  // A widget with a compact form, which says which form it was asked for:
  // its icons on a line, its icons stacked, or its card.
  const Bell = ({ orientation, compact, handle }: Props) => React.createElement('span', {
    'data-form': compact ? orientation : 'card', 'data-orientation-prop': orientation,
  }, 'bell', handle as never);
  register({ slot: 'cockpit.widget', pluginId: 'fixture', key: 'bell', widget: { title: 'Bell', frame: 'none', bar: true, zone: 'topbar.widget' } }, Bell as never);
  // An ordinary card: no flat form, so the bar must refuse it.
  register({ slot: 'cockpit.widget', pluginId: 'fixture', key: 'card', widget: { title: 'Card', icon: '<svg data-card=""/>' } }, ({ handle }: Props) => React.createElement('div', { 'data-body': true }, React.createElement('p', null, 'card'), React.createElement('input', { 'data-field': true }), handle as never));

  const seen: { setPaletteOpen: (v: boolean) => void; editing: boolean; droppables: string[]; palette: string[]; dragging: string | null } = {
    setPaletteOpen: () => {}, editing: false, droppables: [], palette: [], dragging: null,
  };
  function Probe() {
    const { droppableContainers } = useDndContext();
    const host = useWidgetHost();
    seen.droppables = [...droppableContainers.values()].filter((c) => !c.disabled).map((c) => String(c.id));
    seen.setPaletteOpen = host.setPaletteOpen;
    seen.editing = host.editing;
    seen.palette = host.palette.map((w) => w.id);
    seen.dragging = host.dragging;
    return null;
  }

  const root = createRoot(document.getElementById('root')!);
  const until = (condition: () => boolean, what: string) => waitUntil(React.act, condition, what);
  await React.act(async () => {
    root.render(React.createElement(PathnameContext.Provider, { value: '/' },
      React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams() },
        React.createElement(WorkspaceLayoutProvider, null,
          React.createElement(WidgetHost, null,
            React.createElement(WidgetZone, { zone: 'topbar.widget', slot: 'topbar.widget', orientation: 'horizontal', label: 'Top bar' }),
            React.createElement(WidgetZone, { zone: 'sidebar.left.widget', slot: 'sidebar.left.widget', compact: true, label: 'Rail' }),
            React.createElement(WidgetZone, { zone: 'droite', slot: 'cockpit.widget', label: 'Cockpit' }),
            React.createElement(Probe))))));
  });
  // The stored layout arrives after two chained reads (identity, then layout):
  // under a loaded machine a fixed delay is not enough, so wait for the cards.
  // A stack paints one card for all its tabs.
  const shown = new Set(stored.filter((w) => !w.removed).map((w) => (typeof w.group === 'string' ? w.group : w.id))).size;
  await until(() => document.querySelectorAll('[data-widget-id]').length >= shown, 'the stored cards to be painted');
  const cleanup = async () => {
    await React.act(async () => { root.unmount(); });
    resetSlotsForTests();
  };
  return { React, dom, seen, until, cleanup };
}

type Until = (condition: () => boolean, what: string) => Promise<void>;

const menuButton = () => document.querySelector<HTMLElement>('.widget-header [data-tile-menu-button]');
const menuEntries = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]'));

const open = async (React: typeof import('react'), until: Until, trigger: HTMLElement) => {
  await React.act(async () => { trigger.focus(); trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  await until(() => menuEntries().length > 0, 'the menu to open');
};

/** Opens the Appearance submenu of the open menu, as the keyboard does (jsdom has no pointer hover). */
const openAppearance = async (React: typeof import('react'), until: Until) => {
  const trigger = document.querySelector<HTMLElement>('[data-tile-menu="appearance"]')!;
  await React.act(async () => { trigger.focus(); trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })); });
  await until(() => !!document.querySelector('[data-tile-look]'), 'the Appearance submenu to open');
};
const look = (name: string) => document.querySelector<HTMLElement>(`[data-tile-look="${name}"]`);

test('a lone card wears the header of an island, keeps a live body, and is lifted by its header', async () => {
  const { cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200 },
  ]);
  try {
    const { isOnTitleHandle } = await import('../components/widget-host/widget-card');
    const card = document.querySelector<HTMLElement>('[data-widget-id="plugin:fixture:card"]')!;
    const header = card.querySelector<HTMLElement>('.widget-header')!;
    const [title, handle, controls] = Array.from(header.children);
    assert.equal(title!.querySelector('[data-tile-title]')!.textContent, 'Card');
    assert.ok(handle!.hasAttribute('data-tile-handle') && handle!.hasAttribute('aria-roledescription'), 'the keyboard lifts it by the handle');
    assert.ok(handle!.classList.contains('opacity-0'), 'unseen until the header is pointed at');
    assert.ok(controls!.hasAttribute('data-tile-controls') && controls!.classList.contains('opacity-0'));
    const [menu, close] = Array.from(controls!.querySelectorAll('button'));
    assert.match(menu!.getAttribute('aria-label') ?? '', /Settings of Card/);
    assert.match(close!.getAttribute('aria-label') ?? '', /Remove Card/, 'the close button comes last');
    assert.ok(!card.querySelector('.widget-content')!.className.includes('pointer-events-none'), 'the body stays live');
    const shape = { bare: false, tabbed: false };
    assert.equal(isOnTitleHandle(card, title!, shape), true, 'the header lifts the card');
    assert.equal(isOnTitleHandle(card, card.querySelector('.widget-content > section > header')!, shape), true, 'and the row of the widget under it');
    assert.equal(isOnTitleHandle(card, card.querySelector('[data-body] p')!, shape), false, 'the body does not');
    assert.equal(isOnTitleHandle(card, card.querySelector('[data-field]')!, shape), false, 'nor a field');
    assert.equal(isOnTitleHandle(card, menu!, shape), false, 'a control keeps its click');
  } finally {
    await cleanup();
  }
});

test('a card left alone in its column fills it, whatever share it kept from its former neighbour', async () => {
  // Stored as the survivor of a 50/50 pair whose other half moved away (TODO #786).
  const { cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200, heightMode: 'fill', fillPercent: 50 },
  ]);
  try {
    const card = document.querySelector<HTMLElement>('[data-widget-id="plugin:fixture:card"]')!;
    assert.equal(card.dataset.heightMode, 'fill');
    assert.match(card.getAttribute('style') ?? '', /flex: 100 0 0px/, 'the whole column, not half of it');
  } finally {
    await cleanup();
  }
});

test('two cards whose shares no longer make 100 % still fill their column, with an edge between them', async () => {
  // A card at 50 % dropped under one left at 25 %: weights 2 to 1.
  const { cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200, heightMode: 'fill', fillPercent: 50 },
    { id: 'plugin:fixture:bell', rail: 'droite', rang: 1, hauteur: 200, heightMode: 'fill', fillPercent: 25 },
  ]);
  try {
    const zone = document.querySelector<HTMLElement>('[data-widget-zone="droite"]')!;
    const grow = (id: string) => Number(zone.querySelector<HTMLElement>(`[data-widget-id="${id}"]`)!.style.flexGrow);
    const card = grow('plugin:fixture:card');
    const bell = grow('plugin:fixture:bell');
    assert.ok(Math.abs(card + bell - 100) < 1e-6, `the shares sum to the whole column (${card} + ${bell})`);
    assert.ok(Math.abs(card - 200 / 3) < 1e-6, 'and keep their ratio');
    assert.equal(zone.querySelectorAll('[data-widget-edge]').length, 1, 'the edge between them is mounted');
    const separator = zone.querySelector('[data-widget-edge] [role="separator"]')!;
    const grip = separator.querySelector('span[aria-hidden]');
    assert.ok(separator.classList.contains('group') && grip?.classList.contains('group-hover:opacity-100'), 'with a grip in its middle, under the pointer');
    assert.ok(grip!.classList.contains('w-10') && grip!.classList.contains('h-1.5'), 'lying along the edge');
  } finally {
    await cleanup();
  }
});

/** A mouse event at `target`, as React and the reveal store both read it. */
const mouse = (dom: { window: { MouseEvent: typeof MouseEvent } }, type: string, target: Element) => {
  const event = new dom.window.MouseEvent(type, { bubbles: type !== 'pointerleave', clientY: 5, relatedTarget: document.body });
  Object.defineProperty(event, 'pointerType', { value: 'mouse' });
  target.dispatchEvent(event);
};

test('the handle and the buttons of a card show with the pointer on its header, and only there', async () => {
  const { React, dom, cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200 },
  ]);
  try {
    const card = document.querySelector<HTMLElement>('[data-widget-id="plugin:fixture:card"]')!;
    const shown = () => ['[data-tile-handle]', '[data-tile-controls]'].map((part) => !card.querySelector(part)!.classList.contains('opacity-0'));
    const point = (type: string, target: Element) => React.act(async () => { mouse(dom, type, target); });
    assert.deepEqual(shown(), [false, false]);
    await point('pointerover', card.querySelector('.widget-header [data-tile-title]')!);
    assert.deepEqual(shown(), [true, true], 'at once, like an island');
    await point('pointerover', card.querySelector('[data-body] p')!);
    assert.deepEqual(shown(), [false, false], 'the content asks for nothing');
    await point('pointerover', card.querySelector('.widget-content > section > header')!);
    assert.deepEqual(shown(), [true, true], 'the row of the widget is still its header');
    await point('pointerleave', card);
    assert.deepEqual(shown(), [false, false]);
  } finally {
    await cleanup();
  }
});

test('a widget of the top bar has no header: its handle and its menu come once the pointer has rested on it', async () => {
  const { React, dom, until, cleanup } = await mountZones([
    { id: 'plugin:fixture:bell', rail: 'topbar.widget', rang: 0, hauteur: 36 },
  ]);
  try {
    const card = document.querySelector<HTMLElement>('[data-widget-id="plugin:fixture:bell"]')!;
    await React.act(async () => { mouse(dom, 'pointermove', card.querySelector('[data-form]')!); });
    assert.equal(card.getAttribute('data-drag-ready'), null, 'not at once');
    assert.ok(!card.querySelector('[data-tile-header], [data-tile-handle], [data-tile-menu-button]'));
    await until(() => card.getAttribute('data-drag-ready') === 'true', 'the hint after the delay');
    assert.ok(card.querySelector('[data-tile-handle]') && card.querySelector('[data-tile-menu-button]'));
    await React.act(async () => { card.dispatchEvent(new dom.window.MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body })); });
    await until(() => card.getAttribute('data-drag-ready') === null, 'leaving the widget to hide them');
  } finally {
    await cleanup();
  }
});

test('the menu of a card ends with a red Delete that takes the widget out', async () => {
  const { React, seen, until, cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200 },
  ]);
  try {
    await open(React, until, menuButton()!);
    const items = menuEntries();
    const last = items[items.length - 1]!;
    assert.match(last.textContent ?? '', /Delete/);
    assert.ok(last.className.includes('text-destructive'));
    assert.ok(!document.querySelector('[role="separator"][data-radix-menu-content], [data-radix-popper-content-wrapper] hr'), 'no rule in the menu');
    await React.act(async () => { last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); last.click(); });
    await until(() => !document.querySelector('[data-widget-id="plugin:fixture:card"]') && seen.palette.includes('plugin:fixture:card'), 'Delete to take the widget out');
    assert.ok(!document.querySelector('[data-widget-id="plugin:fixture:card"]'), 'the widget left the zone');
    assert.ok(seen.palette.some((w) => w === 'plugin:fixture:card'), 'and went back to the catalog');
    // The toast's Undo puts it back where it was.
    const { createRequire } = await import('node:module');
    // The host loads sonner through `require` under the test runner: take the same instance.
    const { toast } = createRequire(`${process.cwd()}/package.json`)('sonner') as typeof import('sonner');
    const undo = toast.getToasts().map((entry) => (entry as { action?: { onClick?: () => void } }).action).find((action) => action?.onClick);
    assert.ok(undo, 'the removal offers an Undo');
    await React.act(async () => { undo!.onClick!(); });
    await until(() => !!document.querySelector('[data-widget-zone="droite"] [data-widget-id="plugin:fixture:card"]'), 'Undo to restore the card');
    assert.ok(document.querySelector('[data-widget-zone="droite"] [data-widget-id="plugin:fixture:card"]'), 'Undo restores the card in its zone');
  } finally {
    await cleanup();
  }
});

test('a right click on the title opens the menu; the body and a field keep the browser\'s', async () => {
  const { React, until, cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200 },
  ]);
  try {
    const card = document.querySelector<HTMLElement>('[data-widget-id="plugin:fixture:card"]')!;
    const press = (target: Element) => {
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 50 });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    // The menu opens in the handler of the event, under act(): a menu wrongly
    // opened from a field would already be painted here.
    await React.act(async () => { assert.equal(press(card.querySelector('[data-field]')!), false, 'a field keeps its native menu'); });
    await React.act(async () => { assert.equal(press(card.querySelector('[data-body] p')!), false, 'the body keeps its native menu'); });
    assert.equal(document.querySelectorAll('[role="menu"]').length, 0);
    await React.act(async () => { assert.equal(press(card.querySelector('.widget-header [data-tile-title]')!), true); });
    await until(() => document.querySelectorAll('[role="menu"]').length > 0, 'the right click to open the menu');
    assert.equal(document.querySelectorAll('[role="menu"]').length, 1);
    assert.deepEqual(menuEntries().map((item) => item.dataset.tileMenu), ['hide-header', 'appearance', 'delete'],
      'the looks are behind one entry; no popup without an island workspace to open it in');
    const anchor = document.querySelector<HTMLElement>('[data-menu-pointer]')!;
    assert.deepEqual([anchor.style.left, anchor.style.top, anchor.parentElement === document.body], ['40px', '50px', true], 'under the pointer, whatever box the card sits in');
  } finally {
    await cleanup();
  }
});

test('a card wears the picto its widget declares, in its title or on its tab, at rest', async () => {
  const alone = await mountZones([{ id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200 }]);
  try {
    const card = document.querySelector('[data-widget-id="plugin:fixture:card"]')!;
    assert.equal(card.querySelectorAll('.widget-header [data-tile-picto]').length, 1);
    assert.equal(card.querySelectorAll('.widget-content header span[aria-hidden]').length, 0, 'the header wears it, not the row under it');
  } finally {
    await alone.cleanup();
  }
  const stack = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200, group: 'g', active: true },
    { id: 'plugin:fixture:bell', rail: 'droite', rang: 1, hauteur: 200, group: 'g' },
  ]);
  try {
    assert.equal(document.querySelectorAll('[id="tab-plugin:fixture:card"] [data-tab-picto]').length, 1);
    assert.equal(document.querySelectorAll('[id="tab-plugin:fixture:bell"] [data-tab-picto]').length, 0, 'none declared, none shown');
    assert.equal(document.querySelectorAll('.widget-content header span[aria-hidden]').length, 0, 'the tab wears it, not the title under it');
  } finally {
    await stack.cleanup();
  }
});

test('a stack wears the same header around its tabs, and a right click on a tab opens its menu', async () => {
  const { React, dom, until, cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200, group: 'stack:t:1', activeTab: true },
    { id: 'plugin:fixture:bell', rail: 'droite', rang: 1, hauteur: 200, group: 'stack:t:1' },
  ]);
  try {
    const { isOnTitleHandle } = await import('../components/widget-host/widget-card');
    const card = document.querySelector<HTMLElement>('[data-widget-id="plugin:fixture:card"][data-tabbed]')!;
    assert.ok(card, 'the stack is painted');
    const tab = card.querySelector<HTMLElement>('[role="tab"]')!;
    const shape = { bare: false, tabbed: true };
    assert.equal(isOnTitleHandle(card, tab, shape), false, 'a press on a tab is the tab\'s own drag');
    assert.equal(isOnTitleHandle(card, tab, shape, true), true, 'but the tab is a title for the right click');
    const controls = card.querySelector<HTMLElement>('.widget-header [data-tile-controls]')!;
    assert.ok(controls.classList.contains('opacity-0'));
    await React.act(async () => { mouse(dom, 'pointerover', tab); });
    assert.ok(controls.classList.contains('opacity-100'), 'the pointer on a tab is on the header');
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
    await React.act(async () => { tab.dispatchEvent(menu); });
    assert.equal(menu.defaultPrevented, true);
    await until(() => document.querySelectorAll('[role="menu"]').length > 0, 'the right click on a tab to open the menu');
    assert.deepEqual(menuEntries().map((item) => item.dataset.tileMenu), ['detach-tab', 'hide-header', 'appearance', 'delete']);
  } finally {
    await cleanup();
  }
});

test('a card hides its header from its menu; its top edge brings it back, and the same menu undoes it', async () => {
  const { React, dom, until, cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200 },
  ]);
  try {
    const card = () => document.querySelector<HTMLElement>('[data-widget-id="plugin:fixture:card"]')!;
    const item = () => document.querySelector<HTMLElement>('[data-tile-menu="hide-header"]')!;
    const point = (target: Element) => React.act(async () => { mouse(dom, 'pointerover', target); });
    assert.equal(card().dataset.headerHidden, undefined);
    assert.ok(!card().querySelector('[data-widget-header-edge]'));
    await open(React, until, menuButton()!);
    assert.equal(item().textContent, 'Hide header');
    await React.act(async () => { item().click(); });
    await until(() => card().dataset.headerHidden === 'true', 'the header to hide');
    assert.equal(card().dataset.headerShown, undefined);
    assert.ok(card().querySelector('.widget-header'), 'kept in the page, or the keyboard could not reach it');

    await point(card().querySelector('[data-widget-header-edge]')!);
    assert.equal(card().dataset.headerShown, 'true', 'pointed at from the top edge');
    await point(card().querySelector('[data-body]')!);
    assert.equal(card().dataset.headerShown, undefined, 'the content asks for nothing');

    await until(() => menuEntries().length === 0, 'the menu to close');
    await open(React, until, menuButton()!);
    assert.equal(item().textContent, 'Always show header');
    await React.act(async () => { item().click(); });
    await until(() => card().dataset.headerHidden === undefined, 'the header to come back');
  } finally {
    await cleanup();
  }
});

test('from the top edge the pointer reaches the revealed header and its buttons, in a card and in a stack', async () => {
  const card = { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200, headerHidden: true };
  const stacked = { group: 'stack:t:1' };
  for (const stored of [[card], [{ ...card, ...stacked, activeTab: true }, { id: 'plugin:fixture:bell', rail: 'droite', rang: 1, hauteur: 200, headerHidden: true, ...stacked }]]) {
    const { React, dom, cleanup } = await mountZones(stored);
    try {
      const frame = document.querySelector<HTMLElement>('[data-widget-id="plugin:fixture:card"]')!;
      const point = (target: Element) => React.act(async () => { mouse(dom, 'pointerover', target); });
      const button = document.createElement('button');
      frame.querySelector('.widget-content > section > header')!.append(button);
      await point(frame.querySelector('[data-widget-header-edge]')!);
      assert.equal(frame.dataset.headerShown, 'true');
      await point(frame.querySelector('[data-tile-close]')!);
      assert.equal(frame.dataset.headerShown, 'true', 'on a button of the header');
      await point(button);
      assert.equal(frame.dataset.headerShown, 'true', 'and on one of the widget\'s own, under it');
      await point(frame.querySelector('[data-body]')!);
      assert.equal(frame.dataset.headerShown, undefined);
      button.remove();
    } finally {
      await cleanup();
    }
  }
});

test('a stack hides its tab strip only while every tab asks for it', async () => {
  const { hideWidgetHeader, mergeLayout } = await import('../components/widget-host/widget-layout');
  const at = (id: string, rang: number, group?: string) => ({ id, rail: 'droite', rang, hauteur: 200, ...(group ? { group } : {}) });
  const layout = [at('a', 0, 'g'), at('b', 1, 'g'), at('c', 2)];
  const hidden = hideWidgetHeader(layout, 'a', true);
  assert.deepEqual(hidden.map((w) => w.headerHidden), [true, true, undefined], 'the whole stack, and it alone');
  assert.deepEqual(hideWidgetHeader(hidden, 'b', false), layout, 'undone from any of its tabs');
  const constraints = ['a', 'b', 'c'].map((id, defaultRank) => ({ id, defaultHeight: 200, minHeight: 100, defaultZone: 'droite', defaultRank }));
  const read = mergeLayout(JSON.parse(JSON.stringify(hidden)), constraints);
  assert.deepEqual(read.map((w) => w.headerHidden), [true, true, undefined], 'read back after a reload');

  const { cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200, group: 'stack:t:1', activeTab: true, headerHidden: true },
    { id: 'plugin:fixture:bell', rail: 'droite', rang: 1, hauteur: 200, group: 'stack:t:1' },
  ]);
  try {
    const stack = document.querySelector<HTMLElement>('[data-widget-id="plugin:fixture:card"][data-tabbed]')!;
    assert.equal(stack.dataset.headerHidden, undefined, 'a tab that has just joined is not lost out of sight');
  } finally {
    await cleanup();
  }
});

test('Done lives in the widget window, and closing the window ends the layout gesture', async () => {
  const { React, seen, until, cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200 },
  ]);
  const openWindow = async () => {
    await React.act(async () => { seen.setPaletteOpen(true); });
    await until(() => !!document.querySelector('[role="dialog"]'), 'the widget window to open');
  };
  try {
    assert.ok(!document.querySelector('[role="dialog"]'), 'no window until Add widget');
    await openWindow();
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    assert.ok(dialog, 'Add widget opens the window');
    const labels = Array.from(document.querySelectorAll('button')).filter((b) => b.textContent === 'Done');
    assert.equal(labels.length, 1, 'a single Done');
    assert.ok(dialog.contains(labels[0]!), 'inside the window, not floating at the bottom left');
    assert.equal(dialog.querySelectorAll('select').length, 0, 'no zone menu on the cards');
    await React.act(async () => { dialog.querySelector<HTMLElement>('button[aria-label^="Close"]')!.click(); });
    await until(() => seen.editing === false && !document.querySelector('[role="dialog"]'), 'closing the window to put the zones away');
    assert.equal(seen.editing, false);
    assert.ok(!document.querySelector('[role="dialog"]'));
    for (const close of [(d: HTMLElement) => d.querySelectorAll<HTMLElement>('button')[d.querySelectorAll('button').length - 1]!.click(), (d: HTMLElement) => d.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))]) {
      await openWindow();
      await React.act(async () => { close(document.querySelector<HTMLElement>('[role="dialog"]')!); });
      await until(() => seen.editing === false, 'closing the window to put the zones away');
      assert.equal(seen.editing, false);
    }
  } finally {
    await cleanup();
  }
});

test('a widget picked from the window is painted live in the hand, and the cards have no plus button', async () => {
  const { React, dom, seen, until, cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200, removed: true },
  ]);
  try {
    await React.act(async () => { seen.setPaletteOpen(true); });
    await until(() => !!document.querySelector('[role="dialog"] button[aria-label^="Drag"]'), 'the window to offer the card');
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    assert.ok(dialog, 'the window is open');
    assert.ok(!dialog.querySelector('button[aria-label^="Add"]'), 'no plus button on the card');
    const item = dialog.querySelector<HTMLElement>('button[aria-label^="Drag"]')!;
    assert.ok(item, 'the card is the drag source');
    await React.act(async () => {
      item.focus();
      item.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
    });
    await until(() => seen.dragging !== null, 'the keyboard to pick the card up');
    assert.equal(seen.dragging, 'plugin:fixture:card');
    const hand = Array.from(document.querySelectorAll<HTMLElement>('.shadow-elev-2')).find((el) => !dialog.contains(el) && el.textContent?.includes('card'));
    assert.ok(hand, 'the hand holds the widget itself, not a label');
  } finally {
    await cleanup();
  }
});

test('a widget follows the site style until it makes its own choice, and can go back', async () => {
  const { React, seen, until, cleanup } = await mountZones([
    { id: 'plugin:fixture:card', rail: 'droite', rang: 0, hauteur: 200 },
  ]);
  const root = document.documentElement;
  const card = () => document.querySelector<HTMLElement>('[data-widget-id="plugin:fixture:card"]')!;
  try {
    assert.equal(card().getAttribute('data-borderless'), null);
    // The site says: no borders. The widget made no choice, so it follows.
    await React.act(async () => { root.setAttribute('data-widgets-borderless', ''); window.dispatchEvent(new Event('timon:glass')); });
    await until(() => card().hasAttribute('data-borderless'), 'the card to follow the site');
    assert.equal(card().hasAttribute('data-borderless'), true, 'follows the site');
    // Its own choice wins: bordered, whatever the site does.
    await open(React, until, menuButton()!);
    assert.equal(look('borderless'), null, 'the looks wait behind Appearance');
    await openAppearance(React, until);
    assert.equal(look('borderless')!.getAttribute('aria-checked'), 'true', 'the menu shows what is in effect');
    assert.equal(look('follow'), null, 'nothing to go back to yet');
    await React.act(async () => { look('borderless')!.click(); });
    await until(() => !card().hasAttribute('data-borderless') && menuEntries().length === 0, 'the card\'s own choice and the menu to close');
    assert.equal(card().hasAttribute('data-borderless'), false, 'its own choice wins over the site');
    // Back to the site's style.
    await open(React, until, menuButton()!);
    await openAppearance(React, until);
    assert.ok(look('follow'), 'a widget with its own choice can follow the site again');
    await React.act(async () => { look('follow')!.click(); });
    await until(() => card().hasAttribute('data-borderless'), 'the card to follow the site again');
    assert.equal(card().hasAttribute('data-borderless'), true);
  } finally {
    document.documentElement.removeAttribute('data-widgets-borderless');
    await cleanup();
  }
});
