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
  for (const key of ['window', 'document', 'navigator', 'Element', 'HTMLElement', 'Node', 'MutationObserver', 'Event', 'KeyboardEvent', 'getComputedStyle', 'localStorage', 'matchMedia', 'CustomEvent', 'EventTarget', 'requestAnimationFrame', 'cancelAnimationFrame']) {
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
  /** What the daemon holds, and what it is asked: `saved` and `opened` are filled as the person goes. */
  world: { active?: Array<Record<string, unknown>>; agents?: unknown[]; projects?: unknown[]; saved?: string[]; opened?: string[] } = {},
) {
  await withDom(async (dom, React) => {
    (dom.window as unknown as { matchMedia: unknown }).matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    (globalThis as Record<string, unknown>).matchMedia = (dom.window as unknown as { matchMedia: unknown }).matchMedia;
    (globalThis as Record<string, unknown>).ResizeObserver = NoopResizeObserver;
    const savedFetch = globalThis.fetch;
    const agents = world.active ?? [{ name: 'timon.main', state: 'thinking', mission_id: 'm1', at: Date.now(), pending_count: 0, project: null }];
    globalThis.fetch = (async (input: string, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/ui/layout') && init?.method && init.method !== 'GET') { world.saved?.push(String(init.body)); return Response.json({ ok: true }); }
      if (url === '/api/ui/agents' && world.agents) return Response.json({ agents: world.agents });
      if (url === '/api/ui/projects' && world.projects) return Response.json({ projects: world.projects });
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
    const router = { bfcacheId: 'test', back() {}, forward() {}, refresh() {}, prefetch() {}, push(href: string) { world.opened?.push(href); }, replace() {} };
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

test('a page without a conversation has the logotype, and the agents in the corner, on their wheel', async () => {
  const world = { opened: [] as string[] };
  await renderTopBar(false, async (host, act) => {
    const bar = host.querySelector('.timon-topbar-bar')!;
    assert.ok(bar.querySelector('a[href="/"] [data-brand-logo]'), 'the logotype leads home');
    assert.ok(!bar.querySelector('[data-phone-back]'), 'no way back on a page of the menu');
    assert.ok(!bar.querySelector('[data-phone-pill], [data-phone-title]'), 'nothing on screen to name');
    assert.ok(!bar.querySelector('[data-phone-thumb]'), 'nor any other agent');
    const button = host.querySelector<HTMLButtonElement>('[data-phone-corner] [data-phone-thumb="floating"]')!;
    assert.ok(button.querySelector('[data-phone-working]'), 'a dot says it works');
    assert.equal(document.documentElement.getAttribute('data-phone-float'), 'right', 'the page leaves that corner free');
    const wheel = () => document.querySelector<HTMLElement>('[data-kit-wheel]');
    assert.equal(wheel(), null);
    await act(async () => { button.click(); });
    assert.match(button.className, /(^| )opacity-0( |$)/, 'the open wheel takes the place of the button');
    const spot = wheel()!.querySelector<HTMLElement>('[data-phone-agent="timon.main"]')!;
    assert.match(spot.textContent!, /timon$/, 'by its project');
    assert.match(spot.getAttribute('aria-label')!, /main.*Working/, 'its whole name and what it does');
    assert.equal(wheel()!.querySelectorAll('[data-wheel-aim="search"], [data-wheel-aim="new"], [data-wheel-add]').length, 0, 'nothing that leads nowhere');
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    assert.equal(wheel(), null);
    await act(async () => { button.click(); });
    await act(async () => { wheel()!.querySelector<HTMLElement>('[data-phone-agent="timon.main"]')!.click(); });
    assert.equal(wheel(), null);
    assert.deepEqual(world.opened, ['/chat?agent=timon.main&mission=m1'], 'its conversation');
  }, undefined, '/missions', world);
});

const ATLAS = {
  projects: [{ slug: 'zinc', name: 'Atlas', color: '#3b82f6', icon: '🧭' }, { slug: 'nova', name: 'Nova' }, { slug: 'void', name: 'Void' }],
  agents: [{ name: 'sable', project: 'zinc' }, { name: 'moss', project: 'nova' }, { name: 'plum', project: 'zinc' }, { name: 'tim' }],
};
const at = (name: string, state: string, project: string | null = null) => ({ name, state, mission_id: `m-${name}`, at: Date.now(), pending_count: 0, project, attended: true });
const ringNames = () => Array.from(document.querySelectorAll('[data-kit-wheel] [role="tab"]')).map((el) => el.getAttribute('aria-label'));
const wheelNames = () => Array.from(document.querySelectorAll('[data-kit-wheel] [role="listbox"] > :not([inert]) [data-phone-agent]')).map((el) => el.getAttribute('data-phone-agent'));
const find = (what: string) => document.querySelector<HTMLElement>(what)!;

test('the wheel opens on the agents at hand, with the projects around them', async () => {
  const world = { ...ATLAS, active: [at('moss', 'idle', 'nova'), at('sable', 'needs_action', 'zinc')], opened: [] as string[] };
  await renderTopBar(false, async (_host, act) => {
    const press = (what: string) => act(async () => { find(what).click(); });
    await waitUntil(act, () => find('[data-phone-waiting]')?.textContent === '1', 'the one that waits to be counted');
    assert.match(find('[data-phone-thumb]').getAttribute('aria-label')!, /1 needs you/);
    await press('[data-phone-thumb]');
    assert.deepEqual(ringNames(), ['Waiting for you', 'At hand', 'Atlas', 'Nova', 'Void', 'No project'], 'the project at work first');
    assert.equal(find('[role="tab"][aria-selected="true"]').getAttribute('aria-label'), 'At hand');
    assert.deepEqual(wheelNames(), ['sable', 'moss'], 'the same agents as ever, the one that waits first');
    assert.equal(find('[role="tab"][aria-label="Atlas"]').textContent, '🧭', 'its own logo');
    await press('[role="tab"][aria-label="Atlas"]');
    assert.deepEqual(wheelNames(), ['sable', 'plum']);
    await press('[role="tab"][aria-label="Void"]');
    assert.match(find('[data-kit-wheel] [role="dialog"]').textContent!, /No TIM here yet/);
    await press('[role="tab"][aria-label="Atlas"]');
    await press('[data-phone-agent="plum"]');
    assert.deepEqual(world.opened, ['/chat?agent=plum'], 'one at rest has no mission to open');
  }, undefined, '/missions', world);
});

test('with nobody at hand the button still leads to the projects, and opens on the first that has agents', async () => {
  await renderTopBar(false, async (_host, act) => {
    await act(async () => { find('[data-phone-thumb]').click(); });
    assert.deepEqual(ringNames(), ['Atlas', 'Nova', 'Void', 'No project']);
    assert.deepEqual(wheelNames(), ['plum', 'sable']);
  }, undefined, '/missions', { ...ATLAS, active: [] });
});

test('press and hold: pin an agent of any project, hide one at hand, never the other way round', async () => {
  const world = { ...ATLAS, active: [at('moss', 'idle', 'nova')], saved: [] as string[] };
  await renderTopBar(false, async (_host, act) => {
    const press = (what: string) => act(async () => { find(what).click(); });
    const menu = async (agent: string) => {
      await act(async () => {
        find(`[data-kit-wheel] [data-phone-agent="${agent}"]`).dispatchEvent(new (window as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      });
      return Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    };
    await press('[data-phone-thumb]');
    await press('[role="tab"][aria-label="Atlas"]');
    const [pin, ...rest] = await menu('plum');
    assert.match(pin!.textContent!, /Pin/);
    assert.equal(rest.length, 0, 'not at hand: nothing to hide it from');
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    assert.ok(find('[data-kit-wheel]'), 'Escape closes the menu first');
    await act(async () => { (await menu('plum'))[0]!.click(); });
    await waitUntil(act, () => world.saved.some((body) => body.includes('"plum"')), 'the pin to be saved');
    await press('[role="tab"][aria-label="At hand"]');
    assert.deepEqual(wheelNames(), ['moss', 'plum'], 'the pinned one comes after: the wheel is open');
    assert.equal((await menu('moss')).length, 2);
    await act(async () => { document.querySelectorAll<HTMLElement>('[role="menuitem"]')[1]!.click(); });
    assert.deepEqual(wheelNames(), ['plum'], 'hidden');
  }, undefined, '/missions', world);
});

test('the floating button leaves while the person writes, and a press on it takes the focus from no field', async () => {
  await renderTopBar(false, async (_host, act) => {
    const field = document.body.appendChild(document.createElement('textarea'));
    await act(async () => { field.focus(); });
    const button = find('[data-phone-thumb="floating"]');
    assert.match(button.className, /pointer-events-none/);
    const down = new (window as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('mousedown', { bubbles: true, cancelable: true });
    button.dispatchEvent(down);
    assert.equal(down.defaultPrevented, true, 'a tap takes the focus from nobody');
    await act(async () => { field.blur(); });
    await waitUntil(act, () => !button.className.includes('pointer-events-none'), 'the button to be back');
  }, undefined, '/missions');
});

test('the left hand has the button, the page and the wheel on its side', async () => {
  const { setPhoneHand } = await import('./phone-hand');
  await renderTopBar(false, async (host, act) => {
    await act(async () => { setPhoneHand('left'); });
    assert.equal(document.documentElement.getAttribute('data-phone-float'), 'left');
    assert.match(host.querySelector('[data-phone-corner]')!.className, /(^| )left-/);
    await act(async () => { find('[data-phone-thumb]').click(); });
    const x = (name: string) => Number(/translate\((-?[\d.]+)px/.exec(find(`li:has([data-phone-agent="${name}"])`).style.transform)![1]);
    assert.ok(x('timon.main') > 0, 'away from the left edge');
    await act(async () => { setPhoneHand('right'); });
    assert.ok(x('timon.main') < 0);
  }, undefined, '/missions');
});

test('the floating button is moved by a finger that rests on it; the page then has its corner back', async () => {
  const { PHONE_HAND_LS, PHONE_HEIGHT_LS, resetPhoneHeight } = await import('./phone-hand');
  await renderTopBar(false, async (host, act) => {
    const button = find('[data-phone-thumb="floating"]');
    const corner = host.querySelector<HTMLElement>('[data-phone-corner]')!;
    const room = () => document.documentElement.getAttribute('data-phone-float');
    const resize = (height: number) => act(async () => {
      Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
      window.dispatchEvent(new Event('resize'));
    });
    const pointer = (type: string, x: number, y: number) => act(async () => {
      const { PointerEvent } = window as unknown as { PointerEvent: typeof globalThis.PointerEvent };
      button.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, clientX: x, clientY: y, pointerType: 'touch' }));
    });
    document.elementFromPoint = () => null;
    button.getBoundingClientRect = () => ({ left: 956, top: 700, width: 48, height: 48 }) as DOMRect;
    await resize(800);
    const moveBy = async (x: number, y: number) => {
      await pointer('pointerdown', 980, 724);
      await act(() => new Promise((done) => { setTimeout(done, 480); }));
      await pointer('pointermove', 980 + x, 724 + y);
      await pointer('pointerup', 980 + x, 724 + y);
    };
    await moveBy(-900, -324);
    assert.equal(find('[data-kit-wheel]'), null, 'it does not open');
    assert.match(corner.className, /(^| )left-/);
    assert.match(corner.style.top, /400px/);
    assert.equal(room(), null, 'nothing to keep free any more');
    assert.deepEqual([localStorage.getItem(PHONE_HAND_LS), localStorage.getItem(PHONE_HEIGHT_LS)], ['left', '0.5']);

    await resize(600);
    assert.match(corner.style.top, /300px/, 'as high in a smaller window');
    await resize(320);
    assert.equal(corner.style.top, '', 'a phone on its side only has the corner');
    assert.equal(room(), 'left');
    await resize(800);
    assert.match(corner.style.top, /400px/);

    await act(async () => { find('[data-phone-thumb]').click(); });
    assert.ok(find('[data-kit-wheel]'), 'a tap opens it there');
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });

    await act(async () => { resetPhoneHeight(); });
    assert.equal(corner.style.top, '');
    assert.equal(room(), 'left', 'back in the corner of the same hand');
    assert.equal(localStorage.getItem(PHONE_HEIGHT_LS), null);
    await moveBy(0, 0);
    await moveBy(-20, 20);
    assert.equal(room(), 'right', 'let go low: in the other corner');
    assert.equal(localStorage.getItem(PHONE_HEIGHT_LS), null);
  }, undefined, '/missions');
});

test('what this phone kept: the hand alone, a height nobody can read, another window that moves it', async () => {
  const { PHONE_HAND_LS, PHONE_HEIGHT_LS, setPhoneHand } = await import('./phone-hand');
  await renderTopBar(false, async (host, act) => {
    const corner = host.querySelector<HTMLElement>('[data-phone-corner]')!;
    const stored = (hand: string | null, height: string | null) => act(async () => {
      for (const [key, value] of [[PHONE_HAND_LS, hand], [PHONE_HEIGHT_LS, height]] as const) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
      window.dispatchEvent(new (window as unknown as { StorageEvent: typeof StorageEvent }).StorageEvent('storage', { key: PHONE_HEIGHT_LS }));
    });
    await stored('left', null);
    assert.match(corner.className, /(^| )left-/, 'chosen before the button could move');
    for (const height of ['', 'high', 'NaN', '-1', '0', '1', '400', 'null']) {
      await stored('left', height);
      assert.equal(corner.style.top, '', `in its corner: ${height}`);
    }
    await stored('left', '0.5');
    assert.match(corner.style.top, /px/);
    await act(async () => { setPhoneHand('right'); });
    assert.match(corner.className, /(^| )right-/);
    assert.match(corner.style.top, /px/, 'the setting changes the side, not the height');
    await stored(null, null);
  }, undefined, '/missions');
});

test('the button goes back into its corner from Appearance, which says so only once it was moved', async () => {
  const { setPhonePlace, PHONE_HEIGHT_LS } = await import('./phone-hand');
  const { PhoneHandSetting } = await import('@/plugins-client/ui-theme-phone-hand');
  await renderTopBar(false, async (_host, act) => {
    assert.ok(find('[data-phone-hand-setting]'));
    assert.equal(find('[data-phone-height-reset]'), null);
    await act(async () => { setPhonePlace({ hand: 'left', height: 0.5 }); });
    await act(async () => { find('[data-phone-height-reset]').click(); });
    assert.equal(localStorage.getItem(PHONE_HEIGHT_LS), null);
    assert.equal(find('[data-option="left"]').getAttribute('aria-pressed'), 'true', 'on the same side');
    assert.equal(find('[data-phone-height-reset]'), null);
    await act(async () => { setPhonePlace({ hand: 'right', height: null }); });
  }, PhoneHandSetting, '/missions');
});

test('a page under another one has the way back beside the logotype', async () => {
  await renderTopBar(false, (host) => {
    const bar = host.querySelector('.timon-topbar-bar')!;
    assert.ok(bar.querySelector('[data-phone-back]'));
    assert.ok(bar.querySelector('[data-brand-logo]'));
  }, undefined, '/marketplace/skills');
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
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-phone-thumb]')!.click(); });
    assert.equal(document.querySelector('[data-kit-wheel] [role="option"][aria-selected="true"]')!.getAttribute('data-phone-agent'), 'timon.main', 'the wheel marks it');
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

test('the agents of the chat card on screen are on the wheel, and give the bar back with the card', async () => {
  const { usePhoneConversation, usePhoneTabs } = await import('./phone-bar');
  const { PhoneBarAgents } = await import('@/components/phone-bar-agents');
  const { createElement } = await import('react');
  const picked: string[] = [];
  const menus: string[] = [];
  let turnTo: (card: 'chat' | 'missions') => void = () => {};
  const face = { image: null, glyphe: 'N', couleur: '#336699' };
  const Cards = () => {
    const [card, setCard] = useState<'chat' | 'missions'>('chat');
    turnTo = setCard;
    usePhoneConversation(card === 'chat' ? { agent: 'nova', label: 'Nova', project: null, title: '' } : null);
    usePhoneTabs({ count: 2, shown: card === 'chat' ? 'Assistant' : 'Missions', position: card === 'chat' ? 0 : 1 });
    return card === 'chat' ? createElement(PhoneBarAgents, {
      onContextMenu: (name: string) => { menus.push(name); },
      agents: [{ name: 'sable', label: 'Shopkeeper', visage: face }, { name: 'nova', label: 'Nova', visage: face }],
      active: 'nova',
      onSelect: (name: string) => { picked.push(name); },
      after: createElement('button', { 'data-add': '' }, '+'),
      children: createElement('p', { 'data-own-row': '' }),
    }) : null;
  };
  await renderTopBar(false, async (host, act) => {
    const pills = () => Array.from(host.querySelectorAll('[data-phone-pill]')).map((el) => el.textContent);
    const press = (what: string) => act(async () => { document.querySelector<HTMLButtonElement>(what)!.click(); });
    const wheel = () => Array.from(document.querySelectorAll('[data-kit-wheel] [data-phone-agent]')).map((el) => el.getAttribute('data-phone-agent'));
    assert.deepEqual(pills(), ['NNova'], 'one agent on screen, the name it has on the card');
    assert.equal(document.querySelectorAll('[data-phone-thumb]').length, 1);
    await press('[data-phone-thumb]');
    assert.deepEqual(wheel(), ['timon.main', 'nova', 'sable'], 'the agents at hand, then the rest of the card');
    assert.ok(!document.querySelector('[data-own-row]'), 'no second row of agents in the card');
    assert.equal(find('[data-phone-agent="sable"]').getAttribute('title'), 'Shopkeeper', 'by its nickname on the card');
    await press('[data-kit-wheel] [data-wheel-add] [data-add]');
    assert.equal(wheel().length, 3, 'the + of the card is on the wheel, which stays open');
    await act(async () => {
      find('[data-phone-agent="sable"]').dispatchEvent(new (window as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 9, clientY: 9 }));
    });
    assert.deepEqual(menus, ['sable'], 'the menu it has on the card');
    await press('[data-phone-agent="nova"]');
    assert.deepEqual(picked, [], 'the one on screen stays');
    await press('[data-phone-thumb]');
    await press('[data-phone-agent="sable"]');
    assert.deepEqual(picked, ['sable']);
    assert.deepEqual(wheel(), [], 'the wheel closes');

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
