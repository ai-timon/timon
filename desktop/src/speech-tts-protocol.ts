import { z } from 'zod';
import { VOICE_FAMILIES, voiceFileName } from './speech-catalog/voices.js';
import { MAX_PIECE_CHARS } from './speech-tts-text.js';

/**
 * Messages between the main process and the synthesis utility process
 * (`speech-tts-worker.mts`), parsed on both sides like the dictation's: the
 * native addon receives nothing unchecked, and the main process trusts
 * nothing a broken process could send.
 */

/** A piece never lasts this long: more is a model gone wrong. */
const MAX_PIECE_SECONDS = 60;
const MAX_SAMPLE_RATE = 48_000;

const id = z.string().uuid();
const index = z.number().int().min(0).max(10_000);
const audio = z.custom<Float32Array>(
  (value) => value instanceof Float32Array && value.length > 0 && value.length <= MAX_SAMPLE_RATE * MAX_PIECE_SECONDS,
  'expected a Float32Array of at most 60 s of audio',
);

export const ttsInitSchema = z.strictObject({
  type: z.literal('init'),
  addonDir: z.string().min(1),
  modelDir: z.string().min(1),
  family: z.enum(VOICE_FAMILIES),
  files: z.strictObject({ model: voiceFileName, tokens: voiceFileName }),
  speed: z.number().min(0.5).max(2),
  numThreads: z.number().int().min(1).max(8),
});
export type TtsInit = z.infer<typeof ttsInitSchema>;

const synthSchema = z.strictObject({
  type: z.literal('synth'),
  id,
  index,
  text: z.string().min(1).max(MAX_PIECE_CHARS),
  language: z.string().regex(/^[a-z]{2,3}$/),
  speaker: z.number().int().min(0).max(63),
  pauseMs: z.number().int().min(0).max(2_000),
});
export type TtsPiece = z.infer<typeof synthSchema>;

export const ttsInputSchema = z.discriminatedUnion('type', [ttsInitSchema, synthSchema]);
export type TtsInput = z.infer<typeof ttsInputSchema>;

export const ttsOutputSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('init-failed'), message: z.string().max(2000) }),
  z.object({ type: z.literal('audio'), id, index, samples: audio, sampleRate: z.number().int().min(8_000).max(MAX_SAMPLE_RATE) }),
  z.object({ type: z.literal('failed'), id, index, message: z.string().max(2000) }),
]);
export type TtsOutput = z.infer<typeof ttsOutputSchema>;
