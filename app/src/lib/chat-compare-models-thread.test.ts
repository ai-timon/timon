/**
 * Comparing models in the real chat, against a stubbed daemon: the request
 * leaves the field once the models have it, their answers are written live
 * under it, and a reload shows the same thing.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { forgetAllChatMissions } from './chat-mission-cache';
import type { CandidateState } from './model-comparison';
import { draftKey } from './composer-draft';
import { waitUntil } from './test-wait';

afterEach(() => forgetAllChatMissions());

type Row = { id: number; type: string; timestamp: number; payload: Record<string, unknown> };
const user = (id: number, text: string): Row => ({ id, type: 'user', timestamp: id * 10, payload: { type: 'user', message: { content: text } } });
const says = (id: number, text: string): Row => ({ id, type: 'assistant', timestamp: id * 10, payload: { type: 'assistant', message: { content: [{ type: 'text', text }] } } });
const over = (id: number): Row => ({ id, type: 'result', timestamp: id * 10, payload: { type: 'result' } });

const THREAD = [user(1, 'Prepare the catalogue.'), says(2, 'It is ready.'), over(3)];
const CATALOG = {
  defaultBackend: 'claude',
  backends: [
    { id: 'claude', label: 'Claude', vendor: 'Anthropic', defaultModel: 'opus', models: [{ slug: 'opus', label: 'Opus' }, { slug: 'sonnet', label: 'Sonnet' }] },
    { id: 'codex', label: 'Codex', vendor: 'OpenAI', defaultModel: 'gpt-6.1', models: [{ slug: 'gpt-6.1', label: 'GPT-6.1' }] },
  ],
};

type Fake = { mission_id: string; backend: string; model: string; answered_model: string | null; state: CandidateState; duration_ms: number; answer: Row[] };
const candidate = (mission_id: string, backend: string, model: string, state: CandidateState, answer: Row[] = []): Fake =>
  ({ mission_id, backend, model, answered_model: null, state, duration_ms: 14_000, answer });

class FakeStream {
  static all: FakeStream[] = [];
  readyState = 1;
  onerror: (() => void) | null = null;
  private readonly listeners = new Map<string, Array<(e: { data: string }) => void>>();
  constructor(readonly url: string) { FakeStream.all.push(this); }
  static of(part: string): FakeStream | undefined { return FakeStream.all.filter((one) => one.url.includes(part) && one.readyState === 1).at(-1); }
  addEventListener(kind: string, listener: (e: { data: string }) => void) {
    this.listeners.set(kind, [...(this.listeners.get(kind) ?? []), listener]);
  }
  removeEventListener() {}
  close() { this.readyState = 2; }
  emit(kind: string, body: unknown) {
    for (const listener of this.listeners.get(kind) ?? []) listener({ data: JSON.stringify(body) });
  }
}

type Options = {
  /** The comparison the daemon already holds. */
  held?: Fake[];
  startedAt?: number;
  kept?: string;
  draft?: string;
  width?: number;
  compact?: boolean;
  access?: 'read';
  turnActive?: boolean;
  /** What POST /compare answers in place of a comparison. */
  refusal?: { status: number; body: object };
};

