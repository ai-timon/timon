/**
 * The pinned messages panel: what its list shows, what a click and the cross do, and what
 * it says with nothing to list. And which conversation it opens on.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { announceIslandWorkspace, publishIslandTabs, type IslandWorkspaceHandle } from '@/lib/island-bus';
import { conversationPanelShown, moveConversationPanels, parseConversationPanelParams, PINNED_PANEL, toggleConversationPanel } from '@/lib/conversation-panels';
import type { ChatRailValue } from '@/components/chat/chat-rails';
import { HOST_ROUTE, type IslandContent, type IslandParams, type IslandTab } from '@/lib/island-tree';

const PINNED_MESSAGES_ISLAND_TYPE = '@timon/missions:pinned-messages';
const togglePinnedMessages = toggleConversationPanel.bind(null, PINNED_PANEL);
const pinnedMessagesShown = conversationPanelShown.bind(null, PINNED_PANEL);

const env = makeEnv();

async function makeEnv() {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  const install = (key: string, value: unknown) => {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const key of [
    'window', 'self', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'NodeFilter', 'DocumentFragment',
    'MutationObserver', 'CustomEvent', 'Event', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
  ] as const) install(key, dom.window[key]);
  install('EventSource', class { close() {} addEventListener() {} removeEventListener() {} });
  install('IS_REACT_ACT_ENVIRONMENT', true);
  const React = await import('react');
  install('React', React);
  return { React, install };
}

type Served = { status?: number; pins?: unknown[] };
const AGENT_PIN = { event_id: 12, role: 'agent', timestamp: 1_000, text: 'From **60 euros**.\n\nBelow, it costs 6 euros.', pinned_at: 3 };
const HUMAN_PIN = { event_id: 7, role: 'user', timestamp: 500, text: 'Keep a white background, no *animation*.', pinned_at: 2 };

let withdraw = () => {};
afterEach(() => { withdraw(); withdraw = () => {}; });

function workspace(tabs: IslandTab[], narrow = false) {
  const opened: { content: IslandContent; edge: string }[] = [];
  const shares: (number | undefined)[] = [];
  const activated: string[] = [];
  const closed: string[] = [];
  const moved: { tab: string; params: IslandParams }[] = [];
  const handle: IslandWorkspaceHandle = {
    open: (content, edge, _pinned, share) => { opened.push({ content, edge }); shares.push(share); return true; },
    setParams: (tab, params) => { moved.push({ tab, params }); return true; },
    activate: (tab) => { activated.push(tab); },
    close: (tab) => { closed.push(tab); },
  };
  withdraw = announceIslandWorkspace(handle);
  publishIslandTabs(handle, tabs, narrow);
  return { opened, shares, activated, closed, moved };
}

/** As the island of `params`, or as a card (`params: null`) of a page whose chat shows `page` (`null`: no chat). */
async function paint(served: Served, params: IslandParams | null = { missionId: 'm1' }, page: string | null = null) {
  const { React, install } = await env;
  const calls: string[] = [];
  /** The conversations whose pins were read, in order. */
  const reads: string[] = [];
  install('fetch', async (url: string) => {
    if (url.endsWith('/message-pins')) {
      calls.push('read');
      reads.push(/missions\/([^/]+)\//.exec(url)![1]!);
      if (served.status) return new Response('{}', { status: served.status });
      return Response.json({ agent_name: 'sable.main', owner: { id: 'u1', name: 'Alex', avatar_url: null }, pins: served.pins ?? [] });
    }
    const change = /\/messages\/(\d+)\/(pin|unpin)$/.exec(url);
    if (change) {
      calls.push(`${change[2]} ${change[1]}`);
      served.pins = served.pins?.filter((pin) => (pin as typeof AGENT_PIN).event_id !== Number(change[1]));
      return Response.json({ ok: true });
    }
    return Response.json({ agents: [{ name: 'sable.main', display_name: 'Sable' }] });
  });
  const { forgetAllChatMissions } = await import('@/lib/chat-mission-cache');
  forgetAllChatMissions();
  const { setLocale } = await import('@/lib/i18n');
  setLocale('en');
  const { IslandContentContext } = await import('@/components/islands/island-content');
  const { ChatRailProvider } = await import('@/components/chat/chat-rails');
  const { PinnedMessages } = await import('./pinned-messages');
  const { markConversationShown } = await import('@/lib/load-priority');
  markConversationShown();
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  const settle = async () => {
    for (let i = 0; i < 4; i++) await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
  };
  const island = params && {
    islandId: 'i', tabId: 't', type: PINNED_MESSAGES_ISLAND_TYPE, params, setParams() {}, setTitle() {}, close() {}, focused: true, active: true, primary: true,
  };
  const showPage = async (mission: string | null) => {
    await React.act(async () => {
      root.render(React.createElement(ChatRailProvider, {
        value: mission === null ? null : { currentMissionId: mission } as ChatRailValue, info: null,
        children: React.createElement(IslandContentContext.Provider, { value: island }, React.createElement(PinnedMessages)),
      }));
    });
    await settle();
  };
  await showPage(page);
  return {
    calls,
    reads,
    /** The chat of the page moves to another conversation. */
    showPage,
    text: () => document.body.textContent ?? '',
    rows: () => Array.from(document.querySelectorAll('li')).map((li) => li.textContent ?? ''),
    click: async (button: Element | null | undefined) => {
      assert.ok(button, 'the button is there');
      await React.act(async () => { (button as HTMLButtonElement).click(); });
      await settle();
    },
    done: async () => { await React.act(async () => { root.unmount(); }); },
  };
}

test('the list keeps the daemon\'s order and shows who said it and the words as read', async () => {
  const panel = await paint({ pins: [AGENT_PIN, HUMAN_PIN] });
  try {
    const [first, second] = panel.rows();
    assert.match(first!, /^Sable.*From 60 euros\.\s+Below, it costs 6 euros\.$/s);
    assert.match(second!, /^Alex.*Keep a white background, no \*animation\*\.$/, 'a person writes plain text');
  } finally { await panel.done(); }
});

test('the cross unpins, and the empty list says what it is for', async () => {
  const panel = await paint({ pins: [AGENT_PIN] });
  try {
    await panel.click(document.querySelector('li button[aria-label="Unpin"]'));
    assert.deepEqual(panel.calls, ['read', 'unpin 12', 'read']);
    assert.deepEqual(panel.rows(), []);
    assert.match(panel.text(), /Pin a message to find it here in one click\./);
  } finally { await panel.done(); }
});

test('unpinned from the keyboard, the focus goes to the next cross, then the previous one, then the panel', async () => {
  const pins = [AGENT_PIN, HUMAN_PIN, { ...HUMAN_PIN, event_id: 3 }];
  const panel = await paint({ pins });
  const crosses = () => Array.from(document.querySelectorAll<HTMLElement>('li button[aria-label="Unpin"]'));
  try {
    crosses()[1]!.focus();
    await panel.click(crosses()[1]);
    assert.equal(crosses().length, 2);
    assert.equal(document.activeElement, crosses()[1], 'the row that took its place');
    await panel.click(crosses()[1]);
    assert.equal(document.activeElement, crosses()[0], 'none after it: the one before');
    await panel.click(crosses()[0]);
    assert.match(document.activeElement!.textContent!, /^Pin a message to find it here/, 'an empty list: the panel');
  } finally { await panel.done(); }
});

test('a picture sent alone is named, and words follow their own direction', async () => {
  const panel = await paint({ pins: [{ ...HUMAN_PIN, text: '' }, AGENT_PIN] });
  try {
    assert.match(panel.rows()[0]!, /^Alex.*Image$/);
    assert.equal(document.querySelectorAll('li [dir="auto"]').length, 2);
  } finally { await panel.done(); }
});

test('the open panel follows the page to another conversation; the one of an island\'s chat keeps its own', async () => {
  const served: Served = { pins: [AGENT_PIN] };
  const ofPage = await paint(served, { missionId: null }, 'm1');
  try {
    served.pins = [HUMAN_PIN];
    await ofPage.showPage('m2');
    assert.deepEqual(ofPage.reads, ['m1', 'm2']);
    assert.match(ofPage.rows().join(), /^Alex/);
  } finally { await ofPage.done(); }

  const ofIsland = await paint({ pins: [AGENT_PIN] }, { missionId: 'm3' }, 'm1');
  try {
    await ofIsland.showPage('m2');
    assert.deepEqual(ofIsland.reads, ['m3']);
    await ofIsland.click(document.querySelector('li button'));
  } finally { await ofIsland.done(); }

  // Beside the page's panel, the button of that island opens one of its own.
  const pagePanel: IslandTab = { id: 'pinned', content: { type: PINNED_MESSAGES_ISLAND_TYPE, params: { missionId: null } } };
  const { opened, closed } = workspace([pagePanel]);
  togglePinnedMessages({ present: true, narrow: false, tabs: [pagePanel], front: ['pinned'] }, 'm3');
  assert.deepEqual(opened.map(({ content }) => content.params), [{ missionId: 'm3' }]);
  assert.deepEqual(closed, []);
});

test('a conversation whose pins are refused says so; a failed read can be tried again', async () => {
  const refused = await paint({ status: 404 });
  try { assert.match(refused.text(), /You cannot pin messages in this conversation\./); } finally { await refused.done(); }
  const served: Served = { status: 500 };
  const failed = await paint(served);
  try {
    assert.match(failed.text(), /Could not load the pinned messages\./);
    delete served.status;
    served.pins = [AGENT_PIN];
    await failed.click(document.querySelector('button'));
    assert.equal(failed.rows().length, 1);
  } finally { await failed.done(); }
});

test('a click asks for the message and brings its chat forward, opening it again if it was closed', async () => {
  const chatTab: IslandTab = { id: 'chat', content: { type: '@timon/missions:chat', params: { agent: 'sable.main', missionId: 'm1', fresh: false } } };
  const shown = workspace([chatTab]);
  const first = await paint({ pins: [AGENT_PIN] });
  try {
    await first.click(document.querySelector('li button'));
    assert.deepEqual(shown.activated, ['chat']);
    assert.deepEqual(shown.opened, []);
  } finally { await first.done(); }

  withdraw();
  const closed = workspace([]);
  const second = await paint({ pins: [AGENT_PIN] });
  try {
    await second.click(document.querySelector('li button'));
    assert.deepEqual(closed.opened, [{ content: chatTab.content, edge: 'left' }]);
  } finally { await second.done(); }
});

test('the button opens the panel beside the chat, as a tab on a phone; brings it forward when hidden; closes it when in front', () => {
  const page: IslandTab = { id: 'page', content: { type: HOST_ROUTE, params: {} } };
  const content = { type: PINNED_MESSAGES_ISLAND_TYPE, params: { missionId: null } };
  const wide = workspace([page]);
  const bus = { present: true, narrow: false, tabs: [page], front: ['page'] };
  togglePinnedMessages(bus, null);
  togglePinnedMessages({ ...bus, narrow: true }, null);
  assert.deepEqual(wide.opened, [{ content, edge: 'right' }, { content, edge: 'center' }]);
  assert.ok(wide.shares[0]! < 0.5, 'the conversation keeps most of the room');
  assert.equal(pinnedMessagesShown(bus, null), false);

  const hidden = { ...bus, tabs: [page, { id: 'pinned', content }] };
  assert.equal(pinnedMessagesShown(hidden, null), false);
  togglePinnedMessages(hidden, null);
  assert.deepEqual([wide.activated, wide.closed], [['pinned'], []]);

  const shown = { ...hidden, front: ['page', 'pinned'] };
  assert.equal(pinnedMessagesShown(shown, null), true);
  assert.equal(pinnedMessagesShown(shown, 'm1'), false, 'the panel of another conversation');
  togglePinnedMessages(shown, null);
  assert.deepEqual([wide.activated, wide.closed], [['pinned'], ['pinned']]);
  assert.equal(wide.opened.length, 2);
});

test('as a card, the list is the one of the conversation on screen; a page without one says so', async () => {
  const page: IslandTab = { id: 'page', content: { type: HOST_ROUTE, params: {} } };
  const { activated } = workspace([page]);
  const card = await paint({ pins: [AGENT_PIN] }, null, 'm1');
  try {
    assert.equal(card.rows().length, 1);
    await card.click(document.querySelector('li button'));
    assert.deepEqual(activated, ['page']);
  } finally { await card.done(); }

  // A card in an island of its own has params, none of which is a conversation.
  const alone = await paint({ pins: [AGENT_PIN] }, { widget: 'plugin:@timon/missions:pinned-messages' });
  try {
    assert.equal(alone.text(), 'Open a conversation to see its pinned messages here.');
    assert.deepEqual(alone.calls, []);
  } finally { await alone.done(); }
});

test('the panel of an island\'s chat follows it to another conversation; the page\'s is left alone', () => {
  const tabs: IslandTab[] = [
    { id: 'page-pinned', content: { type: PINNED_MESSAGES_ISLAND_TYPE, params: { missionId: null } } },
    { id: 'pinned', content: { type: PINNED_MESSAGES_ISLAND_TYPE, params: { missionId: 'm1' } } },
  ];
  const { moved } = workspace(tabs);
  moveConversationPanels(null, 'm2');
  moveConversationPanels('m9', 'm2');
  moveConversationPanels('m1', 'm2');
  assert.deepEqual(moved, [{ tab: 'pinned', params: { missionId: 'm2' } }]);
});

test('params: a conversation id, or null for the page\'s', () => {
  assert.deepEqual(parseConversationPanelParams({}), { missionId: null });
  assert.deepEqual(parseConversationPanelParams({ missionId: 'm-1' }), { missionId: 'm-1' });
  for (const bad of [null, 'm1', { missionId: '../x' }, { missionId: 3 }, { missionId: 'a'.repeat(129) }]) {
    assert.equal(parseConversationPanelParams(bad), null);
  }
});
