/**
 * The missions list on a page of its own, in front of a daemon that answers
 * what the test says. The list reads everything itself: a test describes the
 * daemon's state, makes the gestures a person makes, and looks at the rows.
 */
import { waitUntil } from '../../lib/test-wait';
import type { ConversationRow, GroupContent, MissionGroupLink, MissionGroupRow, MissionWait, WorkRow } from '@/lib/mission-list';
import type { MissionRail } from './mission-rail';

export const ME = { id: 'u-me', email: 'me@example.com', name: 'Me', is_superadmin: false, avatar_url: null };
export const NOW = Date.now();
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

type Call = { method: string; url: string; body: unknown };
type Page = { conversations: ConversationRow[]; next_cursor?: string | null; waiting_conversations?: ConversationRow[]; pinned_conversations?: ConversationRow[] };

export type Daemon = {
  calls: Call[];
  /** By cursor; '' is the first page. */
  pages: Record<string, Page>;
  /** Every conversation the daemon keeps, paged as it does; takes the place of `pages`. */
  kept: ConversationRow[] | null;
  routines: ConversationRow[];
  groups: { groups: MissionGroupRow[]; memberships: Record<string, MissionGroupLink[]>; failing?: string[] };
  contents: Record<string, Partial<GroupContent>>;
  works: Record<string, WorkRow[]>;
  archived: object[];
  found: object[];
  layout: unknown;
  /** Status of a request, by the end of its path; 200 otherwise. */
  refuse: Record<string, number>;
};

export function daemon(state: Partial<Daemon> = {}): Daemon {
  return {
    calls: [], pages: { '': { conversations: [] } }, kept: null, routines: [], groups: { groups: [], memberships: {} },
    contents: {}, works: {}, archived: [], found: [], layout: null, refuse: {}, ...state,
  };
}

type RowState = Partial<Omit<ConversationRow, 'conversation'>> & {
  at?: number;
  state?: ConversationRow['conversation']['state'];
  works?: Partial<ConversationRow['conversation']['works']>;
  waiting?: MissionWait[];
};

export function conversation(id: string, title: string, { at = NOW, state = 'idle', works = {}, waiting = [], ...rest }: RowState = {}): ConversationRow {
  return {
    id, mission: title, title, status: 'completed', running: false, started_at: at, ended_at: null, agent_name: 'demo.main', origin: 'user', project: 'demo',
    owner: { id: ME.id, name: ME.name, avatar_url: null }, ...rest,
    conversation: { last_activity_at: at, state, works: { total: 0, waiting: 0, working: 0, failed: 0, ...works }, work_projects: [], waiting },
  };
}

export const wait = (mission_id: string, since = NOW - HOUR, kind: MissionWait['kind'] = 'permission'): MissionWait =>
  ({ mission_id, task_id: null, kind, since, action_id: `card-${mission_id}` });

export function work(id: string, title: string, state: WorkRow['state'], more: Partial<WorkRow> = {}): WorkRow {
  return { id, kind: 'task', title, project: 'demo', state, waiting: [], last_activity_at: NOW, step: null, missions: [{ id }], mission: conversation(id, title), ...more };
}

export function group(id: string, title: string, more: Partial<MissionGroupRow> = {}): MissionGroupRow {
  return { id, plugin: 'jobs', title, project: 'demo', progress: { done: 1, total: 4 }, note: null, closed_at: null, assignable: true, missions: 1, working: 0, waiting: [], last_activity_at: NOW, ...more };
}

