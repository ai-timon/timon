/**
 * Pinning a message, seen from the conversation: the button under it, the one
 * that opens the list, and the way back to a message picked there, loaded or
 * not.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { forgetAllChatMissions } from './chat-mission-cache';
import { announceIslandWorkspace, publishIslandTabs, type IslandWorkspaceHandle } from './island-bus';
import type { IslandContent } from './island-tree';

afterEach(() => forgetAllChatMissions());

const ev = (id: number, type: string, payload: Record<string, unknown>) => ({ id, type, timestamp: id * 10, payload });
const userSays = (id: number, text: string) => ev(id, 'user', { type: 'user', message: { content: text } });
const agentSays = (id: number, text: string) => ev(id, 'assistant', { type: 'assistant', message: { content: [{ type: 'text', text }] } });

const TAIL = {
  running: false, turn_active: false, has_more: true, oldest_event_id: 100,
  events: [userSays(100, 'newest question'), agentSays(101, 'newest answer')],
};
const OLDER = {
  running: false, turn_active: false, has_more: false, oldest_event_id: 10,
  events: [userSays(10, 'oldest question'), agentSays(12, 'oldest answer')],
};

/** A mission's live stream, and a way to play an event on it. */
class FakeStream {
  static opened: FakeStream[] = [];
  readyState = 1;
  private readonly listeners = new Map<string, Array<(e: { data: string }) => void>>();
  constructor(readonly url: string) { FakeStream.opened.push(this); }
  addEventListener(kind: string, listener: (e: { data: string }) => void) {
    this.listeners.set(kind, [...(this.listeners.get(kind) ?? []), listener]);
  }
  removeEventListener() {}
  close() { this.readyState = 2; }
  emit(kind: string, body: unknown) {
    for (const listener of this.listeners.get(kind) ?? []) listener({ data: JSON.stringify(body) });
  }
}

/**
 * `start`: how the chat is opened. `new` shows an agent with no conversation yet;
 * `gone`, the conversation m1, deleted by the time a message is sent to it.
 * Either way the message sent starts the mission m2.
 * `phone`: on a phone's screen, with the sheet of its top bar (`resize` leaves it).
 */
