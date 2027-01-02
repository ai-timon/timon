import assert from 'node:assert/strict';
import test from 'node:test';
import { PAGE_COLUMN_TYPE, WIDGET_CARD_TYPE, type IslandTab } from '@/lib/island-tree';
import { pluginPlacementId } from '@/components/widget-host/widget-catalog';
import { columnZoneOf } from '@/components/widget-host/column-widget';
import { WIDGET_ZONE_KEY, widgetZoneId } from '@/components/islands/widget-zone-island';
import type { WidgetLayout } from '@/components/widget-host/widget-layout';
import { hasChatMissionsWidget, MISSIONS_WIDGET_ID } from './chat-rails';

test('only a reachable Missions widget replaces the shortcut, including behind other tabs', () => {
  const column = pluginPlacementId('@timon/ui-layout', 'column');
  const zone = 'chat.left.widget';
  const rootZone = { id: zone, slot: zone, label: 'Left' };
  const columnZone = columnZoneOf(column, 'tab2');
  const placements = new Map<string, WidgetLayout>();
  function place(id: string, rail: string) {
    placements.set(id, { id, rail, rang: 0, hauteur: 300 });
  }
  function reachable(tabs: IslandTab[] = [], narrow = false) {
    return hasChatMissionsWidget({ zones: [rootZone], placement: (id) => placements.get(id), lent: new Set() }, tabs, narrow);
  }
  const card = (widget: string, empty = false): IslandTab => ({ id: 'card', content: { type: WIDGET_CARD_TYPE, params: { widget, empty } } });
  const widgetZone: IslandTab = { id: 'inactive', content: { type: `@timon/ui-layout:${WIDGET_ZONE_KEY}`, params: {} } };
  const pageColumn: IslandTab = { id: 'side', content: { type: PAGE_COLUMN_TYPE, params: { zone: 'detached' } } };

  assert.equal(reachable(), false);
  place(MISSIONS_WIDGET_ID, zone);
  assert.equal(reachable(), true, 'a placement in the page counts even when stacked with another widget');
  assert.equal(reachable([], true), false);
  place(MISSIONS_WIDGET_ID, 'detached');
  assert.equal(reachable([pageColumn]), true);
  place(MISSIONS_WIDGET_ID, widgetZoneId(widgetZone.id));
  assert.equal(reachable([widgetZone]), true);
  assert.equal(reachable(), false, 'closing the island can leave its widget placement saved');

  place(MISSIONS_WIDGET_ID, columnZone);
  assert.equal(reachable([card(column)]), true, 'any dash of a column in an island counts');
  place(column, widgetZoneId(widgetZone.id));
  assert.equal(reachable([widgetZone]), true, 'a column can itself stand behind an island tab');
  assert.equal(reachable(), false);
  placements.clear();
  assert.equal(reachable([card(MISSIONS_WIDGET_ID)]), true);
  assert.equal(reachable([card(MISSIONS_WIDGET_ID)], true), false);
  assert.equal(reachable([card(MISSIONS_WIDGET_ID, true)]), false);
  assert.equal(reachable([{ id: 'other', content: { type: 'other', params: { widget: MISSIONS_WIDGET_ID } } }]), false);
});

test('the composer opens an agent-scoped list above itself and closes it from the keyboard, outside and on selection', async () => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div><button id="outside">Outside</button>', { url: 'http://localhost/', pretendToBeVisual: true });
  const React = await import('react');
  const { window } = dom;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const queries: string[] = [];
  const missions = Array.from({ length: 16 }, (_, index) => ({
    id: `mission-${index}`, mission: `Test mission ${index}`, status: 'completed', running: false,
    started_at: 20 - index, ended_at: 30, agent_name: 'atlas.main', project: 'atlas',
    conversation: {
      last_activity_at: 20 - index, state: index === 1 ? 'working' : 'idle', works: { total: 0, waiting: 0, working: 0, failed: 0 }, work_projects: [],
      waiting: index === 5 ? [{ mission_id: 'child-of-5', task_id: null, kind: 'permission', since: 3, action_id: 'permission-1' }] : [],
    },
  }));
  const values = {
    window, self: window, document: window.document, Node: window.Node, Element: window.Element, navigator: window.navigator,
    HTMLElement: window.HTMLElement, localStorage: window.localStorage, React,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url: string) => {
      if (!url.startsWith('/api/ui/missions/conversations?')) return new Response('{}', { status: 404 });
      queries.push(url);
      return Response.json({ conversations: missions.slice(0, 15), next_cursor: 'more' });
    },
  };
  for (const [key, value] of Object.entries(values)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const { createRoot } = await import('react-dom/client');
  const { RecentMissionsButton } = await import('./recent-missions-button');
  const { waitUntil } = await import('@/lib/test-wait');
  const host = document.querySelector<HTMLElement>('#root')!;
  const root = createRoot(host);
  const composerRef = { current: host };
  host.getBoundingClientRect = () => new window.DOMRect(20, 480, 320, 100);
  const picked: [string, string | null | undefined][] = [];
  const render = (available: boolean) => React.act(async () => root.render(available ? React.createElement(RecentMissionsButton, {
    agent: 'atlas.main', missionId: null, thinking: false, onPick: (id, permId) => picked.push([id, permId]),
    composerRef, className: 'shortcut',
  }) : null));
  const trigger = () => host.querySelector<HTMLButtonElement>('.shortcut')!;
  const panel = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label="Missions"]');
  const click = (button: HTMLElement) => React.act(async () => button.click());

  try {
    await render(true);
    assert.deepEqual(queries, [], 'history is only read once the list opens');
    assert.equal(trigger().title, trigger().getAttribute('aria-label'));
    await click(trigger());
    assert.equal(panel()?.dataset.side, 'above');
    assert.equal(panel()?.style.bottom, `${window.innerHeight - 480 + 6}px`);
    assert.equal(document.activeElement, panel());
    await React.act(async () => { panel()?.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    assert.equal(panel(), null);
    assert.equal(document.activeElement, trigger());

    await click(trigger());
    await React.act(async () => { document.querySelector('#outside')!.dispatchEvent(new window.Event('pointerdown', { bubbles: true })); });
    assert.equal(panel(), null);

    await click(trigger());
    await waitUntil(React.act, () => panel()?.querySelectorAll('[data-mission-row]').length === 15, 'the 15 mission rows');
    assert.ok(queries.length > 0);
    assert.ok(queries.every((query) => query === '/api/ui/missions/conversations?limit=15&agent=atlas.main'));
    assert.deepEqual(Array.from(panel()!.querySelectorAll('[data-mission-row]'), (row) => row.getAttribute('data-mission-row')), ['mission-5', ...missions.slice(0, 15).map(({ id }) => id).filter((id) => id !== 'mission-5')], 'what waits comes first');
    assert.match(panel()!.querySelector('[data-mission-row="mission-1"]')!.textContent ?? '', /Working/);
    await click(panel()!.querySelector<HTMLElement>('[data-mission-row="mission-5"] button')!);
    assert.deepEqual(picked, [['child-of-5', 'permission-1']]);
    assert.equal(panel(), null);

    await click(trigger());
    await render(false);
    assert.equal(panel(), null, 'adding the widget while the popup is open removes both controls');
    assert.ok(!trigger());
    await render(true);
    assert.ok(trigger());
  } finally {
    await React.act(async () => root.unmount());
    window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
