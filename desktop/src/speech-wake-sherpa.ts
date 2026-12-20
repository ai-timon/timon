import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { Spotter, WakeInit } from './speech-wake-session.js';

/** The keyword-spotting part of the sherpa-onnx N-API addon. It ships no types. */
type KwsAddon = {
  createKeywordSpotter(config: unknown): object;
  createKeywordStream(spotter: object): object;
  acceptWaveformOnline(stream: object, wave: { sampleRate: number; samples: Float32Array }): void;
  isKeywordStreamReady(spotter: object, stream: object): boolean;
  decodeKeywordStream(spotter: object, stream: object): void;
  resetKeywordStream(spotter: object, stream: object): void;
  getKeywordResultAsJson(spotter: object, stream: object): string;
};

/** The whole `createKeywordSpotter` config; pure, so tests read it without the addon. */
export function spotterConfig(init: WakeInit): Record<string, unknown> {
  const path = (name: string): string => join(init.modelDir, name);
  return {
    featConfig: { sampleRate: init.sampleRate, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: path(init.files.encoder), decoder: path(init.files.decoder), joiner: path(init.files.joiner) },
      tokens: path(init.files.tokens),
      numThreads: init.numThreads,
      provider: 'cpu',
      debug: 0,
    },
    maxActivePaths: 4,
    numTrailingBlanks: 1,
    keywordsScore: 1.0,
    keywordsThreshold: init.threshold,
    keywordsFile: path(init.files.keywords),
  };
}

/** A `Spotter` over the native addon, loaded by path like the dictation's recognizer. */
export function sherpaSpotter(init: WakeInit): Spotter {
  const sherpa = createRequire(import.meta.url)(init.addonDir) as KwsAddon;
  const spotter = sherpa.createKeywordSpotter(spotterConfig(init));
  let stream = sherpa.createKeywordStream(spotter);
  return {
    accept(samples) {
      sherpa.acceptWaveformOnline(stream, { sampleRate: init.sampleRate, samples });
      let heard = false;
      while (sherpa.isKeywordStreamReady(spotter, stream)) {
        sherpa.decodeKeywordStream(spotter, stream);
        const result: unknown = JSON.parse(sherpa.getKeywordResultAsJson(spotter, stream));
        const keyword = result && typeof result === 'object' ? (result as { keyword?: unknown }).keyword : undefined;
        if (typeof keyword === 'string' && keyword !== '') {
          heard = true;
          sherpa.resetKeywordStream(spotter, stream);
        }
      }
      return heard;
    },
    reset() {
      stream = sherpa.createKeywordStream(spotter);
    },
  };
}
