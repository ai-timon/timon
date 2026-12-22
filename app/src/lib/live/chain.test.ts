/**
 * The interchangeable chain with stand-in parts: a final turn goes to the
 * thinker, its answer is said and its work proposed against that turn; the
 * person speaking over Timon cuts the voice and the queued sentences; one
 * answer at a time; a failed thinker is said, never guessed; the hang-up
 * closes the microphone and drops a late answer.
 */
// french-ok-file: phrases a French-speaking person says to Timon, which the chain must hear
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bareStop, callsTimon, callsTimonLoosely, chainEngine, chainLocality, onlyNoise, type ListenerHandlers, type LiveListener, type LiveSpeaker, type LiveThinker, type LiveWaker, type ThinkResult, soundsFinished } from './chain';
import type { EngineEvents, EngineProposal, EngineTurn, SpeakOutcome } from './engine';

function parts() {
  let handlers: ListenerHandlers | null = null;
  let micOpen = false;
  const listener: LiveListener = {
    part: 'sherpa-local', locality: 'local', realMicrophone: true,
    start: (h) => { handlers = h; micOpen = true; },
    stop: () => { micOpen = false; },
  };
  const spoken: string[] = [];
  let finish: ((o: SpeakOutcome) => void) | null = null;
  let cancels = 0;
  const speaker: LiveSpeaker = {
    part: 'piper', locality: 'local',
    speak: (text) => { spoken.push(text); return new Promise<SpeakOutcome>((r) => { finish = r; }); },
    cancel: () => { cancels += 1; finish?.('interrupted'); finish = null; },
  };
  const asked: Array<{ callId: string; turnId: string; text: string }> = [];
  const answers: Array<(r: ThinkResult) => void> = [];
  const thinker: LiveThinker = {
    part: 'timon-dialogue', locality: 'unknown',
    think: (callId, turnId, text) => { asked.push({ callId, turnId, text }); return new Promise((r) => { answers.push(r); }); },
  };
  return {
    parts: { listener, speaker, thinker },
    hear: () => handlers!,
    micOpen: () => micOpen,
    spoken, asked, answers,
    endSentence: () => { const f = finish; finish = null; f?.('done'); },
    cancels: () => cancels,
  };
}

function recorder() {
  const turns: EngineTurn[] = [];
  const proposals: EngineProposal[] = [];
  const speaking: boolean[] = [];
  const events: EngineEvents = {
    turn: (t) => turns.push(t),
    proposal: (p) => proposals.push(p),
    userSpeaking: () => {},
    speaking: (on) => speaking.push(on),
  };
  return { events, turns, proposals, speaking };
}

const tick = () => new Promise<void>((r) => { setTimeout(r, 0); });

test('a final turn is answered aloud, and its work is proposed against that turn', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, (code) => `failed:${code}`);
  await engine.start(r.events, { callId: 'lcall_1' });
  p.hear().final('On Atlas, ask Lea to read the report.');
  assert.equal(p.asked[0]?.callId, 'lcall_1');
  const userTurn = r.turns[0]!;
  p.answers[0]!({ ok: true, say: 'Lea reads it.', work: { project: 'atlas', jobs: [{ agent: 'lea', kind: 'test-report', action: 'Read it.', source: 'r.json', announce: 'on_failure' }] } });
  await tick();
  assert.deepEqual(r.turns.map((t) => t.role), ['user', 'assistant']);
  assert.equal(r.proposals[0]?.turnId, userTurn.turnId);
  assert.equal(r.proposals[0]?.jobs[0]?.key, 'j1');
  assert.deepEqual(p.spoken, ['Lea reads it.']);
});

test('speaking over Timon cuts its voice and the queued sentences', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start(r.events, { callId: 'c' });
  const first = engine.speak('First sentence.');
  const second = engine.speak('Second sentence.');
  await tick();
  assert.deepEqual(p.spoken, ['First sentence.']);
  p.hear().partial('wait');
  assert.equal(await first, 'interrupted');
  assert.equal(await second, 'interrupted');
  assert.deepEqual(p.spoken, ['First sentence.'], 'the queued sentence is never said');
});

test('a voice heard over Timon cuts it before any word is recognized', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start(r.events, { callId: 'c' });
  const said = engine.speak('A long sentence.');
  await tick();
  p.hear().voice?.();
  assert.equal(await said, 'interrupted');
});

test('a phrase cut by a short pause waits for the rest before Timon answers', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x', { holdMs: 20 });
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('But it is not bad and');
  p.hear().partial('the rest');
  await new Promise((done) => { setTimeout(done, 40); });
  assert.equal(p.asked.length, 0, 'the person is still speaking');
  p.hear().final('the rest comes now.');
  await new Promise((done) => { setTimeout(done, 40); });
  assert.deepEqual(p.asked.map((a) => a.text), ['But it is not bad and the rest comes now.']);
  engine.stop();
});

