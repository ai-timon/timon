/**
 * The chain's listening part: where the voice goes decides the part the
 * server is told about (an undeclared engine is never used), and a
 * recognizer's results hand over each finalized phrase once, whether it
 * lists phrases one by one (Web Speech) or joins them (an engine).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterRecognizerError, bargeIn, listeningPart, liveDictationChoice, pickVoice, readLines, readResults, retryDelay, serverThinker, voiceActivity, voiceGate } from './parts';

const result = (transcript: string, isFinal: boolean) => ({ 0: { transcript }, isFinal });

test('the dictation Live names: the browser\'s, a registered engine, or the chat\'s', () => {
  const engines = [{ pluginId: 'p', engine: { id: 'whisper-local', label: 'Whisper' } }];
  assert.deepEqual(liveDictationChoice('', engines), { choice: null, unknown: false });
  assert.deepEqual(liveDictationChoice('web-speech', engines), { choice: { kind: 'web-speech' }, unknown: false });
  assert.deepEqual(liveDictationChoice('whisper-local', engines), { choice: { kind: 'engine', pluginId: 'p', engineId: 'whisper-local', label: 'Whisper' }, unknown: false });
  assert.deepEqual(liveDictationChoice('gone', engines), { choice: null, unknown: true });
});

test('a system voice named in the settings wins, whatever its language', () => {
  const voices = [
    { name: 'Microsoft Hortense', lang: 'fr-FR', default: true },
    { name: 'Microsoft Denise Online (Natural)', lang: 'fr-FR', default: false },
    { name: 'Microsoft Guy Online (Natural)', lang: 'en-US', default: false },
  ];
  assert.equal(pickVoice(voices, 'fr-FR'), 1);
  assert.equal(pickVoice(voices, 'fr-FR', 'hortense'), 0);
  assert.equal(pickVoice(voices, 'fr-FR', 'Guy'), 2);
});

test('a voice clearly over Timon\'s echo cuts it, once; its own echo never does', () => {
  const b = bargeIn();
  b.timonSpeaking(true, 0);
  let fired = 0;
  // Timon's echo, steady: never enough.
  for (let at = 0; at <= 2_000; at += 50) if (b.sample(at, 0.03)) fired += 1;
  assert.equal(fired, 0);
  // The person speaks over it for 300 ms.
  for (let at = 2_050; at <= 2_400; at += 50) if (b.sample(at, 0.2)) fired += 1;
  assert.equal(fired, 1);
  // A short knock does not count.
  b.timonSpeaking(true, 3_000);
  for (let at = 3_000; at <= 4_000; at += 50) b.sample(at, 0.03);
  assert.equal(b.sample(4_050, 0.3) || b.sample(4_100, 0.3) || b.sample(4_150, 0.03), false);
  // A curt "stop", strong but under 250 ms, does; as short but faint, it may be Timon's echo.
  const says = (level: number): boolean => {
    b.timonSpeaking(true, 0);
    for (let at = 0; at <= 1_000; at += 50) b.sample(at, 0.005);
    return [1_050, 1_100, 1_150, 1_200].map((at) => b.sample(at, level)).includes(true);
  };
  assert.equal(says(0.25), true);
  assert.equal(says(0.05), false);
  // Nothing is watched while Timon is silent.
  b.timonSpeaking(false, 5_000);
  assert.equal(b.sample(5_500, 0.5), false);
});

test('a voice is heard from the level alone, and stops being heard a moment after it ends', () => {
  const v = voiceActivity();
  for (let at = 0; at < 2_000; at += 50) v.sample(at, 0.005);
  assert.equal(v.active(2_000), false, 'the room alone is no voice');
  v.sample(2_050, 0.1);
  assert.equal(v.active(2_100), true);
  assert.equal(v.active(2_600), false);
  v.timonSpeaking(true);
  v.sample(3_000, 0.2);
  assert.equal(v.active(3_050), false, 'Timon\'s own voice does not count');
});

test('after a network hiccup the recognizer opens again, each try waiting longer, capped', () => {
  assert.equal(retryDelay(0), 0);
  assert.equal(retryDelay(1), 500);
  assert.equal(retryDelay(3), 2_000);
  assert.equal(retryDelay(10), 8_000);
});

test('a busy microphone or the network gets new tries, counted; silence is never counted; a refusal ends listening', () => {
  assert.deepEqual(afterRecognizerError('no-speech', 4), { goOn: true, retries: 4 });
  assert.deepEqual(afterRecognizerError('audio-capture', 0), { goOn: true, retries: 1 });
  assert.deepEqual(afterRecognizerError('network', 9), { goOn: true, retries: 10 });
  assert.deepEqual(afterRecognizerError('audio-capture', 10), { goOn: false, retries: 11 });
  assert.equal(afterRecognizerError('not-allowed', 0).goOn, false);
});

test('where the voice goes names the part and its locality', () => {
  assert.deepEqual(listeningPart('web-speech', null), { part: 'web-speech', locality: 'remote' });
  assert.deepEqual(listeningPart('engine:local', { kind: 'device' }), { part: 'sherpa-local', locality: 'local' });
  assert.deepEqual(listeningPart('engine:x', { kind: 'hosts', hosts: ['stt.example.com'] }), { part: 'dictation-remote', locality: 'remote' });
  assert.equal(listeningPart('engine:x', { kind: 'undeclared' }), null);
});

test('each finalized phrase is handed over once, partial words apart', () => {
  // Web Speech: one result per phrase.
  let read = readResults([result('On Atlas', true), result('ask Lea', false)], '');
  assert.deepEqual([read.final, read.partial], ['On Atlas', 'ask Lea']);
  read = readResults([result('On Atlas', true), result('ask Lea to read it.', true)], read.consumed);
  assert.equal(read.final, 'ask Lea to read it.');
  // An engine: one result joining every final so far.
  read = readResults([result('Hello.', true)], '');
  read = readResults([result('Hello. Stop the tests.', true)], read.consumed);
  assert.equal(read.final, 'Stop the tests.');
});

test('only a phrase said clearly louder than the room counts as the person at the microphone', () => {
  const gate = voiceGate();
  // Ten seconds of a room where people talk at a distance: levels around 0.02.
  for (let at = 0; at < 10_000; at += 50) gate.sample(at, 0.015 + (at % 300) / 30_000);
  // Someone across the room says a phrase: no louder than the room.
  for (let at = 10_000; at < 11_000; at += 50) gate.sample(at, 0.03);
  assert.equal(gate.near(10_500), false);
  // The person at the microphone: several times the room's level.
  for (let at = 12_000; at < 13_000; at += 50) gate.sample(at, 0.12);
  assert.equal(gate.near(12_600), true);
});

test('the person\'s own talking never becomes "the room": their next phrase still counts, even said a little lower', () => {
  const gate = voiceGate();
  const v = voiceActivity();
  // Twenty seconds of a conversation: the person speaks 60 % of the time (0.12), the room is at 0.01.
  for (let at = 0; at < 20_000; at += 50) {
    const level = at % 1_000 < 600 ? 0.12 : 0.01;
    gate.sample(at, level);
    v.sample(at, level);
  }
  // The rest of the sentence, a little lower than the start.
  for (let at = 20_000; at < 21_500; at += 50) { gate.sample(at, 0.06); v.sample(at, 0.06); }
  assert.equal(gate.near(21_000), true);
  assert.equal(v.active(21_500), true, 'still talking: the phrase waits for its end');
});

test('before the room has been heard, a phrase counts unless it is near silence', () => {
  const gate = voiceGate();
  gate.sample(0, 0.05);
  assert.equal(gate.near(0), true);
  const quiet = voiceGate();
  quiet.sample(0, 0.002);
  assert.equal(quiet.near(0), false);
  assert.equal(voiceGate().near(0), true, 'no level read at all: the gate stays out of the way');
});

test('the voice is the most natural one of the language, never another language', () => {
  const voice = (name: string, lang: string, isDefault = false) => ({ name, lang, default: isDefault });
  const voices = [voice('Zira', 'en-US', true), voice('Hortense', 'fr-FR'), voice('Denise Online (Natural)', 'fr-FR'), voice('Sylvie', 'fr-CA')];
  assert.equal(pickVoice(voices, 'fr-FR'), 2);
  assert.equal(pickVoice(voices.slice(0, 2), 'fr-FR'), 1);
  assert.equal(pickVoice([voice('Sylvie', 'fr-CA')], 'fr-FR'), 0, 'the same language from another country beats none');
  assert.equal(pickVoice([voice('Zira', 'en-US', true)], 'fr-FR'), -1, 'no voice of the language: the browser picks');
});

test('a reply sent line by line is read as it comes, whatever the pieces', async () => {
  const bytes = new TextEncoder().encode('{"early":"Déjà prêt."}\n{"reply":{"say":"Déjà prêt. Voilà."}}\n'); // french-ok: French speech is what this reads
  const stream = new ReadableStream<Uint8Array>({ start(c) { for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7)); c.close(); } });
  const seen: unknown[] = [];
  const last = await readLines(stream, (line) => seen.push(line));
  assert.deepEqual(seen, [{ early: 'Déjà prêt.' }, { reply: { say: 'Déjà prêt. Voilà.' } }]); // french-ok: French speech is what this reads
  assert.deepEqual(last, seen[1]);
});

test('the thinker hands over the first sentence, then the whole reply or its failure', async () => {
  const answer = async (lines: Array<Record<string, unknown>>) => {
    const said: string[] = [];
    const thinker = serverThinker(async (_path, init) => { for (const l of lines) init?.onLine?.(l); return { ok: true, status: 200, body: lines.at(-1)! }; });
    return { result: await thinker.think('c', 'u1', 'x', { onSay: (s) => said.push(s) }), said };
  };
  assert.deepEqual(await answer([{ early: 'One.' }, { reply: { say: 'One. Two.', work: null } }]), { result: { ok: true, say: 'One. Two.', work: null }, said: ['One.'] });
  assert.deepEqual((await answer([{ early: 'One.' }, { failed: { code: 'live_dialogue_failed' } }])).result, { ok: false, code: 'live_dialogue_failed' });
  assert.equal((await answer([{ early: 'One.' }])).result.ok, false, 'a reply cut after its first sentence');
  assert.deepEqual(await answer([{ say: 'Plain.', work: null }]), { result: { ok: true, say: 'Plain.', work: null }, said: [] });
});
