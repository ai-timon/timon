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
  ask(userMessage: string, timeoutMs: number): Promise<string>;
  readonly alive: boolean;
  close(): void;
};

/** Asked at the call's start, so the provider is up before the first turn. */
export const WARM_UP = 'The call just opened. Answer only: LIVE_REPLY {"say": "", "work": null}';

/** A call silent this long gives its held process back. */
const IDLE_MS = 5 * 60_000;

export function dialogueSessions(deps: {
  /** Starts a held model in `cwd` (an empty folder of its own), or null when the provider cannot hold one. */
  hold: (system: string, cwd: string) => Promise<HeldModel | null>;
  once: (system: string, user: string) => Promise<string>;
  timeoutMs: number;
  idleMs?: number;
}) {
  type Entry = { held: Promise<HeldModel | null>; cwd: string; idle: ReturnType<typeof setTimeout> | null };
  const calls = new Map<string, Entry>();
  const idleMs = deps.idleMs ?? IDLE_MS;
  const end = (callId: string): void => {
    const entry = calls.get(callId);
    if (!entry) return;
    calls.delete(callId);
    if (entry.idle) clearTimeout(entry.idle);
    void entry.held.then((h) => h?.close()).finally(() => rmSync(entry.cwd, { recursive: true, force: true }));
  };
  const touch = (callId: string, entry: Entry): void => {
    if (entry.idle) clearTimeout(entry.idle);
    entry.idle = setTimeout(() => end(callId), idleMs);
    entry.idle.unref?.();
  };
  const warm = (callId: string, system: string): Entry => {
    const known = calls.get(callId);
    if (known) return known;
    const cwd = mkdtempSync(join(tmpdir(), 'timon-live-dialogue-'));
    const entry: Entry = { held: deps.hold(system, cwd).catch(() => null), cwd, idle: null };
    calls.set(callId, entry);
    touch(callId, entry);
    return entry;
  };
  return {
    warm: (callId: string, system: string): void => { warm(callId, system); },
    end,
    async think(system: string, user: string, callId: string): Promise<string> {
      const entry = warm(callId, system);
      touch(callId, entry);
      const held = await entry.held;
      if (held?.alive) {
        try { return await held.ask(user, deps.timeoutMs); } catch { /* the held process died: one one-shot instead */ }
      }
      return deps.once(system, user);
    },
    closeAll(): void { for (const id of [...calls.keys()]) end(id); },
    /** How many calls hold a model now. */
    get size(): number { return calls.size; },
  };
}
