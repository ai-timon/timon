import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { PIPER_SIWIS } from './speech-catalog/voices.js';
import { ttsInit } from './speech-tts-ipc.js';
import { ttsInitSchema, ttsInputSchema, type TtsInit, type TtsOutput } from './speech-tts-protocol.js';
import { createTtsHandler, trimmed, type Synthesizer } from './speech-tts-session.js';
import { pronounceable, ttsConfig } from './speech-tts-sherpa.js';

const RATE = 10_000;
const init: TtsInit = ttsInit(PIPER_SIWIS, { addonDir: 'addon', modelDir: 'model', numThreads: 4 });
const piece = (over: Record<string, unknown> = {}) => ({ type: 'synth', id: randomUUID(), index: 0, text: 'Hello.', language: 'en', speaker: 0, pauseMs: 0, ...over });

/** `silence` ms, then a loud plateau, then `silence` ms. */
function voice(silence: number, loud: number): Float32Array {
  const n = (ms: number): number => (ms * RATE) / 1000;
  return new Float32Array(n(silence) * 2 + n(loud)).fill(0.5, n(silence), n(silence) + n(loud));
}

function run(generate: Synthesizer['generate']) {
  const sent: TtsOutput[] = [];
  const handle = createTtsHandler({ makeSynthesizer: () => ({ sampleRate: RATE, generate }), send: (message) => sent.push(message) });
  return { sent, handle };
}

test('the silence around the voice is cut, the pause asked for is added, both ends start and stop at zero', () => {
  const out = trimmed(voice(500, 100), RATE, 200)!;
  // 40 ms kept before, 80 ms after, 200 ms of pause.
  assert.equal(out.length, ((40 + 100 + 80 + 200) * RATE) / 1000);
  assert.equal(out[0], 0);
  assert.equal(out[((40 + 100 + 80) * RATE) / 1000 - 1], 0);
  assert.equal(trimmed(new Float32Array(1000), RATE, 100), null);
  // A voice with no silence around it loses nothing of its length.
  assert.equal(trimmed(new Float32Array(1000).fill(0.5), RATE, 0)!.length, 1000);
});

test('the engine is warmed before it says it is ready, and loaded once', () => {
  const said: string[] = [];
  const { sent, handle } = run(({ text }) => { said.push(text); return voice(10, 50); });
  handle(init);
  handle(init);
  assert.equal(said.length, 1);
  assert.deepEqual(sent, [{ type: 'ready' }]);
});

test('a piece is answered with its audio, or with its failure; the process goes on', () => {
  let broken = false;
  const { sent, handle } = run(() => { if (broken) throw new Error('bad'); return voice(100, 50); });
  handle(init);
  const first = piece();
  handle(first);
  broken = true;
  handle(piece({ index: 1 }));
  broken = false;
  handle(piece({ index: 2 }));
  assert.deepEqual(sent.map((message) => message.type), ['ready', 'audio', 'failed', 'audio']);
  assert.equal((sent[1] as { id: string }).id, first.id);
});

test('silence and broken samples never reach the window', () => {
  const { sent, handle } = run(({ text }) => (text === 'quiet' ? new Float32Array(500) : new Float32Array(500).fill(Number.NaN).fill(7, 100, 200)));
  handle(init);
  handle(piece({ text: 'quiet' }));
  handle(piece());
  assert.equal(sent[1]?.type, 'failed');
  const audio = sent[2] as Extract<TtsOutput, { type: 'audio' }>;
  assert.ok(audio.samples.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
});

test('a load that fails says so, and a piece without an engine fails', () => {
  const sent: TtsOutput[] = [];
  const handle = createTtsHandler({ makeSynthesizer: () => { throw new Error('no model'); }, send: (message) => sent.push(message) });
  handle(init);
  handle(piece());
  assert.deepEqual(sent.map((message) => message.type), ['init-failed', 'failed']);
});

test('what does not follow the protocol is dropped', () => {
  for (const bad of [
    piece({ text: 'a'.repeat(201) }), piece({ text: '' }), piece({ language: '../fr' }), piece({ speaker: -1 }), piece({ id: 'x' }), piece({ extra: 1 }),
    { ...init, files: { ...init.files, model: '../voice.onnx' } }, { ...init, files: { ...init.files, model: 'voice.exe' } }, null, 'init',
  ]) assert.equal(ttsInputSchema.safeParse(bad).success, false, JSON.stringify(bad)?.slice(0, 80));
});

test('the catalog entry makes a valid init, every file inside the model folder', () => {
  assert.ok(ttsInitSchema.safeParse(init).success);
  const config = ttsConfig(init) as { model: { vits: Record<string, string>; numThreads: number } };
  assert.equal(config.model.vits.model, join('model', 'fr_FR-siwis-medium.onnx'));
  assert.equal(config.model.vits.dataDir, join('model', 'espeak-ng-data'));
  assert.equal(config.model.numThreads, 4);
});

test('letters the voice has no table for are left out before the engine sees them', () => {
  assert.equal(pronounceable('Bonjour \u65e5\u672c, \u00e7a va ?'), 'Bonjour  , \u00e7a va ?');
  assert.equal(pronounceable('\u0395\u03bb\u03bb\u03ac\u03b4\u03b1'), '');
});

test('a piece the voice cannot pronounce is a pause, and the answer goes on', () => {
  const sent: unknown[] = [];
  const handle = createTtsHandler({
    makeSynthesizer: () => ({ sampleRate: 1_000, generate: () => new Float32Array(0) }),
    send: (message) => { sent.push(message); },
  });
  handle(init);
  const id = '3f2b8c1e-0f6a-4c55-9d2b-6a1f5f0f9a10';
  handle({ type: 'synth', id, index: 0, text: '\u65e5\u672c', pauseMs: 200, language: 'fr', speaker: 0 });
  const audio = sent.at(-1) as { type: string; samples: Float32Array };
  assert.equal(audio.type, 'audio');
  assert.equal(audio.samples.length, 200);
});
