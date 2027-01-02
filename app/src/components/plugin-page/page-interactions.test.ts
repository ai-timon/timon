/**
 * What answers a click on a plugin's page: its declared settings, the way to
 * uninstall it and the app it offers to install. Components are imported once
 * the DOM is there: Radix decides at load time whether layout effects run.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import React, { createElement } from 'react';

(globalThis as { React?: typeof React }).React = React;

type Call = { url: string; method: string; body: unknown };

type State = 'active' | 'disabled' | 'gone' | 'redrawn' | 'redrawn-gone';

/**
 * The page of `acme-mail`, its daemon answered by `answers` (by path). `gone`:
 * listed by the catalog, no longer installed. `redrawn`: only what stands
 * under a page another plugin paints.
 */
async function mount(t: test.TestContext, query: string, answers: Record<string, unknown>, state: State = 'active') {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/plugins', pretendToBeVisual: true });
  Object.defineProperty(dom.window, 'matchMedia', {
    value: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }), configurable: true,
  });
  // jsdom has none, and an open menu watches the size of its anchor.
  Object.defineProperty(dom.window, 'ResizeObserver', {
    value: class { observe() {} unobserve() {} disconnect() {} }, configurable: true,
  });
  const calls: Call[] = [];
  const fetch = async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : null });
    if (url === '/api/ui/auth/me') return Response.json({ user: { id: 'viewer', is_superadmin: true } });
    return url in answers ? Response.json(answers[url]) : new Response('{}', { status: 404 });
  };
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const elementClasses = Object.getOwnPropertyNames(dom.window).filter((key) => /^(HTML|SVG)\w*Element$/.test(key));
  for (const key of [...elementClasses, 'window', 'self', 'document', 'navigator', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'PointerEvent', 'CustomEvent', 'NodeFilter', 'MutationObserver', 'ResizeObserver', 'DocumentFragment', 'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle', 'IS_REACT_ACT_ENVIRONMENT', 'fetch']) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    const value = key === 'fetch' ? fetch : key === 'window' || key === 'self' ? dom.window : key === 'IS_REACT_ACT_ENVIRONMENT' ? true : Reflect.get(dom.window, key);
    Object.defineProperty(globalThis, key, { value: value ?? class {}, configurable: true, writable: true });
  }

  const { createRoot } = await import('react-dom/client');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { PathnameContext, SearchParamsContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { PluginsAreaProvider } = await import('@/components/plugins-area/area-data');
  const { PluginScreen } = await import('@/components/plugins-area/screens/plugin-screen');
  const { installedPlugin, pageValue } = await import('@/components/marketplace/marketplace-fixture');
  const { MarketplacePageProvider } = await import('@/components/marketplace/marketplace-context');
  const { PluginViewContext } = await import('./context');
  const { InstalledControls, PluginPageView } = await import('./view');
  const { setLocale } = await import('@/lib/i18n');
  const { pluginViews } = await import('@/lib/plugin-view');

  const gone = state === 'gone' || state === 'redrawn-gone';
  const installed = gone ? [] : [{
    ...installedPlugin('acme-mail', '1.0.0'), kind: ['page'], slots: ['page'], route: '/mail',
    ...(state === 'disabled' ? { state: 'disabled' as const } : {}),
    settings: [{ key: 'folder', type: 'string', label: 'Folder. Where to look.' }, { key: 'token', type: 'secret', label: 'API token' }],
  }];
  const views = pluginViews(installed, []);
  const area = {
    installed, views, cards: views.map((v) => v.card), catalogOn: false,
    catalog: { items: [], status: null, error: null, loading: false },
    retryCatalog: () => {}, canInstall: true, fixed: false, busy: null, failure: null,
    toggle: () => {}, install: () => {}, update: () => {}, staging: null, reload: async () => {},
  };
  const router = { push: () => {}, replace: () => {}, back: () => {}, forward: () => {}, refresh: () => {}, prefetch: () => {} } as never;

  const root = createRoot(dom.window.document.getElementById('root')!);
  const settle = async (fn: () => unknown = () => {}) => {
    await React.act(async () => { await fn(); });
    await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  };
  t.after(async () => {
    await React.act(async () => root.unmount());
    await new Promise((resolve) => setTimeout(resolve, 20));
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  setLocale('en');
  const page = pageValue({ id: 'acme-mail' });
  const screen = state === 'gone' ? createElement(PluginPageView, { page })
    : state === 'redrawn' || state === 'redrawn-gone'
      ? createElement(MarketplacePageProvider, { value: page },
        createElement(PluginViewContext.Provider, { value: views[0] ?? null }, createElement(InstalledControls)))
      : createElement(PluginScreen, { id: 'acme-mail' });
  await settle(() => root.render(
    createElement(AppRouterContext.Provider, { value: router },
      createElement(PathnameContext.Provider, { value: '/marketplace/catalog/acme-mail' },
        createElement(SearchParamsContext.Provider, { value: new URLSearchParams(query) },
          createElement(PluginsAreaProvider, { value: area }, screen))))));
  const doc = dom.window.document;
  const button = (label: string) => Array.from(doc.querySelectorAll('button')).find((b) => b.textContent === label) ?? null;
  /** The entries of the header's menu, opened from the keyboard. */
  const menu = async (): Promise<HTMLElement[]> => {
    const more = doc.querySelector<HTMLElement>('[data-testid="page-more"]');
    assert.ok(more, 'the header has its menu');
    await settle(() => { more.focus(); more.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    return Array.from(doc.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  };
  return { doc, settle, button, calls, menu };
}

const APPS = '/api/ui/standalone-apps';
const OFFER = { pluginId: 'acme-mail', label: 'Mail', defaultName: 'Acme Mail', icon: 'data:image/svg+xml;base64,PHN2Zy8+' };
const OWNED = { id: 'app_unj1mx4p7ha4quvc', pluginId: 'acme-mail', name: 'My mail', logo: null, available: false };

const SETTINGS = '/api/ui/plugins/acme-mail/settings';

test('settings are rows: the value shown, no field until "Change", a secret never read back', async (t) => {
  const { doc, settle, calls } = await mount(t, 'tab=settings', {
    [SETTINGS]: {
      settings: [
        { key: 'folder', type: 'string', label: 'Folder. Where to look.', value: 'inbox', configured: true },
        { key: 'token', type: 'secret', label: 'API token', value: '', configured: true },
      ],
    },
  });
  const tab = doc.querySelector('[data-testid="page-tab-settings"]')!;
  assert.match(tab.querySelector('[data-setting="folder"]')!.textContent!, /Folderinbox/);
  assert.match(tab.querySelector('[data-setting="token"]')!.textContent!, /API tokenSet/);
  assert.ok(!tab.querySelector('input'));

  await settle(() => (tab.querySelector('[aria-label="Change Folder"]') as HTMLButtonElement).click());
  const form = doc.querySelector('[role="dialog"] form')!;
  assert.equal(form.querySelector('input')!.value, 'inbox');
  await settle(() => form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
  assert.deepEqual(calls.find((call) => call.method === 'PUT'), { url: SETTINGS, method: 'PUT', body: { key: 'folder', value: 'inbox' } });
});

test('uninstalling asks the daemon what would go, and confirms in its words', async (t) => {
  const { doc, settle, button, calls } = await mount(t, 'tab=settings', {
    '/api/ui/plugin-uninstall/preview': { id: 'acme-mail', pkg: '@acme/mail', label: 'Mail', children: [], dataKept: true },
  });
  await settle(() => button('Uninstall')!.click());
  const dialog = doc.querySelector('[role="dialog"]')!;
  const { t: words } = await import('@/lib/i18n');
  assert.ok(dialog.textContent!.includes(words('pluginsPage.uninstall.title', { name: 'Mail' })));
  assert.ok(dialog.textContent!.includes(words('pluginsPage.uninstall.kept')));
  assert.equal(calls.some((call) => call.url === '/api/ui/plugin-uninstall'), false, 'nothing goes before the confirmation');
});

test('"Install as an app" opens from the settings, and Escape closes it', async (t) => {
  const { doc, settle, button } = await mount(t, 'tab=settings', {
    [APPS]: { eligible: [OFFER], apps: [] },
  });
  assert.ok(doc.querySelector('[data-standalone-row="offer"]'));
  await settle(() => button('Install as an app')!.click());
  assert.ok(doc.querySelector('[role="dialog"] [data-standalone-install]'));
  await settle(() => doc.activeElement!.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.ok(!doc.querySelector('[role="dialog"]'));
});

test('the overview and the menu of the header both offer the app, without opening the settings', async (t) => {
  const { doc, settle, menu } = await mount(t, '', { [APPS]: { eligible: [OFFER], apps: [] } });
  assert.ok(doc.querySelector('[data-testid="page-tab-overview"] [data-standalone-row="offer"]'));
  const entry = (await menu()).find((item) => item.dataset.testid === 'page-app');
  assert.equal(entry?.textContent, 'Install as an app');
  await settle(() => entry!.click());
  assert.ok(doc.querySelector('[role="dialog"] [data-standalone-install]'));
});

test('a plugin that offers no app says nothing of it', async (t) => {
  const { doc, menu } = await mount(t, '', { [APPS]: { eligible: [{ ...OFFER, pluginId: 'other' }], apps: [] } });
  assert.ok(!doc.querySelector('[data-standalone-row]'));
  assert.ok(!(await menu()).some((item) => item.dataset.testid === 'page-app'));
});

for (const state of ['disabled', 'gone'] as const) {
  test(`an installed app is managed from both places while its plugin is ${state}`, async (t) => {
    const { doc, settle, menu } = await mount(t, '', { [APPS]: { eligible: [], apps: [OWNED] } }, state);
    assert.match(doc.querySelector('[data-testid="page-tab-overview"] [data-standalone-row]')!.textContent!, /My mail.*Manage the app/);
    const items = await menu();
    assert.deepEqual(items.map((item) => item.textContent), ['Manage the app'], 'nothing else to do with a plugin that is not on');
    await settle(() => items[0]!.click());
    const dialog = doc.querySelector('[role="dialog"]')!;
    const remove = Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'Uninstall as an app');
    assert.ok(remove);
    await settle(() => remove.click());
    const confirm = dialog.querySelector('[data-standalone-confirm]')!.textContent!;
    assert.equal(/plugin stays installed/.test(confirm), state === 'disabled', 'a plugin that is gone is not said to stay');
  });
}

test('without an app, a plugin turned off keeps its single gesture', async (t) => {
  const { doc } = await mount(t, '', { [APPS]: { eligible: [], apps: [] } }, 'disabled');
  assert.ok(!doc.querySelector('[data-testid="page-more"]'));
});

test('under a redrawn page, the app stands beside the switch, and stays once the plugin is gone', async (t) => {
  await t.test('installed', async (t) => {
    const { doc, settle } = await mount(t, 'tab=permissions', { [APPS]: { eligible: [OFFER], apps: [] } }, 'redrawn');
    await settle(() => doc.querySelector<HTMLElement>('[data-testid="manage-app"]')!.click());
    assert.ok(doc.querySelector('[role="dialog"] [data-standalone-install]'));
  });
  await t.test('gone', async (t) => {
    const { doc } = await mount(t, '', { [APPS]: { eligible: [], apps: [OWNED] } }, 'redrawn-gone');
    assert.match(doc.querySelector('[data-testid="plugin-manage"]')!.textContent!, /My mail.*Manage the app/);
  });
});
