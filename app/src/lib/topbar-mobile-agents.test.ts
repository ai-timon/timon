import assert from 'node:assert/strict';
import { waitUntil } from './test-wait';
import test from 'node:test';
import type React from 'react';
import { useState } from 'react';

/**
 * On a phone the header is one bar, the same on every page: the logotype, the
 * agent on screen, the bell, the menu; then the title. The other agents are on
 * the wheel a button opens in the corner of the thumb.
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
    // The Working agents widget is placed by default in the middle of the
    // bar: a phone, which has its own agents there, must not paint it twice.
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
      await waitUntil(React.act, () => !!host.querySelector('[data-phone-thumb]'), 'the agents to be painted');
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

test('a page without a conversation has the logotype, and the agents in the corner: their wheel, then them all', async () => {
  await renderTopBar(false, async (host, act) => {
    const bar = host.querySelector('.timon-topbar-bar')!;
    assert.ok(bar.querySelector('a[href="/"] [data-brand-logo]'), 'the logotype leads home');
    assert.equal(bar.querySelector('[data-phone-back]'), null, 'no way back on a page of the menu');
    assert.equal(bar.querySelector('[data-phone-pill], [data-phone-title]'), null, 'nothing on screen to name');
    assert.equal(bar.querySelector('[data-phone-thumb]'), null, 'nor any other agent');
    const button = host.querySelector<HTMLButtonElement>('[data-phone-corner] [data-phone-thumb="floating"]')!;
    assert.ok(button.querySelector('[data-phone-working]'), 'a dot says it works');
    assert.equal(document.documentElement.getAttribute('data-phone-float'), 'right', 'the page leaves that corner free');
    const wheel = () => document.querySelector<HTMLElement>('[data-phone-wheel]');
    const panel = host.querySelector<HTMLElement>('[data-phone-panel=agents]')!;
    assert.equal(wheel(), null);
    assert.equal(panel.hidden, true);
    await act(async () => { button.click(); });
    assert.equal(wheel()!.querySelector('[data-phone-agent="timon.main"]')!.getAttribute('href'), '/chat?agent=timon.main&mission=m1');
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    assert.equal(wheel(), null);
    await act(async () => { button.click(); });
    await act(async () => { wheel()!.querySelector<HTMLButtonElement>('[data-phone-all]')!.click(); });
    assert.equal(wheel(), null, 'one at a time');
    assert.equal(panel.hidden, false);
    const cell = panel.querySelector('[data-phone-agent="timon.main"]')!;
    assert.equal(cell.getAttribute('href'), '/chat?agent=timon.main&mission=m1');
    assert.match(cell.textContent!, /main.*thinking/, 'its name and what it does');
  }, undefined, '/missions');
});

test('a page under another one has the way back beside the logotype', async () => {
  await renderTopBar(false, (host) => {
    const bar = host.querySelector('.timon-topbar-bar')!;
    assert.ok(bar.querySelector('[data-phone-back]'));
    assert.ok(bar.querySelector('[data-brand-logo]'));
  }, undefined, '/plugins/skills');
});

test('the agent on screen says its name, the title has its own line, and both open the tools', async () => {
  const { usePhoneConversation } = await import('./phone-bar');
  const Conversation = () => {
    usePhoneConversation({ agent: 'timon.main', label: 'Tim', project: 'Atlas', title: 'Plan the week' });
    return null;
  };
  await renderTopBar(false, async (host, act) => {
    const header = host.querySelector('header')!;
    const pill = header.querySelector<HTMLButtonElement>('[data-phone-pill]')!;
    const title = header.querySelector<HTMLButtonElement>('[data-phone-title]')!;
    const sheet = header.querySelector<HTMLElement>('[data-phone-panel=sheet]')!;
    assert.equal(pill.textContent, 'TTim');
    assert.equal(title.textContent, 'Plan the week');
    assert.match(sheet.textContent!, /Atlas · Plan the week/);
    const panel = header.querySelector<HTMLElement>('[data-phone-panel=agents]')!;
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-phone-thumb]')!.click(); });
    assert.equal(document.querySelector('[data-phone-wheel]'), null, 'nobody else to go to: no wheel');
    assert.equal(panel.hidden, false);
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    for (const opener of [pill, title]) {
      assert.equal(sheet.hidden, true);
      await act(async () => { opener.click(); });
      assert.equal(sheet.hidden, false);
      assert.equal(opener.getAttribute('aria-expanded'), 'true');
      await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    }
    assert.equal(sheet.hidden, true);
  }, Conversation, '/');
});

test('the line under the bar never goes away: a title the person hides, a column in the place of the conversation', async () => {
  const { usePhoneColumn, usePhoneConversation } = await import('./phone-bar');
  let turnTo: (column: string | null) => void = () => {};
  const Conversation = () => {
    const [column, setColumn] = useState<string | null>(null);
    turnTo = setColumn;
    usePhoneConversation({ agent: 'timon.main', label: 'Tim', project: null, title: 'Plan the week', titleShown: false });
    usePhoneColumn(column);
    return null;
  };
  await renderTopBar(false, async (host, act) => {
    const line = () => host.querySelector('[data-phone-title]')?.textContent;
    assert.equal(line(), 'Conversation');
    await act(async () => { turnTo('Missions'); });
    assert.equal(line(), 'Missions');
    assert.ok(host.querySelector('[data-phone-pill]'), 'its agent stays');
    await act(async () => { turnTo(null); });
    assert.equal(line(), 'Conversation');
  }, Conversation, '/');
});

test('the agents of the chat card on screen wait in the panel, and give the bar back with the card', async () => {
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
    const pills = () => Array.from(host.querySelectorAll('[data-phone-pill]')).map((el) => el.textContent);
    const press = (what: string) => act(async () => { document.querySelector<HTMLButtonElement>(what)!.click(); });
    const wheel = () => Array.from(document.querySelectorAll('[data-phone-wheel] [data-phone-agent]')).map((el) => el.getAttribute('data-phone-agent'));
    assert.deepEqual(pills(), ['NNova'], 'one agent on screen, the name it has on the card');
    assert.equal(document.querySelectorAll('[data-phone-thumb]').length, 1);
    await press('[data-phone-thumb]');
    assert.deepEqual(wheel(), ['timon.main'], 'the one in a conversation, not the ones at rest on the card');
    assert.equal(document.querySelector('[data-own-row]'), null, 'no second row of agents in the card');
    await press('[data-phone-all]');
    const panel = host.querySelector<HTMLElement>('[data-phone-panel=agents]')!;
    const names = Array.from(panel.querySelectorAll('[data-phone-agent]')).map((el) => el.getAttribute('data-phone-agent'));
    assert.deepEqual(names, ['timon.main', 'nova', 'sable'], 'the agents at hand, then the rest of the card');
    assert.ok(panel.querySelector('[data-add]'), 'the + ends the agents of the card');
    await act(async () => { panel.querySelector<HTMLButtonElement>('[data-phone-agent="sable"]')!.click(); });
    assert.deepEqual(picked, ['sable']);
    assert.equal(panel.hidden, true);

    await act(async () => { turnTo('missions'); });
    assert.deepEqual(pills(), [], 'no agent on screen');
    assert.equal(host.querySelector('[data-phone-title]')!.textContent, 'Missions', 'the line under the bar names the card');
    assert.equal(document.querySelectorAll('[data-phone-thumb]').length, 1, 'their button stays');
    await act(async () => { turnTo('chat'); });
    assert.deepEqual(pills(), ['NNova']);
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
