'use client';

/**
 * What the daemon holds about a conversation (its pinned messages), read at
 * `GET /api/missions/:id/<path>`: one copy per conversation, shared by every
 * place that shows it and dropped with the account it was read for.
 */

import { useSyncExternalStore } from 'react';
import { chatCacheEpoch } from './chat-mission-cache';

/** `refused`: not for this account. `failed`: not read, worth another try. */
export type Read<T> = T | 'refused' | 'failed';

/** `epoch`: the account it was read for (`chatCacheEpoch`). */
type Held<T> = { epoch: number; read: number; state: Read<T> | null };

export type ConversationStore<T> = {
  /** Reads it again; the answer to the latest read wins. */
  load(missionId: string): Promise<void>;
  /** `null` while nobody read it. */
  use(missionId: string | null): Read<T> | null;
};

/** `parse`: the answer's body, `null` when it cannot be read. */
export function conversationStore<T extends object>(path: string, parse: (body: unknown) => T | null): ConversationStore<T> {
  const held = new Map<string, Held<T>>();
  const listeners = new Set<() => void>();

  const current = (missionId: string | null): Read<T> | null => {
    const entry = missionId === null ? undefined : held.get(missionId);
    return entry && entry.epoch === chatCacheEpoch() ? entry.state : null;
  };
  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };

  return {
    async load(missionId) {
      const epoch = chatCacheEpoch();
      const read = (held.get(missionId)?.read ?? 0) + 1;
      held.set(missionId, { epoch, read, state: current(missionId) });
      let state: Read<T> = 'failed';
      try {
        const r = await fetch(`/api/ui/missions/${encodeURIComponent(missionId)}/${path}`, { cache: 'no-store' });
        if (r.ok) state = parse(await r.json()) ?? 'failed';
        else if (r.status === 403 || r.status === 404) state = 'refused';
      } catch { /* unreachable: `failed` */ }
      const entry = held.get(missionId);
      if (!entry || entry.read !== read || epoch !== chatCacheEpoch()) return;
      // A failed refresh keeps what is on screen.
      if (state === 'failed' && entry.state !== null && entry.state !== 'refused') state = entry.state;
      held.set(missionId, { epoch, read, state });
      for (const listener of listeners) listener();
    },
    use: (missionId) => useSyncExternalStore(subscribe, () => current(missionId), () => null),
  };
}
