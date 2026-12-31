/**
 * Images an agent shows one call at a time, in the real chat: each call lands
 * in the thread between two images and must not cut the pack, live or after a
 * reload, in the three displays of the tool calls.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOL_CALLS_MODES, type ToolCallsMode } from '@/components/chat/chat-appearance';
import { forgetAllChatMissions } from './chat-mission-cache';

afterEach(() => forgetAllChatMissions());

type Row = { id: number; type: string; timestamp: number; payload: Record<string, unknown> };
type Step = Omit<Row, 'id' | 'timestamp'>;
const step = (type: string, payload: Record<string, unknown>, rowType = type): Step => ({ type: rowType, payload: { type, ...payload } });
const user = (text: string) => step('user', { message: { content: text } });
const says = (text: string) => step('assistant', { message: { content: [{ type: 'text', text }] } });
const thinks = (thinking: string) => step('assistant', { message: { content: [{ type: 'thinking', thinking }] } });
const calls = (id: string, name: string) => step('assistant', { message: { content: [{ type: 'tool_use', id, name, input: { caption: `Call ${id}` } }] } });
const answers = (id: string) => step('user', { message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });
const file = (n: number) => `aaaaaaaa-bbbb-4ccc-8ddd-${String(n).padStart(12, '0')}.png`;
const media = (n: number) => step('media', { file: file(n), kind: 'image', mime: 'image/png', source: 'file', caption: `Image ${n}` });
/** One `chat_show_media` call as it is stored: the call, its image while it runs, its answer. */
const shows = (n: number): Step[] => [calls(`show-${n}`, 'mcp__timon__chat_show_media'), media(n), answers(`show-${n}`)];
const rows = (steps: Step[], first = 1): Row[] => steps.map((s, i) => ({ ...s, id: first + i, timestamp: (first + i) * 10 }));

class FakeStream {
  static last: FakeStream | null = null;
  readyState = 1;
  onerror: (() => void) | null = null;
  private readonly listeners = new Map<string, Array<(e: { data: string }) => void>>();
  constructor(readonly url: string) { if (url.includes('/missions/m1/stream')) FakeStream.last = this; }
  addEventListener(kind: string, listener: (e: { data: string }) => void) {
    this.listeners.set(kind, [...(this.listeners.get(kind) ?? []), listener]);
  }
  removeEventListener() {}
  close() { this.readyState = 2; }
  emit(kind: string, body: unknown) {
    for (const listener of this.listeners.get(kind) ?? []) listener({ data: JSON.stringify(body) });
  }
}

type Options = { toolCalls?: ToolCallsMode; plugin?: boolean };

