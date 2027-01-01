/**
 * The pinned messages of a conversation as a content of the island workspace
 * (`@timon/missions:pinned-messages`). Kept apart from the panel, which loads
 * on demand: the chat opens it without pulling it in.
 */

import { activateIslandTab, closeIslandTab, islandTabOf, islandTabsOnScreen, openInIsland, setIslandTabParams, type IslandBusSnapshot } from './island-bus';
import type { IslandParams } from './island-tree';

export const PINNED_MESSAGES_ISLAND_KEY = 'pinned-messages';
export const PINNED_MESSAGES_ISLAND_TYPE = `@timon/missions:${PINNED_MESSAGES_ISLAND_KEY}`;

/** A short list beside the conversation, which keeps most of the room: about 340 px on a 1440 px screen. */
const PANEL_SHARE = 0.32;

// Same rule as a mission of `@timon/missions:chat` (`chat-island-params.ts`).
const MISSION = /^[A-Za-z0-9_.:-]{1,128}$/;

/**
 * `missionId: null` follows the conversation of the chat page, whichever it
 * shows. A chat in an island of its own names its conversation.
 */
export function parsePinnedMessagesParams(raw: unknown): IslandParams | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { missionId = null } = raw as Record<string, unknown>;
  if (missionId !== null && (typeof missionId !== 'string' || !MISSION.test(missionId))) return null;
  return { missionId };
}

const panelOf = (bus: IslandBusSnapshot, missionId: string | null) =>
  islandTabOf(bus, PINNED_MESSAGES_ISLAND_TYPE, (params) => params.missionId === missionId);

/** The panel of that conversation is open and in front. */
export function pinnedMessagesShown(bus: IslandBusSnapshot, missionId: string | null): boolean {
  const open = panelOf(bus, missionId);
  return open !== null && bus.front?.includes(open.id) === true;
}

/** Opens the panel beside the chat, brings it forward when another tab hides it, closes it when it is in front. */
export function togglePinnedMessages(bus: IslandBusSnapshot, missionId: string | null): void {
  const open = panelOf(bus, missionId);
  if (!open) openInIsland({ type: PINNED_MESSAGES_ISLAND_TYPE, params: { missionId } }, { edge: bus.narrow ? 'center' : 'right', share: PANEL_SHARE });
  else if (pinnedMessagesShown(bus, missionId)) closeIslandTab(open.id);
  else activateIslandTab(open.id);
}

/** An island's chat moved to another conversation: the panel opened from it goes with it. */
export function movePinnedMessages(from: string | null, to: string): void {
  if (from === null) return;
  const open = islandTabsOnScreen().find((tab) => tab.content.type === PINNED_MESSAGES_ISLAND_TYPE && tab.content.params.missionId === from);
  if (open) setIslandTabParams(open.id, { missionId: to });
}
