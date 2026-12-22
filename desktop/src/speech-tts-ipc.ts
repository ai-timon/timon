import { z } from 'zod';
import { primaryLanguage } from './speech-catalog/builtin.js';
import { speakerId, speaks, type VoiceModel } from './speech-catalog/voices.js';
import type { EngineAvailability, SenderEvent } from './speech-ipc.js';
import type { ModelState } from './speech-model-manager.js';
import type { Utterance, UtteranceEvent } from './speech-tts-host.js';
import { spokenPieces } from './speech-tts-text.js';
import type { TtsInit } from './speech-tts-protocol.js';

/**
 * The local voice over IPC (`window.timonDesktop.speech.voice`). Same sender
 * checks as the dictation channels. The page names a language, a speaker and
 * its own utterance id; the model, its folder and the engine's options are
 * this process's choice. Downloading and deleting a voice go through the
 * dictation's own channels, by model id.
 */

export const VOICE_CHANNELS = {
  /** The voices of the catalog, with their state. */
  list: 'timon:speech-voice-list',
  warm: 'timon:speech-voice-warm',
  say: 'timon:speech-voice-say',
  cancel: 'timon:speech-voice-cancel',
  /** Main → renderer: `UtteranceEvent`, to the page that asked. */
  event: 'timon:speech-voice-event',
} as const;

/** One spoken answer: far above what the dialogue says, far below a document. */
export const MAX_SAY_CHARS = 8_000;

const language = z.string().max(35).regex(/^[A-Za-z]{2,3}([-_][A-Za-z0-9]{1,8})*$/, 'expected a language tag');
const utteranceId = z.string().uuid();
const speaker = z.string().regex(/^[A-Za-z0-9]{1,24}$/).optional();
export const voiceWarmSchema = z.strictObject({ language, speaker });
export const voiceSaySchema = z.strictObject({
  utteranceId,
  text: z.string().min(1).max(MAX_SAY_CHARS),
  language,
  speaker,
});
export const voiceCancelSchema = z.strictObject({ utteranceId });
export type VoiceSayRequest = z.infer<typeof voiceSaySchema>;

export type VoiceListing = { id: string; model: VoiceModel; origin: { kind: 'builtin' }; state: ModelState };
export type VoiceOverview = { engine: EngineAvailability; voices: VoiceListing[] };
export type VoiceFailure = 'engine-unavailable' | 'model-missing' | 'unknown-speaker' | 'nothing-to-say' | 'init-failed';
export type VoiceResult = { ok: true } | { ok: false; code: VoiceFailure };

/** The slice of `SpeechModelManager` used here. */
export interface VoiceStore {
  voices(): readonly VoiceModel[];
  state(modelId: string): Promise<ModelState>;
  readyVoice(modelId: string): Promise<{ model: VoiceModel; dir: string } | null>;
}

/** The slice of `TtsHost` used here. */
export interface VoiceEngine {
  warm(init: TtsInit): Promise<boolean>;
  say(init: TtsInit, utterance: Utterance): void;
  cancel(utteranceId: string): void;
  shutdown(): void;
}

export type VoiceControllerOptions = {
  models: VoiceStore;
  engine: VoiceEngine;
  availability: () => EngineAvailability;
  addonDir: () => string | null;
  numThreads: number;
};

export function ttsInit(model: VoiceModel, where: { addonDir: string; modelDir: string; numThreads: number }): TtsInit {
  const path = (role: 'model' | 'tokens'): string => model.files.find((file) => file.role === role)?.path ?? '';
  return { type: 'init', ...where, family: model.family, files: { model: path('model'), tokens: path('tokens') }, ...model.options };
}

export class VoiceController {
  /** Counts the requests that change what is said: a `say` overtaken while it reads the disk stays silent. */
  private turn = 0;
  private readonly pending = new Map<string, number>();

  constructor(private readonly options: VoiceControllerOptions) {}

  owns(modelId: string): boolean {
    return this.options.models.voices().some((model) => model.id === modelId);
  }

