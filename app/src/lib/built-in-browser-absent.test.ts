/**
 * The built-in browser is a package: without it, the app keeps no button that
 * opens nothing, and a link the desktop hands over goes to the system browser.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';

for (const active of [true, false]) test(`the browser button and the desktop's links, package ${active ? 'on' : 'removed'}`, async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/chat' });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of ['window', 'self', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'CustomEvent', 'Event', 'MutationObserver']) {
    install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('IS_REACT_ACT_ENVIRONMENT', true);
  install('fetch', async (url: unknown) => Response.json(String(url).includes('capabilities')
    ? { modules: active ? [{ id: '@timon/browser-embedded', active: true }] : [], ui: { hidden: [] } } : {}));
  let openUrl: ((url: string) => void) | undefined;
  const opened: string[] = [];
  Object.assign(dom.window, {
    timonDesktop: { restartAfterSetup: () => {}, browser: { onOpenUrl: (listener: (url: string) => void) => { openUrl = listener; return () => { openUrl = undefined; }; } } },
    open: (url: string) => { opened.push(url); return null; },
  });
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { PathnameContext, SearchParamsContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { resetCapabilitiesCacheForTests } = await import('@/lib/capabilities');
  const { BrowserToggle } = await import('@/components/browser-toggle');
  const { NativeBrowserPanel } = await import('@/components/native-browser-opener');
  const { waitUntil } = await import('@/lib/test-wait');
  resetCapabilitiesCacheForTests();
  const root = createRoot(document.getElementById('root')!);
  try {
    await React.act(async () => root.render(React.createElement(PathnameContext.Provider, { value: '/chat' },
      React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams('agent=ada') },
        React.createElement(BrowserToggle), React.createElement(NativeBrowserPanel)))));
    if (active) await waitUntil(React.act, () => document.querySelector('button') !== null, 'the browser button');
    else await React.act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    assert.equal(document.querySelectorAll('button').length, active ? 1 : 0);
    // On the cockpit, the button is there for the agent of the card used last, once an island can host the browser.
    const { announceIslandWorkspace, publishIslandTabs } = await import('@/lib/island-bus');
    const { hideEmbeddedConversation, showEmbeddedConversation, touchEmbeddedConversation } = await import('@/lib/browser-panel-bus');
    const shown: unknown[] = [];
    const workspace = { open: (content: { params: unknown }) => { shown.push(content.params); return true; }, activate: () => {}, close: () => {} };
    const withdraw = announceIslandWorkspace(workspace);
    await React.act(async () => {
      publishIslandTabs(workspace, [], false);
      root.render(React.createElement(PathnameContext.Provider, { value: '/' },
        React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams() },
          React.createElement(BrowserToggle), React.createElement(NativeBrowserPanel))));
    });
    assert.equal(document.querySelectorAll('button').length, 0, 'no conversation on the page, no button');
    await React.act(async () => {
      showEmbeddedConversation('card-1', { agent: 'ada', missionId: null });
      showEmbeddedConversation('card-2', { agent: 'grace', missionId: null });
      touchEmbeddedConversation('card-1');
    });
    if (active) {
      const button = document.querySelector('button')!;
      assert.equal(button.title, 'Open ada\'s browser');
      await React.act(async () => button.click());
      assert.deepEqual(shown, [{ agent: 'ada', display: 'auto' }]);
    } else assert.equal(document.querySelectorAll('button').length, 0);
    await React.act(async () => { hideEmbeddedConversation('card-1'); hideEmbeddedConversation('card-2'); withdraw(); });
    if (!active) {
      openUrl!('https://example.test/');
      assert.deepEqual(opened, ['https://example.test/']);
    }
  } finally {
    await React.act(async () => root.unmount());
    resetCapabilitiesCacheForTests();
    for (const [key, descriptor] of saved) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key);
    dom.window.close();
  }
});
