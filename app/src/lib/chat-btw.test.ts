/**
 * `/btw` in the real chat: the question leaves for the side route alone, never
 * for the agent, whatever the conversation is doing, and its answer shows in a
 * panel above the composer, outside the thread.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { resetBtwForTest } from './btw';
import { forgetAllChatMissions } from './chat-mission-cache';
import { draftKey } from './composer-draft';
import { depositAttachment, listPendingAttachments, resetPendingAttachmentsForTests } from './pending-attachments';
import { resetQuestionFormsForTest } from './question-forms';

afterEach(() => { forgetAllChatMissions(); resetQuestionFormsForTest(); resetBtwForTest(); resetPendingAttachmentsForTests(); });

let seq = 0;
const ev = (type: string, payload: Record<string, unknown>) => {
  seq += 1;
  return { id: seq, type, timestamp: seq * 10, payload: { type, ...payload } };
};
const says = (text: string) => ev('user', { message: { content: text } });
const asks = (id: string) => ev('permission_request', {
  id, tool_name: 'ask_user', input: { questions: [{ question: 'Which road?', options: [{ label: 'Left' }, { label: 'Right' }] }] }, tool_use_id: `tu-${id}`,
});

class SilentStream {
  readyState = 1;
  onerror: (() => void) | null = null;
  addEventListener() {}
  removeEventListener() {}
  close() { this.readyState = 2; }
}

type Post = { url: string; body: Record<string, unknown> };

/** The chat on a mission whose turn runs, or on no mission yet. */
async function withChat(
  { events = [says('go')], mission = true, aside = () => Response.json({ answer: '**Because** of the cache.', backend: 'claude', model: 'haiku' }) }: {
    events?: ReturnType<typeof ev>[]; mission?: boolean; aside?: (body: Record<string, unknown>) => Response | Promise<Response>;
  },
  run: (chat: {
    posts: Post[];
    composer: () => HTMLTextAreaElement;
    panel: () => HTMLElement | null;
    type: (el: HTMLTextAreaElement, text: string) => Promise<void>;
    key: (el: HTMLElement, key: string) => Promise<void>;
    send: (text: string) => Promise<void>;
    click: (el: HTMLElement) => Promise<void>;
    resize: (el: HTMLElement, width: number) => Promise<void>;
    settle: () => Promise<void>;
  }) => Promise<void>,
) {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: `http://localhost/chat${mission ? '?mission=m1' : ''}`, pretendToBeVisual: true });
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of [
    'window', 'self', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'Element',
    'Node', 'NodeFilter', 'DocumentFragment', 'DOMParser', 'MutationObserver', 'CustomEvent', 'Event',
    'localStorage', 'sessionStorage', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
  ] as const) install(key, dom.window[key]);
  install('CSS', { escape: (value: string) => value });
  install('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  install('EventSource', SilentStream);
  const widths = new Map<Element, (width: number) => void>();
  install('ResizeObserver', class {
    constructor(private readonly changed: (entries: unknown[]) => void) {}
    observe(el: Element) {
      const before = widths.get(el);
      widths.set(el, (width) => { before?.(width); this.changed([{ target: el, contentRect: { width } }]); });
    }
    unobserve() {}
    disconnect() {}
  });
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const posts: Post[] = [];
  install('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      const body = typeof init.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {};
      posts.push({ url, body });
      return url.endsWith('/aside') ? aside(body) : Response.json({ ok: true });
    }
    if (mission && url.startsWith('/api/ui/missions?')) return Response.json({ missions: [{ id: 'm1', agent: 'sable', started_at: 1, last_event_at: 2, running: true }] });
    if (url.startsWith('/api/ui/missions/m1?')) {
      return Response.json({ agent_name: 'sable', running: true, turn_active: true, has_more: false, oldest_event_id: 1, events });
    }
    return Response.json({ modules: [], ui: { hidden: [] }, agents: [], missions: [], items: [] });
  });
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { SearchParamsContext, PathnameContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { WidgetHost } = await import('../components/widget-host/widget-host');
  const { ChatClient } = await import('../app/chat/chat-client');
  const { getLocale, setLocale } = await import('./i18n');
  const locale = getLocale();
  setLocale('en');
  const Chat = ChatClient as React.FunctionComponent<{ forcedMission?: string; forcedAgent?: string; compact?: boolean }>;
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
  const act = (fn: () => void | Promise<void>) => React.act(async () => { await fn(); });
  const settle = async () => {
    for (let i = 0; i < 8; i++) await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 0); }));
  };
  const root = createRoot(document.getElementById('root')!);
  const panel = () => document.querySelector<HTMLElement>('[data-btw-panel]');
  const composer = () => Array.from(document.querySelectorAll('textarea'))
    .find((field) => !field.closest('[data-waiting-dock]') && !field.closest('[data-btw-panel]'))!;
  const type = (el: HTMLTextAreaElement, value: string) => act(() => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  const key = async (el: HTMLElement, name: string) => {
    await act(() => { el.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); });
    await settle();
  };
  try {
    await act(() => root.render(
      React.createElement(AppRouterContext.Provider, { value: router as never },
        React.createElement(PathnameContext.Provider, { value: '/chat' },
          React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams(mission ? 'mission=m1' : '') as never },
            React.createElement(WidgetHost, null,
              React.createElement(Chat, { compact: true, ...(mission ? { forcedMission: 'm1' } : { forcedAgent: 'sable' }) }))))),
    ));
    await settle();
    await run({
      posts, composer, panel, type, key, settle,
      async send(text) { await type(composer(), text); await key(composer(), 'Enter'); },
      async click(el) { await act(() => el.click()); await settle(); },
      resize: (el, width) => act(() => widths.get(el)!(width)),
    });
  } finally {
    await act(() => root.unmount());
    setLocale(locale);
    dom.window.close();
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete (globalThis as Record<string, unknown>)[name];
    }
  }
}

