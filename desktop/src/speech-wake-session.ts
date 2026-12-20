import { z } from 'zod';
import { DICTATION_SAMPLE_RATE, MAX_FEED_SAMPLES } from './speech-protocol.js';
import { sanitizeSamples } from './speech-session.js';

/**
 * The wake-word utility process (`speech-wake-worker.mts`), apart from the
 * native addon: its messages, parsed both ways, and the loop that feeds a
 * `Spotter`. One spotter per process, one listening at a time.
 */

const fileName = z.string().regex(/^[A-Za-z0-9._-]{1,120}$/).refine((name) => name !== '.' && name !== '..');

export const wakeInitSchema = z.strictObject({
  type: z.literal('init'),
  addonDir: z.string().min(1),
  modelDir: z.string().min(1),
  files: z.strictObject({ encoder: fileName, decoder: fileName, joiner: fileName, tokens: fileName, keywords: fileName }),
  threshold: z.number().gt(0).lt(1),
  sampleRate: z.literal(DICTATION_SAMPLE_RATE),
  numThreads: z.number().int().min(1).max(4),
});
export type WakeInit = z.infer<typeof wakeInitSchema>;

const listenId = z.string().uuid();
const samples = z.custom<Float32Array>(
  (value) => value instanceof Float32Array && value.length > 0 && value.length <= MAX_FEED_SAMPLES,
  'expected a Float32Array of 1 to 2 s of audio',
);

export const wakeInputSchema = z.discriminatedUnion('type', [
  wakeInitSchema,
  z.object({ type: z.literal('listen'), listenId }),
  z.object({ type: z.literal('feed'), listenId, samples }),
  z.object({ type: z.literal('end'), listenId }),
]);
export type WakeInput = z.infer<typeof wakeInputSchema>;

export const wakeOutputSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('init-failed'), message: z.string().max(2000) }),
  z.object({ type: z.literal('heard'), listenId }),
  z.object({ type: z.literal('error'), listenId, message: z.string().max(2000) }),
]);
export type WakeOutput = z.infer<typeof wakeOutputSchema>;

export interface Spotter {
  /** Feeds 16 kHz mono PCM; true when the keyword ended in it. */
  accept(samples: Float32Array): boolean;
  /** Forgets what was heard: a fresh listening starts from silence. */
  reset(): void;
}

/** After a detection, the same "Timon" is not reported twice. */
export const HEARD_COOLDOWN_MS = 1500;

export type WakeHandlerOptions = {
  makeSpotter: (init: WakeInit) => Spotter;
  send: (message: WakeOutput) => void;
  now?: () => number;
};

export function createWakeHandler(options: WakeHandlerOptions): (raw: unknown) => void {
  const now = options.now ?? Date.now;
  let spotter: Spotter | null = null;
  let current: string | null = null;
  let quietUntil = 0;
  return (raw) => {
    const parsed = wakeInputSchema.safeParse(raw);
    if (!parsed.success) return;
    const message = parsed.data;
    switch (message.type) {
      case 'init':
        if (spotter) return;
        try {
          spotter = options.makeSpotter(message);
          options.send({ type: 'ready' });
        } catch (error) {
          options.send({ type: 'init-failed', message: String((error as Error)?.message ?? error).slice(0, 2000) });
        }
        return;
      case 'listen':
        current = message.listenId;
        quietUntil = 0;
        spotter?.reset();
        return;
      case 'feed': {
        if (!spotter || message.listenId !== current) return;
        let heard: boolean;
        try {
          heard = spotter.accept(sanitizeSamples(message.samples));
        } catch (error) {
          options.send({ type: 'error', listenId: message.listenId, message: String((error as Error)?.message ?? error).slice(0, 500) });
          return;
        }
        if (heard && now() >= quietUntil) {
          quietUntil = now() + HEARD_COOLDOWN_MS;
          options.send({ type: 'heard', listenId: message.listenId });
        }
        return;
      }
      case 'end':
        if (message.listenId === current) current = null;
        return;
    }
  };
}