async function openChat(events: Row[], { toolCalls, plugin }: Options = {}) {
  FakeStream.last = null;
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/chat?mission=m1', pretendToBeVisual: true });
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of [
    'window', 'self', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Element',
    'Node', 'NodeFilter', 'DocumentFragment', 'MutationObserver', 'CustomEvent', 'Event',
    'localStorage', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
  ] as const) install(key, dom.window[key]);
  install('CSS', { escape: (value: string) => value });
  install('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  install('EventSource', FakeStream);
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const realSetInterval = dom.window.setInterval.bind(dom.window);
  (dom.window as unknown as { setInterval: unknown }).setInterval = (run: () => void, ms: number) =>
    (ms === 5_000 ? 0 : realSetInterval(run, ms));
  install('fetch', async (url: string) => {
    if (url.startsWith('/api/ui/missions?')) return Response.json({ missions: [{ id: 'm1', agent: 'a', started_at: 1, last_event_at: 2, running: true }] });
    if (url.startsWith('/api/ui/missions/m1?')) return Response.json({ running: true, turn_active: true, agent_name: 'indigo', events });
    if (url.startsWith('/api/ui/layout?scope=w.appearance')) return Response.json({ layout: toolCalls ? { toolCalls } : null, updatedAt: 1 });
    return Response.json({ modules: [], ui: { hidden: [] }, agents: [], missions: [], items: [] });
  });

  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { SearchParamsContext, PathnameContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { WidgetHost } = await import('../components/widget-host/widget-host');
  const { register, resetSlotsForTests } = await import('./plugin-host/slots');
  const { ChatMediaCard, useChatMedia } = await import('../components/chat/media-block');
  const { ChatAppearanceProvider } = await import('../components/chat/chat-appearance-menu');
  const { WorkspaceLayoutProvider } = await import('../components/workspace-layout-provider');
  const { forgetStoredLayouts } = await import('../hooks/use-stored-layout');
  const { workspaceRoute } = await import('./workspace-route');
  const { ChatClient } = await import('../app/chat/chat-client');
  resetSlotsForTests();
  register({ slot: 'chat.media', pluginId: '@timon/missions', fallback: true }, ChatMediaCard);
  if (plugin) register({ slot: 'chat.media', pluginId: 'acme-media' }, () => React.createElement('p', { 'data-acme': '' }, useChatMedia()?.block.file));
  const { setLocale, getLocale } = await import('./i18n');
  const locale = getLocale();
  setLocale('en');
  forgetStoredLayouts();
  const search = new URLSearchParams('mission=m1');
  const workspace = { key: 'w', sharedKey: 'w', project: null, view: '/chat', owner: 'o', previousOwner: null, route: workspaceRoute('/chat', search).route };
  const Chat = ChatClient as React.FunctionComponent<{ forcedMission?: string; compact?: boolean }>;
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
  const root = createRoot(document.getElementById('root')!);
  await React.act(async () => {
    root.render(
      React.createElement(AppRouterContext.Provider, { value: router as never },
        React.createElement(PathnameContext.Provider, { value: '/chat' },
          React.createElement(SearchParamsContext.Provider, { value: search as never },
            React.createElement(WorkspaceLayoutProvider, { initial: workspace, children:
              React.createElement(ChatAppearanceProvider, { children:
                React.createElement(WidgetHost, null, React.createElement(Chat, { forcedMission: 'm1', compact: true })) }) })))),
    );
  });
  const settle = async () => {
    for (let i = 0; i < 5; i++) await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  };
  await settle();
  return {
    /** Every pack as the number it announces, every lone card as 1, in the order of the thread. */
    shown: () => Array.from(document.querySelectorAll('[data-media-pack], figure.chat-media'), (el) =>
      Number(/ of (\d+)$/.exec(el.querySelector('[aria-live]')?.textContent ?? '')?.[1] ?? 1)),
    acme: () => Array.from(document.querySelectorAll('[data-acme]'), (el) => el.textContent),
    /** How many calls drawn one by one each bubble of the agent that made some holds. */
    calls: () => Array.from(document.querySelectorAll('.chat-bubble'), (el) => el.querySelectorAll('details.tool-block').length).slice(1, 3),
    bubbles: () => document.querySelectorAll('.chat-bubble').length,
    text: () => document.querySelector('[data-chat-thread]')?.textContent ?? '',
    async live(more: Row[]) {
      assert.ok(FakeStream.last, 'a stream is open');
      for (const row of more) {
        await React.act(async () => { FakeStream.last!.emit('event', { kind: 'event', missionId: 'm1', ...row }); });
      }
      await settle();
    },
    async close() {
      await React.act(async () => { root.unmount(); });
      forgetStoredLayouts();
      resetSlotsForTests();
      setLocale(locale);
      dom.window.close();
      for (const [key, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete (globalThis as Record<string, unknown>)[key];
      }
    },
  };
}

type Chat = Awaited<ReturnType<typeof openChat>>;

/** The same events replayed after a reload, then received one by one. */
async function bothWays(steps: Step[], check: (chat: Chat, how: string) => void, options?: Options) {
  const all = rows(steps);
  const reloaded = await openChat(all, options);
  try { check(reloaded, 'after a reload'); } finally { await reloaded.close(); }
  forgetAllChatMissions();
  const chat = await openChat(all.slice(0, 1), options);
  try {
    await chat.live(all.slice(1));
    check(chat, 'live');
  } finally { await chat.close(); }
}

const ASK = user('Show me the four screens');
const FOUR = [1, 2, 3, 4].flatMap(shows);

for (const toolCalls of TOOL_CALLS_MODES) {
  test(`images shown one call at a time are one pack, no call lost (${toolCalls})`, async () => {
    await bothWays([ASK, says('Here they are.'), ...FOUR, says('Which one do you prefer?')], (chat, how) => {
      assert.deepEqual(chat.shown(), [4], how);
      assert.equal(chat.bubbles(), 4, `${how}: the question, the words and the first call, the pack, the last words`);
      assert.deepEqual(chat.calls(), toolCalls === 'stacked' ? [0, 0] : [1, 3], `${how}: the first call above, the three others under the pack`);
      assert.equal(chat.text().split('Chat Show Media').length - 1, 4, `${how}: every call is named`);
    }, { toolCalls });
  });
}

test('calls sent together, and reasoning between two calls, make one pack too', async () => {
  const together = [calls('show-1', 'mcp__timon__chat_show_media'), calls('show-2', 'mcp__timon__chat_show_media'), media(1), media(2), answers('show-1'), answers('show-2')];
  await bothWays([ASK, ...together, thinks('The third one now.'), ...shows(3)], (chat, how) => {
    assert.deepEqual(chat.shown(), [3], how);
  });
});

test('words, another action or a message between two images close the pack', async () => {
  const read = [calls('read-1', 'Read'), answers('read-1')];
  await bothWays([ASK, ...shows(1), ...shows(2), says('And on a phone:'), ...shows(3), ...shows(4)], (chat, how) => assert.deepEqual(chat.shown(), [2, 2], how));
  await bothWays([ASK, ...shows(1), ...shows(2), ...read, ...shows(3)], (chat, how) => assert.deepEqual(chat.shown(), [2, 1], how));
  await bothWays([ASK, ...shows(1), user('And the cart?'), ...shows(2), ...shows(3)], (chat, how) => assert.deepEqual(chat.shown(), [1, 2], how));
});

test('an HTML document keeps its place and closes the pack', async () => {
  const document: Step = { type: 'ui_document', payload: {
    id: 'cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee', title: 'Prices', status: 'shown', origin: { kind: 'agent', id: 'indigo' }, bridge: 'timon', height: 200,
  } };
  const { parseUiDocument, UI_DOCUMENT_EVENT } = await import('./ui-documents');
  assert.equal(document.type, UI_DOCUMENT_EVENT);
  assert.ok(parseUiDocument(document.payload), 'a document the chat accepts');
  await bothWays([ASK, ...shows(1), ...shows(2), document, ...shows(3)], (chat, how) => assert.deepEqual(chat.shown(), [2, 1], how));
});

test('the images codex generated during a turn arrive as one pack', async () => {
  const generated = [1, 2, 3].map((n) => ({ file: file(n), mime: 'image/png' }));
  await bothWays([ASK, says('Three ideas.'), step('result', { subtype: 'success', result: 'ok', generated_media: generated })], (chat, how) => {
    assert.deepEqual(chat.shown(), [3], how);
  });
});

test('a pack longer than what the thread mounts is whole, and older messages come without moving it', async () => {
  const { act } = await import('react');
  const click = (el: Element) => act(async () => { (el as HTMLButtonElement).click(); });
  const older = () => Array.from(document.querySelectorAll('button')).find((b) => /older messages/i.test(b.textContent ?? ''));
  const before = Array.from({ length: 6 }, (_, i) => [user(`Question ${i}`), says(`Answer ${i}`)]).flat();
  const many = Array.from({ length: 35 }, (_, i) => shows(i + 1)).flat();
  const all = rows([...before, ASK, ...many, says('Which one?')]);
  const chat = await openChat(all);
  try {
    assert.deepEqual(chat.shown(), [35]);
    assert.equal(chat.bubbles(), 2, 'the pack and the words after it, nothing above');
    const pack = document.querySelector('[data-media-pack]')!;
    const said = () => pack.querySelector('[aria-live]')!.textContent;
    await click(pack.querySelector('button[aria-label="Next"]')!);
    assert.equal(said(), 'Image 2, 2 of 35');
    // What arrives does not cut it either.
    await chat.live(rows([user('Wait'), says('Yes?')], all.length + 1));
    await click(older()!);
    assert.ok(document.querySelector('[data-media-pack]') === pack);
    assert.equal(said(), 'Image 2, 2 of 35');
    assert.match(chat.text(), /Question 0/);
    assert.equal(older(), undefined);
  } finally { await chat.close(); }
});

test('a conversation without images still opens on its last 60 messages', async () => {
  const chat = await openChat(rows(Array.from({ length: 40 }, (_, i) => [user(`Question ${i}`), says(`Answer ${i}`)]).flat()));
  try { assert.equal(chat.bubbles(), 60); } finally { await chat.close(); }
});

test('a plugin that holds the slot keeps the thread as it was, one block after the other', async () => {
  await bothWays([ASK, ...FOUR], (chat, how) => {
    assert.deepEqual(chat.acme(), [1, 2, 3, 4].map(file), how);
    assert.deepEqual(chat.shown(), [], how);
    assert.equal(chat.bubbles(), 9, `${how}: the question, then a bubble per call and per image`);
  }, { plugin: true });
});
