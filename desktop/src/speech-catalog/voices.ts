import { z } from 'zod';
import { MAX_MODEL_BYTES } from './schema.js';

/**
 * The voices Timon may speak with, on this computer: the synthesis side of
 * the speech catalog. A voice is downloaded, checked and deleted by the same
 * manager as the dictation models, but it has its own schema and its own
 * list: `purpose` tells the two apart, and nothing that picks a dictation
 * model ever reads this one. Built in only: a plugin's pack or a local import
 * is parsed as a dictation model, and cannot bring a voice.
 */

export const VOICE_FAMILIES = ['piper'] as const;
export type VoiceFamily = typeof VOICE_FAMILIES[number];

/** `data`: the pronunciation tables the engine finds by itself, by their place under `espeak-ng-data`. */
export const VOICE_FILE_ROLES = ['model', 'tokens', 'data'] as const;

/** Where the engine looks for the `data` files, under the model folder. */
export const VOICE_DATA_DIR = 'espeak-ng-data';

const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/;

/** A bare name: no folder, nothing a path could be made of. */
export const voiceFileName = z.string().regex(/^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}\.(onnx|txt)$/, 'expected a plain model file name');
/** At most four plain segments: never absolute, never `..` (no segment starts with a dot). */
const voiceFilePath = z.string().refine((path) => {
  const segments = path.split('/');
  return segments.length <= 4 && segments.every((segment) => SEGMENT.test(segment) && !segment.endsWith('.'));
}, 'expected a plain relative path');

/** What a person writes in the settings to pick a speaker (`F1`, `M3`). */
const speakerName = z.string().regex(/^[A-Za-z0-9]{1,24}$/);

const byteCount = z.number().int().positive().max(MAX_MODEL_BYTES);

export const voiceModelSchema = z.strictObject({
  schema: z.literal(1),
  purpose: z.literal('synthesis'),
  id: z.string().regex(/^[a-z0-9][a-z0-9.-]{0,63}$/).refine((id) => !id.startsWith('custom-'), 'reserved to local imports'),
  label: z.string().min(1).max(120),
  family: z.enum(VOICE_FAMILIES),
  source: z.strictObject({
    kind: z.literal('huggingface'),
    repository: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}\/[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/),
    revision: z.string().regex(/^[0-9a-f]{40}$/),
  }),
  files: z.array(z.strictObject({
    role: z.enum(VOICE_FILE_ROLES),
    path: voiceFilePath,
    sizeBytes: byteCount,
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  })).min(1).max(16),
  memory: z.strictObject({ ramBytes: byteCount, peakRamBytes: byteCount }),
  /** `forced`: the language of a sentence is always told to the engine. */
  languages: z.strictObject({ codes: z.array(z.string().regex(/^[a-z]{2,3}$/)).min(1), mode: z.literal('forced') }),
  /** The speakers, in the order the voice file holds them: the index is the engine's speaker id. */
  speakers: z.array(speakerName).min(1).max(64),
  options: z.strictObject({ speed: z.number().min(0.5).max(2) }),
  license: z.strictObject({
    spdx: z.string().regex(/^[A-Za-z0-9.+-]{1,64}$/),
    attribution: z.string().min(1).max(300),
    url: z.string().max(500).startsWith('https://'),
    redistribution: z.literal('ok'),
  }),
}).superRefine((model, ctx) => {
  const issue = (message: string): void => { ctx.addIssue({ code: 'custom', message, path: ['files'] }); };
  if (new Set(model.files.map((file) => file.path.toLowerCase())).size !== model.files.length) issue('two files share a path');
  for (const role of ['model', 'tokens'] as const) {
    const files = model.files.filter((file) => file.role === role);
    if (files.length !== 1 || !voiceFileName.safeParse(files[0]?.path).success) issue(`expected one plain "${role}" file`);
  }
  if (model.files.some((file) => file.role === 'data' && !file.path.startsWith(`${VOICE_DATA_DIR}/`))) issue(`a "data" file sits under ${VOICE_DATA_DIR}`); // portability: a catalogue path, always written with "/"
});

export type VoiceModel = z.infer<typeof voiceModelSchema>;
export const voiceCatalogSchema = z.array(voiceModelSchema);

/** eSpeak NG's tables a French voice reads, the same files in every Piper export pinned here. */
const FRENCH_PRONUNCIATION = [
  { role: 'data' as const, path: 'espeak-ng-data/phondata', sizeBytes: 550_424, sha256: '4e0288957874029a8c3c9f41a8f517ad4bf18127046decbdd4b9d1d6807ce3a3' },
  { role: 'data' as const, path: 'espeak-ng-data/phonindex', sizeBytes: 39_074, sha256: '3ca7b8fa3b42624e4b0f152707e7a39245fce569aa99ea47c055d9e622fcf0c4' },
  { role: 'data' as const, path: 'espeak-ng-data/phontab', sizeBytes: 55_796, sha256: '886f3fa402cb0ba73d483aa8ad000af47a6b7cc06293c75a97913fba68a530f6' },
  { role: 'data' as const, path: 'espeak-ng-data/intonations', sizeBytes: 2_040, sha256: '3f8af65fd3eda9759a10f021d61361c120871f463515229c925995c7f90918cc' },
  { role: 'data' as const, path: 'espeak-ng-data/fr_dict', sizeBytes: 63_727, sha256: 'e399ab924c4d10beef1fc310b30ea56e4ddfd8b4b64b8ed978e9c65394d49b2d' },
  { role: 'data' as const, path: 'espeak-ng-data/lang/roa/fr', sizeBytes: 79, sha256: '95f44834b48c075dad13eace54d2c98ff79b81aa0074dd67eebaf66c2909eef8' },
  { role: 'data' as const, path: 'espeak-ng-data/en_dict', sizeBytes: 166_944, sha256: '71bd330ba8a2e3e8076e631508208ef49449d6147c17b7bd2b4b1e1468292e35' },
  { role: 'data' as const, path: 'espeak-ng-data/lang/gmw/en', sizeBytes: 140, sha256: '4605d5330801de3641c6e366d15f129ea1f5ffbce8722642aba01ace07ab9c83' },
];

