/**
 * Images an agent shows one call at a time, in the real chat: each call lands
 * in the thread between two images and must not cut the pack, live or after a
 * reload, in the three displays of the tool calls. Then the images it opened
 * while it worked: the line of its turn, and the calls they fold under.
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

/** `older`: the page before the one the chat opens on. `idle`: no turn is open. */
type Options = { toolCalls?: ToolCallsMode; plugin?: boolean; older?: Row[]; idle?: boolean };

async function openChat(events: Row[], { toolCalls, plugin, older, idle }: Options = {}) {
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
    if (older && url.startsWith('/api/ui/missions/m1?') && url.includes('before=')) return Response.json({ events: older, has_more: false, oldest_event_id: older[0]!.id });
    if (url.startsWith('/api/ui/missions/m1?')) {
      return Response.json({ running: true, turn_active: !idle, agent_name: 'indigo', events, ...(older ? { has_more: true, oldest_event_id: events[0]!.id } : {}) });
    }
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
    /** The lines of images, each as the index of its bubble and its piles. */
    lines: () => Array.from(document.querySelectorAll('.chat-bubble'), (el, i) => {
      const piles = Array.from(el.querySelectorAll('[role="group"] [data-image-pile]'), (pile) => pile.textContent);
      return piles.length ? [i, ...piles] : [];
    }).filter((line) => line.length),
    /** The piles under the calls that are unfolded. */
    folded: () => Array.from(document.querySelectorAll('.tool-block-body [data-image-pile]'), (pile) => pile.textContent),
    click: (el: Element) => React.act(async () => { (el as HTMLElement).click(); }),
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

/* ── The images opened while it works ───────────────────────────────── */

const picture = (data: string) => ({ type: 'image', source: { type: 'base64', media_type: 'image/png', data } });
type Opened = { created?: boolean; data?: string; name?: string; extra?: Record<string, unknown> };
/** One call that opens an image, as it is stored: the text before the image counts in its position. */
const opens = (id: string, path: string | null, { created, data = `data-${id}`, name = 'Read', extra }: Opened = {}): Step[] => [
  step('assistant', { message: { content: [{ type: 'tool_use', id, name, input: path ? { file_path: path } : {} }] } }),
  step('user', { message: { content: [{
    type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: '' }, picture(data)],
    ...(created ? { timon_produced: true } : {}), ...extra,
  }] } }),
];
const ends = step('result', { subtype: 'success', result: 'ok' });
const WORK = [
  ASK, says('I look at the photos.'),
  ...opens('bowls', '/shop/bowls.webp'), ...opens('cups', '/shop/cups.webp'),
  says('I draw the home page.'),
  ...opens('home', '/shop/home.png', { created: true }),
  ...opens('site', null, { name: 'mcp__timon-browser__take_screenshot' }),
];

for (const toolCalls of TOOL_CALLS_MODES) {
  test(`while the agent works, its last bubble carries the images of the turn; then those it viewed fold under their calls (${toolCalls})`, async () => {
    await bothWays(WORK, (chat, how) => {
      assert.deepEqual(chat.lines(), [[2, '3 viewed', '1 created']], how);
      assert.deepEqual(chat.folded(), [], `${how}: not said twice`);
    }, { toolCalls });
    await bothWays([...WORK, ends], (chat, how) => {
      assert.deepEqual(chat.lines(), [[2, '1 created']], how);
      assert.deepEqual(chat.folded(), toolCalls === 'stacked' ? [] : ['1 viewed', '1 viewed', '1 viewed'], how);
    }, { toolCalls, idle: true });
  });
}

test('a folded chip gives its images back once opened, without calling the result empty', async () => {
  const chat = await openChat(rows([...WORK, ends]), { idle: true });
  try {
    await chat.click(document.querySelector('.tool-chip')!);
    assert.deepEqual(chat.folded(), ['1 viewed']);
    assert.equal(document.querySelectorAll('.tool-result-empty').length, 0);
  } finally { await chat.close(); }
});

test('a pile asks the daemon for three images at most, and its viewer says what each one is', async () => {
  const chat = await openChat(rows([ASK, ...[1, 2, 3, 4].flatMap((n) => opens(`p${n}`, `C:\\shop\\photo-${n}.webp`)), ...opens('site', null, { name: 'mcp__timon-browser__take_screenshot' })]));
  try {
    const pile = document.querySelector('[data-image-pile]')!;
    // Events 3, 5, 7, 9 and 11 hold the images, each after a text.
    assert.deepEqual(Array.from(pile.querySelectorAll('img'), (img) => img.getAttribute('src')),
      [11, 9, 7].map((id) => `/api/ui/missions/m1/tool-images/${id}/0/1`));
    await chat.click(pile);
    const dialog = () => document.querySelector('dialog')!;
    assert.match(dialog().textContent!, /Browser screenshot.*Viewed by indigo/i);
    assert.match(dialog().textContent!, /5 of 5/);
    assert.equal(dialog().querySelector('a[download]')!.getAttribute('href'), '/api/ui/missions/m1/tool-images/11/0/1?download=1');
    await chat.click(dialog().querySelector('button[aria-label="Previous"]')!);
    assert.equal(dialog().querySelector('h2')!.textContent, 'photo-4.webp');
    // The turn goes on, then ends, under the viewer: it stays on its image.
    await chat.live(rows([says('Next.'), ends], 12));
    assert.deepEqual(chat.lines(), []);
    assert.equal(dialog().querySelector('h2')!.textContent, 'photo-4.webp');
  } finally { await chat.close(); }
});

