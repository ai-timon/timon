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

import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import type { MissionOwner } from '@/components/chat/chat-types';
import { parseMissionOwner } from '@/components/chat/human-speaker';
import { chatCacheEpoch } from './chat-mission-cache';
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

/** `refused`: this account has no pins in that conversation. `failed`: not read, worth another try. */
export type MessagePinsState = MessagePins | 'refused' | 'failed';

/** `epoch`: the account it was read for (`chatCacheEpoch`). */
type Held = { epoch: number; read: number; state: MessagePinsState | null };

const held = new Map<string, Held>();
const listeners = new Set<() => void>();

function current(missionId: string | null): MessagePinsState | null {
  const entry = missionId === null ? undefined : held.get(missionId);
  return entry && entry.epoch === chatCacheEpoch() ? entry.state : null;
}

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

/** Reads the pins of a conversation again; the answer to the latest read wins. */
export async function loadMessagePins(missionId: string): Promise<void> {
  const epoch = chatCacheEpoch();
  const read = (held.get(missionId)?.read ?? 0) + 1;
  held.set(missionId, { epoch, read, state: current(missionId) });
  let state: MessagePinsState = 'failed';
  try {
    const r = await fetch(`/api/ui/missions/${encodeURIComponent(missionId)}/message-pins`, { cache: 'no-store' });
    if (r.ok) state = parsePins(await r.json()) ?? 'failed';
    else if (r.status === 403 || r.status === 404) state = 'refused';
  } catch { /* unreachable: `failed` */ }
  const entry = held.get(missionId);
  if (!entry || entry.read !== read || epoch !== chatCacheEpoch()) return;
  // A failed refresh keeps what is on screen.
  if (state === 'failed' && entry.state !== null && entry.state !== 'refused') state = entry.state;
  held.set(missionId, { epoch, read, state });
  for (const listener of listeners) listener();
}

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

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The pins of a conversation, `null` while nobody read them. */
export function useMessagePins(missionId: string | null): MessagePinsState | null {
  return useSyncExternalStore(subscribe, () => current(missionId), () => null);
}