async function openChat(options: Options = {}) {
  FakeStream.all = [];
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/chat?mission=m1', pretendToBeVisual: true });
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  let width = options.width ?? 1000;
  const watchers = new Set<() => void>();
  dom.window.HTMLElement.prototype.getBoundingClientRect = () => ({ width, height: 600, top: 0, left: 0, right: width, bottom: 600, x: 0, y: 0, toJSON() {} });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const install = (key: string, value: unknown) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of [
    'window', 'self', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLButtonElement', 'Element',
    'Node', 'NodeFilter', 'DocumentFragment', 'MutationObserver', 'CustomEvent', 'Event', 'KeyboardEvent', 'MouseEvent', 'PointerEvent', 'FocusEvent',
    'localStorage', 'sessionStorage', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
  ] as const) install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  install('CSS', { escape: (value: string) => value });
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  install('matchMedia', matchMedia);
  (dom.window as unknown as { matchMedia: unknown }).matchMedia = matchMedia;
  install('ResizeObserver', class {
    constructor(private readonly changed: (entries: unknown[]) => void) {}
    private readonly tell = () => this.changed([]);
    observe() { watchers.add(this.tell); }
    unobserve() {}
    disconnect() { watchers.delete(this.tell); }
  });
  install('EventSource', FakeStream);
  install('IS_REACT_ACT_ENVIRONMENT', true);

  const daemon = { candidates: options.held ?? [], message: 'Write the welcome text.', posts: [] as unknown[], stopped: [] as string[] };
  const view = () => ({
    group: 'g1', mission_id: 'm1', message: daemon.message, started_at: options.startedAt ?? 1_000, kept: options.kept ?? null,
    candidates: daemon.candidates.map(({ answer: _, ...one }) => one),
  });
  install('fetch', async (url: string, init?: RequestInit) => {
    if (url.startsWith('/api/ui/missions?')) return Response.json({ missions: [{ id: 'm1', agent: 'sable', started_at: 1, last_event_at: 2, running: false }] });
    if (url === '/api/ui/missions/m1/compare') {
      if (init?.method !== 'POST') return Response.json({ backends: ['claude', 'codex'], groups: daemon.candidates.length ? [{ group: 'g1', started_at: 1 }] : [] });
      const body = JSON.parse(String(init.body)) as { message: string; models: { backend: string; model: string }[] };
      daemon.posts.push(body);
      if (options.refusal) return Response.json(options.refusal.body, { status: options.refusal.status });
      daemon.message = body.message;
      daemon.candidates = body.models.map(({ backend, model }, i) => candidate(`c${i + 1}`, backend, model, 'waiting'));
      return Response.json(view(), { status: 201 });
    }
    if (url === '/api/ui/missions/m1/compare/g1') return Response.json(view());
    const answer = /^\/api\/ui\/missions\/(c\d)/.exec(url)?.[1];
    if (answer) {
      const one = daemon.candidates.find(({ mission_id }) => mission_id === answer)!;
      if (init?.method === 'DELETE') {
        daemon.stopped.push(answer);
        one.state = 'stopped';
        return Response.json({ ok: true });
      }
      return Response.json({ events: one.answer, has_more: false });
    }
    if (url.startsWith('/api/ui/missions/m1?')) {
      return Response.json({
        running: !!options.turnActive, turn_active: !!options.turnActive, agent_name: 'sable', access: options.access ?? 'control',
        events: options.turnActive ? THREAD.slice(0, 1) : THREAD, backend_override: 'claude', model_override: 'opus',
      });
    }
    if (url.startsWith('/api/ui/agents/')) return Response.json({ agent: { name: 'sable', backend: 'claude', model: 'opus' } });
    if (url.startsWith('/api/ui/backends/catalog')) return Response.json(CATALOG);
    if (url.startsWith('/api/ui/layout')) return Response.json({ layout: null, updatedAt: 1 });
    return Response.json({ modules: [], ui: { hidden: [] }, agents: [], missions: [], items: [], favorites: [] });
  });
  if (options.draft) dom.window.localStorage.setItem(draftKey('sable', 'm1'), options.draft);

  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { SearchParamsContext, PathnameContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { WidgetHost } = await import('../components/widget-host/widget-host');
  const { resetSlotsForTests } = await import('./plugin-host/slots');
  const { ChatAppearanceProvider } = await import('../components/chat/chat-appearance-menu');
  const { WorkspaceLayoutProvider } = await import('../components/workspace-layout-provider');
  const { forgetStoredLayouts } = await import('../hooks/use-stored-layout');
  const { workspaceRoute } = await import('./workspace-route');
  const { invalidateBackendCatalog } = await import('./backends');
  const { ChatClient } = await import('../app/chat/chat-client');
  const { setLocale, getLocale } = await import('./i18n');
  const locale = getLocale();
  setLocale('en');
  resetSlotsForTests();
  forgetStoredLayouts();
  invalidateBackendCatalog();
  const search = new URLSearchParams('mission=m1');
  const workspace = { key: 'w', sharedKey: 'w', project: null, view: '/chat', owner: 'o', previousOwner: null, route: workspaceRoute('/chat', search).route };
  const Chat = ChatClient as React.FunctionComponent<Record<string, unknown>>;
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
  const root = createRoot(document.getElementById('root')!);
  await React.act(async () => {
    root.render(
      React.createElement(AppRouterContext.Provider, { value: router as never },
        React.createElement(PathnameContext.Provider, { value: '/chat' },
          React.createElement(SearchParamsContext.Provider, { value: search as never },
            React.createElement(WorkspaceLayoutProvider, { initial: workspace, children:
              React.createElement(ChatAppearanceProvider, { children:
                React.createElement(WidgetHost, null, React.createElement(Chat, {
                  forcedAgent: 'sable', forcedMission: 'm1', ...(options.compact ? { compact: true } : { inIsland: true }),
                })) }) })))),
    );
  });
  const until = (condition: () => boolean, what: string) => waitUntil(React.act, condition, what);
  await until(() => !!document.querySelector('[data-chat-thread]')?.textContent?.includes('Prepare the catalogue.'), 'the conversation');
  const thread = () => document.querySelector('[data-chat-thread]')!;
  const button = (text: string, within: ParentNode = document) =>
    Array.from(within.querySelectorAll<HTMLButtonElement>('button')).find((one) => one.textContent === text);
  const click = async (el: Element | null | undefined) => {
    assert.ok(el, 'an element to click');
    await React.act(async () => { (el as HTMLElement).click(); });
  };
  const field = () => document.querySelector('textarea')!;
  return {
    daemon, until, thread, button, click, field,
    cards: () => Array.from(thread().querySelectorAll<HTMLElement>('section')),
    shown: () => Array.from(thread().querySelectorAll<HTMLElement>('section:not(.hidden)'), (one) => one.getAttribute('aria-label')),
    tabs: () => Array.from(thread().querySelectorAll<HTMLButtonElement>('[role="radio"]')),
    stream: () => FakeStream.of('/compare/g1/stream'),
    async emit(kind: string, missionId: string, body: object) {
      await React.act(async () => { FakeStream.of('/compare/g1/stream')!.emit(kind, { kind, missionId, ...body }); });
    },
    async resize(next: number) {
      width = next;
      await React.act(async () => { for (const tell of [...watchers]) tell(); });
    },
    async openCompare() {
      await until(() => !!document.querySelector('button[aria-haspopup="dialog"]')?.textContent?.includes('Opus'), 'the model in the bar');
      await click(Array.from(document.querySelectorAll('button[aria-haspopup="dialog"]')).find((one) => one.textContent?.includes('Opus')));
      await until(() => !!button('Compare several models'), 'the entry');
    },
    async compareTwo() {
      await this.openCompare();
      await click(button('Compare several models'));
      await until(() => !!document.querySelector('[role="checkbox"]'), 'the boxes');
      await click(Array.from(document.querySelectorAll('[role="checkbox"]')).find((one) => one.textContent?.includes('Sonnet')));
      await click(button('Compare 2 models'));
    },
    async close() {
      await React.act(async () => { root.unmount(); });
      await new Promise((resolve) => setTimeout(resolve, 0));
      forgetStoredLayouts();
      resetSlotsForTests();
      invalidateBackendCatalog();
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
async function inChat(options: Options, body: (chat: Chat) => Promise<void>) {
  const chat = await openChat(options);
  try { await body(chat); } finally { await chat.close(); }
}

test('the request leaves the field for the thread, and the answers are written live', async () => {
  await inChat({ draft: 'Write the welcome text.' }, async (chat) => {
    await chat.until(() => chat.field().value === 'Write the welcome text.', 'the draft');
    await chat.compareTwo();
    await chat.until(() => chat.cards().length === 2, 'the cards');
    assert.deepEqual(chat.daemon.posts, [{
      message: 'Write the welcome text.', models: [{ backend: 'claude', model: 'opus' }, { backend: 'claude', model: 'sonnet' }],
    }]);
    assert.equal(chat.field().value, '', 'sent: the field is empty');
    assert.match(chat.thread().textContent!, /It is ready\..*Write the welcome text\..*Opus.*Waiting.*Sonnet.*Waiting/s);
    assert.equal(FakeStream.all.filter(({ url, readyState }) => url.includes('compare') && readyState === 1).length, 1, 'one connection for all');

    await chat.emit('event_delta', 'c1', { type: 'assistant_delta', payload: { text: 'Hand-made ', mode: 'append' } });
    await chat.emit('event_delta', 'c1', { type: 'assistant_delta', payload: { text: 'pieces.', mode: 'append' } });
    await chat.until(() => chat.cards()[0]!.textContent!.includes('Hand-made pieces.'), 'the words');
    assert.match(chat.cards()[0]!.textContent!, /Writing/);
    assert.match(chat.cards()[1]!.textContent!, /Waiting/);

    // A reconnection replays what was already there.
    const row = says(4, 'Hand-made pieces.');
    await chat.emit('event', 'c1', row);
    await chat.emit('event', 'c1', row);
    Object.assign(chat.daemon.candidates[0]!, { state: 'done', answer: [row, over(5)] });
    await chat.emit('turn_complete', 'c1', {});
    await chat.until(() => chat.cards()[0]!.textContent!.includes('Done'), 'the end');
    assert.equal(chat.cards()[0]!.textContent!.split('Hand-made pieces.').length, 2, 'written once');
    assert.equal(chat.button('Stop', chat.cards()[0]), undefined);

    await chat.click(chat.button('Stop', chat.cards()[1]));
    await chat.until(() => chat.cards()[1]!.textContent!.includes('Stopped'), 'the stop');
    assert.deepEqual(chat.daemon.stopped, ['c2'], 'the other answers are left alone');
    await chat.until(() => !chat.stream(), 'the connection to be given back');
    assert.equal(localStorage.getItem(draftKey('sable', 'm1')), null, 'a reload does not bring the request back in the field');
  });
});

const writes = (text: string) => ({ type: 'assistant_delta', payload: { text, mode: 'append' } });
/** Long enough for the journal of an answer that is over, which may hold less than the stream, to be read. */
const journalRead = (chat: Chat) => {
  const from = Date.now();
  return chat.until(() => Date.now() - from > 150, 'the journal');
};

test('an answer stopped in the middle of a message keeps its words', async () => {
  const held = [candidate('c1', 'claude', 'opus', 'writing'), candidate('c2', 'claude', 'sonnet', 'writing', [says(5, 'First step.')])];
  await inChat({ held }, async (chat) => {
    await chat.until(() => chat.cards().length === 2 && !!chat.stream(), 'the cards');
    await chat.emit('event_delta', 'c1', writes('Hand-made pieces, one'));
    await chat.emit('event', 'c2', says(5, 'First step.'));
    await chat.emit('event_delta', 'c2', writes('Then the sec'));
    // At once: the last words may not be drawn yet.
    for (const card of [0, 1]) {
      await chat.click(chat.button('Stop', chat.cards()[card]));
      await chat.until(() => chat.cards()[card]!.textContent!.includes('Stopped'), 'the stop');
    }
    await chat.until(() => !chat.stream(), 'the end of the stream');
    await journalRead(chat);
    await chat.until(() => chat.cards()[1]!.textContent!.includes('Then the sec'), 'the cut step');
    assert.match(chat.cards()[0]!.textContent!, /^OpusStopped14s\s*Hand-made pieces, one\s*$/);
    assert.match(chat.cards()[1]!.textContent!, /^SonnetStopped14s\s*First step\.\s*Then the sec\s*$/);
  });
});

test('an answer cut by its quota keeps its words, and a turn played again starts over', async () => {
  const held = [candidate('c1', 'claude', 'opus', 'writing'), candidate('c2', 'claude', 'sonnet', 'writing')];
  await inChat({ held }, async (chat) => {
    await chat.until(() => chat.cards().length === 2 && !!chat.stream(), 'the cards');
    for (const id of ['c1', 'c2']) {
      await chat.emit('event_delta', id, writes('Half a sent'));
      await chat.emit('event', id, over(6));
    }
    await chat.emit('event_delta', 'c2', writes('Another try'));
    Object.assign(chat.daemon.candidates[0]!, { state: 'quota', answer: [over(6)] });
    await chat.emit('turn_complete', 'c1', {});
    await chat.until(() => chat.cards()[0]!.textContent!.includes('Quota reached'), 'the quota');
    await journalRead(chat);
    await chat.until(() => chat.cards()[1]!.textContent!.includes('Another try'), 'the second try');
    assert.match(chat.cards()[0]!.textContent!, /Half a sent.*no quota left/s);
    assert.doesNotMatch(chat.cards()[1]!.textContent!, /Half a sent/);
  });
});

test('after a reload a stopped answer without text is not said to be empty', async () => {
  const held = [candidate('c1', 'claude', 'opus', 'stopped'), candidate('c2', 'claude', 'sonnet', 'done', [over(5)])];
  await inChat({ held }, async (chat) => {
    await chat.until(() => chat.cards().length === 2 && chat.cards()[1]!.textContent!.includes('wrote nothing'), 'the notes');
    await chat.until(() => chat.cards()[0]!.textContent!.includes('Stopped before the end of its answer.'), 'the stop');
    assert.doesNotMatch(chat.cards()[0]!.textContent!, /wrote nothing/);
  });
});

test('a refusal keeps the request in the field', async () => {
  const refusal = { status: 409, body: { error: 'busy', code: 'turn_in_progress' } };
  await inChat({ draft: 'Write the welcome text.', refusal }, async (chat) => {
    await chat.until(() => chat.field().value !== '', 'the draft');
    await chat.compareTwo();
    await chat.until(() => chat.button('Compare 2 models')?.getAttribute('aria-busy') !== 'true', 'the refusal');
    assert.equal(chat.daemon.posts.length, 1);
    assert.equal(chat.field().value, 'Write the welcome text.');
    assert.equal(chat.cards().length, 0);
  });
});

test('after a reload the comparison is back, every state told in words', async () => {
  const held = [
    candidate('c1', 'claude', 'opus', 'done', [user(4, 'x'), says(5, 'First.'), says(6, '**Second.**'), over(7)]),
    { ...candidate('c2', 'codex', 'gpt-6.1', 'quota'), answered_model: null },
    { ...candidate('c3', 'claude', 'sonnet', 'failed', [says(5, 'Half an ans'), over(6)]), answered_model: 'claude-haiku-5-5' },
  ];
  await inChat({ held }, async (chat) => {
    await chat.until(() => chat.cards().length === 3 && !!chat.cards()[0]!.querySelector('strong'), 'the answers');
    const [done, quota, failed] = chat.cards().map((card) => card.textContent!);
    assert.match(done!, /^OpusDone14s.*First\..*Second\./s);
    assert.match(quota!, /^GPT-6\.1Quota reached14s.*no quota left/s);
    assert.match(failed!, /^claude-haiku-5-5Failed14sAnswers in place of Sonnet.*Half an ans.*did not finish/s);
    assert.equal(chat.tabs().length, 0, 'side by side');
    assert.equal(chat.stream(), undefined, 'nothing is being written: no connection');
    assert.equal(chat.button('Stop', chat.thread()), undefined);
  });
});

test('too narrow for columns: one answer at a time, behind tabs', async () => {
  const held = [candidate('c1', 'claude', 'opus', 'done', [says(5, 'One.'), over(6)]), candidate('c2', 'codex', 'gpt-6.1', 'done', [says(5, 'Two.'), over(6)])];
  await inChat({ held, width: 360 }, async (chat) => {
    await chat.until(() => chat.cards().length === 2, 'the cards');
    assert.deepEqual(chat.tabs().map((tab) => tab.textContent), ['Opus', 'GPT-6.1']);
    assert.deepEqual(chat.shown(), ['Opus']);
    await chat.click(chat.tabs()[1]);
    assert.deepEqual(chat.shown(), ['GPT-6.1']);
  });
});

test('a scrollbar appearing under the cards does not send them back to tabs', async () => {
  const held = ['opus', 'sonnet', 'haiku'].map((model, i) => candidate(`c${i + 1}`, 'claude', model, 'done'));
  await inChat({ held, width: 710 }, async (chat) => {
    await chat.until(() => chat.cards().length === 3, 'the cards');
    assert.equal(chat.tabs().length, 0, 'side by side');
    await chat.resize(693);
    assert.equal(chat.tabs().length, 0, 'still side by side');
    await chat.resize(600);
    assert.equal(chat.tabs().length, 3, 'too narrow');
    await chat.resize(693);
    assert.equal(chat.tabs().length, 3, 'tabs stay until there is room for a scrollbar too');
  });
});

test('a comparison stays where it was asked, and leaves once an answer was kept', async () => {
  const held = [candidate('c1', 'claude', 'opus', 'done'), candidate('c2', 'claude', 'sonnet', 'done')];
  await inChat({ held, startedAt: 5 }, async (chat) => {
    await chat.until(() => chat.cards().length === 2, 'the cards');
    assert.match(chat.thread().textContent!, /Write the welcome text\..*Prepare the catalogue\./s);
  });
  forgetAllChatMissions();
  await inChat({ held, kept: 'c1', draft: 'x' }, async (chat) => {
    await chat.openCompare();
    assert.equal(chat.cards().length, 0);
  });
});

test('what prevents a comparison is said in the menu', async () => {
  const reason = (chat: Chat) => document.getElementById(chat.button('Compare several models')!.getAttribute('aria-describedby') ?? '')?.textContent;
  await inChat({}, async (chat) => {
    await chat.openCompare();
    assert.equal(reason(chat), 'Write your request first.');
  });
  forgetAllChatMissions();
  await inChat({ draft: 'Next', turnActive: true }, async (chat) => {
    await chat.openCompare();
    assert.equal(reason(chat), 'Available once the current answer is finished.');
  });
});

test('a multichat cell neither offers nor shows a comparison', async () => {
  await inChat({ held: [candidate('c1', 'claude', 'opus', 'done'), candidate('c2', 'claude', 'sonnet', 'done')], draft: 'x', compact: true }, async (chat) => {
    await chat.until(() => Array.from(document.querySelectorAll('button[aria-haspopup="dialog"]')).some((one) => one.textContent?.includes('Opus')), 'the model');
    await chat.click(Array.from(document.querySelectorAll('button[aria-haspopup="dialog"]')).find((one) => one.textContent?.includes('Opus')));
    await chat.until(() => !!document.querySelector('[data-picker-row]'), 'the picker');
    assert.equal(chat.button('Compare several models'), undefined);
    assert.equal(chat.cards().length, 0);
  });
});
