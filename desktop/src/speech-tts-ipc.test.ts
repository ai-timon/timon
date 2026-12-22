import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BUILTIN_SPEECH_MODELS, resolveModel } from './speech-catalog/builtin.js';
import { parseSpeechModel } from './speech-catalog/schema.js';
import { BUILTIN_VOICE_MODELS, PIPER_SIWIS, voiceModelSchema, type VoiceModel } from './speech-catalog/voices.js';
import { SpeechController, type DictationEngine, type SenderEvent } from './speech-ipc.js';
import { SpeechModelManager } from './speech-model-manager.js';
import type { Utterance, UtteranceEvent } from './speech-tts-host.js';
import { registerVoiceIpc, VOICE_CHANNELS, VoiceController, type VoiceIpc } from './speech-tts-ipc.js';

const trusted: SenderEvent = { isWindow: true, isMainFrame: true, url: 'http://127.0.0.1:3110/chat' };
const VOICE = PIPER_SIWIS.id;

/** The real entry with tiny files, served from memory. */
const body = Buffer.from('voice');
const TINY: VoiceModel = {
  ...PIPER_SIWIS,
  files: PIPER_SIWIS.files.map((file) => ({ ...file, sizeBytes: body.length, sha256: createHash('sha256').update(body).digest('hex') })),
};

function fixture(opts: { available?: boolean; voices?: VoiceModel[] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'speech-voices-'));
  const urls: string[] = [];
  const models = new SpeechModelManager({
    modelsDir: dir, voices: opts.voices ?? [TINY], freeBytes: async () => null, log: () => undefined,
    fetch: async (url) => { urls.push(url); return new Response(new Uint8Array(body)); },
  });
  const calls: string[] = [];
  const said: Utterance[] = [];
  const voice = new VoiceController({
    models,
    engine: {
      warm: async () => { calls.push('warm'); return true; },
      say: (_init, utterance) => { said.push(utterance); },
      cancel: () => { calls.push('cancel'); },
      shutdown: () => { calls.push('voice-shutdown'); },
    },
    availability: () => (opts.available === false ? 'not-installed' : 'available'),
    addonDir: () => 'addon',
    numThreads: 2,
  });
  const engine: DictationEngine = {
    activeSession: null, start: async () => randomUUID(), feed: () => true, stop: async () => undefined, cancel: async () => undefined,
    shutdown: async () => { calls.push('dictation-shutdown'); },
  };
  const dictation = new SpeechController({ models, engine, availability: () => 'available', addonDir: () => 'addon', numThreads: 2, voice });
  const handlers = new Map<string, Parameters<VoiceIpc['handle']>[1]>();
  registerVoiceIpc({ handle: (channel, listener) => { handlers.set(channel, listener); } }, (event) => event.isWindow && event.isMainFrame, () => voice);
  const events: UtteranceEvent[] = [];
  const call = async (channel: string, input?: unknown, sender = trusted): Promise<unknown> => handlers.get(channel)!(sender, input, (event) => events.push(event));
  return { dir, urls, models, voice, dictation, calls, said, events, call };
}

const say = (over: Record<string, unknown> = {}) => ({ utteranceId: randomUUID(), text: 'Hello there.', language: 'fr-FR', ...over });

test('a voice is never a dictation model: not listed, not picked, not loaded, not importable as one', async () => {
  const { dictation, models } = fixture();
  assert.equal((await models.download(VOICE)).status, 'ready');
  assert.deepEqual((await dictation.listModels()).map((entry) => entry.id), BUILTIN_SPEECH_MODELS.map((model) => model.id));
  assert.equal(await models.ready(VOICE), null);
  // The only thing installed is a voice: dictation still asks for its own model, even when the voice is named.
  for (const id of [undefined, VOICE]) {
    const started = await dictation.start(id, 'fr');
    assert.equal(!started.ok && started.code, 'model-missing');
  }
  assert.ok(resolveModel('fr')!.model.id !== VOICE);
  assert.equal(parseSpeechModel(PIPER_SIWIS).ok, false, 'a pack cannot bring a voice');
});

test('a voice is downloaded at its pinned revision, checked, listed ready, and deleted, by the same manager', async () => {
  const { dir, urls, voice, dictation, calls } = fixture();
  assert.equal((await voice.list()).voices[0]?.state.status, 'absent');
  assert.equal((await dictation.download(VOICE)).status, 'ready');
  assert.ok(urls.every((url) => url.includes(PIPER_SIWIS.source.revision)));
  assert.equal((await voice.list()).voices[0]?.state.status, 'ready');
  assert.ok(existsSync(join(dir, VOICE, 'model.json')));
  assert.equal((await dictation.deleteModel(VOICE)).status, 'absent');
  assert.deepEqual(calls, ['voice-shutdown'], 'the voice lets go of its files, a dictation goes on');
  assert.ok(!existsSync(join(dir, VOICE)));
  await dictation.deleteModel();
  assert.deepEqual(calls, ['voice-shutdown', 'dictation-shutdown']);
});

