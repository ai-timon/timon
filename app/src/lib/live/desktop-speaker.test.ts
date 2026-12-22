/**
 * The desktop's local voice as a chain part: which call it speaks in, the
 * order of its sentences, the cut, and what happens when it breaks.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { LiveSpeaker } from './chain';
import { desktopSpeaker, fittingSpeaker, installedVoices, readInstalledVoices, voiceBridge, webAudioOutput, type VoiceBridge, type VoiceOutput } from './desktop-speaker';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const voiceEntry = (status: string) => ({ id: 'v', state: { status }, model: { languages: { codes: ['fr'] }, speakers: ['siwis'] } });
const overview = (status: string) => ({ engine: 'available', voices: [voiceEntry(status)] });

function fakeBridge(answer: unknown = { ok: true }) {
  const listeners = new Set<(event: unknown) => void>();
  const said: Array<{ utteranceId: string; text: string; language: string; speaker?: string }> = [];
  const cancelled: string[] = [];
  let warmed = 0;
  const bridge: VoiceBridge = {
    list: async () => overview('ready'),
    warm: async () => { warmed += 1; return { ok: true }; },
    say: async (request) => { said.push(request); return answer; },
    cancel: async (id) => { cancelled.push(id); },
    onEvent: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
  const emit = (event: unknown): void => { for (const l of [...listeners]) l(event); };
  const audio = (index: number, last: boolean, length = 100): void =>
    emit({ type: 'audio', utteranceId: said.at(-1)?.utteranceId, index, samples: new Float32Array(length), sampleRate: 1_000, last });
  return { bridge, said, cancelled, emit, audio, listeners, warmed: () => warmed };
}

function fakeOutput() {
  const queue: Array<() => void> = [];
  let cuts = 0;
  const output: VoiceOutput = { play: (_s, _r, ended) => { queue.push(ended); }, cut: () => { cuts += 1; queue.length = 0; } };
  return { output, queue, cuts: () => cuts };
}

function fallbackVoice() {
  const spoken: string[] = [];
  const speaker: LiveSpeaker = { part: 'browser-voice', locality: 'unknown', speak: async (text) => { spoken.push(text); return 'done'; }, cancel: () => {} };
  return { speaker, spoken };
}

test('no bridge in a browser or an older desktop; a whole one is taken', () => {
  assert.equal(voiceBridge(undefined), null);
  assert.equal(voiceBridge({ timonDesktop: { speech: {} } }), null);
  assert.equal(voiceBridge({ timonDesktop: { speech: { voice: { list: () => {} } } } }), null);
  assert.ok(voiceBridge({ timonDesktop: { speech: { voice: fakeBridge().bridge } } }));
});

test('only a voice fully installed counts, and a strange answer is no voice', () => {
  assert.deepEqual(readInstalledVoices(overview('ready')), [{ languages: ['fr'], speakers: ['siwis'] }]);
  for (const answer of [overview('downloading'), { ...overview('ready'), engine: 'not-installed' }, null, 'x', { engine: 'available' }]) {
    assert.deepEqual(readInstalledVoices(answer), []);
  }
  assert.deepEqual(readInstalledVoices({ engine: 'available', voices: [null, { state: { status: 'ready' } }] })[0]?.languages, []);
});

test('the local voice speaks its languages, and leaves a system voice named in the settings alone', () => {
  const voices = [{ languages: ['fr'], speakers: ['siwis'] }];
  assert.deepEqual(fittingSpeaker(voices, 'fr-FR', ''), {});
  assert.deepEqual(fittingSpeaker(voices, 'fr-FR', ' Siwis '), { speaker: 'siwis' });
  assert.equal(fittingSpeaker(voices, 'fr-FR', 'Denise'), null);
  assert.equal(fittingSpeaker(voices, 'en-US', ''), null);
  assert.equal(fittingSpeaker([], 'fr-FR', ''), null);
  const several = [...voices, { languages: ['fr'], speakers: ['jessica', 'pierre'] }];
  assert.deepEqual(fittingSpeaker(several, 'fr-FR', 'Pierre'), { speaker: 'pierre' }, 'any installed voice of the language counts');
});

test('a finished download makes the voice available without a reload', async () => {
  let status = 'downloading';
  let reads = 0;
  let listener: (event: unknown) => void = () => {};
  const bridge = { ...fakeBridge().bridge, list: async () => { reads += 1; return overview(status); } };
  const installed = installedVoices(bridge, { timonDesktop: { speech: { onEvent: (l: typeof listener) => { listener = l; return () => { listener = () => {}; }; } } } });
  await installed.refresh();
  assert.equal(installed.fitting('fr-FR', ''), null);
  const stop = installed.watch();
  listener({ type: 'model-state', state: { modelId: 'v', status: 'downloading' } });
  listener({ type: 'model-state', state: { modelId: 'v', status: 'downloading' } });
  status = 'ready';
  listener({ type: 'model-state', state: { modelId: 'v', status: 'ready' } });
  await tick();
  assert.deepEqual(installed.fitting('fr-FR', ''), {});
  assert.equal(reads, 3, 'the progress of a download is not read each time');
  stop();
});

test('the engine is warmed as the speaker is made, and an answer ends with its last sentence heard', async () => {
  const f = fakeBridge();
  const o = fakeOutput();
  const s = desktopSpeaker({ bridge: f.bridge, language: () => 'fr-FR', speaker: 'siwis', fallback: () => null, output: o.output });
  assert.equal(f.warmed(), 1);
  let outcome = '';
  const said = s.speak('Bonjour. Voici la suite.').then((v) => { outcome = v; });
  await tick();
  assert.deepEqual({ ...f.said[0], utteranceId: '' }, { utteranceId: '', text: 'Bonjour. Voici la suite.', language: 'fr-FR', speaker: 'siwis' });
  f.audio(0, false);
  o.queue.shift()?.();
  await tick();
  assert.equal(outcome, '', 'the next sentence is still to come');
  f.audio(1, true);
  await tick();
  assert.equal(outcome, '');
  o.queue.shift()?.();
  await said;
  assert.equal(outcome, 'done');
  assert.equal(o.cuts(), 0);
  assert.equal(f.listeners.size, 0);
});

test('a cut silences at once, drops the rest and ignores what still arrives', async () => {
  const f = fakeBridge();
  const o = fakeOutput();
  const s = desktopSpeaker({ bridge: f.bridge, language: () => 'fr', fallback: () => null, output: o.output });
  const said = s.speak('Une longue phrase.');
  await tick();
  f.audio(0, false);
  s.cancel();
  assert.equal(o.cuts(), 1);
  assert.equal(await said, 'interrupted');
  assert.deepEqual(f.cancelled, [f.said[0]?.utteranceId]);
  f.audio(1, true);
  assert.equal(o.queue.length, 0);
  s.cancel();
  assert.equal(o.cuts(), 1);
});

test('a voice that breaks before a sound hands the call to the other one, for good', async () => {
  const f = fakeBridge();
  const o = fakeOutput();
  const other = fallbackVoice();
  const s = desktopSpeaker({ bridge: f.bridge, language: () => 'fr', fallback: () => other.speaker, output: o.output });
  const said = s.speak('Un.');
  await tick();
  f.emit({ type: 'failed', utteranceId: f.said[0]?.utteranceId, code: 'engine-crashed' });
  assert.equal(await said, 'done');
  assert.equal(await s.speak('Deux.'), 'done');
  assert.deepEqual(other.spoken, ['Un.', 'Deux.']);
  assert.equal(f.said.length, 1);
});

test('words already begun are not said twice by the voice that takes over', async () => {
  const f = fakeBridge();
  const other = fallbackVoice();
  const s = desktopSpeaker({ bridge: f.bridge, language: () => 'fr', fallback: () => other.speaker, output: fakeOutput().output });
  const said = s.speak('Un. Deux.');
  await tick();
  f.audio(0, false);
  f.emit({ type: 'failed', utteranceId: f.said[0]?.utteranceId, code: 'engine-crashed' });
  assert.equal(await said, 'interrupted');
  assert.deepEqual(other.spoken, []);
});

test('a refused, silent or stuck voice never holds the call; a text with nothing to say is done', async () => {
  const run = (answer: unknown, silenceMs?: number) => {
    const speaker = desktopSpeaker({ bridge: fakeBridge(answer).bridge, language: () => 'fr', fallback: () => null, output: fakeOutput().output, silenceMs });
    return speaker.speak('Un.');
  };
  assert.equal(await run({ ok: false, code: 'model-missing' }), 'interrupted');
  assert.equal(await run('?'), 'interrupted');
  assert.equal(await run({ ok: true }, 10), 'interrupted');
  assert.equal(await run({ ok: false, code: 'nothing-to-say' }), 'done');
});

test('Web Audio: sentences follow each other, a cut fades over 25 ms and the next answer has its own level', () => {
  const starts: number[] = [];
  const stops: number[] = [];
  const ramps: Array<[number, number]> = [];
  let gains = 0;
  const context = {
    state: 'running', currentTime: 10, destination: {},
    createGain: () => { gains += 1; return { connect: () => {}, gain: { setValueAtTime: () => {}, linearRampToValueAtTime: (v: number, at: number) => { ramps.push([v, at]); } } }; },
    createBuffer: (_c: number, length: number, rate: number) => ({ duration: length / rate, getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => ({ buffer: null, onended: null, connect: () => {}, start: (at: number) => { starts.push(at); }, stop: (at: number) => { stops.push(at); } }),
  } as unknown as AudioContext;
  const out = webAudioOutput(() => context);
  out.play(new Float32Array(1_000), 1_000, () => {});
  out.play(new Float32Array(500), 1_000, () => {});
  assert.deepEqual(starts, [10, 11]);
  out.cut();
  assert.deepEqual(ramps, [[0, 10.025]]);
  assert.deepEqual(stops, [10.025, 10.025]);
  out.play(new Float32Array(10), 1_000, () => {});
  assert.equal(starts[2], 10);
  assert.equal(gains, 2);
});