test('what the person said stays on screen while it waits for its end, never on standby', async () => {
  const p = parts();
  const r = recorder();
  const shown: string[] = [];
  const engine = chainEngine(p.parts, () => 'x', { holdMs: 20 });
  await engine.start({ ...r.events, userSpeaking: (on, text) => shown.push(on ? text : '-'), standby: () => {}, forget: () => {} }, { callId: 'c' });
  p.hear().partial('So I');
  p.hear().final('So I think');
  p.hear().partial('we');
  assert.deepEqual(shown, ['So I', 'So I think', 'So I think we'], 'the held words, then the new ones after them');
  p.hear().final('we should.');
  await new Promise((done) => { setTimeout(done, 40); });
  assert.equal(shown.at(-1), '-', 'shown as a turn once released');
  p.answers[0]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  shown.length = 0;
  p.hear().final('Between us, the match was great.');
  assert.deepEqual(shown, ['-'], 'words on standby are never shown');
  engine.stop();
});

test('a phrase is not answered while the microphone still hears a voice', async () => {
  const p = parts();
  const r = recorder();
  let talking = true;
  const engine = chainEngine({ ...p.parts, listener: { ...p.parts.listener, hearsVoice: () => talking } }, () => 'x', { holdMs: 20 });
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('So what I mean is');
  await new Promise((done) => { setTimeout(done, 80); });
  assert.equal(p.asked.length, 0, 'still talking, no words yet');
  talking = false;
  await new Promise((done) => { setTimeout(done, 300); });
  assert.deepEqual(p.asked.map((a) => a.text), ['So what I mean is']);
  engine.stop();
});

test('sentences queue up: the next one starts when the first is done', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start(r.events, { callId: 'c' });
  const first = engine.speak('One.');
  const second = engine.speak('Two.');
  await tick();
  p.endSentence();
  assert.equal(await first, 'done');
  await tick();
  assert.deepEqual(p.spoken, ['One.', 'Two.']);
  p.endSentence();
  assert.equal(await second, 'done');
});

test('one answer at a time: words heard meanwhile wait, only the latest are answered', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start(r.events, { callId: 'c' });
  engine.hear('one');
  engine.hear('two');
  engine.hear('three');
  assert.equal(p.asked.length, 1);
  p.answers[0]!({ ok: true, say: 'Answer one.', work: null });
  await tick();
  assert.deepEqual(p.asked.map((a) => a.text), ['one', 'three']);
});

test('a thinker that fails is said as such, and nothing is proposed', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, (code) => `failed:${code}`);
  await engine.start(r.events, { callId: 'c' });
  engine.hear('Start the tests.');
  p.answers[0]!({ ok: false, code: 'live_dialogue_unreadable' });
  await tick();
  assert.equal(r.turns.at(-1)?.text, 'failed:live_dialogue_unreadable');
  assert.equal(r.proposals.length, 0);
});

test('a thinker that throws is said as a failure too, and the next words are answered', async () => {
  const p = parts();
  const r = recorder();
  let throws = true;
  const thinker: LiveThinker = { ...p.parts.thinker, think: (c, t, text) => (throws ? Promise.reject(new Error('plugin down')) : p.parts.thinker.think(c, t, text)) };
  const engine = chainEngine({ ...p.parts, thinker }, (code) => `failed:${code}`);
  await engine.start(r.events, { callId: 'c' });
  engine.hear('Start the tests.');
  await tick();
  assert.equal(r.turns.at(-1)?.text, 'failed:thinker_failed');
  throws = false;
  engine.hear('Still there?');
  assert.equal(p.asked.at(-1)?.text, 'Still there?');
  engine.stop();
});

test('a thinker that waits again once the person stopped is a failure, never asked forever', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, (code) => `failed:${code}`, { patienceMs: 40 });
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('So the idea is');
  p.answers[0]!({ ok: true, say: '', wait: true, work: null });
  // The silence is looked at every 250 ms.
  await new Promise((done) => { setTimeout(done, 400); });
  assert.equal(p.asked.length, 2, 'asked again, told to answer');
  p.answers[1]!({ ok: true, say: '', wait: true, work: null });
  await new Promise((done) => { setTimeout(done, 600); });
  assert.equal(p.asked.length, 2, 'never a third time');
  assert.equal(r.turns.at(-1)?.text, 'failed:live_dialogue_unreadable');
  engine.stop();
});

test('words heard while an answer puts Timon on standby are erased, unless they call it', async () => {
  for (const [later, wakes] of [['Talk to you later.', false], ['Timon, one more thing.', true]] as const) {
    const p = parts();
    const r = recorder();
    const forgotten: string[] = [];
    const standby: boolean[] = [];
    const engine = chainEngine(p.parts, () => 'x');
    await engine.start({ ...r.events, standby: (on) => standby.push(on), forget: (id) => forgotten.push(id) }, { callId: 'c' });
    engine.hear('Did you see the game?');
    engine.hear(later);
    const laterTurn = r.turns.at(-1)!.turnId;
    p.answers[0]!({ ok: true, say: '', standby: true, work: null });
    await tick();
    if (wakes) {
      assert.deepEqual(standby, [true, false], later);
      assert.equal(p.asked.at(-1)?.text, later);
    } else {
      assert.deepEqual(standby, [true], later);
      assert.ok(forgotten.includes(laterTurn), 'the words that waited are erased');
      assert.equal(p.asked.length, 1, 'and never sent');
    }
    engine.stop();
  }
});

