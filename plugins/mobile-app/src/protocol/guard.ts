/** The machine's memory: ephemeral keys and requests already seen. Nothing is written to disk. */
import { DOMAINS, VERSION, b64, fail, hash, newAgreementKey, random, sign, tagged } from './bytes.js';
import type { Bytes, SigningKey } from './bytes.js';

export const TIMES = Object.freeze({
  prekeyRenew: 5 * 60_000,
  prekeyGrace: 60_000,
  remember: 15 * 60_000,
  retryFor: 10 * 60_000, // phone side
});
const MAX_SEEN_PER_PHONE = 5000;
/** A longer answer is not kept: its replay says the action was done, without its content. */
export const MAX_KEPT_BODY = 64 * 1024;
/** All phones together. Without it, 20 phones of 5,000 answers could hold gigabytes. */
export const MAX_KEPT_TOTAL = 16 * 1024 * 1024;

// ---- Machine's ephemeral key -------------------------------------------------

export const hostIdOf = (publicKey: Uint8Array): Bytes => hash(tagged(DOMAINS.hostId, publicKey));
export const prekeyIdOf = (publicKey: Uint8Array): Bytes => hash(publicKey).slice(0, 16);

/** What the relay hands to a phone. */
export interface PrekeyRecord {
  v: number;
  hk: string;
  epk: string;
  boot: string;
  sig: string;
}

export interface Prekey {
  id: Bytes;
  boot: Bytes;
  publicKey: Bytes;
  privateKey: Bytes;
  record: PrekeyRecord;
}

/** @param boot 16 bytes drawn when the plugin starts. */
export function newPrekey(host: SigningKey, boot: Bytes, scalar?: Uint8Array): Prekey {
  const pair = newAgreementKey(scalar);
  return {
    id: prekeyIdOf(pair.publicKey),
    boot,
    publicKey: pair.publicKey,
    privateKey: pair.privateKey,
    record: {
      v: VERSION,
      hk: b64(host.publicKey),
      epk: b64(pair.publicKey),
      boot: b64(boot),
      sig: b64(sign(tagged(DOMAINS.prekey, hostIdOf(host.publicKey), boot, pair.publicKey), host.privateKey)),
    },
  };
}

// ---- Requests already seen ----------------------------------------------------

/** The result of an executed request, as it is given again to a phone that lost the answer. */
export interface Outcome {
  status: number;
  type?: string;
  body?: Uint8Array | null;
  /** The answer existed but is no longer held here. */
  bodyDropped?: boolean;
}

export type Turn =
  | { action: 'run'; done(outcome: Outcome): void }
  | { action: 'wait' }
  | { action: 'again'; outcome: Outcome };

interface Seen {
  digest: string;
  born: number;
  outcome: Outcome | null;
}

export class HostGuard {
  readonly boot = random(16);
  private keys: Array<Prekey & { born: number }> = [];
  private readonly seen = new Map<string, Map<string, Seen>>();
  /** Entries whose answer is held, oldest first, and the bytes they hold together. */
  private readonly holding = new Set<Seen>();
  private held = 0;

  /** `now`: monotonic clock (`performance.now`), unaffected by a change of the system time. */
  constructor(private readonly host: SigningKey, private readonly now: () => number = () => performance.now()) {}

  /** Keys accepted now, newest first. Wipes the old ones. */
  prekeys(): Prekey[] {
    const now = this.now();
    const newest = this.keys[0];
    if (!newest || now - newest.born >= TIMES.prekeyRenew) {
      this.keys.unshift({ ...newPrekey(this.host, this.boot), born: now });
    }
    this.keys = this.keys.filter((k) => {
      const live = now - k.born < TIMES.prekeyRenew + TIMES.prekeyGrace;
      if (!live) k.privateKey.fill(0);
      return live;
    });
    return this.keys;
  }

  record(): PrekeyRecord {
    const [newest] = this.prekeys();
    return newest ? newest.record : fail('prekey_unknown');
  }

  /**
   * Call only once per opened request, before acting.
   *  - `run`: first time, execute then call `done(outcome)`;
   *  - `wait`: the same one is in progress;
   *  - `again`: already executed, return the known result without redoing anything.
   */
  begin(call: { phone: string; req: string; digest: string; method: string }): Turn {
    const now = this.now();
    let mine = this.seen.get(call.phone);
    if (!mine) this.seen.set(call.phone, (mine = new Map()));
    for (const [id, entry] of mine) {
      if (now - entry.born < TIMES.remember) break; // arrival order: the rest is more recent
      if (entry.outcome) {
        this.release(entry);
        mine.delete(id);
      }
    }
    const known = mine.get(call.req);
    if (known) {
      if (known.digest !== call.digest) fail('request_id_reused');
      if (call.method === 'GET') fail('replayed');
      return known.outcome ? { action: 'again', outcome: known.outcome } : { action: 'wait' };
    }
    // Refuse rather than forget: forgetting would reopen the door to replay.
    if (mine.size >= MAX_SEEN_PER_PHONE) fail('too_many_requests');
    const entry: Seen = { digest: call.digest, born: now, outcome: null };
    mine.set(call.req, entry);
    const list = mine;
    return {
      action: 'run',
      done: (outcome) => {
        entry.outcome = outcome;
        const size = outcome.body?.length ?? 0;
        if (size > MAX_KEPT_BODY) this.drop(entry);
        // A phone forgotten meanwhile has no list any more: nothing would release this answer.
        else if (size && this.seen.get(call.phone) === list) this.hold(entry, size);
      },
    };
  }

  forget(phone: string): void {
    for (const entry of this.seen.get(phone)?.values() ?? []) this.release(entry);
    this.seen.delete(phone);
  }

  /** Over the limit, the oldest answers go. Their requests stay known, so they are never executed twice. */
  private hold(entry: Seen, size: number): void {
    this.holding.add(entry);
    this.held += size;
    for (const oldest of this.holding) {
      if (this.held <= MAX_KEPT_TOTAL) break;
      this.release(oldest);
      this.drop(oldest);
    }
  }

  private release(entry: Seen): void {
    if (this.holding.delete(entry)) this.held -= entry.outcome?.body?.length ?? 0;
  }

  private drop(entry: Seen): void {
    if (entry.outcome) entry.outcome = { ...entry.outcome, body: null, bodyDropped: true };
  }
}