test('an interrupted turn folds what it viewed, and the next one starts from nothing', async () => {
  const chat = await openChat(rows(WORK));
  try {
    await chat.live(rows([step('result', { subtype: 'error_during_execution', is_error: true })], 50));
    assert.deepEqual(chat.lines(), [[2, '1 created']]);
    await chat.live(rows([user('Go on'), says('Right.'), ...opens('lamp', '/shop/lamp.webp')], 60));
    assert.deepEqual(chat.lines().map((line) => line.slice(1)), [['1 created'], ['1 viewed']]);
  } finally { await chat.close(); }
});

test('an image is counted once: read again, shown by the agent, or on the card of the computer', async () => {
  const shownHome = [step('assistant', { message: { content: [{ type: 'tool_use', id: 'show-1', name: 'mcp__timon__chat_show_media', input: { src: 'c:/shop/home.png' } }] } }), media(1), answers('show-1')];
  await bothWays([ASK,
    ...opens('a', '/shop/bowls.webp', { data: 'same' }), ...opens('b', '/shop/bowls.webp', { data: 'same' }), ...opens('c', '/shop/bowls.webp', { data: 'other' }),
    ...opens('d', 'C:\\shop\\home.png', { created: true }), ...opens('e', 'C:\\shop\\cart.png', { created: true }),
    ...opens('f', null, { name: 'mcp__timon-computer__computer_screenshot' }),
    ...shownHome], (chat, how) => {
    assert.deepEqual(chat.lines().map((line) => line.slice(1)), [['2 viewed', '1 created']], how);
  });
});

test('expired Google content leaves no image and no number', async () => {
  const mark = (expires_at: number) => ({ extra: { timon_google: { source: 'google', account: '0123456789abcdef', service: 'drive', expires_at } } });
  const drive = (id: string, expires: number) => opens(id, null, { name: 'mcp__google__drive_read', ...mark(expires) });
  await bothWays([ASK, ...drive('old', 1)], (chat, how) => assert.deepEqual(chat.lines(), [], how));
  await bothWays([ASK, ...drive('new', Date.now() + 86_400_000)], (chat, how) => assert.deepEqual(chat.lines(), [[1, '1 viewed']], how));
});

test('a turn cut between two pages of the history is one again once the older page is there', async () => {
  const all = rows([user('Hello'), says('Hi.'), ends, ...WORK, ends]);
  const cut = all.findIndex((row) => JSON.stringify(row.payload).includes('I draw the home page'));
  // An image created before the cut too.
  const before = [...all.slice(0, cut - 2), ...rows(opens('draft', '/shop/draft.png', { created: true }), cut - 1)];
  const chat = await openChat(all.slice(cut), { older: before, idle: true });
  try {
    assert.deepEqual(chat.lines().map((line) => line.slice(1)), [['1 created']]);
    await chat.click(Array.from(document.querySelectorAll('button')).find((b) => /older messages/i.test(b.textContent ?? ''))!);
    await chat.live([]);
    assert.match(chat.text(), /I look at the photos/);
    assert.deepEqual(chat.lines().map((line) => line.slice(1)), [['2 created']]);
  } finally { await chat.close(); }
});

test('two turns on each side of the cut stay two, and a message in the cut one does not split it', async () => {
  const older = async (before: Step[], after: Step[]) => {
    const all = rows([...before, ...after]);
    const chat = await openChat(all.slice(before.length), { older: all.slice(0, before.length) });
    try {
      await chat.click(Array.from(document.querySelectorAll('button')).find((b) => /older messages/i.test(b.textContent ?? ''))!);
      await chat.live([]);
      return chat.lines().map((line) => line.slice(1));
    } finally { await chat.close(); forgetAllChatMissions(); }
  };
  const next = [user('Go on'), ...opens('next', '/shop/next.webp')];
  assert.deepEqual(await older([...WORK, ends], next), [['1 created'], ['1 viewed']]);
  assert.deepEqual(await older(WORK, next), [['4 viewed', '1 created']]);
});

