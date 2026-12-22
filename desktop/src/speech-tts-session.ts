import { sanitizeSamples } from './speech-session.js';
import { ttsInputSchema, type TtsInit, type TtsOutput, type TtsPiece } from './speech-tts-protocol.js';

/**
 * The synthesis utility process apart from the native addon: one engine per
 * process, one piece of text at a time, in the order they came.
 */

export interface Synthesizer {
  readonly sampleRate: number;
  generate(piece: Pick<TtsPiece, 'text' | 'language' | 'speaker'>): Float32Array;
}

export type TtsHandlerOptions = {
  makeSynthesizer: (init: TtsInit) => Synthesizer;
  send: (message: TtsOutput) => void;
};

const SILENCE = 0.004;
/** Kept before the first sound: a soft consonant ("s", "f") starts under the threshold. */
const LEAD_MS = 40;
const TAIL_MS = 80;
const EDGE_FADE_MS = 5;

/**
 * The voice without the silence the model puts around it (about half a second
 * before the first word, as much after the last), then `pauseMs` of silence.
 * Null when there is no voice in it.
 */
export function trimmed(samples: Float32Array, sampleRate: number, pauseMs: number): Float32Array | null {
  const at = (ms: number): number => Math.round((ms * sampleRate) / 1000);
  let from = 0;
  let to = samples.length;
  while (from < to && Math.abs(samples[from] as number) < SILENCE) from += 1;
  while (to > from && Math.abs(samples[to - 1] as number) < SILENCE) to -= 1;
  if (from === to) return null;
  from = Math.max(0, from - at(LEAD_MS));
  to = Math.min(samples.length, to + at(TAIL_MS));
  const out = new Float32Array(to - from + at(pauseMs));
  out.set(samples.subarray(from, to));
  // Both cuts fall in near silence; a short fade keeps them from clicking all the same.
  const fade = Math.min(at(EDGE_FADE_MS), (to - from) >> 1);
  for (let i = 0; i < fade; i += 1) {
    out[i] = (out[i] as number) * (i / fade);
    out[to - from - 1 - i] = (out[to - from - 1 - i] as number) * (i / fade);
  }
  return out;
}

const messageOf = (error: unknown): string => String((error as Error)?.message ?? error).slice(0, 500);

export function createTtsHandler(options: TtsHandlerOptions): (raw: unknown) => void {
  let engine: Synthesizer | null = null;
  return (raw) => {
    const parsed = ttsInputSchema.safeParse(raw);
    if (!parsed.success) return;
    const message = parsed.data;
    if (message.type === 'init') {
      if (engine) return;
      try {
        const made = options.makeSynthesizer(message);
        // The first synthesis is the slowest: spent here, before anyone waits for it.
        made.generate({ text: 'Timon.', language: 'en', speaker: 0 });
        engine = made;
        options.send({ type: 'ready' });
      } catch (error) {
        options.send({ type: 'init-failed', message: messageOf(error) });
      }
      return;
    }
    const { id, index } = message;
    try {
      if (!engine) throw new Error('no voice is loaded');
      const said = sanitizeSamples(engine.generate(message));
      // Nothing the voice can pronounce (another script): a pause in its place, and the answer goes on.
      const samples = said.length === 0
        ? new Float32Array(Math.max(1, Math.round((message.pauseMs * engine.sampleRate) / 1000)))
        : trimmed(said, engine.sampleRate, message.pauseMs);
      if (!samples) throw new Error('the voice said nothing');
      options.send({ type: 'audio', id, index, samples, sampleRate: engine.sampleRate });
    } catch (error) {
      options.send({ type: 'failed', id, index, message: messageOf(error) });
    }
  };
}
