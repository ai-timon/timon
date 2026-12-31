/**
 * The columns of a page moved out of it, on a mounted workspace: nothing
 * changes until one moves, a moved one is painted by its page into its island,
 * a small window or focus mode gives it back without touching what is stored.
 */
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { columnsAway } from '@/lib/page-columns';
import type { IslandTree } from '@/lib/island-tree';

const LEFT = 'chat.left.widget';
const RIGHT = 'chat.right.widget';

async function mount(ctx: TestContext) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/chat', pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    if (!saved.has(key)) saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element', 'Node', 'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'getComputedStyle', 'MutationObserver']) {
    install(key, key === 'window' ? dom.window : Reflect.get(dom.window, key));
  }
  const width = 1200;
  const height = 800;
  Object.defineProperty(dom.window, 'innerWidth', { value: width, configurable: true });
  // The one query that asks for a small window answers what the test says.
  let small = false;
  const listeners = new Set<() => void>();
  dom.window.matchMedia = ((query: string) => ({
    get matches() { return small && query.includes('1023'); },
    addEventListener: (_: string, fn: () => void) => { listeners.add(fn); },
    removeEventListener: (_: string, fn: () => void) => { listeners.delete(fn); },
  })) as never;
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientWidth', { get: () => width, configurable: true });
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientHeight', { get: () => height, configurable: true });
  dom.window.Element.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height, toJSON() {} }) as DOMRect;
  install('IS_REACT_ACT_ENVIRONMENT', true);
  install('fetch', async () => new Response(null, { status: 404 }));
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { createPortal } = await import('react-dom');
  const slots = await import('@/lib/plugin-host/slots');
  const { defaultIslandTree } = await import('@/lib/island-tree');
  const { IslandWorkspaceView } = await import('./island-workspace');
  const { PageColumnIsland, parsePageColumnParams, usePageColumns, usePageColumnsHost } = await import('./page-columns');
  const { WidgetHost } = await import('@/components/widget-host/widget-host');

  slots.resetSlotsForTests();
  slots.declareSlot('island.content', 'list');
  slots.register({
    slot: 'island.content', pluginId: '@timon/ui-layout', key: 'page-column',
    island: { title: 'Column', parseParams: parsePageColumnParams, singletonBy: ['zone'], minWidth: 240 },
  }, PageColumnIsland);

  let swaps = 0;
  let setAside: (aside: boolean) => void = () => {};
  function Page() {
    const columns = usePageColumns();
    const [aside, set] = React.useState(false);
    setAside = set;
    const away = columns?.away ?? new Set<string>();
    usePageColumnsHost({
      tabId: null,
      columns: ([[LEFT, 'left'], [RIGHT, 'right']] as const).map(([zone, side]) => ({ zone, side, label: side, room: away.has(zone) ? 0 : 300 })),
      width,
      aside,
      swap: () => { swaps += 1; },
      setRoom: () => {},
    });
    const column = (zone: string) => React.createElement('div', { key: zone, 'data-column': zone },
      React.createElement('button', { type: 'button', 'data-handle': zone, onPointerDown: (e: React.PointerEvent<HTMLElement>) => columns?.start?.(e, zone) }, 'grip'));
    return React.createElement('main', { id: 'page' }, [LEFT, RIGHT].map((zone) => {
      if (!away.has(zone)) return column(zone);
      const place = columns?.places.get(zone);
      return place ? createPortal(column(zone), place, zone) : null;
    }));
  }

  const calls: IslandTree[] = [];
  function Harness() {
    const [tree, set] = React.useState(defaultIslandTree);
    return React.createElement(IslandWorkspaceView, {
      tree,
      onTree: (next: IslandTree, persist: boolean) => { if (persist) calls.push(next); set(next); },
      route: React.createElement(Page),
      announce: true,
    });
  }
  const root = createRoot(document.getElementById('root')!);
  const act = (fn: () => void) => React.act(async () => { fn(); });
  await act(() => { root.render(React.createElement(WidgetHost, null, React.createElement(Harness))); });
  ctx.after(async () => {
    await act(() => root.unmount());
    slots.resetSlotsForTests();
    dom.window.close();
    for (const [key, d] of saved) { if (d) Object.defineProperty(globalThis, key, d); else Reflect.deleteProperty(globalThis, key); }
  });
  const columnAt = (zone: string) => document.querySelector<HTMLElement>(`[data-column="${zone}"]`);
  const drag = async (zone: string, to: [number, number]) => {
    const event = (type: string, x: number, y: number) => new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
    await act(() => { document.querySelector(`[data-handle="${zone}"]`)!.dispatchEvent(event('pointerdown', zone === LEFT ? 100 : 1100, 10)); });
    await act(() => { window.dispatchEvent(event('pointermove', ...to)); });
    const preview = document.querySelector<HTMLElement>('[data-island-drop-preview]')?.dataset.islandDropPreview ?? null;
    await act(() => { window.dispatchEvent(event('pointerup', ...to)); });
    return preview;
  };
  return {
    act, calls, columnAt, drag,
    swaps: () => swaps,
    aside: (next: boolean) => act(() => setAside(next)),
    shrink: (next: boolean) => act(() => { small = next; for (const fn of listeners) fn(); }),
    inIsland: (zone: string) => columnAt(zone)?.closest('[data-page-column]') !== null,
    workspace: () => document.querySelector<HTMLElement>('[data-island-workspace]')!.dataset.islandWorkspace,
  };
}