test('hanging up closes the microphone now and drops a late answer', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start(r.events, { callId: 'c' });
  engine.hear('Read the report.');
  engine.stop();
  assert.equal(p.micOpen(), false);
  p.answers[0]!({ ok: true, say: 'Too late.', work: { project: 'atlas', jobs: [{ agent: 'lea', kind: 'test-report', action: 'Read.', source: null, announce: 'never' }] } });
  await tick();
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(p.spoken, []);
});

test('a microphone that stops on its own is reported, and the call goes on in writing', async () => {
  const p = parts();
  const r = recorder();
  let lost = 0;
  const engine = chainEngine(p.parts, (code) => `failed:${code}`);
  await engine.start({ ...r.events, microphoneLost: () => { lost += 1; } }, { callId: 'c' });
  p.hear().failed('not-allowed');
  assert.equal(lost, 1);
  assert.equal(r.turns.at(-1)?.text, 'failed:listener:not-allowed');
  engine.hear('Still there?');
  assert.equal(p.asked.at(-1)?.text, 'Still there?');
});

test('words not meant for Timon: a sound, then only its name calls it back', async () => {
  const p = parts();
  const r = recorder();
  const cues: string[] = [];
  const standby: boolean[] = [];
  const forgotten: string[] = [];
  const engine = chainEngine({ ...p.parts, speaker: { ...p.parts.speaker, cue: (k) => cues.push(k) } }, () => 'x');
  await engine.start({ ...r.events, standby: (on) => standby.push(on), forget: (id) => forgotten.push(id) }, { callId: 'c' });
  p.hear().final('Did you see the game last night?');
  p.answers[0]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  assert.deepEqual(forgotten, [r.turns[0]!.turnId], 'the words not meant for Timon are erased');
  assert.deepEqual(cues, ['standby']);
  assert.deepEqual(standby, [true]);
  assert.deepEqual(p.spoken, [], 'nothing is said');
  const before = r.turns.length;
  p.hear().partial('and then he');
  p.hear().final('And then he left.');
  assert.equal(r.turns.length, before, 'words on standby are neither shown nor kept');
  assert.equal(p.asked.length, 1, 'nor sent');
  p.hear().final('Timon, start the tests on Atlas.');
  assert.deepEqual(cues, ['standby', 'wake']);
  assert.deepEqual(standby, [true, false]);
  assert.equal(p.asked.at(-1)?.text, 'Timon, start the tests on Atlas.');
});

/** A wake-word detector that hears the microphone: the dictation then wakes Timon on its exact name only. */
const listeningWaker: LiveWaker = { part: 'desktop-kws', locality: 'local', start: () => {}, stop: () => {}, listening: () => true };

test('on standby, with a detector listening, other words stay out and a look-alike name still wakes Timon', async () => {
  const p = parts();
  const r = recorder();
  let talking = false;
  const engine = chainEngine({ ...p.parts, waker: listeningWaker, listener: { ...p.parts.listener, hearsVoice: () => talking } }, () => 'x', { holdMs: 20, lang: () => 'fr-FR' });
  await engine.start({ ...r.events, standby: () => {}, forget: () => {} }, { callId: 'c' });
  p.hear().final('By the way the sound is on.');
  await new Promise((done) => { setTimeout(done, 40); });
  p.answers[0]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  for (const words of ['Can you hear me?', 'Hello?']) {
    talking = true;
    p.hear().partial(words);
    p.hear().final(words);
    talking = false;
    await new Promise((done) => { setTimeout(done, 60); });
  }
  p.hear().partial('Simon');
  p.hear().final('Simon.');
  p.hear().final('S');
  await new Promise((done) => { setTimeout(done, 60); });
  assert.deepEqual(p.asked.map((a) => a.text), ['By the way the sound is on.', 'Simon.'], 'the words said between are never sent');
  engine.stop();
});

test('a thought laid out over several sentences: Timon waits, then hears it whole', async () => {
  const p = parts();
  const r = recorder();
  const forgotten: string[] = [];
  const engine = chainEngine(p.parts, () => 'x', { patienceMs: 100 });
  await engine.start({ ...r.events, forget: (id) => forgotten.push(id) }, { callId: 'c' });
  p.hear().final('For the home page I was thinking that');
  p.answers[0]!({ ok: true, say: '', wait: true, work: null });
  await tick();
  assert.deepEqual(p.spoken, [], 'nothing said while the person thinks');
  assert.equal(r.turns.length, 1, 'the beginning stays shown');
  p.hear().final('we could start with the prices.');
  assert.deepEqual(forgotten, [r.turns[0]!.turnId], 'the beginning gives way to the whole thought');
  assert.equal(p.asked.at(-1)?.text, 'For the home page I was thinking that we could start with the prices.');
  assert.equal(r.turns.at(-1)?.text, 'For the home page I was thinking that we could start with the prices.');
  engine.stop();
});

