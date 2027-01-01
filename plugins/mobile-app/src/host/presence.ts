/**
 * Presence of the app's web sessions only: the phones connected to Timon by its
 * address, without the relay. No pairing key is created. Two identical models,
 * even on a single account, can be connected at the same time.
 */
import { createHash, randomUUID } from 'node:crypto';
import type { Router } from 'express';
import type { Context } from '../timon.js';
import { isRecord } from './terminal.js';

const TTL = 120_000;
const MAX_PER_ACCOUNT = 20;

export interface PresentPhone {
  id: string;
  name: string;
  seen: number;
}
/** The current account's phones, without the sessions another list already shows. */
export type PresenceList = (represented?: ReadonlySet<string>) => PresentPhone[];

export function sessionKey(owner: string, cookie: string): string {
  return createHash('sha256').update(JSON.stringify([owner, cookie])).digest('hex');
}

/** Timon's own session cookie (`timon_session=...`), without the others the request carries. */
export function sessionCookie(header: string | undefined): string | undefined {
  return header?.split(';').map((c) => c.trim()).find((c) => /^timon_session=[^;\s]+$/.test(c));
}

export function registerPresence(router: Pick<Router, 'post'>, ctx: Pick<Context, 'user' | 'caller'>): PresenceList {
  const sessions = new Map<string, PresentPhone & { owner: string }>();

  function prune(): void {
    const cutoff = Date.now() - TTL;
    for (const [key, phone] of sessions) if (phone.seen <= cutoff) sessions.delete(key);
  }

  router.post('/presence', (req, res) => {
    res.setHeader('cache-control', 'no-store');
    const owner = ctx.user()?.id;
    const cookie = sessionCookie(req.headers.cookie);
    if (!owner || ctx.caller()?.kind !== 'person' || !cookie || req.headers.authorization) {
      res.status(403).json({ error: 'session_required' });
      return;
    }

    // No cookie kept in memory, and no fingerprint sent to the browser.
    const key = sessionKey(owner, cookie);
    prune();
    const body: unknown = req.body;
    const { remove, name }: Record<string, unknown> = isRecord(body) ? body : {};
    if (remove === true) {
      sessions.delete(key);
    } else {
      if (typeof name !== 'string' || !name.trim() || name.length > 64 || /[\p{Cc}\p{Cf}]/u.test(name)) {
        res.status(400).json({ error: 'name_invalid' });
        return;
      }
      const last = sessions.get(key);
      if (!last && [...sessions.values()].filter((p) => p.owner === owner).length >= MAX_PER_ACCOUNT) {
        res.status(429).json({ error: 'too_many_phones' });
        return;
      }
      sessions.set(key, { owner, id: last?.id ?? randomUUID(), name: name.trim(), seen: Date.now() });
    }
    res.json({ ok: true });
  });

  return (represented = new Set()) => {
    prune();
    const owner = ctx.user()?.id;
    return [...sessions]
      .filter(([key, p]) => p.owner === owner && !represented.has(key))
      .map(([, { id, name, seen }]) => ({ id, name, seen }));
  };
}