test('nothing is said without the engine, the model, a language it speaks, or words', async () => {
  const none = fixture({ available: false });
  assert.deepEqual(await none.call(VOICE_CHANNELS.say, say()), { ok: false, code: 'engine-unavailable' });
  const { call, models, said } = fixture();
  assert.deepEqual(await call(VOICE_CHANNELS.say, say()), { ok: false, code: 'model-missing' });
  assert.deepEqual(await call(VOICE_CHANNELS.warm, { language: 'fr' }), { ok: false, code: 'model-missing' });
  await models.download(VOICE);
  assert.deepEqual(await call(VOICE_CHANNELS.say, say({ language: 'en-US' })), { ok: false, code: 'model-missing' });
  assert.deepEqual(await call(VOICE_CHANNELS.say, say({ text: '...' })), { ok: false, code: 'nothing-to-say' });
  assert.deepEqual(await call(VOICE_CHANNELS.say, say({ speaker: 'Denise' })), { ok: false, code: 'unknown-speaker' });
  assert.equal(said.length, 0);
});

test('the words reach the engine in pieces, with the language and the speaker asked for', async () => {
  const { call, models, said, calls } = fixture();
  await models.download(VOICE);
  assert.deepEqual(await call(VOICE_CHANNELS.warm, { language: 'fr-FR' }), { ok: true });
  assert.deepEqual(await call(VOICE_CHANNELS.say, say({ text: 'First one here. Second one here.', language: 'fr-FR', speaker: 'Siwis' })), { ok: true });
  assert.equal(said[0]!.pieces.length, 2);
  assert.equal(said[0]!.language, 'fr');
  assert.equal(said[0]!.speaker, 0);
  await call(VOICE_CHANNELS.cancel, { utteranceId: said[0]!.utteranceId });
  assert.deepEqual(calls, ['warm', 'cancel']);
});

test('a speaker named is found in whichever installed voice holds it', async () => {
  const second: VoiceModel = { ...TINY, id: 'piper-second', speakers: ['jessica', 'pierre'] };
  const { call, models, said } = fixture({ voices: [TINY, second] });
  await models.download(VOICE);
  assert.deepEqual(await call(VOICE_CHANNELS.warm, { language: 'fr', speaker: 'Pierre' }), { ok: false, code: 'unknown-speaker' });
  await models.download(second.id);
  assert.deepEqual(await call(VOICE_CHANNELS.warm, { language: 'fr', speaker: 'Pierre' }), { ok: true });
  assert.deepEqual(await call(VOICE_CHANNELS.say, say({ speaker: 'Pierre' })), { ok: true });
  assert.equal(said[0]!.speaker, 1);
});

test('a sentence cancelled or overtaken while the model is looked up is never said', async () => {
  const { voice, models, said, events } = fixture();
  await models.download(VOICE);
  const emit = (event: UtteranceEvent): void => { events.push(event); };
  const cancelled = say();
  const running = voice.say(cancelled, emit);
  voice.cancel(cancelled.utteranceId);
  await running;
  assert.equal(said.length, 0);
  const [old, recent] = [say(), say()];
  await Promise.all([voice.say(old, emit), voice.say(recent, emit)]);
  assert.deepEqual(said.map((utterance) => utterance.utteranceId), [recent.utteranceId]);
  assert.deepEqual(events.map((event) => event.type === 'failed' && event.code), ['replaced', 'replaced']);
});

test('another page is refused, and so is an input out of bounds', async () => {
  const { call } = fixture();
  for (const channel of [VOICE_CHANNELS.list, VOICE_CHANNELS.warm, VOICE_CHANNELS.say, VOICE_CHANNELS.cancel]) {
    await assert.rejects(call(channel, undefined, { ...trusted, isMainFrame: false }), /only available to the Timon window/);
  }
  for (const bad of [say({ text: '' }), say({ text: 'a'.repeat(8_001) }), say({ language: '../x' }), say({ speaker: '../x' }), say({ utteranceId: '1' }), say({ model: 'x' })]) {
    await assert.rejects(call(VOICE_CHANNELS.say, bad));
  }
});

test('the built-in voices are pinned, redistributable, and share no id with a dictation model', () => {
  const ids = new Set(BUILTIN_SPEECH_MODELS.map((model) => model.id));
  for (const model of BUILTIN_VOICE_MODELS) {
    assert.deepEqual(voiceModelSchema.parse(model), model);
    assert.ok(!ids.has(model.id));
  }
  assert.equal(PIPER_SIWIS.source.revision, '6b956227093bc8f9c05e5549508c4a510e97ef26');
  assert.equal(PIPER_SIWIS.files.reduce((total, file) => total + file.sizeBytes, 0), 64_080_566);
  assert.throws(() => new SpeechModelManager({ modelsDir: 'x', fetch: async () => new Response(null), voices: [{ ...TINY, id: BUILTIN_SPEECH_MODELS[0]!.id }] }), /share an id/);
});