test('after a wait, a long enough silence gets an answer to what was said', async () => {
  const p = parts();
  const r = recorder();
  let talking = false;
  const asks: Array<boolean | undefined> = [];
  const thinker = { ...p.parts.thinker, think: (c: string, t: string, text: string, how?: { mustAnswer?: boolean }) => { asks.push(how?.mustAnswer); return p.parts.thinker.think(c, t, text); } };
  const engine = chainEngine({ ...p.parts, thinker, listener: { ...p.parts.listener, hearsVoice: () => talking } }, () => 'x', { patienceMs: 120 });
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('So the idea is');
  p.answers[0]!({ ok: true, say: '', wait: true, work: null });
  await tick();
  // A voice still sounding (a long "uh…") keeps Timon waiting.
  talking = true;
  await new Promise((done) => { setTimeout(done, 300); });
  assert.equal(p.asked.length, 1, 'no answer while a voice is heard');
  talking = false;
  await new Promise((done) => { setTimeout(done, 450); });
  assert.deepEqual(asks, [undefined, true], 'asked again, told to answer now');
  assert.equal(p.asked.at(-1)?.text, 'So the idea is');
  engine.stop();
});

test('a button calls Timon back from standby, with its sound', async () => {
  const p = parts();
  const r = recorder();
  const cues: string[] = [];
  const standby: boolean[] = [];
  const engine = chainEngine({ ...p.parts, speaker: { ...p.parts.speaker, cue: (k) => cues.push(k) } }, () => 'x');
  await engine.start({ ...r.events, standby: (on) => standby.push(on), forget: () => {} }, { callId: 'c' });
  p.hear().final('Between us.');
  p.answers[0]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  engine.wake?.();
  assert.deepEqual(standby, [true, false]);
  assert.deepEqual(cues, ['standby', 'wake']);
  p.hear().final('Read the report.');
  assert.equal(p.asked.at(-1)?.text, 'Read the report.', 'spoken words reach Timon again');
  engine.stop();
});

test('a waker listens only during standby, and its "Timon" calls Timon back', async () => {
  const p = parts();
  const r = recorder();
  const log: string[] = [];
  let heard: (() => void) | null = null;
  const waker: LiveWaker = {
    part: 'desktop-kws', locality: 'local',
    start: (h) => { heard = h; log.push('start'); },
    stop: () => { heard = null; log.push('stop'); },
  };
  const standby: boolean[] = [];
  const engine = chainEngine({ ...p.parts, waker }, () => 'x');
  await engine.start({ ...r.events, standby: (on) => standby.push(on), forget: () => {} }, { callId: 'c' });
  assert.deepEqual(log, [], 'no waker while Timon is in the conversation');
  p.hear().final('Between us.');
  p.answers[0]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  assert.deepEqual(log, ['start']);
  heard!();
  assert.deepEqual(standby, [true, false]);
  assert.deepEqual(log, ['start', 'stop']);
  // The dictation wrote the name wrong: Timon is already awake, the words reach it.
  p.hear().final('Simon, read the report.');
  assert.equal(p.asked.at(-1)?.text, 'Simon, read the report.');
  engine.stop();
  assert.equal(log.at(-1), 'stop', 'hanging up closes the waker too');
});

test('a waker is as local as the rest: one remote waker makes the chain remote', () => {
  const p = parts();
  const waker: LiveWaker = { part: 'w', locality: 'remote', start: () => {}, stop: () => {} };
  assert.equal(chainLocality({ ...p.parts, thinker: { ...p.parts.thinker, locality: 'local' } }), 'local');
  assert.equal(chainLocality({ ...p.parts, thinker: { ...p.parts.thinker, locality: 'local' }, waker }), 'remote');
});

test('typed words always reach Timon on standby', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start(r.events, { callId: 'c' });
  engine.hear('talk among us');
  p.answers[0]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  engine.hear('Read the report.');
  assert.equal(p.asked.at(-1)?.text, 'Read the report.');
});

test('hesitation sounds, and lone English words for someone who speaks French, are noise', () => {
  assert.equal(onlyNoise('Um', 'fr-FR'), true);
  assert.equal(onlyNoise('Euh…', 'fr-FR'), true);
  assert.equal(onlyNoise('Yeah.', 'fr-FR'), true);
  assert.equal(onlyNoise('Like Yeah, Mm.', 'fr-FR'), true);
  assert.equal(onlyNoise('S', 'fr-FR'), true);
  assert.equal(onlyNoise('Yeah.', 'en-US'), false, 'an English speaker says yeah');
  assert.equal(onlyNoise('OK.', 'fr-FR'), false, 'OK is a word everywhere');
  assert.equal(onlyNoise('Oui.', 'fr-FR'), false);
  assert.equal(onlyNoise('Timon.', 'fr-FR'), false);
  assert.equal(onlyNoise('Non merci.', 'fr-FR'), false);
});

test('a few small English words and nothing else are noise for someone who speaks another language', () => {
  for (const t of ['Who', 'As from', 'You awesome.', "You've got the", 'It is so that.', 'Should I', 'Uh-huh yeah.']) {
    assert.equal(onlyNoise(t, 'fr-FR'), true, t);
    if (!/uh/i.test(t)) assert.equal(onlyNoise(t, 'en-GB'), false, t);
  }
  // Words that say something, in any language, are never noise.
  for (const t of ['Can you do that?', 'How are you?', 'Open the project.', 'Stop that.', 'What about Atlas?', 'Okay.', 'Tu as fini ?', 'On y va.', 'A demain.', 'Non.', 'Tu me dis.', 'Me too, Timon.']) {
    assert.equal(onlyNoise(t, 'fr-FR'), false, t);
  }
  for (const [t, lang] of [['Is dat zo?', 'nl-NL'], ['Was?', 'de-DE'], ['So was!', 'de-DE'], ['Me da igual.', 'es-ES'], ['We gaan.', 'nl-NL'], ['A me.', 'it-IT']] as const) assert.equal(onlyNoise(t, lang), false, t);
});

