/**
 * The line of a side column: the dashes of a "Column", with its "+" and its
 * menu on that line, and the ways to open that menu — a right click, the Menu
 * key or a long press on a dash, which brings the column it is about in front.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { waitUntil } from '../../lib/test-wait';

type Calls = { shown: string[]; closed: string[]; named: Array<[string, string]>; added: number; beside: number; swapped: number; collapsed: number; moved: number; grabbed: number };

let domReady: Promise<typeof import('jsdom').JSDOM.prototype.window> | null = null;

async function setupDom() {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const install = (key: string, value: unknown) => {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLButtonElement', 'HTMLInputElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'CustomEvent', 'MutationObserver', 'DocumentFragment', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
    install(key, key === 'window' ? dom.window : (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('self', dom.window);
  install('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  dom.window.ResizeObserver = globalThis.ResizeObserver;
  install('IS_REACT_ACT_ENVIRONMENT', true);
  install('fetch', async (input: string) => {
    const url = String(input);
    if (url === '/api/ui/auth/me') return Response.json({ user: { id: 'owner' } });
    if (url.startsWith('/api/ui/layout?scope=')) return Response.json({ layout: STORED });
    return new Response(null, { status: 404 });
  });
  return dom.window;
}

const COL = 'chat.right.widget';
const TAB2 = `${COL}#t2`;
const TAB3 = `${COL}#t3`;
const STORED = [
  { id: 'plugin:fixture:a', rail: COL, rang: 0, hauteur: 200 },
  { id: 'plugin:fixture:b', rail: TAB2, rang: 0, hauteur: 200 },
];

async function mount(tabs: string[], withCommands = true) {
  const win = await (domReady ??= setupDom());
  const React = await import('react');
  Object.defineProperty(globalThis, 'React', { value: React, configurable: true, writable: true });
  const { declareSlot, register, resetSlotsForTests } = await import('../../lib/plugin-host/slots');
  resetSlotsForTests();
  declareSlot('cockpit.widget', 'list');
  const Body = () => React.createElement('p', null, 'body');
  for (const [key, title] of [['a', 'Alpha'], ['b', 'Bravo']] as const) {
    register({ slot: 'cockpit.widget', pluginId: 'fixture', key, widget: { title } }, Body);
  }
  const { createRoot } = await import('react-dom/client');
  const { PathnameContext, SearchParamsContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { WorkspaceLayoutProvider } = await import('../workspace-layout-provider');
  const { WidgetHost } = await import('../widget-host/widget-host');
  const { ChatWidgetRail } = await import('./chat-rails');

  const calls: Calls = { shown: [], closed: [], named: [], added: 0, beside: 0, swapped: 0, collapsed: 0, moved: 0, grabbed: 0 };
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  function Rail() {
    const [active, setActive] = React.useState(COL);
    return React.createElement(ChatWidgetRail, {
      zone: COL,
      tabs,
      active,
      side: 'right',
      label: 'Right',
      onSelectTab: (z: string) => { calls.shown.push(z); setActive(z); },
      ...(withCommands ? {
        onAddTab: () => { calls.added += 1; },
        onCloseTab: (z: string) => { calls.closed.push(z); },
        onRenameTab: (z: string, name: string) => { calls.named.push([z, name]); },
        onAddColumn: () => { calls.beside += 1; },
        onSwap: () => { calls.swapped += 1; },
        onCollapse: () => { calls.collapsed += 1; },
        onMove: () => { calls.moved += 1; },
        onMoveStart: () => { calls.grabbed += 1; },
      } : {}),
    });
  }
  await React.act(async () => {
    root.render(React.createElement(PathnameContext.Provider, { value: '/chat' },
      React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams() as never },
        React.createElement(WorkspaceLayoutProvider, null,
          React.createElement(WidgetHost, null, React.createElement(Rail))))));
  });
  const until = (condition: () => boolean, what: string) => waitUntil(React.act, condition, what);
  const unmount = async () => {
    await React.act(async () => { root.unmount(); });
    host.remove();
    resetSlotsForTests();
  };
  const line = () => host.querySelector<HTMLElement>('[data-side-column]');
  const dashes = () => Array.from(host.querySelectorAll<HTMLElement>('[data-side-column] [data-column-dash]'));
  const entries = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  const items = () => entries().map((el) => el.textContent ?? '');
  const fire = async (el: Element, event: Event) => { await React.act(async () => { el.dispatchEvent(event); }); };
  const click = (el: Element) => fire(el, new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  const rightClick = (el: Element) => fire(el, new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 30, button: 2 }));
  const keyboardMenu = async (el: Element) => {
    await fire(el, new win.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }));
    await until(() => entries().length > 0, 'the menu to open');
  };
  const pick = async (label: string) => {
    await click(entries().find((el) => el.textContent === label)!);
    await until(() => entries().length === 0, 'the menu to close');
  };
  const closeMenu = async () => {
    await fire(document.activeElement ?? document.body, new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await until(() => entries().length === 0, 'the menu to close');
  };
  return { win, host, calls, until, unmount, line, dashes, entries, items, fire, click, rightClick, keyboardMenu, pick, closeMenu };
}

const SIDE = ['Add a column beside it', 'Move the column…', 'Swap the columns', 'Collapse to the edge'];
const ALL = ['Add a column', 'Rename this column', 'Remove this column', ...SIDE];

test('a right click on a dash reveals the controls and the keyboard menu still uses the focused dash', async () => {
  const ui = await mount([COL, TAB2, TAB3]);
  try {
    await ui.until(() => ui.dashes().length === 3 && !!ui.host.querySelector('[data-widget-id]'), 'the three columns');
    const add = ui.line()!.querySelector<HTMLElement>('[data-column-add]')!;
    const shown = () => !add.parentElement!.classList.contains('opacity-0');
    assert.ok(!shown() && add.parentElement!.classList.contains('pointer-events-none'), 'nothing but the dashes at rest');
    assert.equal(ui.line()!.textContent, '', 'no name, no text');
    await ui.rightClick(ui.line()!);
    assert.ok(!shown(), 'the space beside the dashes does not reveal controls');
    await ui.rightClick(ui.dashes()[2]!);
    assert.ok(shown());
    assert.deepEqual(ui.calls.shown, [], 'revealing the bar does not switch columns');
    assert.deepEqual(ui.items(), []);
    await ui.click(add);
    assert.equal(ui.calls.added, 1);

    await ui.keyboardMenu(ui.dashes()[2]!);
    assert.deepEqual(ui.calls.shown, [TAB3], 'the column it is about comes in front');
    assert.deepEqual(ui.items(), ALL);
    await ui.pick('Remove this column');
    assert.deepEqual(ui.calls.closed, [TAB3]);

    // The first one is a column like the others: it goes too (`closeColumn`).
    await ui.keyboardMenu(ui.dashes()[0]!);
    await ui.pick('Remove this column');
    assert.deepEqual(ui.calls.closed, [TAB3, COL]);

    await ui.keyboardMenu(ui.dashes()[1]!);
    await ui.pick('Rename this column');
    await ui.until(() => !!ui.line()!.querySelector('input'), 'the name to be asked on the line');
    const field = ui.line()!.querySelector('input')!;
    Object.getOwnPropertyDescriptor(ui.win.HTMLInputElement.prototype, 'value')!.set!.call(field, 'Later');
    await ui.fire(field, new ui.win.Event('input', { bubbles: true }));
    await ui.fire(field, new ui.win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    assert.deepEqual(ui.calls.named, [[TAB2, 'Later']]);
  } finally {
    await ui.unmount();
  }
});

test('one column: its dash carries what the side can do, a long press opens it, and without commands there is no line', async () => {
  const ui = await mount([COL]);
  try {
    await ui.until(() => ui.dashes().length === 1 && !!ui.host.querySelector('[data-widget-id]'), 'the single dash');
    await ui.keyboardMenu(ui.dashes()[0]!);
    assert.deepEqual(ui.items(), ['Add a column', 'Rename this column', ...SIDE], 'the last column is not removed');
    await ui.pick('Collapse to the edge');
    for (const label of SIDE.slice(0, 3)) {
      await ui.keyboardMenu(ui.dashes()[0]!);
      await ui.pick(label);
    }
    assert.deepEqual([ui.calls.collapsed, ui.calls.beside, ui.calls.moved, ui.calls.swapped], [1, 1, 1, 1]);

    const press = (type: string) => {
      const down = new ui.win.MouseEvent('pointerdown', { bubbles: true, clientX: 12, clientY: 8, button: 0 });
      Object.defineProperty(down, 'pointerType', { value: type });
      Object.defineProperty(down, 'pointerId', { value: 7 });
      return ui.fire(ui.dashes()[0]!, down);
    };
    await press('mouse');
    assert.equal(ui.calls.grabbed, 1, 'a mouse takes the column by its line');
    // A finger has no right click: resting on the dash opens the same menu.
    await press('touch');
    await ui.until(() => ui.entries().length > 0, 'the long press to open the menu');
    assert.equal(ui.calls.grabbed, 1, 'and does not take it away');
    await ui.closeMenu();
  } finally {
    await ui.unmount();
  }

  const bare = await mount([COL], false);
  try {
    await bare.until(() => !!bare.host.querySelector('[data-widget-id]'), 'the card');
    assert.equal(bare.line(), null, 'nothing to offer, no line');
  } finally {
    await bare.unmount();
  }
});

test('the page of a phone has the menu of its column on its dot, without what needs the line', async () => {
  const { phoneColumnMenuItems } = await import('./chat-column-menu');
  const noop = () => {};
  assert.deepEqual(phoneColumnMenuItems({ side: 'left', onAdd: noop, onRemove: noop, onSwap: noop }).map(({ label }) => label), ['Add a column', 'Remove this column', 'Swap the columns']);
  assert.deepEqual(phoneColumnMenuItems({ side: 'left' }), []);
});