test('closing the viewer after the turn folded its pile leaves the focus in the thread', async () => {
  const chat = await openChat(rows([ASK, says('I look.'), ...opens('a', '/shop/a.webp')]));
  try {
    const pile = document.querySelector('[data-image-pile]') as HTMLElement;
    await chat.click(pile);
    await chat.live(rows([says('Done.'), ends], 20));
    await chat.click(document.querySelector('dialog button[aria-label="Close"]')!);
    await chat.live([]);
    assert.equal(document.activeElement === document.body, false);
  } finally { await chat.close(); }
});

test('with the calls in a list, closing it leaves the focus on the call the pile folded in', async () => {
  const chat = await openChat(rows([ASK, says('I look.'), ...opens('a', '/shop/a.webp')]), { toolCalls: 'dropdown' });
  try {
    await chat.click(document.querySelector('[data-image-pile]')!);
    await chat.live(rows([says('Done.'), ends], 20));
    await chat.click(document.querySelector('dialog button[aria-label="Close"]')!);
    await chat.live([]);
    assert.equal(document.activeElement?.tagName, 'SUMMARY');
  } finally { await chat.close(); }
});

/** The person writes while the agent works: the turn goes on, and a file read again is the same image. */
const WRITTEN_TO = [
  ASK, says('I look.'), ...opens('a', '/shop/a.webp', { data: 'same' }), ...opens('home', '/shop/home.png', { created: true }),
  user('Check the lamp too'),
  ...opens('a2', '/shop/a.webp', { data: 'same' }), ...opens('lamp', '/shop/lamp.webp'),
];
const lineTexts = (chat: Chat) => chat.lines().map((line) => line.slice(1));

test('a message written during the turn leaves its images on one line, each counted once', async () => {
  await bothWays(WRITTEN_TO.slice(0, 7), (chat, how) => assert.deepEqual(lineTexts(chat), [['1 viewed', '1 created']], `${how}: nothing said since`));
  await bothWays(WRITTEN_TO, (chat, how) => assert.deepEqual(chat.lines(), [[3, '2 viewed', '1 created']], how));
  await bothWays([...WRITTEN_TO, ends], (chat, how) => assert.deepEqual(chat.lines(), [[3, '1 created']], how), { idle: true });
  await bothWays([...WRITTEN_TO, ends, user('And now?'), ...opens('next', '/shop/next.webp')], (chat, how) =>
    assert.deepEqual(lineTexts(chat), [['1 created'], ['1 viewed']], `${how}: a message after the end opens another turn`));
});

test('an image shown after a message written during the turn is not counted as created either', async () => {
  const showsHome = [step('assistant', { message: { content: [{ type: 'tool_use', id: 'show-1', name: 'mcp__timon__chat_show_media', input: { src: '/shop/home.png' } }] } }), media(1), answers('show-1')];
  await bothWays([...WRITTEN_TO, ...showsHome], (chat, how) => assert.deepEqual(lineTexts(chat), [['2 viewed']], how));
});

test('only a real end closes the turn: a stop does, a redirection does not', async () => {
  const cut = (reason?: string) => step('turn_interrupted', { resumable: true, turn_active: true, ...(reason ? { reason } : {}) });
  const then = [user('The lamp instead'), ...opens('next', '/shop/next.webp')];
  await bothWays([...WORK, cut(), ...then], (chat, how) => assert.deepEqual(lineTexts(chat), [['1 created'], ['1 viewed']], how));
  await bothWays([...WORK, cut('steered'), ...then], (chat, how) => assert.deepEqual(lineTexts(chat), [['4 viewed', '1 created']], how));
});

test('a turn that ends on a pack of shown images is over for the next one', async () => {
  await bothWays([...WORK, ...shows(1), ...shows(2), media(3), ends, user('Go on'), ...opens('next', '/shop/next.webp')], (chat, how) => {
    assert.deepEqual(chat.shown(), [3], how);
    assert.deepEqual(lineTexts(chat), [['1 created'], ['1 viewed']], how);
  });
});

test('Google content that reaches its date while on screen leaves its pile', async () => {
  const extra = { timon_google: { source: 'google', account: '0123456789abcdef', service: 'drive', expires_at: Date.now() + 1_500 } };
  const chat = await openChat(rows([ASK, ...opens('g', null, { name: 'mcp__google__drive_read', extra })]));
  try {
    assert.equal(chat.lines().length, 1);
    await new Promise((resolve) => setTimeout(resolve, 1_800));
    await chat.live([]);
    assert.deepEqual(chat.lines(), []);
  } finally { await chat.close(); }
});

test('the images of a sub-agent stay out, as its calls do', async () => {
  const hidden = opens('sub', '/shop/bowls.webp').map((s) => ({ ...s, payload: { ...s.payload, parent_tool_use_id: 'task-1' } }));
  await bothWays([ASK, says('I delegate.'), ...hidden], (chat, how) => assert.deepEqual(chat.lines(), [], how));
});
