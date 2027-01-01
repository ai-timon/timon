/**
 * The pinned messages of a conversation as a content of the island workspace
 * (`@timon/missions:pinned-messages`). Kept apart from the panel, which loads
 * on demand: the chat opens it without pulling it in.
 */

import { activateIslandTab, islandTabOf, islandTabsOnScreen, openInIsland, setIslandTabParams, type IslandBusSnapshot } from './island-bus';
import type { IslandParams } from './island-tree';

export const PINNED_MESSAGES_ISLAND_KEY = 'pinned-messages';
export const PINNED_MESSAGES_ISLAND_TYPE = `@timon/missions:${PINNED_MESSAGES_ISLAND_KEY}`;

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

/** Opens the panel beside the chat, or shows the one already open. */
export function openPinnedMessages(bus: IslandBusSnapshot, missionId: string | null): void {
  const open = islandTabOf(bus, PINNED_MESSAGES_ISLAND_TYPE, (params) => params.missionId === missionId);
  if (open) activateIslandTab(open.id);
  else openInIsland({ type: PINNED_MESSAGES_ISLAND_TYPE, params: { missionId } }, { edge: bus.narrow ? 'center' : 'right' });
}

/** An island's chat moved to another conversation: the panel opened from it goes with it. */
export function movePinnedMessages(from: string | null, to: string): void {
  if (from === null) return;
  const open = islandTabsOnScreen().find((tab) => tab.content.type === PINNED_MESSAGES_ISLAND_TYPE && tab.content.params.missionId === from);
  if (open) setIslandTabParams(open.id, { missionId: to });
}
