/**
 * The running-command bar above the composer of the real chat, in its default
 * (stacked) display: it follows the command alone. Nothing has to be typed or
 * sent for it to appear, and a command left in the background keeps its line
 * after its call answered and the turn ended.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { forgetAllChatMissions } from './chat-mission-cache';

afterEach(() => forgetAllChatMissions());

type Row = { id: number; type: string; timestamp: number; payload: Record<string, unknown> };
const ev = (id: number, type: string, payload: Record<string, unknown>): Row => ({ id, type, timestamp: id * 10, payload: { type, ...payload } });
const userSays = (id: number, text: string) => ev(id, 'user', { message: { content: text } });
const agentCalls = (id: number, name: string, input: Record<string, unknown>) =>
  ev(id, 'assistant', { message: { content: [{ type: 'tool_use', id: `tool-${id}`, name, input }] } });
const answers = (id: number, call: number, content: string) =>
  ev(id, 'user', { message: { content: [{ type: 'tool_result', tool_use_id: `tool-${call}`, content }] } });
const turnEnds = (id: number) => ev(id, 'result', { subtype: 'success', result: 'ok' });
const system = (id: number, subtype: string, more: Record<string, unknown>) => ev(id, 'system', { subtype, ...more });

const SUITE = { command: 'npm test', description: 'Run the test suite' };

/** A command sent to the background, the way Claude's CLI says it: its list
 *  first, then the start, then the call's own answer. */
const IN_BACKGROUND = [
  userSays(1, 'run the tests'),
  agentCalls(2, 'Bash', { ...SUITE, run_in_background: true }),
  system(3, 'background_tasks_changed', { tasks: [{ task_id: 'bg1', task_type: 'local_bash', description: SUITE.description, start_time: Date.now() }] }),
  system(4, 'task_started', { task_id: 'bg1', task_type: 'local_bash', tool_use_id: 'tool-2', is_backgrounded: true }),
  answers(5, 2, 'Command running in background with ID: bg1'),
  turnEnds(6),
];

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

type Mission = { running?: boolean; turn_active: boolean; events: Row[] };

async function openChat(mission: Mission) {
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
  // The watchdog's 5 s round never fires here: these tests are about what is drawn.
  const realSetInterval = dom.window.setInterval.bind(dom.window);
  (dom.window as unknown as { setInterval: unknown }).setInterval = (run: () => void, ms: number) =>
    (ms === 5_000 ? 0 : realSetInterval(run, ms));
  install('fetch', async (url: string) => {
    if (url.startsWith('/api/ui/missions?')) return Response.json({ missions: [{ id: 'm1', agent: 'a', started_at: 1, last_event_at: 2, running: true }] });
    if (url.startsWith('/api/ui/missions/m1?')) return Response.json({ running: true, agent_name: 'sable', ...mission });
    return Response.json({ modules: [], ui: { hidden: [] }, agents: [], missions: [], items: [] });
  });

  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { SearchParamsContext, PathnameContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { WidgetHost } = await import('../components/widget-host/widget-host');
  const { ChatClient } = await import('../app/chat/chat-client');
  const Chat = ChatClient as React.FunctionComponent<{ forcedMission?: string; compact?: boolean }>;
  const { getLocale, setLocale } = await import('./i18n');
  const locale = getLocale();
  setLocale('en');
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
  const root = createRoot(document.getElementById('root')!);
  await React.act(async () => {
    root.render(
      React.createElement(AppRouterContext.Provider, { value: router as never },
        React.createElement(PathnameContext.Provider, { value: '/chat' },
          React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams('mission=m1') as never },
            React.createElement(WidgetHost, null, React.createElement(Chat, { forcedMission: 'm1', compact: true }))))),
    );
  });
  const settle = async () => {
    for (let i = 0; i < 5; i++) await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  };
  await settle();

  const emit = async (kind: string, body: unknown) => {
    assert.ok(FakeStream.last, 'a stream is open');
    await React.act(async () => { FakeStream.last!.emit(kind, body); });
    await settle();
  };
  return {
    /** The bar's text, `null` when there is no bar. */
    bar: () => document.querySelector('[data-composer-stack] [data-running-commands]')?.textContent ?? null,
    command: () => document.querySelector('[data-running-commands] code')?.textContent ?? null,
    async live(...rows: Row[]) {
      for (const row of rows) await emit('event', { kind: 'event', missionId: 'm1', ...row });
    },
    missionEnds: () => emit('mission_complete', { kind: 'mission_complete', missionId: 'm1', status: 'terminated' }),
    async close() {
      await React.act(async () => { root.unmount(); });
      setLocale(locale);
      dom.window.close();
      for (const [key, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete (globalThis as Record<string, unknown>)[key];
      }
    },
  };
}

async function withChat(mission: Mission, run: (chat: Awaited<ReturnType<typeof openChat>>) => Promise<void>) {
  const chat = await openChat(mission);
  try { await run(chat); } finally { await chat.close(); }
}

test('a command in flight shows above the composer on its own, and leaves when it answers', async () => {
  await withChat({ turn_active: true, events: [userSays(1, 'run the tests')] }, async (chat) => {
    assert.equal(chat.bar(), null);
    await chat.live(agentCalls(2, 'Bash', SUITE));
    assert.match(chat.bar() ?? '', /Bash.*Run the test suite/);
    assert.equal(chat.command(), 'npm test');
    await chat.live(answers(3, 2, 'ok'));
    assert.equal(chat.bar(), null);
  });
});

test('a call that runs no command stays in the bubble', async () => {
  await withChat({ turn_active: true, events: [userSays(1, 'read it'), agentCalls(2, 'Read', { file_path: '/tmp/a.txt' })] }, async (chat) => { // portability: a made-up path inside a fixture
    assert.equal(chat.bar(), null);
  });
});

test('a background command keeps its line once the turn is over, until it ends', async () => {
  await withChat({ turn_active: false, events: IN_BACKGROUND }, async (chat) => {
    assert.match(chat.bar() ?? '', /Bash.*Run the test suite/);
    assert.equal(chat.command(), 'npm test');
    await chat.live(
      system(7, 'task_notification', { task_id: 'bg1', status: 'completed' }),
      system(8, 'background_tasks_changed', { tasks: [] }),
    );
    assert.equal(chat.bar(), null);
  });
});

test('a background command dies with its process', async () => {
  await withChat({ running: false, turn_active: false, events: IN_BACKGROUND }, async (chat) => {
    assert.equal(chat.bar(), null, 'a mission no process runs holds nothing');
  });
  await withChat({ turn_active: false, events: IN_BACKGROUND }, async (chat) => {
    assert.ok(chat.bar());
    await chat.missionEnds();
    assert.equal(chat.bar(), null);
  });
});