async function chatDom({ access = 'control', compact = false, start = 'open', phone = false }: { access?: 'control' | 'read'; compact?: boolean; start?: 'open' | 'new' | 'gone'; phone?: boolean } = {}) {
  const { JSDOM } = await import('jsdom');
  const search = start === 'new' ? 'agent=sable' : 'mission=m1';
  const dom = new JSDOM('<div id="root"></div>', { url: `http://localhost/chat?${search}`, pretendToBeVisual: true });
  const shown: string[] = [];
  // `instant`: a smooth scroll from the end of the thread is taken back there
  // by the bubbles that get their height meanwhile.
  dom.window.HTMLElement.prototype.scrollIntoView = function (this: HTMLElement, how?: boolean | ScrollIntoViewOptions) {
    shown.push(`${this.dataset.eventId} ${typeof how === 'object' ? how.behavior : ''}`);
  };
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of [
    'window', 'self', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'Element',
    'Node', 'NodeFilter', 'DocumentFragment', 'DOMParser', 'MutationObserver', 'CustomEvent', 'Event',
    'localStorage', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
  ] as const) install(key, dom.window[key]);
  install('CSS', { escape: (value: string) => value });
  install('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  let onPhone = phone;
  const screenListeners = new Set<() => void>();
  if (phone) {
    dom.window.matchMedia = (() => ({
      get matches() { return onPhone; },
      addEventListener: (_: string, listener: () => void) => { screenListeners.add(listener); },
      removeEventListener: (_: string, listener: () => void) => { screenListeners.delete(listener); },
    })) as unknown as typeof dom.window.matchMedia;
  }
  FakeStream.opened = [];
  install('EventSource', FakeStream);
  install('IS_REACT_ACT_ENVIRONMENT', true);

  const pinned = new Set<number>();
  const calls: string[] = [];
  install('fetch', async (url: string, init?: RequestInit) => {
    const at = new URL(url, 'http://localhost');
    if (init?.method === 'POST' && at.pathname === '/api/ui/missions') return Response.json({ mission_id: 'm2' });
    if (init?.method === 'POST' && at.pathname === '/api/ui/missions/m1/send') {
      return Response.json({ error: 'mission not found', code: 'mission_not_found' }, { status: 404 });
    }
    if (at.pathname === '/api/ui/missions/m2/message-pins') {
      calls.push('read m2');
      return Response.json({ mission_id: 'm2', agent_name: 'sable', owner: null, pins: [] });
    }
    if (at.pathname === '/api/ui/missions/latest' && start === 'new') return Response.json({ mission: null });
    if (at.pathname === '/api/ui/missions/m1/message-pins') {
      calls.push('read');
      return Response.json({
        mission_id: 'm1', agent_name: 'sable.main', owner: null,
        pins: [...pinned].map((id) => ({ event_id: id, role: 'agent', timestamp: id * 10, text: `message ${id}`, pinned_at: 1 })),
      });
    }
    const change = /^\/api\/ui\/missions\/m1\/messages\/(\d+)\/(pin|unpin)$/.exec(at.pathname);
    if (change) {
      calls.push(`${init?.method} ${change[2]} ${change[1]}`);
      if (change[2] === 'pin') pinned.add(Number(change[1])); else pinned.delete(Number(change[1]));
      return Response.json({ ok: true });
    }
    if (at.pathname === '/api/ui/missions') {
      return Response.json({ missions: start === 'new' ? [] : [{ id: 'm1', agent: 'a', started_at: 1, last_event_at: 2, running: false }] });
    }
    // The detail names its agent, as the daemon's does: the chat sends only once it knows who answers.
    if (at.pathname === '/api/ui/missions/m1') return Response.json({ agent_name: 'sable', ...(at.searchParams.has('before') ? OLDER : TAIL), access });
    return Response.json({ modules: [], ui: { hidden: [] }, agents: [], missions: [], items: [] });
  });

  const opened: IslandContent[] = [];
  const workspace: IslandWorkspaceHandle = { open: (content) => { opened.push(content); return true; }, activate() {}, close() {} };
  const withdraw = announceIslandWorkspace(workspace);
  publishIslandTabs(workspace, [], false);

  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { SearchParamsContext, PathnameContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { WidgetHost } = await import('../components/widget-host/widget-host');
  const { ChatClient } = await import('../app/chat/chat-client');
  const { PhoneBarSheet } = await import('../components/phone-bar');
  const Chat = ChatClient as React.FunctionComponent<{ forcedMission?: string; compact?: boolean; inIsland?: boolean }>;
  const { getLocale, setLocale } = await import('./i18n');
  const locale = getLocale();
  setLocale('en');
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
  const root = createRoot(document.getElementById('root')!);
  await React.act(async () => {
    root.render(
      React.createElement(AppRouterContext.Provider, { value: router as never },
        React.createElement(PathnameContext.Provider, { value: '/chat' },
          React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams(search) as never },
            React.createElement(WidgetHost, null,
              phone && React.createElement(PhoneBarSheet),
              React.createElement(Chat, { forcedMission: start === 'new' ? undefined : 'm1', compact, inIsland: !compact }))))),
    );
  });
  const settle = async () => {
    for (let i = 0; i < 8; i++) await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  };
  await settle();
  return {
    React, settle, calls, opened, shown, pinned,
    bubble: (id: number) => document.querySelector<HTMLElement>(`[data-event-id="${id}"]`),
    under: (id: number, label: string) => document.querySelector<HTMLButtonElement>(`[data-event-id="${id}"] button[aria-label="${label}"]`),
    button: (text: string) => Array.from(document.querySelectorAll('button')).find((b) => b.textContent === text),
    click: async (button: HTMLButtonElement | null | undefined) => {
      assert.ok(button, 'the button is there');
      await React.act(async () => { button.click(); });
      await settle();
    },
    async resize(toPhone: boolean) {
      onPhone = toPhone;
      await React.act(async () => { for (const listener of screenListeners) listener(); });
      await settle();
    },
    /** Types a message and sends it. */
    async send(text: string) {
      const field = document.querySelector('textarea')!;
      await React.act(async () => {
        Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text);
        field.setSelectionRange(text.length, text.length);
        field.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      });
      await React.act(async () => { field.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
      await settle();
    },
    /** What the stream of a mission brings. */
    async play(missionId: string, ...events: ReturnType<typeof ev>[]) {
      const stream = [...FakeStream.opened].reverse().find(({ url }) => url.startsWith(`/api/ui/missions/${missionId}/stream`));
      assert.ok(stream, `the stream of ${missionId} is open`);
      await React.act(async () => { for (const event of events) stream.emit('event', event); });
      await settle();
    },
    async close() {
      await React.act(async () => { root.unmount(); });
      withdraw();
      setLocale(locale);
      dom.window.close();
      for (const [key, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete (globalThis as Record<string, unknown>)[key];
      }
    },
  };
}

test('a message is pinned and unpinned from under it, the person\'s and the agent\'s alike', async () => {
  const chat = await chatDom();
  try {
    assert.ok(chat.under(100, 'Pin'), 'under the person\'s message');
    await chat.click(chat.under(101, 'Pin'));
    assert.deepEqual(chat.calls, ['read', 'POST pin 101', 'read']);
    assert.equal(chat.under(101, 'Unpin')?.getAttribute('aria-pressed'), 'true');
    assert.ok(chat.under(100, 'Pin'), 'the other one stays as it was');
    await chat.click(chat.under(101, 'Unpin'));
    assert.equal(chat.under(101, 'Pin')?.getAttribute('aria-pressed'), 'false');
  } finally { await chat.close(); }
});

test('"Pinned" opens the list of the conversation of the chat', async () => {
  const chat = await chatDom();
  try {
    assert.equal(chat.button('Pinned')?.getAttribute('aria-pressed'), 'false');
    await chat.click(chat.button('Pinned'));
    assert.deepEqual(chat.opened, [{ type: '@timon/missions:pinned-messages', params: { missionId: 'm1' } }]);
  } finally { await chat.close(); }
});

test('"Pinned" comes last in the sheet of a phone, whichever of its pieces is mounted first', async () => {
  const chat = await chatDom({ phone: true });
  try {
    const order = () => Array.from(document.querySelectorAll('[data-phone-panel="sheet"] :is([data-composer-header], button)'))
      .flatMap((el) => el.matches('[data-composer-header]') ? ['tools'] : el.textContent === 'Pinned' ? ['pinned'] : []);
    // First visit: the pins are read after the tools are in place.
    assert.deepEqual(order(), ['tools', 'pinned']);
    await chat.resize(false);
    assert.deepEqual(order(), []);
    // Back: both are mounted at once.
    await chat.resize(true);
    assert.deepEqual(order(), ['tools', 'pinned']);
  } finally { await chat.close(); }
});

test('a conversation just started offers both at once, and so does one started again for a deleted one', async () => {
  for (const start of ['new', 'gone'] as const) {
    const chat = await chatDom({ start });
    try {
      if (start === 'new') assert.equal(chat.button('Pinned'), undefined, 'nothing to pin in yet');
      await chat.send('Hi');
      await chat.play('m2', userSays(201, 'Hi'), agentSays(202, 'Hello Alex'));
      assert.ok(chat.under(201, 'Pin'), `${start}: under the person's message`);
      assert.ok(chat.under(202, 'Pin'), `${start}: under the agent's`);
      assert.ok(chat.button('Pinned'), `${start}: the button of the list`);
      assert.ok(chat.calls.includes('read m2'), `${start}: its pins are read`);
    } finally { await chat.close(); }
  }
});

test('a conversation read through a share, and a Multichat cell, offer neither, even with its pins read elsewhere', async () => {
  const { loadMessagePins } = await import('./message-pins');
  for (const options of [{ access: 'read' }, { compact: true }] as const) {
    const chat = await chatDom(options);
    try {
      assert.deepEqual(chat.calls, [], 'the chat reads none');
      await chat.React.act(async () => { await loadMessagePins('m1'); });
      assert.ok(chat.bubble(101), 'the conversation is on screen');
      assert.equal(chat.under(101, 'Pin'), null);
      assert.equal(chat.button('Pinned'), undefined);
    } finally { await chat.close(); }
  }
});

test('a message picked in the list is read back to, shown and flashed', async () => {
  const { askMessageReveal } = await import('./message-reveal');
  const chat = await chatDom();
  try {
    assert.equal(chat.bubble(12), null, 'older than what is loaded');
    await chat.React.act(async () => { askMessageReveal('m1', 12); });
    await chat.settle();
    assert.ok(chat.bubble(12), 'its page was read');
    assert.deepEqual(chat.shown, ['12 instant']);
    assert.ok(chat.bubble(12)!.classList.contains('chat-msg-flash'));

    await chat.React.act(async () => { askMessageReveal('m1', 101); });
    await chat.settle();
    assert.deepEqual(chat.shown, ['12 instant', '101 instant'], 'a loaded one needs no read');

    await chat.React.act(async () => { askMessageReveal('another', 101); });
    await chat.settle();
    assert.equal(chat.shown.length, 2, 'another conversation\'s is not answered here');
  } finally { await chat.close(); }
});

test('a message asked for before the chat is mounted is shown once it is, and one that is gone leaves the list', async () => {
  const { askMessageReveal } = await import('./message-reveal');
  askMessageReveal('m1', 12);
  const chat = await chatDom();
  try {
    await chat.settle();
    assert.deepEqual(chat.shown, ['12 instant']);
    const reads = chat.calls.length;
    await chat.React.act(async () => { askMessageReveal('m1', 11); });
    await chat.settle();
    assert.deepEqual(chat.shown, ['12 instant'], 'nothing to scroll to');
    assert.equal(chat.calls.length, reads + 1, 'the list is read again');
  } finally { await chat.close(); }
});