test('words in any script are words, and a short answer of another language is not noise', () => {
  assert.equal(onlyNoise('タイモン、テストを始めて', 'ja-JP'), false);
  assert.equal(onlyNoise('是', 'zh-CN'), false, 'a lone ideogram can be a whole answer');
  assert.equal(onlyNoise('Привет, Тимон, открой проект', 'ru-RU'), false);
  assert.equal(onlyNoise('Ελάτε εδώ', 'el-GR'), false);
  assert.equal(onlyNoise('No.', 'es-ES'), false);
  assert.equal(onlyNoise('No.', 'it-IT'), false);
  assert.equal(onlyNoise('…', 'ja-JP'), true);
});

test('noise is never shown, sent, nor cuts Timon', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x', { lang: () => 'fr-FR' });
  await engine.start(r.events, { callId: 'c' });
  const said = engine.speak('Une longue phrase.');
  await tick();
  p.hear().partial('Yeah');
  p.hear().final('Yeah.');
  assert.equal(p.cancels(), 0, 'Timon goes on');
  assert.equal(p.asked.length, 0);
  assert.equal(r.turns.length, 0);
  p.endSentence();
  assert.equal(await said, 'done');
  p.hear().final('Timon, tu es là ?');
  assert.equal(p.asked.length, 1);
  engine.stop();
});

test('the name is found whatever the case and accents, and only as a word', () => {
  assert.equal(callsTimon('TIMON, tu es là ?'), true);
  assert.equal(callsTimon('Hé Tîmon'), true);
  assert.equal(callsTimon('Timonerie'), false);
  assert.equal(callsTimon('Simon.'), false, 'a look-alike name never calls Timon');
});

test('without a detector, the names the dictation writes for Timon call it, where a name calls someone', () => {
  for (const words of ['Simon.', 'Timothy.', 'Jimon.', 'Tim on.', 'Simon, vous êtes là ?', 'Oui Simon, on reprend.', 'Bon, tu reconnais toujours pas bien Simon.', 'Timon, on reprend.']) {
    assert.equal(callsTimonLoosely(words), true, words);
  }
  for (const words of ["J'ai vu Simon hier au marché.", 'Simon est passé ce matin.', 'Le timonier a pris la barre.', 'Il faut relire la doc avec Timothy demain matin.', 'On a mangé du citron.', 'Attendez, je parle à quelqu’un.', 'Il est parti tôt.']) {
    assert.equal(callsTimonLoosely(words), false, words);
  }
});

test('on standby without a detector, a look-alike of the name calls Timon back; any other phrase stays out', async () => {
  const p = parts();
  const r = recorder();
  const standby: boolean[] = [];
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start({ ...r.events, standby: (on) => standby.push(on), forget: () => {} }, { callId: 'c' });
  p.hear().final('Attendez, je parle à ma collègue.');
  p.answers[0]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  p.hear().final("Simon est passé ce matin, c'était bien.");
  p.hear().final("J'ai vu Simon hier.");
  assert.equal(p.asked.length, 1, 'neither phrase woke Timon');
  p.hear().final('Timothy.');
  assert.deepEqual(standby, [true, false]);
  assert.equal(p.asked.at(-1)?.text, 'Timothy.');
  engine.stop();
});

test('the dictation wakes Timon on a look-alike whether the detector listens or not', async () => {
  const p = parts();
  const r = recorder();
  let hearing = false;
  const waker: LiveWaker = { part: 'desktop-kws', locality: 'local', start: () => {}, stop: () => {}, listening: () => hearing };
  const standby: boolean[] = [];
  const engine = chainEngine({ ...p.parts, waker }, () => 'x');
  await engine.start({ ...r.events, standby: (on) => standby.push(on), forget: () => {} }, { callId: 'c' });
  p.hear().final('Entre nous.');
  p.answers[0]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  hearing = true;
  p.hear().final('Simon passera demain matin.');
  assert.deepEqual(standby, [true], 'someone else\'s name is not a call');
  p.hear().final('Simon.');
  assert.deepEqual(standby, [true, false], 'the detector may miss a call the dictation heard');
  p.answers[1]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  hearing = false;
  p.hear().final('Jimon.');
  assert.deepEqual(standby, [true, false, true, false], 'and without the detector too');
  engine.stop();
});

test('its name called again while it answers gets one answer, not two', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('Simon');
  p.hear().final('Timothy.');
  assert.equal(r.turns.at(-1)?.text, 'Timothy.', 'the second call is shown');
  p.answers[0]!({ ok: true, say: 'Oui, je vous écoute.', work: null });
  await tick();
  assert.equal(p.asked.length, 1, 'the second call is not answered again');
  assert.deepEqual(p.spoken, ['Oui, je vous écoute.']);
  p.hear().final('Timon.');
  assert.equal(p.asked.length, 2, 'a call after the answer is a new turn');
  engine.stop();
});

