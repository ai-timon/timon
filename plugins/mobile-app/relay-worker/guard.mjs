// The machine's memory: ephemeral keys and requests already seen. Nothing is written to disk.
import { fail, random } from './bytes.mjs'
import { newPrekey } from './index.mjs'

export const TIMES = Object.freeze({
  prekeyRenew: 5 * 60_000,
  prekeyGrace: 60_000,
  remember: 15 * 60_000,
  retryFor: 10 * 60_000, // phone side
})
const MAX_SEEN_PER_PHONE = 5000
const MAX_KEPT_BODY = 64 * 1024
const SAFE = new Set(['GET'])

export class HostGuard {
  /** `now`: monotonic clock (`performance.now`), unaffected by a change of the system time. */
  constructor(host, now = () => performance.now()) {
    this.host = host
    this.now = now
    this.boot = random(16)
    this.keys = []
    this.seen = new Map()
  }

  /** Keys accepted now, newest first. Wipes the old ones. */
  prekeys() {
    const now = this.now()
    if (!this.keys.length || now - this.keys[0].born >= TIMES.prekeyRenew) {
      this.keys.unshift({ ...newPrekey(this.host, this.boot), born: now })
    }
    this.keys = this.keys.filter((k) => {
      const live = now - k.born < TIMES.prekeyRenew + TIMES.prekeyGrace
      if (!live) k.privateKey.fill(0)
      return live
    })
    return this.keys
  }

  record() { return this.prekeys()[0].record }

  /**
   * Call only once per opened request, before acting.
   *  - `run`: first time, execute then call `done(outcome)`;
   *  - `wait`: the same one is in progress;
   *  - `again`: already executed, return the known result without redoing anything.
   */
  begin(call) {
    const now = this.now()
    let mine = this.seen.get(call.phone)
    if (!mine) this.seen.set(call.phone, mine = new Map())
    for (const [id, entry] of mine) {
      if (now - entry.born < TIMES.remember) break // arrival order: the rest is more recent
      if (entry.state !== 'running') mine.delete(id)
    }
    const known = mine.get(call.req)
    if (known) {
      if (known.digest !== call.digest) fail('request_id_reused')
      if (SAFE.has(call.method)) fail('replayed')
      return known.state === 'running' ? { action: 'wait' } : { action: 'again', outcome: known.outcome }
    }
    // Refuse rather than forget: forgetting would reopen the door to replay.
    if (mine.size >= MAX_SEEN_PER_PHONE) fail('too_many_requests')
    const entry = { digest: call.digest, born: now, state: 'running', outcome: null }
    mine.set(call.req, entry)
    return {
      action: 'run',
      done(outcome) {
        entry.state = 'done'
        const body = outcome?.body
        entry.outcome = body && body.length > MAX_KEPT_BODY ? { ...outcome, body: null, bodyDropped: true } : outcome
      },
    }
  }

  forget(phone) { this.seen.delete(phone) }
}
