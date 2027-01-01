/**
 * Settings › System › Uninstall. The desktop answers this pane only while the
 * address names it: nothing is asked before the address does, and deleting the
 * data still takes the typed word.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

test('the desktop is asked only once the address names the pane, and deletion takes the typed word', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/?settings=system/updates', pretendToBeVisual: true });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    if (!saved.has(key)) saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Node', 'Event', 'MutationObserver']) {
    install(key, key === 'window' ? dom.window : (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('self', dom.window);
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { SearchParamsContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { DesktopUninstallSettings } = await import('./desktop-uninstall-settings');

  const asked: string[] = [];
  const runs: unknown[] = [];
  window.timonDesktop = {
    restartAfterSetup: async () => {},
    uninstall: {
      info: async () => { asked.push(window.location.search); return { home: '/data/timon', platform: 'linux', appImage: null }; },
      run: async (input: unknown) => { runs.push(input); },
    },
  } as unknown as NonNullable<typeof window.timonDesktop>;

  const navigations: string[] = [];
  const router = {
    bfcacheId: 'test', back() {}, forward() {}, refresh() {}, prefetch() {}, push() {},
    replace(path: string) { navigations.push(path); },
  };
  const root = createRoot(document.getElementById('root')!);
  const render = async () => {
    await React.act(async () => {
      root.render(React.createElement(AppRouterContext.Provider, { value: router },
        React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams(window.location.search) },
          React.createElement(DesktopUninstallSettings))));
    });
  };
  const button = (name: string) => Array.from(document.querySelectorAll('button'))
    .find((node) => (document.getElementById(node.getAttribute('aria-labelledby') ?? '') ?? node).textContent === name);

  try {
    await render();
    await React.act(async () => { button('Uninstall Timon')!.click(); });
    assert.deepEqual(asked, [], 'the address still names another part');
    assert.equal(button('Uninstall Timon…')!.disabled, true);
    assert.equal(navigations.length, 1);

    dom.window.history.replaceState(null, '', navigations[0]!);
    await render();
    assert.equal(new URLSearchParams(asked[0]).get('settings'), 'system/desktop');
    assert.equal(asked.length, 1);
    assert.match(document.body.textContent ?? '', /\/data\/timon/);
    assert.equal(document.querySelector('[role="alert"]'), null);

    await React.act(async () => { document.querySelector<HTMLInputElement>('input[value="delete"]')!.click(); });
    assert.equal(button('Uninstall Timon…')!.disabled, true, 'nothing is deleted before the word is typed');
    const word = document.querySelector<HTMLInputElement>('input:not([type="radio"])')!;
    await React.act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(word, 'SUPPRIMER');
      word.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    });
    await React.act(async () => { button('Uninstall Timon…')!.click(); });
    assert.deepEqual(runs, [{ mode: 'delete', confirmation: 'SUPPRIMER', locale: 'en' }]);
  } finally {
    await React.act(async () => { root.unmount(); });
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
