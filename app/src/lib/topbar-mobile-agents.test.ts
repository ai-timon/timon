import assert from 'node:assert/strict';
import { waitUntil } from './test-wait';
import test from 'node:test';
import type React from 'react';
import { useState } from 'react';

/**
 * On a phone the header is one bar, the same on every page: the logotype, the
 * agents of the top bar as a row of faces, the bell, the menu.
 */

type Dom = { window: Window & typeof globalThis };

async function withDom<T>(run: (dom: Dom, react: typeof import('react')) => Promise<T>): Promise<T> {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const globals = globalThis as Record<string, unknown>;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  install('self', dom.window);
  for (const key of ['window', 'document', 'navigator', 'Element', 'HTMLElement', 'Node', 'MutationObserver', 'Event', 'KeyboardEvent', 'getComputedStyle', 'localStorage', 'matchMedia', 'CustomEvent', 'EventTarget']) {
    install(key, key === 'window' ? dom.window : (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const React = await import('react');
  install('React', React);
  try {
    return await run(dom as unknown as Dom, React);
  } finally {
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globals[key];
    }
  }
}

class NoopResizeObserver { observe() {} unobserve() {} disconnect() {} }

async function renderTopBar(
  collapsed: boolean | undefined,
  run: (host: HTMLElement, act: typeof import('react')['act']) => void | Promise<void>,
  beside: () => React.ReactNode = () => null,
  pathname = '/chat',
) {
  await withDom(async (dom, React) => {
    (dom.window as unknown as { matchMedia: unknown }).matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    (globalThis as Record<string, unknown>).matchMedia = (dom.window as unknown as { matchMedia: unknown }).matchMedia;
    (globalThis as Record<string, unknown>).ResizeObserver = NoopResizeObserver;
    const savedFetch = globalThis.fetch;
    const agents = [{ name: 'timon.main', state: 'thinking', mission_id: 'm1', at: Date.now(), pending_count: 0, project: null }];
    globalThis.fetch = (async (input: string) => {
      const url = String(input);
      if (url === '/api/ui/auth/me') return Response.json({ user: { id: 'owner' } });
      // Nothing stored: the Working agents widget takes its default place.
      if (url.startsWith('/api/ui/layout?scope=')) return Response.json({ layout: null });
      if (url.includes('/agents/active')) return Response.json({ agents });
      // The open chat's agent: the workspace resolves its project from it.
      if (url === '/api/ui/agents/timon.main') return Response.json({ agent: { name: 'timon.main', project: null } });
      return new Response(null, { status: 404 });
    }) as unknown as typeof fetch;
    // The tabs are the Working agents widget, placed by default in the
    // middle of the bar (the phone row on a phone).
    const { register, declareSlot, resetSlotsForTests } = await import('@/lib/plugin-host/slots');
    const { WorkingAgentsWidget } = await import('@/plugins-client/working-agents/working-agents-widget');
    resetSlotsForTests();
    declareSlot('cockpit.widget', 'list');
    register({ slot: 'cockpit.widget', pluginId: '@timon/agents', key: 'working', widget: { title: 'Working agents', frame: 'none', bar: true, placedByDefault: true, zone: 'topbar.center.widget' } }, WorkingAgentsWidget as never);
    const { createRoot } = await import('react-dom/client');
    const { TopBar } = await import('@/components/topbar');
    const { ThemeProvider } = await import('@/components/theme-provider');
    const { WidgetHost } = await import('@/components/widget-host/widget-host');
    const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
    const { PathnameContext, SearchParamsContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
    const { WorkspaceLayoutProvider } = await import('@/components/workspace-layout-provider');
    const router = { bfcacheId: 'test', back() {}, forward() {}, refresh() {}, prefetch() {}, push() {}, replace() {} };
    const host = document.getElementById('root')!;
    const root = createRoot(host);
    try {
      await React.act(async () => {
        root.render(React.createElement(AppRouterContext.Provider, { value: router },
          React.createElement(PathnameContext.Provider, { value: pathname },
            React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams('agent=timon.main') },
              React.createElement(WorkspaceLayoutProvider, null,
                React.createElement(ThemeProvider, null,
                  React.createElement(WidgetHost, null, React.createElement(TopBar, { collapsed }), React.createElement(beside))))))));
      });
      await waitUntil(React.act, () => !!host.querySelector('[data-agent-tab="timon.main"]'), 'the agent tab to be painted');
      await run(host, React.act);
    } finally {
      await React.act(async () => { root.unmount(); });
      globalThis.fetch = savedFetch;
      delete (globalThis as Record<string, unknown>).ResizeObserver;
      resetSlotsForTests();
    }
  });
}

test('on a phone the header is one bar that slides away whole', async () => {
  await renderTopBar(true, (host) => {
    const header = host.querySelector('header')!;
    const bar = header.querySelector('.timon-topbar-bar')!;
    assert.equal(header.querySelector('.timon-topbar-agents')!.childElementCount, 0, 'no second row');
    assert.match(bar.className, /-translate-y-full/, 'the bar slides up out of view');
    assert.doesNotMatch(bar.className, /opacity-0/, 'opaque while it slides');
    const fold = header.querySelector<HTMLElement>('[data-topbar-fold]')!;
    assert.equal(fold.dataset.topbarFold, 'folded');
    assert.match(fold.className, /(^| )h-0( |$)/, 'its row folds to zero height at once');
    assert.doesNotMatch(fold.className, /transition/, 'no layout animation: the slide is transforms only');
    assert.doesNotMatch(bar.className, /transition/, 'the bar slides by script, in step with the page');
  });
});

test('a page without a conversation has the logotype and the agents as faces, each a tap away', async () => {
  await renderTopBar(false, (host) => {
    const bar = host.querySelector('.timon-topbar-bar')!;
    assert.ok(bar.querySelector('a[href="/"] [data-brand-logo]'), 'the logotype leads home');
    assert.equal(bar.querySelector('[data-phone-back]'), null, 'no way back on a page of the menu');
    const pill = bar.querySelector('[data-phone-rail] [data-agent-tab="timon.main"]')!;
    assert.equal(pill.getAttribute('data-phone-pill'), 'rest');
    assert.equal(pill.querySelector('a')!.getAttribute('href'), '/chat?agent=timon.main&mission=m1');
    assert.doesNotMatch(pill.textContent!, /main/, 'its name is for the one on screen');
    assert.match(pill.querySelector('a')!.getAttribute('aria-label')!, /main/, 'and for a screen reader');
    assert.ok(pill.querySelector('[data-phone-working]'), 'a dot says it works');
    assert.equal(bar.querySelector('[data-phone-title]'), null, 'nothing to open');
  }, undefined, '/missions');
});

test('a page under another one has the way back beside the logotype', async () => {
  await renderTopBar(false, (host) => {
    const bar = host.querySelector('.timon-topbar-bar')!;
    assert.ok(bar.querySelector('[data-phone-back]'));
    assert.ok(bar.querySelector('[data-brand-logo]'));
  }, undefined, '/plugins/skills');
});

test('the agent on screen says its name, and opens the tools of its conversation', async () => {
  const { usePhoneConversation } = await import('./phone-bar');
  const Conversation = () => {
    usePhoneConversation({ agent: 'timon.main', label: 'Tim', project: 'Atlas', title: 'Plan the week' });
    return null;
  };
  await renderTopBar(false, async (host, act) => {
    const header = host.querySelector('header')!;
    const pill = header.querySelector('[data-agent-tab="timon.main"]')!;
    const sheet = header.querySelector<HTMLElement>('[data-phone-sheet]')!;
    assert.equal(pill.getAttribute('data-phone-pill'), 'active');
    assert.match(pill.textContent!, /main/);
    assert.match(pill.className, /sticky/, 'it never slides out of the bar');
    const title = pill.querySelector<HTMLButtonElement>('[data-phone-title]')!;
    assert.match(sheet.textContent!, /Atlas · Plan the week/);
    assert.equal(sheet.hidden, true);
    await act(async () => { title.click(); });
    assert.equal(sheet.hidden, false);
    assert.equal(title.getAttribute('aria-expanded'), 'true');
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    assert.equal(sheet.hidden, true);
  }, Conversation, '/');
});

test("the agents of the chat card on screen take the row, and give it back with the card", async () => {
  const { usePhoneConversation, usePhoneTabs } = await import('./phone-bar');
  const { PhoneBarAgents } = await import('@/components/phone-bar-agents');
  const { createElement } = await import('react');
  const picked: string[] = [];
  let turnTo: (card: 'chat' | 'missions') => void = () => {};
  const face = { image: null, glyphe: 'N', couleur: '#336699' };
  const Cards = () => {
    const [card, setCard] = useState<'chat' | 'missions'>('chat');
    turnTo = setCard;
    usePhoneConversation(card === 'chat' ? { agent: 'nova', label: 'Nova', project: null, title: '' } : null);
    usePhoneTabs({ count: 2, shown: card === 'chat' ? 'Assistant' : 'Missions', position: card === 'chat' ? 0 : 1 });
    return card === 'chat' ? createElement(PhoneBarAgents, {
      agents: [{ name: 'sable', label: 'Sable', visage: face }, { name: 'nova', label: 'Nova', visage: face }],
      active: 'nova',
      onSelect: (name: string) => { picked.push(name); },
      after: createElement('button', { 'data-add': '' }, '+'),
      children: createElement('p', { 'data-own-row': '' }),
    }) : null;
  };
  await renderTopBar(false, async (host, act) => {
    const row = () => host.querySelector('[data-phone-favourites]')!;
    const names = () => Array.from(row().querySelectorAll('[data-phone-favourite]')).map((el) => el.getAttribute('data-phone-favourite'));
    assert.deepEqual(names(), ['sable', 'nova'], "the card's own order");
    assert.equal(row().querySelector('[data-phone-pill=active]')!.getAttribute('data-phone-favourite'), 'nova');
    assert.match(row().querySelector('[data-phone-pill=active]')!.textContent!, /Nova$/, 'its name shows');
    assert.ok(row().querySelector('[data-phone-rail] [data-add]'), 'the + ends the row');
    assert.equal(document.querySelector('[data-own-row]'), null, 'no second row of agents in the card');
    assert.match(host.querySelector('[data-phone-agents]')!.className, /data-phone-favourites.*data-phone-pins.*:hidden/, 'the pinned ones give their place');
    await act(async () => { row().querySelector<HTMLButtonElement>('[data-phone-favourite="sable"] button')!.click(); });
    assert.deepEqual(picked, ['sable']);

    await act(async () => { turnTo('missions'); });
    assert.equal(row().childElementCount, 0);
    assert.ok(host.querySelector('[data-phone-pins] [data-agent-tab="timon.main"]'), 'the pinned ones are back');
    assert.equal(host.querySelector('[data-phone-pins] [data-phone-fallback]')!.textContent, 'Missions', 'the card leads the row');
    await act(async () => { turnTo('chat'); });
    assert.deepEqual(names(), ['sable', 'nova']);
  }, Cards, '/');
});

test('the bar folds for a gesture, not for a thread that scrolls to its end by itself', async () => {
  await renderTopBar(undefined, async (host, act) => {
    const fold = () => host.querySelector<HTMLElement>('[data-topbar-fold]')!.dataset.topbarFold;
    const thread = document.body.appendChild(document.createElement('div'));
    Object.defineProperties(thread, { scrollHeight: { value: 5000 }, clientHeight: { value: 600 } });
    const scrollTo = (top: number) => act(async () => {
      thread.scrollTop = top;
      thread.dispatchEvent(new Event('scroll'));
    });
    await scrollTo(2000);
    assert.notEqual(fold(), 'folded', 'a conversation opening at its last message');
    await act(async () => { thread.dispatchEvent(new Event('touchmove', { bubbles: true })); });
    await scrollTo(2400);
    assert.equal(fold(), 'folded', "the person's own scroll");
  });
});

test('a swipe to another card brings the bar back, which holds its tabs', async () => {
  const { usePhoneTabs } = await import('./phone-bar');
  let turnTo: (position: number) => void = () => {};
  const Cards = () => {
    const [position, setPosition] = useState(0);
    turnTo = setPosition;
    usePhoneTabs({ count: 3, shown: ['Assistant', 'Missions', 'Usage'][position]!, position });
    return null;
  };
  await renderTopBar(undefined, async (host, act) => {
    const fold = () => host.querySelector<HTMLElement>('[data-topbar-fold]')!.dataset.topbarFold;
    const dots = () => Array.from(host.querySelectorAll('[data-phone-dots] > *')).map((dot) => dot.hasAttribute('data-current'));
    const thread = document.body.appendChild(document.createElement('div'));
    Object.defineProperties(thread, { scrollHeight: { value: 5000 }, clientHeight: { value: 600 } });
    const scrollTo = (top: number) => act(async () => {
      thread.scrollTop = top;
      thread.dispatchEvent(new Event('scroll'));
    });
    const touch = () => act(async () => { thread.dispatchEvent(new Event('touchmove', { bubbles: true })); });
    assert.deepEqual(dots(), [true, false, false]);
    await touch();
    await scrollTo(2000);
    assert.equal(fold(), 'folded');
    await touch();
    await act(async () => { turnTo(1); });
    assert.equal(fold(), 'open', 'the next card may have nothing to scroll');
    assert.deepEqual(dots(), [false, true, false]);
    await scrollTo(4000);
    assert.equal(fold(), 'open', 'a thread opening at its end is not the swipe');
  }, Cards);
});

test('the header clears the iOS status bar before the bar', async () => {
  await renderTopBar(false, (host) => {
    const header = host.querySelector('header')!;
    const safe = header.firstElementChild!.firstElementChild!;
    assert.match(safe.className, /safe-area-inset-top/);
  });
});
