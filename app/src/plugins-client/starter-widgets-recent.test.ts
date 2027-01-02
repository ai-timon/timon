/**
 * The Cockpit's recent-missions tile asks for the 12 conversations it shows,
 * not for a whole page, and keeps the daemon's order; one that waits for the
 * person goes first. A row opens its mission.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

function install(key: string, value: unknown) {
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

const NAMES = ['Alex', 'Sable', 'Cannelle', 'Indigo', 'Mousse', 'Prune'];
/** The daemon's page: latest activity first, as many rows as asked. */
const page = (limit: number) => Array.from({ length: limit }, (_, i) => ({
  id: `m-${String(i).padStart(3, '0')}`, agent_name: 'sable', started_at: 1_000_000 - i * 1000, mission: '', status: 'completed', running: false, project: null,
  title: `${NAMES[i % NAMES.length]} review ${i}`,
  conversation: {
    last_activity_at: 1_000_000 - i * 1000, state: 'idle', works: { total: 0, waiting: 0, working: 0, failed: 0 }, work_projects: [],
    waiting: i === 4 ? [{ mission_id: 'm-004', task_id: null, kind: 'question', since: 1, action_id: null }] : [],
  },
}));

test('the tile reads the 12 conversations it shows, what waits first, and opens the one clicked', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'MutationObserver', 'getComputedStyle', 'DocumentFragment', 'CustomEvent', 'localStorage', 'sessionStorage', 'requestAnimationFrame', 'cancelAnimationFrame'] as const) {
    install(key, (dom.window as unknown as Record<string, unknown>)[key]);
  }
  install('self', dom.window);
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const asked: string[] = [];
  install('fetch', async (input: string | URL) => {
    const url = String(input);
    if (!url.startsWith('/api/ui/missions')) return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
    asked.push(url);
    const limit = Number(new URL(url, 'http://localhost').searchParams.get('limit') ?? '200');
    return Response.json({ conversations: page(limit), next_cursor: 'more' });
  });
  const React = await import('react');
  install('React', React);
  const { createRoot } = await import('react-dom/client');
  const { setLocale } = await import('@/lib/i18n');
  setLocale('en');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { RecentMissions } = await import('./starter-widgets');
  const { waitUntil } = await import('@/lib/test-wait');
  const pushed: string[] = [];
  const router = { back() {}, forward() {}, refresh() {}, prefetch() {}, replace() {}, push(href: string) { pushed.push(href); } };
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const rows = () => Array.from(host.querySelectorAll<HTMLElement>('[data-mission-row]'));
  try {
    await React.act(async () => { root.render(React.createElement(AppRouterContext.Provider, { value: router as never }, React.createElement(RecentMissions))); });
    await waitUntil(React.act, () => rows().length > 0, 'the rows');
    assert.deepEqual([...new Set(asked)], ['/api/ui/missions/conversations?limit=12']);
    const ids = page(12).map((mission) => mission.id);
    assert.deepEqual(rows().map((row) => row.dataset.missionRow), ['m-004', ...ids.filter((id) => id !== 'm-004')]);
    await React.act(async () => { rows()[1]!.querySelector('button')!.click(); });
    assert.match(pushed[0] ?? '', /m-000/);
  } finally {
    await React.act(async () => { root.unmount(); });
    host.remove();
    dom.window.close();
  }
});
