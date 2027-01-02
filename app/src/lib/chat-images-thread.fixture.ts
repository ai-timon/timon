/**
 * The real chat on a fake daemon, for the tests of the images in its thread:
 * the events as they are stored, and what the thread shows of them.
 */
import { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import type { ToolCallsMode } from '@/components/chat/chat-appearance';
import { forgetAllChatMissions } from './chat-mission-cache';

afterEach(() => forgetAllChatMissions());

type Row = { id: number; type: string; timestamp: number; payload: Record<string, unknown> };
export type Step = Omit<Row, 'id' | 'timestamp'>;
export const step = (type: string, payload: Record<string, unknown>, rowType = type): Step => ({ type: rowType, payload: { type, ...payload } });
export const user = (text: string) => step('user', { message: { content: text } });
export const says = (text: string) => step('assistant', { message: { content: [{ type: 'text', text }] } });
export const thinks = (thinking: string) => step('assistant', { message: { content: [{ type: 'thinking', thinking }] } });
export const calls = (id: string, name: string) => step('assistant', { message: { content: [{ type: 'tool_use', id, name, input: { caption: `Call ${id}` } }] } });
export const answers = (id: string) => step('user', { message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });
export const file = (n: number) => `aaaaaaaa-bbbb-4ccc-8ddd-${String(n).padStart(12, '0')}.png`;
export const media = (n: number) => step('media', { file: file(n), kind: 'image', mime: 'image/png', source: 'file', caption: `Image ${n}` });
/** One `chat_show_media` call as it is stored: the call, its image while it runs, its answer. */
export const shows = (n: number): Step[] => [calls(`show-${n}`, 'mcp__timon__chat_show_media'), media(n), answers(`show-${n}`)];
export const rows = (steps: Step[], first = 1): Row[] => steps.map((s, i) => ({ ...s, id: first + i, timestamp: (first + i) * 10 }));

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

export async function openChat(events: Row[], { toolCalls, plugin, older, idle }: Options = {}) {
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

export type Chat = Awaited<ReturnType<typeof openChat>>;

/** The same events replayed after a reload, then received one by one. */
export async function bothWays(steps: Step[], check: (chat: Chat, how: string) => void, options?: Options) {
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

export const ASK = user('Show me the four screens');