test('a call of the name never takes the place of words already waiting, and after a standby it is answered', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start({ ...r.events, standby: () => {}, forget: () => {} }, { callId: 'c' });
  p.hear().final('Bonjour.');
  p.hear().final('Et le rapport de Léa ?');
  p.hear().final('Timon ?');
  p.answers[0]!({ ok: true, say: 'Bonjour !', work: null });
  await tick();
  assert.equal(p.asked.at(-1)?.text, 'Bonjour. Et le rapport de Léa ?', 'one answer, to the whole turn');
  p.answers[1]!({ ok: true, say: 'Il est prêt.', work: null });
  await tick();
  // The name said while Timon decides to step back: nothing was answered, so the call is.
  p.hear().final('Une question entre nous.');
  p.hear().final('Timon ?');
  p.answers[2]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  assert.equal(p.asked.length, 4);
  assert.equal(p.asked.at(-1)?.text, 'Timon ?');
  engine.stop();
});

test('a bare "stop" is never a silent standby: Timon asks, whatever the model said', async () => {
  for (const words of ['Stop.', 'Arrête !', 'Stop, Timon.', 'Arrêtez tout, s’il vous plaît.']) {
    assert.equal(bareStop(words), true, words);
  }
  for (const words of ['Arrête le travail de Léa.', 'Stop the tests on Atlas.', 'Attendez, je parle à ma collègue.', 'Timon.']) {
    assert.equal(bareStop(words), false, words);
  }
  const p = parts();
  const r = recorder();
  const standby: boolean[] = [];
  const engine = chainEngine(p.parts, () => 'x', { askStop: () => 'Pause. Step back, or stop the work?' });
  await engine.start({ ...r.events, standby: (on) => standby.push(on), forget: () => {} }, { callId: 'c' });
  p.hear().final('Stop.');
  p.answers[0]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  assert.deepEqual(standby, [], 'no standby');
  assert.deepEqual(p.spoken, ['Pause. Step back, or stop the work?']);
  // A model that asks by itself is left to say it.
  p.hear().final('Stop.');
  p.answers[1]!({ ok: true, say: 'Do you want me to step back, or stop the work of Lea?', work: null });
  await tick();
  assert.equal(p.spoken.at(-1), 'Do you want me to step back, or stop the work of Lea?');
  // Words not meant for Timon still put it on standby.
  p.hear().final('Attendez, je parle à ma collègue.');
  p.answers[2]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  assert.deepEqual(standby, [true]);
  engine.stop();
});

test('the rest of a sentence spoken while Timon thinks about its beginning: the sentence is answered whole', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('Sur Atlas, demandez à Léa de regarder le dernier rapport de test,');
  p.hear().final('et à Paul de relire la doc.');
  const last = r.turns.at(-1)!.turnId;
  p.answers[0]!({ ok: true, say: 'D’accord, je le demande à Léa.', work: { project: 'atlas', jobs: [{ agent: 'lea', kind: 'test-report', action: 'Lire.', source: null, announce: 'never' }] } });
  await tick();
  assert.deepEqual(p.spoken, [], 'the answer to half the sentence is never said');
  assert.equal(r.proposals.length, 0, 'nor its work proposed');
  assert.deepEqual(p.asked.at(-1), { callId: 'c', turnId: last, text: 'Sur Atlas, demandez à Léa de regarder le dernier rapport de test, et à Paul de relire la doc.' });
  p.answers[1]!({ ok: true, say: 'D’accord, Léa et Paul s’en occupent.', work: { project: 'atlas', jobs: [{ agent: 'lea', kind: 'test-report', action: 'Lire.', source: null, announce: 'never' }, { agent: 'paul', kind: 'docs-review', action: 'Relire.', source: null, announce: 'never' }] } });
  await tick();
  assert.deepEqual(p.spoken, ['D’accord, Léa et Paul s’en occupent.']);
  assert.equal(r.proposals[0]?.turnId, last);
  assert.equal(r.proposals[0]?.jobs.length, 2);
  engine.stop();
});

test('words said before any answer are one turn, however late; typed words and a standby are never joined to it', async () => {
  const p = parts();
  const r = recorder();
  const forgotten: string[] = [];
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start({ ...r.events, standby: () => {}, forget: (id) => forgotten.push(id) }, { callId: 'c' });
  p.hear().final('Bonjour Timon.');
  p.hear().final('Comment ça va ?');
  p.answers[0]!({ ok: true, say: 'Bonjour !', work: null });
  await tick();
  assert.deepEqual(p.spoken, [], 'nothing is said to half a turn');
  assert.equal(p.asked.at(-1)?.text, 'Bonjour Timon. Comment ça va ?');
  p.answers[1]!({ ok: true, say: 'Bien.', work: null });
  await tick();

  const q = parts();
  const s = recorder();
  const forgot: string[] = [];
  const quick = chainEngine(q.parts, () => 'x');
  await quick.start({ ...s.events, standby: () => {}, forget: (id) => forgot.push(id) }, { callId: 'c' });
  q.hear().final('Attendez, je parle à ma collègue.');
  q.hear().final('Entre nous, on déjeune où ?');
  const second = s.turns.at(-1)!.turnId;
  q.answers[0]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  assert.equal(q.asked.length, 1, 'words not meant for Timon are never sent again');
  assert.ok(forgot.includes(second), 'and they are erased');
  quick.stop();

  const t = parts();
  const u = recorder();
  const typed = chainEngine(t.parts, () => 'x');
  await typed.start(u.events, { callId: 'c' });
  typed.hear('one');
  typed.hear('two');
  t.answers[0]!({ ok: true, say: 'Answer one.', work: null });
  await tick();
  assert.deepEqual(t.spoken, ['Answer one.'], 'typed words wait their turn');
  assert.equal(t.asked.at(-1)?.text, 'two');
  typed.stop();
  engine.stop();
});