/**
 * Piper's French voice "siwis", exported for sherpa-onnx. Sizes and sha256
 * read on 22/12/2026 from the Hugging Face tree API at the pinned revision
 * (LFS `oid`) and, for the files outside LFS, from the files themselves after
 * checking their git blob id. The repository carries the pronunciation tables
 * of every language; a French voice reads its own and, for the English words
 * of a sentence, the English ones: without those the addon crashes.
 */
export const PIPER_SIWIS: VoiceModel = voiceModelSchema.parse({
  schema: 1,
  purpose: 'synthesis',
  id: 'piper-fr-siwis-medium',
  label: 'Siwis (French)',
  family: 'piper',
  source: {
    kind: 'huggingface',
    repository: 'csukuangfj/vits-piper-fr_FR-siwis-medium',
    revision: '6b956227093bc8f9c05e5549508c4a510e97ef26',
  },
  files: [
    { role: 'model', path: 'fr_FR-siwis-medium.onnx', sizeBytes: 63_201_421, sha256: '830f55d861ce7c8a442fd5593890ff5ee50c9d5efd4c4f42d24d537fe46d2d52' },
    { role: 'tokens', path: 'tokens.txt', sizeBytes: 921, sha256: '87c8ef66eae5473ed0cc0366b3964c736ca6c5f676c979522ea31234e47430b9' },
    ...FRENCH_PRONUNCIATION,
  ],
  memory: { ramBytes: 320_000_000, peakRamBytes: 410_000_000 },
  languages: { codes: ['fr'], mode: 'forced' },
  speakers: ['siwis'],
  options: { speed: 1 },
  license: {
    spdx: 'CC-BY-4.0',
    attribution: 'SIWIS French Speech Synthesis Database, voice trained by Piper (sherpa-onnx export)',
    url: 'https://datashare.ed.ac.uk/handle/10283/2353',
    redistribution: 'ok',
  },
});

/** Piper's two French speakers "jessica" and "pierre", in one file. Read and checked the same way, on 22/12/2026. */
export const PIPER_UPMC: VoiceModel = voiceModelSchema.parse({
  schema: 1,
  purpose: 'synthesis',
  id: 'piper-fr-upmc-medium',
  label: 'Jessica and Pierre (French)',
  family: 'piper',
  source: {
    kind: 'huggingface',
    repository: 'csukuangfj/vits-piper-fr_FR-upmc-medium',
    revision: '282bacef30b429ca30676bdd0eec155ea8d1b402',
  },
  files: [
    { role: 'model', path: 'fr_FR-upmc-medium.onnx', sizeBytes: 76_733_742, sha256: 'a2c792f2be60d403f5d2e379b97eff26a32299435e75f9d65c8f59421957fff0' },
    { role: 'tokens', path: 'tokens.txt', sizeBytes: 940, sha256: 'ef3a7e4a8d1af0c9d4dc45aaae1a6242ebe24a7ed6f3d025a49eb29682784c6d' },
    ...FRENCH_PRONUNCIATION,
  ],
  memory: { ramBytes: 340_000_000, peakRamBytes: 430_000_000 },
  languages: { codes: ['fr'], mode: 'forced' },
  speakers: ['jessica', 'pierre'],
  options: { speed: 1 },
  license: {
    spdx: 'CC-BY-SA-4.0',
    attribution: 'UPMC Jessica and Pierre recordings (MaryTTS), voice trained by Piper (sherpa-onnx export)',
    url: 'https://github.com/marytts/upmc-pierre-data',
    redistribution: 'ok',
  },
});

/** In order: without a name set, the first one installed speaks. */
export const BUILTIN_VOICE_MODELS: readonly VoiceModel[] = Object.freeze([PIPER_SIWIS, PIPER_UPMC]);

/** Whether `model` speaks `language` (a primary code). */
export function speaks(model: VoiceModel, language: string | null): language is string {
  return language !== null && model.languages.codes.includes(language);
}

/** The engine's speaker id for a name, whatever its case; the first speaker without one; null when unknown. */
export function speakerId(model: VoiceModel, name: string | undefined): number | null {
  if (!name) return 0;
  const at = model.speakers.findIndex((speaker) => speaker.toLowerCase() === name.toLowerCase());
  return at < 0 ? null : at;
}
