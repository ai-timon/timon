/**
 * Settings mounted for real in jsdom, over a fetch the test answers and an
 * address that moves as the app's own does: a router write or a
 * `history.replaceState` both reach `useSearchParams`.
 */
import type { TestContext } from 'node:test';
import type { ReactElement } from 'react';

export type FakeRow = { key: string; type: 'bool' | 'string' | 'int'; value: boolean | string | number; group: string };

/** Two rows that no category names: System › Diagnostics takes them. */
export const DIAGNOSTICS: readonly FakeRow[] = [
  { key: 'TIMON_ALPHA_LABEL', type: 'string', value: 'Sable', group: 'Zz bench' },
  { key: 'TIMON_BETA_SWITCH', type: 'bool', value: false, group: 'Zz bench' },
];

export async function mountSettings(ctx: TestContext, { param, element, width = 0, rows: given = DIAGNOSTICS, user = false, pages }: {
  /** What `?settings=` holds; `null` for an address that does not say. */
  param: string | null;
  /** What to mount; absent, the dialog. */
  element?: (React: typeof import('react')) => ReactElement | Promise<ReactElement>;
  /** Every element's width: jsdom lays nothing out. 0 reads as "not measured". */
  width?: number;
  rows?: readonly FakeRow[];
  /** Signed in, as the superadmin. */
  user?: boolean;
  /** The only pages this viewer may see; absent, all of them. */
  pages?: readonly string[];
}) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: `http://localhost/${param === null ? '' : `?settings=${param}`}`, pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    if (!saved.has(key)) saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  install('self', dom.window);
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'Event', 'MouseEvent', 'PointerEvent', 'MutationObserver', 'getComputedStyle', 'DocumentFragment', 'CustomEvent', 'KeyboardEvent', 'FocusEvent', 'NodeFilter', 'ShadowRoot', 'requestAnimationFrame', 'cancelAnimationFrame', 'history', 'location']) {
    const value = Reflect.get(dom.window, key);
    install(key, key === 'window' ? dom.window : typeof value === 'function' && /^[a-z]/.test(key) ? (value as (...a: unknown[]) => unknown).bind(dom.window) : value);
  }
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientWidth', { get: () => width, configurable: true });
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const rows = given.map((row) => ({ ...row }));
  const puts: { key: string; value: unknown }[] = [];
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  install('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('/api/ui/settings')) {
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { key: string; value: string | null };
        puts.push(body);
        const row = rows.find((r) => r.key === body.key)!;
        row.value = row.type === 'bool' ? body.value === 'true' : String(body.value);
        return json({ ok: true });
      }
      return json({
        settings: rows.map((r) => ({
          key: r.key, type: r.type, group: r.group, label: r.key, description: null, unit: null, advanced: false,
          value: r.value, default: r.type === 'bool' ? false : 'Sable', source: 'db', overridden: false, owner: null,
        })),
        resourceMemory: null,
      });
    }
    if (url.startsWith('/api/ui/capabilities')) return json({ edition: 'community', profile: 'full', capabilities: [], modules: [], ui: { hidden: [], home: '/' }, kernel: true, developer: { unsignedPlugins: false },
      ...(pages && { surfaces: { pages, widgets: [], nav: [], plugins: [], themes: [], layouts: [] } }) });
    if (url.startsWith('/api/ui/plugins')) return json({ plugins: [] });
    if (url.startsWith('/api/ui/auth/me')) {
      return user
        ? json({ user: { id: 'u1', name: 'Ada Lovelace', email: 'ada@example.test', avatar_url: null, is_superadmin: true } })
        : json({ error: 'no' }, 401);
    }
    return json({});
  });
  class NoEvents { addEventListener() {} removeEventListener() {} close() {} }
  install('EventSource', NoEvents);

  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { setLocale } = await import('@/lib/i18n');
  setLocale('en');
  const { SearchParamsContext, PathnameContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { clearSettingsDrafts } = await import('@/lib/settings-drafts');

  // The account and the capabilities are kept between two mounts: each test reads its own.
  const { refreshMe } = await import('@/hooks/use-me');
  await refreshMe();
  (await import('@/lib/capabilities')).resetCapabilitiesCacheForTests();

  const history = dom.window.history;
  const native = { push: history.pushState.bind(history), replace: history.replaceState.bind(history) };
  let moved = () => {};
  history.pushState = (...args) => { native.push(...args); moved(); };
  history.replaceState = (...args) => { native.replace(...args); moved(); };
  const router = {
    push: (href: string) => history.pushState(null, '', href),
    replace: (href: string) => history.replaceState(null, '', href),
    prefetch() {}, back() {}, forward() {}, refresh() {}, hmrRefresh() {},
  };
  const child = element ? await element(React) : React.createElement((await import('./settings-dialog')).SettingsDialog);
  function App() {
    const [search, setSearch] = React.useState(dom.window.location.search);
    moved = () => setSearch(dom.window.location.search);
    const params = React.useMemo(() => new URLSearchParams(search), [search]);
    return React.createElement(AppRouterContext.Provider, { value: router as never },
      React.createElement(PathnameContext.Provider, { value: '/' },
        React.createElement(SearchParamsContext.Provider, { value: params as never }, child)));
  }

  const root = createRoot(dom.window.document.getElementById('root')!);
  const act = (fn: () => void | Promise<void>) => React.act(async () => { await fn(); });
  ctx.after(async () => {
    await act(() => root.unmount());
    // Drafts outlive the window on purpose: not from one test to the next.
    clearSettingsDrafts();
    await new Promise((r) => setTimeout(r, 20));
    dom.window.close();
    for (const [key, d] of saved) { if (d) Object.defineProperty(globalThis, key, d); else Reflect.deleteProperty(globalThis, key); }
  });
  const flush = () => act(async () => { for (let i = 0; i < 12; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  await act(() => { root.render(React.createElement(App)); });
  await flush();
  await flush();
  const doc = dom.window.document;
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')?.set;
  const row = <T extends HTMLElement>(key: string, control: string) => doc.querySelector<T>(`[data-setting="${key}"] ${control}`);
  return {
    dom, doc, puts, act, flush, router,
    at: () => new URLSearchParams(dom.window.location.search).get('settings'),
    field: () => row<HTMLInputElement>('TIMON_ALPHA_LABEL', 'input'),
    toggle: () => row<HTMLButtonElement>('TIMON_BETA_SWITCH', 'button[role="switch"]'),
    search: () => doc.querySelector<HTMLInputElement>('input[type="search"]'),
    /** The title of the page being read. */
    title: () => doc.querySelector('[data-settings-panel] header h2')?.textContent ?? null,
    button: (name: string) => Array.from(doc.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name) ?? null,
    link: (name: string) => Array.from(doc.querySelectorAll('a')).find((a) => (a.getAttribute('aria-label') ?? a.textContent) === name) ?? null,
    type: async (field: HTMLInputElement | null, value: string) => {
      await act(() => {
        setter?.call(field, value);
        field?.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      });
      await flush();
    },
    click: async (el: HTMLElement | null) => {
      if (!el) throw new Error('nothing to click');
      await act(() => { el.click(); });
      await flush();
    },
    escape: async (from: HTMLElement) => {
      await act(() => { from.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
      await flush();
    },
  };
}