test('while the agent works, the question goes to the side route and nowhere else', async () => {
  await withChat({}, async (chat) => {
    await chat.send('/btw why this file?');
    assert.deepEqual(chat.posts, [{ url: '/api/ui/missions/m1/aside', body: { question: 'why this file?' } }]);
    assert.equal(chat.composer().value, '');
    assert.ok(!document.querySelector('[data-queued-turns]'), 'not queued');
    const panel = chat.panel()!;
    assert.match(panel.textContent ?? '', /why this file\?/);
    assert.equal(panel.querySelector('.chat-bubble strong')?.textContent, 'Because', 'markdown, as the agent\'s messages');
    assert.ok(!document.querySelector('[data-chat-thread]')!.contains(panel), 'outside the thread');
    assert.doesNotMatch(document.querySelector('[data-chat-thread]')!.textContent ?? '', /why this file/);
    assert.ok(panel.compareDocumentPosition(chat.composer()) & 4, 'above the composer');
  });
});

test('the panel\'s field goes on, Escape closes it, and /btw alone brings it back', async () => {
  await withChat({}, async (chat) => {
    await chat.send('/btw why?');
    const field = () => chat.panel()!.querySelector('textarea')!;
    await chat.type(field(), 'since when?');
    await chat.key(field(), 'Enter');
    assert.deepEqual(chat.posts.at(-1)!.body, {
      question: 'since when?', history: [{ question: 'why?', answer: '**Because** of the cache.' }],
    });
    assert.equal(field().value, '');
    await chat.key(field(), 'Escape');
    assert.ok(!chat.panel(), 'Escape closes the panel');
    assert.ok(document.activeElement === chat.composer(), 'the composer takes the focus back');
    // Typed in full, the menu has nothing left to complete: one Enter runs it.
    await chat.send('/btw');
    assert.equal(chat.panel()!.querySelectorAll('[data-btw-exchange]').length, 2);
    assert.ok(document.activeElement === field(), 'the panel\'s field has the focus');
    assert.equal(chat.posts.length, 2, 'reopening asks nothing');
    assert.equal(chat.composer().value, '');
  });
});

test('the panel\'s field, measured while a phone\'s stack still hid it, takes its height once shown', async () => {
  await withChat({}, async (chat) => {
    await chat.send('/btw why?');
    const field = chat.panel()!.querySelector('textarea')!;
    assert.equal(field.style.height, '0px', 'no layout here either');
    Object.defineProperty(field, 'scrollHeight', { value: 34 });
    await chat.resize(field, 300);
    assert.equal(field.style.height, '34px');
  });
});

test('a form that waits stays where it is: /btw does not answer it', async () => {
  await withChat({ events: [says('go'), asks('f1')] }, async (chat) => {
    await chat.send('/btw which one is shorter?');
    assert.deepEqual(chat.posts.map((post) => post.url), ['/api/ui/missions/m1/aside']);
    const dock = document.querySelector('[data-waiting-card="f1"]')!;
    assert.equal(dock.getAttribute('data-waiting-dock'), 'open');
    assert.ok(dock.compareDocumentPosition(chat.panel()!) & 4, 'the card keeps the first place');
  });
});

test('refused, the draft stays in the field: an attachment, a question too long, one already waiting', async () => {
  let release!: (res: Response) => void;
  await withChat({ aside: () => new Promise<Response>((resolve) => { release = resolve; }) }, async (chat) => {
    await chat.send(`/btw ${'x'.repeat(4001)}`);
    assert.equal(chat.composer().value.length, 4006);
    assert.equal(chat.posts.length, 0);

    await chat.send('/btw first');
    await chat.send('/btw second');
    assert.equal(chat.posts.length, 1);
    assert.equal(chat.composer().value, '/btw second');
    release(Response.json({ answer: 'done' }));
    await chat.settle();

    const box = draftKey('sable', 'm1');
    const React = await import('react');
    await React.act(async () => { assert.ok(depositAttachment(box, { kind: 'text', label: 'note', text: 'a note' }).ok); });
    await chat.send('/btw third');
    assert.equal(chat.posts.length, 1);
    assert.equal(chat.composer().value, '/btw third');
    assert.equal(listPendingAttachments(box).length, 1, 'the attachment waits for an ordinary message');
  });
});

test('before the conversation starts there is nothing to ask about: nothing is launched', async () => {
  await withChat({ mission: false }, async (chat) => {
    await chat.send('/btw why?');
    assert.equal(chat.posts.length, 0);
    assert.ok(!chat.panel(), 'no panel');
    assert.equal(chat.composer().value, '/btw why?');
    await chat.send('hello');
    assert.equal(chat.posts[0]?.url, '/api/ui/missions', 'the same field starts the conversation');
  });
});
