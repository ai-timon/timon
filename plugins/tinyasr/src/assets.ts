/**
 * The files TinyASR needs, each pinned twice: an exact upstream revision in its
 * address, and the sha256 of the bytes that revision served when it was
 * reviewed (30-31/12/2026). A file that differs is never kept, so upstream can
 * change nothing here without a release of Timon.
 *
 * To move to another revision: read the upstream sources again (the worker
 * calls the C API of `include/tinyasr.h` by hand), then replace both pins.
 */

/** https://github.com/dkaraush/tinyasr */
const ENGINE_COMMIT = 'c2e03f26442ab2e4b9e14c3919a85eede2f86d84';
/** https://huggingface.co/TelegramMessenger/TinyASR */
const MODELS_COMMIT = '0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239';

const model = (file: string): string => `https://huggingface.co/TelegramMessenger/TinyASR/resolve/${MODELS_COMMIT}/models/${file}`;

export type Asset = {
  /** Its name on disk. */
  readonly file: string;
  readonly url: string;
  readonly bytes: number;
  readonly sha256: string;
};

export const LANGUAGES = ['en', 'fr'] as const;
export type Language = typeof LANGUAGES[number];

/** What every language needs: the recognizer's code, and the voice detector (Silero VAD). */
export const SHARED = {
  engine: {
    file: 'tinyasr.wasm',
    url: `https://raw.githubusercontent.com/dkaraush/tinyasr/${ENGINE_COMMIT}/web/tinyasr.wasm`,
    bytes: 885_977,
    sha256: 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7',
  },
  vad: {
    file: 'silero_vad.onnx.gz',
    url: model('silero_vad.onnx.gz'),
    bytes: 1_936_861,
    sha256: '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13',
  },
} as const satisfies Record<string, Asset>;

/** One file per language. Each also knows others, which nobody measured in Timon: only these two are offered. */
export const MODELS: Readonly<Record<Language, Asset>> = {
  en: {
    file: 'en-es-it-pt.tzf.gz',
    url: model('en-es-it-pt.tzf.gz'),
    bytes: 32_201_841,
    sha256: '7f2dcfcf16abd076769291aff538afa48ae08697c1ec69b90c7b9896f28b2e20',
  },
  fr: {
    file: 'fr-de.tzf.gz',
    url: model('fr-de.tzf.gz'),
    bytes: 32_274_593,
    sha256: 'bad824503ae2250abab9004e36e863746e540209e01200a2294314e185a6b226',
  },
};

/** The names the browser half asks for: a closed list, never a path. */
export const SERVED: Readonly<Record<string, Asset>> = { ...SHARED, ...MODELS };

export function assetsOf(language: Language): readonly Asset[] {
  return [SHARED.engine, SHARED.vad, MODELS[language]];
}