test('the chain is as local as its least local part', () => {
  const p = parts();
  assert.equal(chainLocality(p.parts), 'unknown');
  assert.equal(chainLocality({ ...p.parts, thinker: { ...p.parts.thinker, locality: 'local' } }), 'local');
  assert.equal(chainLocality({ ...p.parts, speaker: { ...p.parts.speaker, locality: 'remote' } }), 'remote');
});

test('a phrase sounds finished by its closing mark and its last word', () => {
  for (const t of ['Regardez le rapport.', 'Vous m’entendez ?', '"Done!"', '終わりました。']) assert.equal(soundsFinished(t), true, t);
  // An accent makes another word: "sûr" is not "sur". french-ok: the words it tells apart
  for (const t of ['Bien sûr.', 'Je suis là.', 'Il est où ?']) assert.equal(soundsFinished(t), true, t);
  for (const t of ['', 'Regardez le rapport', 'Je voudrais…', 'Je voudrais...', 'Le rapport de Léa et.', 'I looked at the.']) assert.equal(soundsFinished(t), false, t);
});

test('an unfinished phrase is thought about at once, and nothing is said before its silence ends', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x', { holdMs: 200, settledMs: 5 });
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('À chaque fois je suis obligé de');
  await new Promise((done) => { setTimeout(done, 40); });
  assert.equal(p.asked.length, 1, 'already thinking');
  p.answers[0]!({ ok: true, say: 'De quoi ?', work: null });
  await new Promise((done) => { setTimeout(done, 60); });
  assert.deepEqual(p.spoken, [], 'the person may go on');
  p.hear().final('cliquer.');
  await new Promise((done) => { setTimeout(done, 120); });
  assert.equal(p.asked.at(-1)?.text, 'À chaque fois je suis obligé de cliquer.');
  p.answers[1]!({ ok: true, say: 'Je comprends.', work: null });
  await new Promise((done) => { setTimeout(done, 80); });
  assert.deepEqual(p.spoken, ['Je comprends.'], 'one answer, to the whole sentence');
  engine.stop();
});

test('an answer that is ready waits while the next words are still being recognized', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x', { holdMs: 40, settledMs: 5 });
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('Ouvrez Atlas.');
  await new Promise((done) => { setTimeout(done, 30); });
  p.hear().partial('et');
  p.answers[0]!({ ok: true, say: 'C’est ouvert.', work: null });
  await new Promise((done) => { setTimeout(done, 120); });
  assert.deepEqual(p.spoken, []);
  p.hear().final('Et Boréal.');
  await new Promise((done) => { setTimeout(done, 120); });
  assert.equal(p.asked.at(-1)?.text, 'Ouvrez Atlas. Et Boréal.');
  engine.stop();
});

/** The chain with a thinker that hands over its first sentence when told to. */
function streaming() {
  const p = parts();
  const says: Array<(sentence: string) => void> = [];
  const thinker: LiveThinker = { ...p.parts.thinker, think: (c, id, text, opts) => { says.push(opts!.onSay!); return p.parts.thinker.think(c, id, text); } };
  return { p, says, r: recorder(), chain: (opts = {}) => chainEngine({ ...p.parts, thinker }, () => 'x', opts) };
}

test('the first sentence is said before the whole answer is there, then only the rest', async () => {
  const { p, says, r, chain } = streaming();
  const engine = chain();
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('Une idée ?');
  says[0]!('Oui, bien sûr.');
  await tick();
  assert.deepEqual(p.spoken, ['Oui, bien sûr.']);
  p.answers[0]!({ ok: true, say: 'Oui, bien sûr. Un titre court.', work: null });
  await tick();
  assert.equal(r.turns.at(-1)?.text, 'Oui, bien sûr. Un titre court.', 'the thread keeps one answer');
  p.endSentence();
  await tick();
  assert.deepEqual(p.spoken, ['Oui, bien sûr.', 'Un titre court.']);
  engine.stop();
});

test('speaking over the first sentence drops the rest, and is a turn of its own', async () => {
  const { p, says, r, chain } = streaming();
  const engine = chain();
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('Une idée ?');
  says[0]!('Oui, bien sûr.');
  await tick();
  p.hear().final('Attendez, une autre question.');
  p.answers[0]!({ ok: true, say: 'Oui, bien sûr. Un titre court.', work: null });
  await tick();
  assert.deepEqual(p.spoken, ['Oui, bien sûr.']);
  assert.equal(p.asked.at(-1)?.text, 'Attendez, une autre question.', 'not joined to a turn already being answered');
  engine.stop();
});

