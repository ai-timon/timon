'use client';

/**
 * "Show me that message", asked from outside the conversation (its pinned
 * messages, its gallery). Kept until a chat showing that conversation answers
 * it: the chat may not be mounted yet, an island unmounts the tab it does not show.
 */

import { useSyncExternalStore } from 'react';

/** `image`: the one it is asked for, which the thread may show under a later message of the turn. */
export type MessageReveal = { missionId: string; eventId: number; image?: string };

let asked: MessageReveal | null = null;
const listeners = new Set<() => void>();

function publish(next: MessageReveal | null): void {
  asked = next;
  for (const listener of listeners) listener();
}

export function askMessageReveal(missionId: string, eventId: number, image?: string): void {
  publish({ missionId, eventId, image });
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

type Bubble = {
  eventId?: number;
  tools?: readonly { eventId?: number }[];
  media?: readonly { eventId?: number }[];
};

/**
 * The events of the calls and the images of a bubble, besides the one it is
 * answered by (`eventId`). A bubble without words has only these, and is
 * neither pinned nor replied to.
 */
export function eventsHeldBy({ tools = [], media = [] }: Bubble): number[] {
  return [...new Set([...tools, ...media].flatMap(({ eventId }) => eventId ?? []))];
}

export function showsEvent(bubble: Bubble, eventId: number): boolean {
  return bubble.eventId === eventId || eventsHeldBy(bubble).includes(eventId);
}
