'use client';

/**
 * "Show me that message", asked from outside the conversation (its pinned
 * messages). Kept until a chat showing that conversation answers it: the chat
 * may not be mounted yet, an island unmounts the tab it does not show.
 */

import { useSyncExternalStore } from 'react';

export type MessageReveal = { missionId: string; eventId: number };

let asked: MessageReveal | null = null;
const listeners = new Set<() => void>();

function publish(next: MessageReveal | null): void {
  asked = next;
  for (const listener of listeners) listener();
}

export function askMessageReveal(missionId: string, eventId: number): void {
  publish({ missionId, eventId });
}

/** The chat answered `reveal`; a request made since stays. */
export function settleMessageReveal(reveal: MessageReveal): void {
  if (asked === reveal) publish(null);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useMessageReveal(): MessageReveal | null {
  return useSyncExternalStore(subscribe, () => asked, () => null);
}
