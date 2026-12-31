import assert from 'node:assert/strict';
import test from 'node:test';
import type { Capabilities } from './capabilities';

/**
 * The daemon replaces the widget catalog with each publication: the chat's
 * cards, registered only while /chat is on screen, must be in it from every
 * page, or a card tiled there reads as unknown to the agents.
 */
const caps = (widgets?: string[]): Capabilities => ({
  edition: 'expert',
  profile: 'host',
  capabilities: [],
  modules: [],
  ui: { hidden: [], home: '/' },
  kernel: true,
  developer: { unsignedPlugins: false },
  ...(widgets ? { surfaces: { pages: ['/chat'], widgets, nav: [], plugins: [], themes: [], layouts: [] } } : {}),
});

const CARD_IDS = ['plugin:@timon/missions:Missions', 'plugin:@timon/missions:agent-todos', 'plugin:@timon/missions:mission'];

test('the chat cards are published from a page that does not register them', async () => {
  const { withChatRailCards } = await import('../components/chat/chat-rail-cards');
  const entries = withChatRailCards([], caps());
  assert.deepEqual(entries.map((e) => e.id), CARD_IDS);
  assert.ok(entries.every((e) => e.title && e.pluginId === '@timon/missions'));
});

test('a registered card is not published twice, and a refused one not at all', async () => {
  const { withChatRailCards } = await import('../components/chat/chat-rail-cards');
  const all = withChatRailCards([], caps());
  assert.deepEqual(withChatRailCards(all, caps()).map((e) => e.id), CARD_IDS);
  assert.deepEqual(withChatRailCards([], caps([])), []);
});
