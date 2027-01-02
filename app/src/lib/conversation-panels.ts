/**
 * The lists of a conversation as contents of the island workspace
 * (`@timon/missions:<key>`). Kept apart from the panels, which load on demand:
 * the chat opens one without pulling it in.
 */

import { activateIslandTab, closeIslandTab, islandTabOf, islandTabsOnScreen, openInIsland, setIslandTabParams, type IslandBusSnapshot } from './island-bus';
import type { IslandParams } from './island-tree';

export type ConversationPanel = {
  /** Its key in the `@timon/missions` module, island and widget alike. */
  key: string;
  type: string;
  /** The part of the chat's place it takes when it opens beside it. */
  share: number;
};

const panel = (key: string, share: number): ConversationPanel => ({ key, type: `@timon/missions:${key}`, share });

/** A short list beside the conversation, which keeps most of the room: about 340 px on a 1440 px screen. */
export const PINNED_PANEL = panel('pinned-messages', 0.32);

/** Wider: two columns of pictures. */
export const GALLERY_PANEL = panel('gallery', 0.38);

const PANELS: readonly ConversationPanel[] = [PINNED_PANEL, GALLERY_PANEL];

// Same rule as a mission of `@timon/missions:chat` (`chat-island-params.ts`).
const MISSION = /^[A-Za-z0-9_.:-]{1,128}$/;

/**
 * `missionId: null` follows the conversation of the chat page, whichever it
 * shows. A chat in an island of its own names its conversation.
 */
export function parseConversationPanelParams(raw: unknown): IslandParams | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { missionId = null } = raw as Record<string, unknown>;
  if (missionId !== null && (typeof missionId !== 'string' || !MISSION.test(missionId))) return null;
  return { missionId };
}

const tabOf = ({ type }: ConversationPanel, bus: IslandBusSnapshot, missionId: string | null) =>
  islandTabOf(bus, type, (params) => params.missionId === missionId);

/** The panel of that conversation is open and in front. */
export function conversationPanelShown(which: ConversationPanel, bus: IslandBusSnapshot, missionId: string | null): boolean {
  const open = tabOf(which, bus, missionId);
  return open !== null && bus.front?.includes(open.id) === true;
}

/**
 * Opens the panel beside the chat, or in the island of another panel of that
 * conversation; brings it forward when another tab hides it, closes it when it is in front.
 */
export function toggleConversationPanel(which: ConversationPanel, bus: IslandBusSnapshot, missionId: string | null): void {
  const open = tabOf(which, bus, missionId);
  if (!open) {
    const beside = PANELS.map((other) => tabOf(other, bus, missionId)).find((tab) => tab !== null)?.id;
    openInIsland({ type: which.type, params: { missionId } }, { edge: bus.narrow ? 'center' : 'right', share: which.share, beside });
  }
  else if (conversationPanelShown(which, bus, missionId)) closeIslandTab(open.id);
  else activateIslandTab(open.id);
}

/** An island's chat moved to another conversation: the panels opened from it go with it. */
export function moveConversationPanels(from: string | null, to: string): void {
  if (from === null) return;
  for (const { type } of PANELS) {
    const open = islandTabsOnScreen().find((tab) => tab.content.type === type && tab.content.params.missionId === from);
    if (open) setIslandTabParams(open.id, { missionId: to });
  }
}