function install(key: string, value: unknown): void {
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

let server = daemon();

function answer(method: string, url: URL): Response {
  const path = url.pathname;
  const refused = Object.entries(server.refuse).find(([end]) => path.endsWith(end));
  if (refused) return json({ error: 'refused' }, refused[1]);
  const query = url.searchParams;
  if (path === '/api/ui/auth/me') return json({ user: ME });
  if (path === '/api/ui/missions/conversations') {
    if (query.get('origin') === 'routine') return json({ conversations: server.routines, next_cursor: null });
    const page = server.kept ? pageOf(server.kept, Number(query.get('limit')), query.get('before')) : server.pages[query.get('before') ?? ''] ?? { conversations: [] };
    const agent = query.get('agent');
    return json(agent ? { ...page, conversations: page.conversations.filter((row) => row.agent_name === agent) } : page);
  }
  if (path === '/api/ui/missions/groups') return json(server.groups);
  if (path === '/api/ui/missions/groups/works') return json({ conversations: [], works: [], truncated: false, ...server.contents[query.get('group') ?? ''] });
  const works = /^\/api\/ui\/missions\/([^/]+)\/works$/.exec(path);
  if (works) return json({ works: server.works[works[1] ?? ''] ?? [], next_cursor: null });
  if (path === '/api/ui/missions/find') return json({ results: server.found, indexing: false, next: null });
  if (path === '/api/ui/missions/days') return json({ days: [] });
  if (path === '/api/ui/missions' && query.get('archived') === 'only') return json({ missions: server.archived });
  if (path.endsWith('/fork')) return json({ missionId: 'm-fork', summary: 's', cached: false });
  if (path.startsWith('/api/ui/prefs/dismissed-notices') && method === 'GET') return json({ dismissed: [] });
  if (path.startsWith('/api/ui/layout')) return method === 'GET' ? json({ layout: server.layout, updatedAt: 1 }) : json({ ok: true, updatedAt: 2 });
  const gesture = /^\/api\/ui\/missions\/([^/]+)\/(archive|purge|pin|unpin)$/.exec(path);
  if (gesture && method === 'POST') apply(gesture[1] ?? '', gesture[2] ?? '');
  return method === 'GET' ? json({}, 404) : json({ ok: true });
}

/** One page as `GET /api/missions/conversations` gives it; the rows are kept in the order of the list. */
function pageOf(kept: readonly ConversationRow[], limit: number, before: string | null): Page {
  const listed = kept.filter((row) => !row.archived && (before === null || row.conversation.last_activity_at < Number(before)));
  const conversations = listed.slice(0, limit);
  const next_cursor = listed.length > limit ? String(conversations.at(-1)!.conversation.last_activity_at) : null;
  if (before !== null) return { conversations, next_cursor };
  const elsewhere = kept.filter((row) => !conversations.includes(row));
  const waits = (row: ConversationRow) => row.conversation.waiting.length > 0;
  return {
    conversations, next_cursor,
    waiting_conversations: elsewhere.filter(waits),
    pinned_conversations: elsewhere.filter((row) => !waits(row) && !row.archived && row.pinned_at != null),
  };
}

/** What the next read must answer once the daemon took a gesture. */
function apply(id: string, gesture: string): void {
  server.kept &&= server.kept.flatMap((row) => {
    if (row.id !== id) return [row];
    if (gesture === 'purge') return [];
    return [gesture === 'archive' ? { ...row, archived: true, pinned_at: null } : { ...row, pinned_at: gesture === 'pin' ? NOW : null }];
  });
  for (const page of Object.values(server.pages)) {
    page.conversations = page.conversations.flatMap((row) => {
      if (row.id !== id) return [row];
      if (gesture === 'archive' || gesture === 'purge') return [];
      return [{ ...row, pinned_at: gesture === 'pin' ? NOW : null }];
    });
  }
}

/** Node's own, which the one of the page replaces: `Stream` takes no other. */
const StreamEvent = Event;

/** The daemon's stream: nothing arrives but what a test emits. */
class Stream extends EventTarget {
  static readonly CLOSED = 2;
  static current: Stream | null = null;
  readyState = 1;
  constructor() { super(); Stream.current = this; }
  close(): void { this.readyState = Stream.CLOSED; }
}

async function setupDom() {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  for (const key of [
    'window', 'self', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'Element', 'Node', 'NodeFilter',
    'DocumentFragment', 'MutationObserver', 'CustomEvent', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'getComputedStyle',
    'requestAnimationFrame', 'cancelAnimationFrame', 'localStorage', 'sessionStorage',
  ] as const) install(key, key === 'self' ? dom.window : (dom.window as unknown as Record<string, unknown>)[key]);
  install('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  install('EventSource', Stream);
  install('IS_REACT_ACT_ENVIRONMENT', true);
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  install('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const method = (init?.method ?? 'GET').toUpperCase();
    server.calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null });
    return answer(method, new URL(url, 'http://localhost'));
  });
  return dom;
}
let domReady: ReturnType<typeof setupDom> | null = null;