test('a page with columns paints them itself, with nothing around it, until one moves', async (t) => {
  const w = await mount(t);
  assert.equal(w.workspace(), 'single');
  assert.ok(w.columnAt(LEFT)?.closest('#page'));
  assert.ok(!document.querySelector('[data-island]'));
  assert.deepEqual(w.calls, []);
});

test('a column dragged to the other border is an island its page paints, and closed it comes back', async (t) => {
  const w = await mount(t);
  assert.equal(await w.drag(LEFT, [1198, 400]), 'root:right');
  assert.equal(w.workspace(), 'split');
  assert.ok(w.inIsland(LEFT), 'painted into its island');
  assert.ok(!w.inIsland(RIGHT), 'the other one stays in the page');
  assert.equal(document.querySelectorAll(`[data-column="${LEFT}"]`).length, 1, 'never twice');
  assert.deepEqual([...columnsAway(w.calls.at(-1)!).keys()], [LEFT]);
  // The tile of a "Column": the place of its dashes above the frame, its bar of commands, no title.
  assert.equal(document.querySelectorAll('[data-island-strip]').length, 1);
  assert.ok(document.querySelector(`[data-column-bar="${LEFT}"]`));
  assert.equal(document.querySelector('[data-column-bar] [data-tile-title]')!.className, 'sr-only');

  await w.act(() => { document.querySelector<HTMLElement>('[data-tile-close]')!.click(); });
  assert.equal(w.workspace(), 'single');
  assert.ok(w.columnAt(LEFT)?.closest('#page'));
});

test('dropped on the other column, the two trade their sides and nothing is stored here', async (t) => {
  const w = await mount(t);
  assert.equal(await w.drag(LEFT, [1050, 400]), 'swap');
  assert.equal(w.swaps(), 1);
  assert.equal(w.workspace(), 'single');
  assert.deepEqual(w.calls, []);
});

test('a small window and focus mode give the column back to its page, the arrangement kept', async (t) => {
  const w = await mount(t);
  await w.drag(LEFT, [1198, 400]);
  const stored = w.calls.length;
  await w.shrink(true);
  assert.ok(!w.inIsland(LEFT));
  await w.shrink(false);
  assert.ok(w.inIsland(LEFT), 'back in its island once there is room');
  await w.aside(true);
  assert.ok(!w.inIsland(LEFT));
  await w.aside(false);
  assert.ok(w.inIsland(LEFT));
  assert.equal(w.calls.length, stored, 'nothing was written on the way');
});