test('a first sentence is never said over the person, and an answer that breaks off says so', async () => {
  const { p, says, r, chain } = streaming();
  const engine = chain();
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('Le rapport');
  p.hear().final('de Léa.');
  says[0]!('Quel rapport donc ?');
  await tick();
  assert.deepEqual(p.spoken, [], 'the rest of the sentence was heard: this answer is to half of it');
  p.answers[0]!({ ok: true, say: 'Quel rapport donc ?', work: null });
  await tick();
  says[1]!('Il est prêt depuis hier.');
  await tick();
  p.answers[1]!({ ok: false, code: 'live_dialogue_failed' });
  await tick();
  assert.deepEqual(r.turns.slice(-2).map((t) => t.text), ['Il est prêt depuis hier.', 'x'], 'an answer that broke off is never silent');
  engine.stop();
});

const later = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });
const job = { project: 'atlas', jobs: [{ agent: 'lea', kind: 'test-report', action: 'Read it.', source: null, announce: 'never' as const }] };

test('a standby erases every piece of what was said, joined or heard meanwhile', async () => {
  for (const typed of [false, true]) {
    const p = parts();
    const r = recorder();
    const forgotten: string[] = [];
    const engine = chainEngine(p.parts, () => 'x');
    await engine.start({ ...r.events, standby: () => {}, forget: (id) => forgotten.push(id) }, { callId: 'c' });
    p.hear().final('Paroles privées un.');
    p.hear().final('Paroles privées deux.');
    if (typed) {
      // Joined into one turn, which is then judged not for Timon.
      p.answers[0]!({ ok: true, say: 'Quoi ?', work: null });
      await tick();
      p.answers[1]!({ ok: true, say: '', standby: true, work: null });
    } else {
      // Three phrases, the last two while it decides to step back.
      p.hear().final('Paroles privées trois.');
      p.answers[0]!({ ok: true, say: '', standby: true, work: null });
    }
    await tick();
    assert.deepEqual([...forgotten].sort(), r.turns.filter((t) => t.role === 'user').map((t) => t.turnId).sort());
    engine.stop();
  }
});

test('a standby after a waited thought erases it whole', async () => {
  const p = parts();
  const r = recorder();
  const forgotten = new Set<string>();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start({ ...r.events, standby: () => {}, forget: (id) => forgotten.add(id) }, { callId: 'c' });
  p.hear().final('Alors, entre nous.');
  p.hear().final('Je disais que');
  p.answers[0]!({ ok: true, say: '', wait: true, work: null });
  await tick();
  p.answers[1]!({ ok: true, say: '', wait: true, work: null });
  await tick();
  p.hear().final('on déjeune où ?');
  p.answers[2]!({ ok: true, say: '', standby: true, work: null });
  await tick();
  assert.deepEqual([...forgotten].sort(), r.turns.filter((t) => t.role === 'user').map((t) => t.turnId).sort());
  engine.stop();
});

test('after a waited thought too, Timon does not talk over the person who goes on', async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x', { patienceMs: 20 });
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('J’ai une idée, et');
  p.answers[0]!({ ok: true, say: '', wait: true, work: null });
  await later(320);
  assert.equal(p.asked.length, 2, 'asked for an answer after the silence');
  p.hear().partial('c’est de');
  p.answers[1]!({ ok: true, say: 'Dites-moi.', work: null });
  await later(80);
  assert.deepEqual(p.spoken, []);
  p.hear().final('c’est de refaire l’accueil.');
  await later(80);
  assert.equal(p.asked.at(-1)?.text, 'J’ai une idée, et c’est de refaire l’accueil.');
  engine.stop();
});

test('someone who talks for long without a pause is never cut off', { timeout: 20_000 }, async () => {
  const p = parts();
  const r = recorder();
  const engine = chainEngine(p.parts, () => 'x');
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('Voilà mon idée.');
  p.answers[0]!({ ok: true, say: 'Je vous écoute.', work: null });
  for (let i = 0; i < 9; i += 1) { p.hear().partial(`mot ${i}`); await later(1_000); }
  assert.deepEqual(p.spoken, []);
  engine.stop();
});

test('speaking over an announced job starts nothing, and the thread says so', async () => {
  const { p, says, r, chain } = streaming();
  const engine = chain();
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('Demandez à Léa.');
  says[0]!('Je lance la relecture.');
  await tick();
  p.hear().final('Non, annulez.');
  p.answers[0]!({ ok: true, say: 'Je lance la relecture. Autre chose ?', work: job });
  await tick();
  assert.deepEqual(r.proposals, []);
  assert.deepEqual(r.turns.filter((t) => t.role === 'assistant').map((t) => t.text), ['Je lance la relecture.', 'x']);
  assert.equal(p.asked.at(-1)?.text, 'Non, annulez.');
  engine.stop();
});

test('an answer started over by the provider keeps its work', async () => {
  const { p, says, r, chain } = streaming();
  const engine = chain();
  await engine.start(r.events, { callId: 'c' });
  p.hear().final('Demandez à Léa.');
  says[0]!('Je lance la relecture.');
  await tick();
  p.answers[0]!({ ok: true, say: 'C’est demandé à Léa.', work: job });
  await tick();
  assert.equal(r.proposals.length, 1);
  assert.equal(r.turns.at(-1)?.text, 'Je lance la relecture. C’est demandé à Léa.');
  engine.stop();
});