export async function openRail(state: Daemon, props: Partial<Parameters<typeof MissionRail>[0]> = {}) {
  server = state;
  const dom = await (domReady ??= setupDom());
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { setLocale } = await import('@/lib/i18n');
  setLocale('en');
  const { forgetStoredLayouts } = await import('@/hooks/use-stored-layout');
  forgetStoredLayouts();
  const { MissionRail: Rail } = await import('./mission-rail');

  const picked: { id: string; card: string | null }[] = [];
  const seen = { reloads: 0, news: 0 };
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await React.act(async () => {
    root.render(React.createElement(Rail, {
      agentId: 'demo.main', project: 'demo', currentMissionId: null,
      onPick: (id, card) => { picked.push({ id, card: card ?? null }); },
      onNew: () => { seen.news += 1; },
      onMissionsChanged: () => { seen.reloads += 1; },
      ...props,
    }));
  });
  const until = (condition: () => boolean, what: string) => waitUntil(React.act, condition, what);
  const all = (selector: string, within: ParentNode = host) => Array.from(within.querySelectorAll<HTMLElement>(selector));
  const section = (name: string) => host.querySelector<HTMLElement>(`[data-missions-section="${name}"]`);
  const row = (id: string, where?: string) => host.querySelector<HTMLElement>(`[data-mission-row="${id}"]${where ? `[data-mission-section="${where}"]` : ''}`);
  const items = () => all('[role="menuitem"], [role="menuitemcheckbox"]', document);
  const item = (label: string) => items().find((node) => node.textContent?.trim().startsWith(label));
  const click = async (node: Element | null | undefined) => {
    if (!node) throw new Error('nothing to click');
    await React.act(async () => { (node as HTMLElement).click(); });
  };
  return {
    dom, React, host, until, all, section, row, items, item, click, picked, seen, calls: state.calls,
    /** Rows of the whole list, as `section:id`. */
    order: () => all('[data-mission-row]').map((node) => `${node.dataset.missionSection}:${node.dataset.missionRow}`),
    sections: () => all('[data-missions-section]').map((node) => node.dataset.missionsSection),
    asked: (end: string) => state.calls.filter((call) => new URL(call.url, 'http://localhost').pathname.endsWith(end)),
    async menu(id: string) {
      await until(() => !!row(id), `the row ${id}`);
      await React.act(async () => {
        row(id)!.dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      });
      await until(() => items().length > 0, `the menu of ${id}`);
    },
    /** The daemon says something on its stream. */
    async emit(type: string, data: object) {
      const event = Object.assign(new StreamEvent(type), { data: JSON.stringify(data) });
      await React.act(async () => { Stream.current?.dispatchEvent(event); });
    },
    /** Types a name in the field open in `line`, and confirms it. */
    async name(line: () => ParentNode | null, text: string) {
      const field = () => line()?.querySelector('input') ?? null;
      await until(() => !!field(), 'the field of the name');
      await React.act(async () => {
        Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(field(), text);
        field()!.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      });
      await React.act(async () => { field()!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    },
    async filter() {
      const trigger = host.querySelector<HTMLButtonElement>('button[aria-label="Filter missions"]')!;
      await React.act(async () => {
        trigger.focus();
        trigger.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      });
      await until(() => !!document.querySelector('[data-mission-view="archives"]'), 'the filter menu');
    },
    async closeFilter() {
      await React.act(async () => {
        document.querySelector('[data-mission-view]')!.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      });
      await until(() => !document.querySelector('[data-mission-view]'), 'the filter menu to close');
    },
    async type(text: string) {
      const input = host.querySelector<HTMLInputElement>('input[type="search"]')!;
      const set = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!;
      await React.act(async () => {
        set.call(input, text);
        input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      });
    },
    async close() {
      await React.act(async () => { root.unmount(); });
      host.remove();
    },
  };
}
