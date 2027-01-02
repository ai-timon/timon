/**
 * Comparing models in the real chat, against a stubbed daemon: the request
 * leaves the field once the models have it, their answers are written live
 * under it, a reload shows the same thing, and the one that is kept becomes an
 * ordinary exchange of the thread.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { resetBtwForTest } from './btw';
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

const kept = (id: number, text: string, missionId: string): Row => {
  const row = says(id, text);
  return { ...row, payload: { ...row.payload, timon_compare: { group: 'g1', mission_id: missionId } } };
};
const moved = { code: 'compare_conversation_moved', text: 'The conversation has changed since this comparison: start a new comparison.' };

type Options = {
  /** What the conversation holds. */
  rows?: Row[];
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
  /** The list of the comparisons cannot be read. */
  unreadable?: boolean;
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

  const daemon = {
    candidates: options.held ?? [], message: 'Write the welcome text.', posts: [] as unknown[], stopped: [] as string[],
    rows: options.rows ?? (options.turnActive ? THREAD.slice(0, 1) : THREAD), kept: options.kept ?? null,
    keeps: [] as unknown[], sent: [] as unknown[], turnActive: !!options.turnActive,
    /** What POST /keep answers in place of keeping. */
    refuse: null as { status: number; code: string } | null,
    /** Held until resolved. */
    beforeKeep: Promise.resolve() as Promise<void>,
    uncut: null as Row[] | null,
    /** Held until resolved: a launch that takes its time. */
    beforePost: Promise.resolve() as Promise<void>,
    sentElsewhere: [] as unknown[],
    asides: [] as unknown[],
  };
  const view = () => ({
    group: 'g1', mission_id: 'm1', message: daemon.message, started_at: options.startedAt ?? 1_000, kept: daemon.kept,
    candidates: daemon.candidates.map(({ answer: _, ...one }) => one),
  });
  install('fetch', async (url: string, init?: RequestInit) => {
    if (url.startsWith('/api/ui/missions?')) return Response.json({ missions: [{ id: 'm1', agent: 'sable', started_at: 1, last_event_at: 2, running: false }] });
    if (url === '/api/ui/missions/m1/compare') {
      if (options.unreadable) return Response.json({ error: 'down' }, { status: 503 });
      if (init?.method !== 'POST') return Response.json({ backends: ['claude', 'codex'], groups: daemon.candidates.length ? [{ group: 'g1', started_at: 1 }] : [] });
      const body = JSON.parse(String(init.body)) as { message: string; models: { backend: string; model: string }[] };
      daemon.posts.push(body);
      await daemon.beforePost;
      if (options.refusal) return Response.json(options.refusal.body, { status: options.refusal.status });
      daemon.message = body.message;
      daemon.candidates = body.models.map(({ backend, model }, i) => candidate(`c${i + 1}`, backend, model, 'waiting'));
      return Response.json(view(), { status: 201 });
    }
    if (url === '/api/ui/missions/m1/compare/g1') {
      return daemon.candidates.length ? Response.json(view()) : Response.json({ error: 'gone', code: 'compare_not_found' }, { status: 404 });
    }
    if (url === '/api/ui/missions/m1/compare/g1/keep') {
      const { mission_id } = JSON.parse(String(init?.body)) as { mission_id: string };
      daemon.keeps.push(mission_id);
      await daemon.beforeKeep;
      if (daemon.refuse) return Response.json({ error: 'refused', code: daemon.refuse.code }, { status: daemon.refuse.status });
      const { backend, model, answer } = daemon.candidates.find((one) => one.mission_id === mission_id)!;
      for (const one of daemon.candidates) if (one.state === 'writing' || one.state === 'waiting') one.state = 'stopped';
      daemon.kept = mission_id;
      const text = (answer[0]!.payload.message as { content: { text: string }[] }).content[0]!.text;
      daemon.rows = [
        ...daemon.rows,
        { id: 200, type: 'backend_switch', timestamp: 2_000, payload: { type: 'backend_switch', backend, previous_backend: 'claude', model, previous_model: 'opus', context_mode: 'pending', context_tokens: 0 } },
        user(201, daemon.message), kept(202, text, mission_id), over(203),
      ];
      return Response.json(view());
    }
    if (url === '/api/ui/missions/m1/rewind') {
      const { event_id } = JSON.parse(String(init?.body)) as { event_id: number };
      daemon.uncut = daemon.rows;
      daemon.rows = [...daemon.rows.filter(({ id }) => id < event_id), { id: 300, type: 'rewind', timestamp: 3_000, payload: { type: 'rewind' } }];
      return Response.json({ rewind_event_id: 300, restored: { text: '', images: [] } });
    }
    if (url === '/api/ui/missions/m1/rewind/undo') {
      daemon.rows = daemon.uncut!;
      return Response.json({ ok: true });
    }
    if (url === '/api/ui/chat/commands') {
      return Response.json({ commands: [{ name: 'goal', id: 'goals:goal', plugin: 'goals', description: 'Sets a goal.', argumentHint: null }] });
    }
    if (url === '/api/ui/missions/m1/aside') {
      daemon.asides.push(JSON.parse(String(init?.body)));
      return Response.json({ answer: 'Two weeks.' });
    }
    if (url === '/api/ui/missions/m1/send') {
      daemon.sent.push(JSON.parse(String(init?.body)));
      return Response.json({ ok: true });
    }
    if (url.startsWith('/api/ui/auth/me')) return Response.json({ user: { id: 'u-alex', email: 'alex@example.com', name: 'Alex', status: 'active', is_superadmin: false, created_at: 1, last_login_at: null, avatar_url: null } });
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
        running: daemon.turnActive, turn_active: daemon.turnActive, agent_name: 'sable', access: options.access ?? 'control',
        owner: { id: 'u-alex', name: 'Alex' }, events: daemon.rows, backend_override: 'claude', model_override: 'opus',
      });
    }
    if (url.startsWith('/api/ui/missions/m2?')) {
      return Response.json({
        running: false, turn_active: false, agent_name: 'sable', access: 'control', owner: { id: 'u-alex', name: 'Alex' },
        events: [user(1, 'Sort the photos.'), says(2, 'They are sorted.'), over(3)], backend_override: 'claude', model_override: 'opus',
      });
    }
    if (url === '/api/ui/missions/m2/send') {
      daemon.sentElsewhere.push(JSON.parse(String(init?.body)));
      return Response.json({ ok: true });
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
  const { refreshMe } = await import('../hooks/use-me');
  const { setLocale, getLocale } = await import('./i18n');
  // The CommonJS copy of sonner: the one the compiled component resolves.
  const { toast } = createRequire(join(process.cwd(), 'package.json'))('sonner') as typeof import('sonner');
  const errors: string[] = [];
  const toastError = toast.error;
  toast.error = ((message: string) => { errors.push(message); return 1; }) as typeof toast.error;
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
  const show = (mission: string) => React.act(async () => {
    root.render(
      React.createElement(AppRouterContext.Provider, { value: router as never },
        React.createElement(PathnameContext.Provider, { value: '/chat' },
          React.createElement(SearchParamsContext.Provider, { value: search as never },
            React.createElement(WorkspaceLayoutProvider, { initial: workspace, children:
              React.createElement(ChatAppearanceProvider, { children:
                React.createElement(WidgetHost, null, React.createElement(Chat, {
                  forcedAgent: 'sable', forcedMission: mission, ...(options.compact ? { compact: true } : { inIsland: true }),
                })) }) })))),
    );
  });
  await show('m1');
  // Read once per page: again, now that the stub answers.
  await React.act(async () => { await refreshMe(); });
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
    daemon, until, thread, button, click, field, errors, show,
    text: () => thread().textContent!,
    async write(box: HTMLTextAreaElement, text: string) {
      await React.act(async () => {
        Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!.call(box, text);
        box.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      });
    },
    async press(target: Element, key: string) {
      await React.act(async () => { target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
    },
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
      toast.error = toastError;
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
    assert.match(chat.cards()[0]!.textContent!, /^OpusStopped14s\s*Hand-made pieces, one\s*Keep this answer$/);
    assert.match(chat.cards()[1]!.textContent!, /^SonnetStopped14s\s*First step\.\s*Then the sec\s*Keep this answer$/);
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

const KEEP = 'Keep this answer';
const SEE = 'See the other answers';
const HIDE = 'Hide the other answers';
/** Two finished answers and one still being written. */
const three = (): Fake[] => [
  candidate('c1', 'claude', 'opus', 'done', [says(5, 'Hand-made pieces.'), over(6)]),
  candidate('c2', 'codex', 'gpt-6.1', 'done', [says(5, 'Colour for every day.'), over(6)]),
  candidate('c3', 'claude', 'sonnet', 'writing'),
];
const count = (text: string, part: string): number => text.split(part).length - 1;
const keepButton = (chat: Chat, card: number) => chat.button(KEEP, chat.cards()[card]);
const readyToKeep = (chat: Chat, card = 1) => chat.until(() => keepButton(chat, card)?.disabled === false, 'an answer to keep');
/** The same conversation once the second answer was kept. */
const KEPT = [...THREAD, user(201, 'Write the welcome text.'), kept(202, 'Colour for every day.', 'c2'), over(203)];

test('one click keeps an answer: an ordinary exchange takes the place of the cards, and its model goes on', async () => {
  await inChat({ held: three() }, async (chat) => {
    await readyToKeep(chat);
    assert.ok(!keepButton(chat, 2), 'an answer being written is stopped, not kept');
    let release!: () => void;
    chat.daemon.beforeKeep = new Promise((resolve) => { release = resolve; });
    await chat.click(keepButton(chat, 1));
    await chat.click(keepButton(chat, 1));
    assert.equal(keepButton(chat, 1)!.getAttribute('aria-busy'), 'true');
    assert.equal(keepButton(chat, 0)!.disabled, true, 'nor another one meanwhile');
    await chat.click(keepButton(chat, 0));
    assert.equal(count(chat.text(), 'Write the welcome text.'), 1);
    release();
    // The cards never leave before the exchange is there, nor stay beside it.
    await chat.until(() => {
      assert.equal(count(chat.text(), 'Write the welcome text.'), 1, 'the request, once at any moment');
      assert.equal(count(chat.text(), 'Colour for every day.'), 1, 'the answer, once at any moment');
      return chat.cards().length === 0;
    }, 'the exchange');
    assert.deepEqual(chat.daemon.keeps, ['c2'], 'sent once');
    assert.match(chat.text(), /It is ready\..*Write the welcome text\..*Colour for every day\..*See the other answers/s);
    assert.doesNotMatch(chat.text(), /Hand-made pieces/);
    assert.deepEqual(chat.errors, []);
    assert.equal(FakeStream.all.some(({ url, readyState }) => url.includes('/missions/') && readyState === 1), false, 'an idle conversation holds no connection');

    const pill = () => Array.from(document.querySelectorAll('button[aria-haspopup="dialog"]'), (one) => one.textContent).join();
    await chat.until(() => pill().includes('GPT-6.1'), 'the model of the answer in the bar');
    await chat.write(chat.field(), 'Shorter.');
    await chat.press(chat.field(), 'Enter');
    await chat.until(() => chat.daemon.sent.length === 1, 'the next message');
    assert.match(JSON.stringify(chat.daemon.sent), /Shorter\./);
    assert.doesNotMatch(JSON.stringify(chat.daemon.sent), /opus/);
  });
});

test('only a finished answer with words can be kept', async () => {
  const held = [
    candidate('c1', 'claude', 'opus', 'done', [over(6)]),
    candidate('c2', 'codex', 'gpt-6.1', 'failed', [says(5, 'Half an ans'), over(6)]),
    candidate('c3', 'claude', 'sonnet', 'done', [says(5, 'Whole.'), over(6)]),
  ];
  await inChat({ held }, async (chat) => {
    await readyToKeep(chat, 2);
    await chat.until(() => chat.text().includes('wrote nothing') && chat.text().includes('Half an ans'), 'the journals');
    assert.deepEqual([0, 1].map((card) => keepButton(chat, card)!.disabled), [true, true]);
  });
});

test('the other answers open and close under the kept one, after a reload too', async () => {
  const held = three();
  held[2]!.state = 'stopped';
  await inChat({ held, kept: 'c2', rows: [...KEPT, user(210, 'Shorter.'), says(211, 'Colour.'), over(212)] }, async (chat) => {
    await chat.until(() => !!chat.button(SEE), 'the action');
    assert.equal(chat.cards().length, 0);
    await chat.click(chat.button(SEE));
    await chat.until(() => chat.text().includes('Hand-made pieces.'), 'the other answers');
    assert.deepEqual(chat.shown(), ['Opus', 'Sonnet'], 'the kept one is right above');
    assert.match(chat.text(), /Colour for every day\..*Hide the other answers.*Hand-made pieces\..*Shorter\./s);
    assert.ok(!chat.button(KEEP), 'only read');
    await chat.click(chat.button(HIDE));
    assert.equal(chat.cards().length, 0);
    assert.ok(chat.button(SEE));
  });
});

test('other answers that are gone are said to be', async () => {
  await inChat({ rows: KEPT }, async (chat) => {
    await chat.until(() => !!chat.button(SEE), 'the action');
    await chat.click(chat.button(SEE));
    await chat.until(() => chat.errors.length === 1, 'the refusal');
    assert.deepEqual(chat.errors, ['This comparison no longer exists.']);
    assert.ok(chat.button(SEE));
  });
});

test('a conversation that went on refuses an answer: the thread catches up and the cards stay readable', async () => {
  await inChat({ held: three() }, async (chat) => {
    await readyToKeep(chat);
    chat.daemon.refuse = { status: 409, code: moved.code };
    chat.daemon.rows = [...THREAD, user(201, 'From the phone.'), says(202, 'Understood.'), over(203)];
    await chat.click(keepButton(chat, 1));
    await chat.until(() => chat.text().includes('Understood.'), 'what happened meanwhile');
    assert.deepEqual(chat.errors, [moved.text]);
    assert.match(chat.text(), /Write the welcome text\..*Colour for every day\..*From the phone\./s);
    assert.ok(!chat.button(KEEP));
  });
});

test('no button is left to an answer the daemon will refuse, even when the thread does not show why', async () => {
  await inChat({ held: three() }, async (chat) => {
    await readyToKeep(chat);
    chat.daemon.refuse = { status: 409, code: moved.code };
    await chat.click(keepButton(chat, 1));
    await chat.until(() => !chat.button(KEEP), 'the buttons to leave');
    assert.deepEqual(chat.errors, [moved.text]);
    assert.equal(chat.cards().length, 3);
  });
});

test('an answer kept on another device: the cards give way to it', async () => {
  await inChat({ held: three() }, async (chat) => {
    await readyToKeep(chat);
    Object.assign(chat.daemon, { refuse: { status: 409, code: 'compare_already_kept' }, rows: KEPT, kept: 'c2' });
    await chat.click(keepButton(chat, 0));
    await chat.until(() => chat.cards().length === 0, 'the exchange');
    assert.deepEqual(chat.errors, ['An answer from this comparison has already been kept.']);
    assert.ok(chat.button(SEE));
  });
});

test('after a refusal that passes, the answer can be kept', async () => {
  await inChat({ held: three() }, async (chat) => {
    await readyToKeep(chat);
    chat.daemon.refuse = { status: 409, code: 'turn_in_progress' };
    await chat.click(keepButton(chat, 1));
    await chat.until(() => chat.errors.length === 1, 'the refusal');
    await readyToKeep(chat);
    chat.daemon.refuse = null;
    await chat.click(keepButton(chat, 1));
    await chat.until(() => chat.cards().length === 0, 'the exchange');
  });
});

test('a comparison the conversation moved past has no button, and an edit counts as a move', async () => {
  const cut: Row = { id: 300, type: 'rewind', timestamp: 3_000, payload: { type: 'rewind' } };
  for (const rows of [[...THREAD, user(201, 'Something else.')], [...THREAD, cut], [...THREAD, says(201, 'The build is over.'), over(202)]]) {
    forgetAllChatMissions();
    await inChat({ held: three(), rows }, async (chat) => {
      await chat.until(() => chat.text().includes('Colour for every day.'), 'the answers');
      assert.equal(chat.cards().length, 3);
      assert.ok(!chat.button(KEEP));
    });
  }
});

/** Opens the editor of the kept request and sends `text` in its place. */
async function editKept(chat: Chat, text: string) {
  await chat.click(Array.from(chat.thread().querySelectorAll('button[aria-label="Edit"]')).at(-1));
  const box = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Edit"]')!;
  await chat.write(box, text);
  await chat.click(chat.button('Send', chat.thread()));
}

test('a kept request that is edited leaves with its answer, and the cards do not come back', async () => {
  await inChat({ held: three() }, async (chat) => {
    await readyToKeep(chat);
    await chat.click(keepButton(chat, 1));
    await chat.until(() => !!chat.button(SEE), 'the exchange');
    await editKept(chat, 'Write a shorter text.');
    await chat.until(() => chat.daemon.sent.length === 1, 'the new text');
    assert.doesNotMatch(chat.text(), /Colour for every day/);
    assert.equal(chat.cards().length, 0, 'the choice was made');
    assert.ok(!chat.button(SEE));
  });
});

test('undoing an edit that did not go out brings the exchange and its action back', async () => {
  const cut: Row = { id: 300, type: 'rewind', timestamp: 3_000, payload: { type: 'rewind' } };
  await inChat({ held: three(), kept: 'c2', rows: [...THREAD, cut] }, async (chat) => {
    chat.daemon.uncut = KEPT;
    await chat.until(() => !!chat.button('Undo the rewind', chat.thread()), 'the undo');
    assert.ok(!chat.button(SEE));
    assert.equal(chat.cards().length, 0);
    await chat.click(chat.button('Undo the rewind', chat.thread()));
    await chat.until(() => !!chat.button(SEE), 'the action');
    assert.equal(count(chat.text(), 'Colour for every day.'), 1);
  });
});

test('a reader of a shared conversation, and a multichat cell, see the kept exchange alone', async () => {
  for (const options of [{ access: 'read' as const }, { compact: true }]) {
    forgetAllChatMissions();
    await inChat({ ...options, held: three(), kept: 'c2', rows: KEPT }, async (chat) => {
      await chat.until(() => chat.text().includes('Colour for every day.'), 'the exchange');
      assert.match(chat.text(), /Write the welcome text\./);
      assert.ok(!chat.button(SEE));
    });
  }
});

test('keeping an answer by keyboard leaves the focus somewhere', async () => {
  await inChat({ held: three() }, async (chat) => {
    await readyToKeep(chat);
    keepButton(chat, 1)!.focus();
    await chat.click(keepButton(chat, 1));
    await chat.until(() => chat.cards().length === 0, 'the exchange');
    assert.equal(document.activeElement, chat.button(SEE), 'the focus fell to the page with the card');
  });
});

test('words being written while the answer is kept keep the focus', async () => {
  await inChat({ held: three() }, async (chat) => {
    await readyToKeep(chat);
    let release!: () => void;
    chat.daemon.beforeKeep = new Promise((resolve) => { release = resolve; });
    await chat.click(keepButton(chat, 1));
    chat.field().focus();
    release();
    await chat.until(() => chat.cards().length === 0, 'the exchange');
    assert.equal(document.activeElement, chat.field());
  });
});

/**
 * The layout of a browser, which jsdom has none of: the cards leave for a shorter thread, the
 * position is held to its end, and only then do the new bubbles get their whole height.
 */
function layOut(chat: Chat, top: number) {
  const el = chat.thread() as HTMLElement;
  const box = { top, left: false };
  const settle = () => {
    if (box.left || chat.cards().length > 0) return;
    box.left = true;
    box.top = Math.min(box.top, 1_500 - 600);
  };
  const height = () => (box.left ? 1_800 : 2_000);
  Object.defineProperties(el, {
    clientHeight: { configurable: true, get: () => 600 },
    scrollHeight: { configurable: true, get: () => { settle(); return height(); } },
    scrollTop: {
      configurable: true,
      get: () => { settle(); return box.top; },
      set: (next: number) => { settle(); box.top = Math.max(0, Math.min(next, height() - 600)); },
    },
  });
  return { el, box };
}

test('the kept answer stays on screen for who was at the end, and who was reading higher is not moved', async () => {
  for (const [from, to] of [[1_400, 1_200], [700, 700]] as const) {
    forgetAllChatMissions();
    await inChat({ held: three() }, async (chat) => {
      await readyToKeep(chat);
      const { el, box } = layOut(chat, 1_400);
      const scrolled = () => el.dispatchEvent(new window.Event('scroll'));
      scrolled();
      // Past the moment the page takes its own moves for.
      await new Promise((resolve) => setTimeout(resolve, 300));
      box.top = from;
      scrolled();
      await chat.click(keepButton(chat, 1));
      await chat.until(() => chat.cards().length === 0 && !!chat.button(SEE), 'the exchange');
      await chat.resize(1_000);
      assert.equal(box.top, to);
    });
  }
});

test('a render does not take back who just left the end, when the comparisons cannot be read', async () => {
  await inChat({ unreadable: true }, async (chat) => {
    const { el, box } = layOut(chat, 1_200);
    el.dispatchEvent(new window.Event('scroll'));
    // The browser moves the thread before it says so: the render falls in between.
    box.top = 1_000;
    await chat.show('m1');
    assert.equal(box.top, 1_000);
  });
});

test('a network failure while keeping is said in the reader\'s words', async () => {
  await inChat({ held: three() }, async (chat) => {
    await readyToKeep(chat);
    chat.daemon.beforeKeep = Promise.reject(new TypeError('Failed to fetch'));
    chat.daemon.beforeKeep.catch(() => {});
    await chat.click(keepButton(chat, 1));
    await chat.until(() => chat.errors.length === 1, 'the failure');
    assert.equal(chat.errors[0], 'Cannot reach Timon. Check your connection and try again.');
  });
});

test('Enter while the models are being started does not hand the same request to the agent', async () => {
  await inChat({}, async (chat) => {
    await chat.write(chat.field(), 'Write the welcome text.');
    let release!: () => void;
    chat.daemon.beforePost = new Promise((resolve) => { release = resolve; });
    await chat.compareTwo();
    await chat.until(() => chat.daemon.posts.length === 1, 'the launch');
    await chat.press(chat.field(), 'Enter');
    const sent = chat.daemon.sent.length;
    assert.equal(sendButton(WAITING)?.disabled, true, 'the button says what it waits for');
    release();
    await chat.until(() => chat.cards().length === 2, 'the cards');
    assert.equal(sent, 0, 'sent to the agent, which may change files, while a read-only comparison starts');
    assert.ok(!sendButton(WAITING));
  });
});

const WAITING = 'The comparison is starting: you can send once the models have your request.';
const sendButton = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

test('a launch that fails leaves the words in the field, ready to be sent', async () => {
  await inChat({ refusal: { status: 500, body: { error: 'no' } } }, async (chat) => {
    await chat.write(chat.field(), 'Write the welcome text.');
    await chat.compareTwo();
    await chat.until(() => chat.errors.length === 1, 'the failure');
    assert.equal(chat.field().value, 'Write the welcome text.');
    await chat.press(chat.field(), 'Enter');
    await chat.until(() => chat.daemon.sent.length === 1, 'the message');
  });
});

test('a side question is asked aside, never sent to the compared models', async () => {
  await inChat({}, async (chat) => {
    await chat.write(chat.field(), '/btw How long will it take?');
    await chat.compareTwo();
    await chat.until(() => chat.daemon.asides.length === 1, 'the side question');
    assert.deepEqual(chat.daemon.posts, []);
    assert.deepEqual(chat.daemon.sent, []);
    assert.equal(chat.field().value, '');
  });
  // Its panel lives outside the page: the next test opens the same conversation.
  resetBtwForTest();
});

test('a plugin command goes to the conversation, never to the compared models', async () => {
  await inChat({}, async (chat) => {
    // The slash first, as it is typed: the page reads the commands then.
    await chat.write(chat.field(), '/');
    await chat.write(chat.field(), '/goal The catalogue is published.');
    await chat.compareTwo();
    await chat.until(() => chat.daemon.sent.length === 1, 'the command');
    assert.deepEqual(chat.daemon.posts, []);
    assert.equal(chat.field().value, '');
  });
});

test('another conversation can send while the models are being started in this one', async () => {
  await inChat({}, async (chat) => {
    await chat.write(chat.field(), 'Write the welcome text.');
    let release!: () => void;
    chat.daemon.beforePost = new Promise((resolve) => { release = resolve; });
    await chat.compareTwo();
    await chat.until(() => chat.daemon.posts.length === 1, 'the launch');
    await chat.show('m2');
    await chat.until(() => chat.text().includes('They are sorted.'), 'the other conversation');
    assert.ok(!sendButton(WAITING));
    await chat.write(chat.field(), 'Thank you.');
    await chat.press(chat.field(), 'Enter');
    await chat.until(() => chat.daemon.sentElsewhere.length === 1, 'the message');
    await chat.show('m1');
    await chat.until(() => chat.text().includes('It is ready.') && !!sendButton(WAITING), 'the wait, still there');
    release();
    await chat.until(() => !sendButton(WAITING), 'the end of the wait');
  });
});
