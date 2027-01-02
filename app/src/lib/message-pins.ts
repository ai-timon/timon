'use client';

/**
 * The messages a person pinned in a conversation, kept by the daemon per
 * account (`GET /api/missions/:id/message-pins`). One copy per conversation,
 * shared by the button under each message and the "Pinned" panel: a pin set in
 * one shows in the other.
 *
 * A conversation whose pins were never read, or that the daemon refuses (read
 * through a share), has none to offer: no button under its messages.
 */

import { toast } from 'sonner';
import type { MissionOwner } from '@/components/chat/chat-types';
import { parseMissionOwner } from '@/components/chat/human-speaker';
import { conversationStore } from './conversation-store';
import { t } from './i18n';

export type PinnedMessage = {
  eventId: number;
  role: 'agent' | 'user';
  /** When it was said. */
  at: number;
  /** Its opening, as stored: Markdown for an agent's. */
  text: string;
};

export type MessagePins = {
  agent: string;
  /** Who writes the human side of the conversation. */
  owner: MissionOwner | null;
  /** The most recent pin first. */
  pins: readonly PinnedMessage[];
};

function parsePins(body: unknown): MessagePins | null {
  const { agent_name: agent, owner, pins } = (body ?? {}) as Record<string, unknown>;
  if (typeof agent !== 'string' || !Array.isArray(pins)) return null;
  return {
    agent,
    owner: parseMissionOwner(owner),
    pins: pins.flatMap((raw: unknown): PinnedMessage[] => {
      const { event_id: eventId, role, timestamp, text } = (raw ?? {}) as Record<string, unknown>;
      if (typeof eventId !== 'number' || typeof timestamp !== 'number' || typeof text !== 'string') return [];
      return [{ eventId, role: role === 'agent' ? 'agent' : 'user', at: timestamp, text }];
    }),
  };
}

export const { load: loadMessagePins, use: useMessagePins } = conversationStore('message-pins', parsePins);

/** Pins (`true`) or unpins (`false`) a message for the signed-in person, and says so when it could not. */
export async function setMessagePinned(missionId: string, eventId: number, pinned: boolean): Promise<void> {
  const r = await fetch(`/api/ui/missions/${encodeURIComponent(missionId)}/messages/${eventId}/${pinned ? 'pin' : 'unpin'}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  }).catch(() => null);
  if (!r?.ok) toast.error(t(pinned ? 'pinnedMessages.pinFailed' : 'pinnedMessages.unpinFailed'));
  // Refused or unanswered, what is on screen may be wrong too: the message is gone, or the answer alone was lost.
  await loadMessagePins(missionId);
}
