/**
 * A turn stopped because its agent went silent (issue #793).
 *
 * The session driver only knows that nothing came for too long: it marks the
 * `result` with `idle_timeout` and `idle_ms`. `agent.ts` turns that mark into
 * one `idle_timeout` event of the mission's journal, and `wake.ts` warns the
 * pilot from it. Without the mark, the stop was a sentence in an error, which
 * nothing could act on.
 *
 * Pure: no database, no bus. Shared by the producers and their readers.
 */

export const IDLE_TIMEOUT = 'idle_timeout';

/** What a `result` says of the silence that ended its turn. */
export type IdleStop = { idle_ms: number | null };

/** Payload of the `idle_timeout` event. */
export type IdleTimeoutEvent = IdleStop & {
  type: typeof IDLE_TIMEOUT;
  /** Timon replays the turn on its own: the mission reports nothing yet. */
  retrying: boolean;
  /** The mission's previous turn ended the same way: its pilot already knows. */
  repeated: boolean;
};

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function silence(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** The silence that ended the turn of this `result`, or null when it ended any other way. */
export function idleStopOf(payload: unknown): IdleStop | null {
  const p = record(payload);
  return p?.idle_timeout === true ? { idle_ms: silence(p.idle_ms) } : null;
}

/** The event as read back from the bus, or null when it is not one. */
export function idleTimeoutEventOf(payload: unknown): IdleTimeoutEvent | null {
  const p = record(payload);
  if (p?.type !== IDLE_TIMEOUT) return null;
  return { type: IDLE_TIMEOUT, idle_ms: silence(p.idle_ms), retrying: p.retrying === true, repeated: p.repeated === true };
}

/** How long the agent said nothing, as the pilot reads it. */
export function silenceText(stop: IdleStop): string {
  if (stop.idle_ms === null) return 'for too long';
  const seconds = Math.max(1, Math.round(stop.idle_ms / 1000));
  return seconds < 60 ? `for ${seconds} s` : `for ${Math.round(seconds / 60)} min`;
}
