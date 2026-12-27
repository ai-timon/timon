/**
 * The chime of a call that opens. It says the call was taken, and it gives
 * speakers in standby something loud enough to wake up on: they swallow the
 * start of the first sound, which would otherwise be the first reply.
 */

/** Three rising notes that ring together, in Hz and seconds. */
const NOTES = [[523.25, 0], [659.26, 0.14], [783.99, 0.28]] as const;
const LENGTH_S = 1.1;
const ATTACK_S = 0.02;
/** Each note: heard across a room, below the voice even when the three add up. */
const LEVEL = 0.12;
/** An exponential ramp cannot reach zero. */
const SILENCE = 0.0001;
/** The last of it in the room, once the device has played it. */
const TAIL_MS = 150;
/** A context that does not run plays nothing and says nothing of it. */
const GIVE_UP_MS = 2_500;

/**
 * Plays it on the default output, where the voice goes too. Settles once it is
 * no longer heard, and never rejects: a call does without it.
 */
export function playChime(context: AudioContext): Promise<void> {
  return new Promise((resolve) => {
    let out: GainNode | null = null;
    const done = () => {
      clearTimeout(limit);
      // Still waiting for its context, it would sound in the middle of the call.
      out?.disconnect();
      resolve();
    };
    const limit = setTimeout(done, GIVE_UP_MS);
    try {
      out = context.createGain();
      out.connect(context.destination);
      const from = context.currentTime;
      const until = from + LENGTH_S;
      let ringing = NOTES.length;
      for (const [pitch, after] of NOTES) {
        const note = context.createOscillator();
        const shape = context.createGain();
        note.frequency.value = pitch;
        shape.gain.setValueAtTime(SILENCE, from + after);
        shape.gain.exponentialRampToValueAtTime(LEVEL, from + after + ATTACK_S);
        shape.gain.exponentialRampToValueAtTime(SILENCE, until);
        note.connect(shape).connect(out);
        note.onended = () => {
          ringing -= 1;
          // Rendered, not heard yet: a Bluetooth speaker is a fraction of a second behind.
          if (ringing === 0) setTimeout(done, TAIL_MS + (context.outputLatency || 0) * 1_000);
        };
        note.start(from + after);
        note.stop(until);
      }
    } catch {
      done();
    }
  });
}
