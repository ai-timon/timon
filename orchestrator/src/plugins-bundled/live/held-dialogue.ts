/**
 * The dialogue model of each open call, held between turns: a provider that
 * keeps its process alive starts once per call instead of once per turn (its
 * start is most of a spoken answer's wait). A provider that cannot, or a held
 * process that died, falls back to one one-shot per turn. A call's model goes
 * with the call, or after a long silence.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** What a held model offers: the shape of `summary.ts`'s `HeldOneShot`. */
export type HeldModel = {
  ask(userMessage: string, timeoutMs: number, onText?: (soFar: string) => void): Promise<string>;
  readonly alive: boolean;
  close(): void;
};

/** Asked at the call's start, so the provider is up before the first turn. */
export const WARM_UP = 'The call just opened. Answer only: LIVE_REPLY {"standby": false, "wait": true, "say": "", "work": null}';

/** A call silent this long gives its held process back. */
const IDLE_MS = 5 * 60_000;

export function dialogueSessions(deps: {
  /** Starts a held model in `cwd` (an empty folder of its own), or null when the provider cannot hold one. */
  hold: (system: string, cwd: string) => Promise<HeldModel | null>;
  once: (system: string, user: string) => Promise<string>;
  timeoutMs: number;
  idleMs?: number;
}) {
  /** `ended`: its call ended (not a mere silence), so its turn still under way gets no one-shot. */
  type Entry = { held: Promise<HeldModel | null>; cwd: string; idle: ReturnType<typeof setTimeout> | null; ended: boolean };
  const calls = new Map<string, Entry>();
  // Calls ended lately: a turn racing the end gets a one-shot, never a held model nobody would end.
  const ended = new Set<string>();
  const ENDED_KEPT = 200;
  const idleMs = deps.idleMs ?? IDLE_MS;
  /** Gives the held model back; the call itself may go on (a long silence) and hold a new one later. */
  const release = (callId: string): void => {
    const entry = calls.get(callId);
    if (!entry) return;
    calls.delete(callId);
    if (entry.idle) clearTimeout(entry.idle);
    void entry.held.then((h) => h?.close()).finally(() => rmSync(entry.cwd, { recursive: true, force: true }));
  };
  /** The call is over (hung up, superseded, erased): its model goes, and a late turn holds none. */
  const end = (callId: string): void => {
    ended.add(callId);
    if (ended.size > ENDED_KEPT) ended.delete(ended.values().next().value!);
    const entry = calls.get(callId);
    if (entry) entry.ended = true;
    release(callId);
  };
  const touch = (callId: string, entry: Entry): void => {
    if (entry.idle) clearTimeout(entry.idle);
    entry.idle = setTimeout(() => release(callId), idleMs);
    entry.idle.unref?.();
  };
  const warm = (callId: string, system: string): Entry => {
    const known = calls.get(callId);
    if (known) return known;
    const cwd = mkdtempSync(join(tmpdir(), 'timon-live-dialogue-'));
    const entry: Entry = { held: deps.hold(system, cwd).catch(() => null), cwd, idle: null, ended: false };
    calls.set(callId, entry);
    touch(callId, entry);
    return entry;
  };
  return {
    // A call warmed again after its erased words were forgotten starts afresh.
    warm: (callId: string, system: string): void => { ended.delete(callId); warm(callId, system); },
    end,
    async think(system: string, user: string, callId: string, onText?: (soFar: string) => void): Promise<string> {
      if (ended.has(callId)) return deps.once(system, user);
      const entry = warm(callId, system);
      touch(callId, entry);
      const held = await entry.held;
      if (held?.alive) {
        try { return await held.ask(user, deps.timeoutMs, onText); } catch { /* the held process died: one one-shot instead */ }
      }
      // A call that ended meanwhile (hung up, erased) gets no one-shot: nobody waits for that answer.
      if (entry.ended || ended.has(callId)) throw new Error('the call ended during the turn');
      return deps.once(system, user);
    },
    closeAll(): void { for (const id of [...calls.keys()]) release(id); },
    /** How many calls hold a model now. */
    get size(): number { return calls.size; },
  };
}
