/**
 * What became of the voice at its first replies of a call. "The sphere moves
 * and nothing is heard" has several causes that look the same from outside, and
 * the report of the end of a call adds up all of it. The first two replies are
 * measured alike: what differs between them is the fault, and nothing that
 * differs means the sound was lost after the page (system, speakers).
 */

export type ReplySound = {
  /** 1 for the first reply. */
  reply: number;
  /** Its start was heard, or only its words arrived. */
  by: 'sound' | 'words';
  /** Milliseconds since the call opened. */
  at: number;
  /** How long it was measured. */
  windowMs: number;
  /** Loudest level received, before the player: what moves the sphere. */
  received: number;
  /** Energy the player let out. None while `received` is not zero: the player is silent. */
  energy: number | null;
  /** How far the player's clock went. */
  clockMs: number;
  /** Not running, the sphere moves to the words and hears nothing. */
  context: 'running' | 'suspended' | 'other';
  /** Milliseconds since the call opened: the voice's track came, the player first ran with it. */
  attachedAt: number | null;
  playingAt: number | null;
};

/** What is measured here; the player knows the rest. */
export type MeasuredReply = Omit<ReplySound, 'attachedAt' | 'playingAt'>;

/** One look at the voice, cheap enough for every tick. */
export type VoiceNow = { level: number; spoke: boolean; clock: number; context: string };

/** A quiet voice in a call sits well above, the hiss of a silent link well below. */
const AUDIBLE_LEVEL = 0.01;
const WINDOW_MS = 1_500;
/** A pause this long ends a reply. */
const QUIET_MS = 1_500;
const REPLIES = 2;

export function traceReplies(opts: {
  now(): VoiceNow;
  /** Energy the player let out since the link opened. */
  energy(): Promise<number | null>;
  tell(sound: MeasuredReply): void;
  time?: () => number;
}): { tick(): void } {
  const time = opts.time ?? Date.now;
  const openedAt = time();
  let reply = 0;
  let quietSince: number | null = openedAt - QUIET_MS;
  let measured: { by: ReplySound['by']; from: number; clock: number; received: number; energy: Promise<number | null> } | null = null;

  return {
    tick() {
      if (reply >= REPLIES && !measured) return;
      const at = time();
      const { level, spoke, clock, context } = opts.now();
      const heard = level > AUDIBLE_LEVEL;
      if (measured) {
        const { by, from, energy } = measured;
        measured.received = Math.max(measured.received, level);
        if (at - from < WINDOW_MS) return;
        const sound = {
          reply, by, at: Math.round(from - openedAt), windowMs: Math.round(at - from),
          received: Math.round(measured.received * 1_000) / 1_000,
          clockMs: Math.max(0, Math.round((clock - measured.clock) * 1_000)),
          context: context === 'running' || context === 'suspended' ? context : 'other',
        } as const;
        measured = null;
        quietSince = null;
        void Promise.all([energy, opts.energy()]).then(([before, after]) => {
          opts.tell({ ...sound, energy: before === null || after === null ? null : Math.max(0, after - before) });
        });
        return;
      }
      if (!heard && !spoke) { quietSince ??= at; return; }
      const rested = quietSince !== null && at - quietSince >= QUIET_MS;
      quietSince = null;
      if (!rested) return;
      reply += 1;
      measured = { by: heard ? 'sound' : 'words', from: at, clock, received: level, energy: opts.energy() };
    },
  };
}
