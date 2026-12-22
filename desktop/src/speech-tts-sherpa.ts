import { createRequire } from 'node:module';
import { join } from 'node:path';
import { VOICE_DATA_DIR } from './speech-catalog/voices.js';
import type { TtsInit } from './speech-tts-protocol.js';
import type { Synthesizer } from './speech-tts-session.js';

/** The part of the sherpa-onnx N-API addon this file uses. It ships no types. */
type SherpaTts = {
  createOfflineTts(config: unknown): object;
  getOfflineTtsSampleRate(tts: object): number;
  offlineTtsGenerate(tts: object, request: unknown): { samples: Float32Array; sampleRate: number };
};

/** The `createOfflineTts` config; pure, so tests read it without the addon. */
export function ttsConfig(init: TtsInit): Record<string, unknown> {
  return {
    model: {
      vits: {
        model: join(init.modelDir, init.files.model),
        tokens: join(init.modelDir, init.files.tokens),
        dataDir: join(init.modelDir, VOICE_DATA_DIR),
        // Piper's own defaults for its voices.
        noiseScale: 0.667,
        noiseScaleW: 0.8,
        lengthScale: 1,
      },
      numThreads: init.numThreads,
      provider: 'cpu',
      debug: 0,
    },
    maxNumSentences: 1,
  };
}

/**
 * Letters of another script would send the engine to pronunciation tables the
 * voice does not carry; it could not say them anyway.
 */
export function pronounceable(text: string): string {
  return text.replace(/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]+/gu, ' ').trim();
}

/** A `Synthesizer` over the addon of the dictation, loaded by path (`sherpaAddonDir`). */
export function sherpaSynthesizer(init: TtsInit): Synthesizer {
  const sherpa = createRequire(import.meta.url)(init.addonDir) as SherpaTts;
  const tts = sherpa.createOfflineTts(ttsConfig(init));
  return {
    sampleRate: sherpa.getOfflineTtsSampleRate(tts),
    generate({ text, speaker }) {
      const words = pronounceable(text);
      if (!/[\p{L}\p{N}]/u.test(words)) return new Float32Array(0);
      // Electron forbids buffers over memory it does not own: the addon copies the samples.
      return sherpa.offlineTtsGenerate(tts, { text: words, sid: speaker, speed: init.speed, enableExternalBuffer: false }).samples;
    },
  };
}