  async list(): Promise<VoiceOverview> {
    const voices = await Promise.all(this.options.models.voices().map(async (model): Promise<VoiceListing> => ({
      id: model.id, model, origin: { kind: 'builtin' }, state: await this.options.models.state(model.id),
    })));
    return { engine: this.options.availability(), voices };
  }

  /** The first installed voice that speaks `tag` and holds the speaker named, ready to load. */
  private async voiceFor(tag: string, speaker?: string): Promise<{ ok: true; model: VoiceModel; init: TtsInit; language: string } | { ok: false; code: VoiceFailure }> {
    const addonDir = this.options.availability() === 'available' ? this.options.addonDir() : null;
    if (!addonDir) return { ok: false, code: 'engine-unavailable' };
    const code = primaryLanguage(tag);
    let other = false;
    for (const model of this.options.models.voices()) {
      if (!speaks(model, code)) continue;
      const ready = await this.options.models.readyVoice(model.id);
      if (!ready) continue;
      if (speakerId(model, speaker) === null) { other = true; continue; }
      return { ok: true, model, init: ttsInit(model, { addonDir, modelDir: ready.dir, numThreads: this.options.numThreads }), language: code };
    }
    return { ok: false, code: other ? 'unknown-speaker' : 'model-missing' };
  }

  async warm(tag: string, speaker?: string): Promise<VoiceResult> {
    const voice = await this.voiceFor(tag, speaker);
    if (!voice.ok) return voice;
    return (await this.options.engine.warm(voice.init)) ? { ok: true } : { ok: false, code: 'init-failed' };
  }

  async say(request: VoiceSayRequest, emit: (event: UtteranceEvent) => void): Promise<VoiceResult> {
    const pieces = spokenPieces(request.text);
    if (pieces.length === 0) return { ok: false, code: 'nothing-to-say' };
    this.turn += 1;
    const turn = this.turn;
    this.pending.set(request.utteranceId, turn);
    try {
      const voice = await this.voiceFor(request.language, request.speaker);
      if (!voice.ok) return voice;
      const speaker = speakerId(voice.model, request.speaker);
      if (speaker === null) return { ok: false, code: 'unknown-speaker' };
      // Cancelled, or overtaken by a newer sentence, while the model was looked up.
      if (this.pending.get(request.utteranceId) !== turn || turn !== this.turn) {
        emit({ type: 'failed', utteranceId: request.utteranceId, code: 'replaced' });
        return { ok: true };
      }
      this.options.engine.say(voice.init, { utteranceId: request.utteranceId, pieces, language: voice.language, speaker, emit });
      return { ok: true };
    } finally {
      this.pending.delete(request.utteranceId);
    }
  }

  cancel(id: string): void {
    this.pending.delete(id);
    this.options.engine.cancel(id);
  }

  /** The engine holds the files open (Windows refuses to delete them): ended before a deletion, and at quit. */
  shutdown(): void {
    this.options.engine.shutdown();
  }
}

/** `ipcMain`, with each event reduced to its sender and a way to answer that page; a fake in tests. */
export interface VoiceIpc {
  handle(channel: string, listener: (event: SenderEvent, input: unknown, reply: (event: UtteranceEvent) => void) => unknown): void;
}

export function registerVoiceIpc(ipc: VoiceIpc, isTrusted: (event: SenderEvent) => boolean, controller: () => VoiceController): void {
  const guard = (event: SenderEvent): void => {
    if (!isTrusted(event)) throw new Error('The local voice is only available to the Timon window.');
  };
  ipc.handle(VOICE_CHANNELS.list, (event, input) => {
    guard(event);
    z.undefined().parse(input);
    return controller().list();
  });
  ipc.handle(VOICE_CHANNELS.warm, (event, input) => {
    guard(event);
    const { language: tag, speaker: name } = voiceWarmSchema.parse(input);
    return controller().warm(tag, name);
  });
  ipc.handle(VOICE_CHANNELS.say, (event, input, reply) => {
    guard(event);
    return controller().say(voiceSaySchema.parse(input), reply);
  });
  ipc.handle(VOICE_CHANNELS.cancel, (event, input) => {
    guard(event);
    controller().cancel(voiceCancelSchema.parse(input).utteranceId);
  });
}
