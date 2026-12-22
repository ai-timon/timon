import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { EngineEvents, EngineProposal, EngineTurn } from './engine';
import { realtimeEngine, sameWords, type RealtimeWire, type WireHandlers } from './realtime';

type Thinker = NonNullable<Parameters<typeof realtimeEngine>[0]['thinker']>;

function setup(opts: { think?: Thinker['think'] | null; fail?: boolean } = {}) {
  const seen = { turns: [] as EngineTurn[], proposals: [] as EngineProposal[], speaking: [] as boolean[], lost: 0, partial: '', sent: [] as string[], mutes: [] as boolean[], closed: 0, asked: [] as string[] };
  let wire: WireHandlers | null = null;
  let at = 0;
  const fake: RealtimeWire = {
    async open(_call, handlers) { if (opts.fail) throw new Error('live_realtime_failed'); wire = handlers; },
    mute: (on) => { seen.mutes.push(on); },
    async send(_call, kind, text) { seen.sent.push(`${kind}:${text}`); return true; },
    close: () => { seen.closed += 1; },
  };
  const think: Thinker['think'] = opts.think ?? (async (_c, _t, text) => {
    seen.asked.push(text);
    return { ok: true, say: 'Lea reads it.', work: { project: 'atlas', jobs: [{ agent: 'lea', kind: 'review', action: 'Read the report.', source: null, announce: 'never' as const }] } };
  });
  const engine = realtimeEngine({ wire: fake, thinker: opts.think === null ? null : { think }, notice: (why) => `[${why}]`, askStop: () => 'Step back, or stop the work?', now: () => at, turnEndMs: 40 });
  const events: EngineEvents = {
    turn: (t) => { seen.turns.push(t); },
    proposal: (p) => { seen.proposals.push(p); },
    userSpeaking: (_on, partial) => { seen.partial = partial; },
    speaking: (on) => { seen.speaking.push(on); },
    microphoneLost: () => { seen.lost += 1; },
  };
  return {
    engine, seen,
    start: () => engine.start(events, { callId: 'c1' }),
    event: (e: Record<string, unknown>) => wire!.event(e),
    lose: () => wire!.lost(),
    level: (ms: number, level: number) => { for (const end = at + ms; at < end; at += 50) wire!.level(at, level); },
  };
}
const user = (id: string, transcript: string) => ({ type: 'turn.done', turn: { id, role: 'user', transcript } });
const timon = (id: string, transcript: string) => ({ type: 'turn.done', turn: { id, role: 'assistant', transcript } });
const begins = (id: string) => ({ type: 'turn.created', turn: { id, role: 'assistant' } });
const handsOver = (turn: string, text: string) => ({ type: 'delegation.created', item: { user_bidi_turn_id: turn, content: [{ type: 'input_text', text }] } });
const settled = () => new Promise((r) => setTimeout(r, 5));

test('both sides\' words reach the thread, once each', async () => {
  const s = setup();
  await s.start();
  s.event({ type: 'input_transcript.added', item: { text: ' Good' } });
  s.event({ type: 'input_transcript.added', item: { text: ' morning' } });
  assert.equal(s.seen.partial, 'Good morning');
  s.event(user('turn_1', ' Good morning '));
  s.event(user('turn_1', ' Good morning '));
  s.event(begins('turn_2'));
  s.event(timon('turn_2', 'Hello.'));
  assert.deepEqual(s.seen.turns, [{ turnId: 'turn_1', role: 'user', text: 'Good morning' }, { turnId: 'turn_2', role: 'assistant', text: 'Hello.' }]);
  assert.deepEqual(s.seen.speaking, [true, false]);
  assert.equal(s.seen.proposals.length, 0);
});

test('a request handed over becomes one proposal, after its turn, however often the model refines it', async () => {
  const s = setup();
  await s.start();
  s.event(handsOver('turn_1', 'Ask Lea'));
  s.event(handsOver('turn_1', 'Ask Lea to read the report'));
  await settled();
  assert.equal(s.seen.proposals.length, 0, 'not before the turn it rests on');
  s.event(user('turn_1', 'On Atlas, ask Lea to read the report.'));
  await settled();
  assert.deepEqual(s.seen.asked, ['On Atlas, ask Lea to read the report.']);
  assert.equal(s.seen.proposals.length, 1);
  assert.equal(s.seen.proposals[0]!.turnId, 'turn_1');
  assert.equal(s.seen.turns[0]!.turnId, 'turn_1');
});

test('a request is not cut short while the person still talks, nor asked for twice', async () => {
  const s = setup();
  await s.start();
  s.event(handsOver('turn_1', 'Ask Lea to read the report'));
  for (let i = 0; i < 4; i += 1) {
    await new Promise((r) => setTimeout(r, 25));
    s.event({ type: 'input_transcript.added', item: { text: ' but not the guide' } });
  }
  assert.equal(s.seen.turns.length, 0, 'still talking');
  s.event(user('turn_1', 'Ask Lea to read the report but not the guide.'));
  s.event(handsOver('turn_1', 'Ask Lea to read the report'));
  await settled();
  assert.deepEqual(s.seen.asked, ['Ask Lea to read the report but not the guide.']);
  assert.equal(s.seen.partial, '');
  // A turn whose end never comes is closed after a while, and shows nobody talking.
  s.event({ type: 'input_transcript.added', item: { text: ' Ask Paul' } });
  s.event(handsOver('turn_3', 'Ask Paul'));
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(s.seen.asked.length, 2);
  assert.equal(s.seen.partial, '');
});

test('nothing is proposed without the dialogue step, and Timon says so', async () => {
  const s = setup({ think: null });
  await s.start();
  s.event(handsOver('turn_1', 'Ask Lea'));
  s.event(user('turn_1', 'Ask Lea.'));
  await settled();
  assert.equal(s.seen.proposals.length, 0);
  assert.deepEqual(s.seen.sent, ['speech:[no-dialogue]']);
});

test('speaking over Timon silences it here at once, until its next turn', async () => {
  const s = setup();
  await s.start();
  s.event(begins('turn_1'));
  s.level(1_000, 0.005);
  assert.deepEqual(s.seen.mutes, []);
  s.level(250, 0.3);
  assert.deepEqual(s.seen.mutes, [true]);
  assert.deepEqual(s.seen.speaking, [true, false]);
  s.event(timon('turn_1', 'As I was saying'));
  assert.deepEqual(s.seen.mutes, [true], 'the cut turn stays silent to its end');
  // It goes on with its own idea before it has heard the person out: nobody hears it, nothing is written.
  const written = s.seen.turns.length;
  s.event(begins('turn_1b'));
  s.event(timon('turn_1b', 'and furthermore'));
  assert.deepEqual(s.seen.mutes, [true]);
  assert.equal(s.seen.turns.length, written);
  // A bare stop: the model's next turn still finishes its old idea. Then Timon asks, once.
  s.event(user('turn_u', 'Stop.'));
  s.event(begins('turn_1c'));
  s.event(timon('turn_1c', 'and to finish'));
  assert.deepEqual(s.seen.mutes, [true]);
  assert.deepEqual(s.seen.sent, ['speech:Step back, or stop the work?']);
  s.event(begins('turn_2'));
  assert.deepEqual(s.seen.mutes, [true, false]);
  s.event(timon('turn_2', 'Step back, or stop the work?'));
  await settled();
  assert.equal(s.seen.turns.filter((t) => t.text === 'Step back, or stop the work?').length, 1);
});

test('after a cut, any other words are answered aloud, and so is what Timon has to say', async () => {
  const s = setup();
  await s.start();
  s.event(begins('turn_1'));
  s.engine.interrupt();
  s.event(user('turn_u', 'What about Atlas?'));
  s.event(begins('turn_2'));
  assert.deepEqual(s.seen.mutes, [true, false]);
  // Interrupted, then nobody says a word: a result to tell is still heard.
  s.engine.interrupt();
  const said = s.engine.speak('One test failed on Atlas.');
  s.event(begins('turn_3'));
  assert.deepEqual(s.seen.mutes, [true, false, true, false]);
  s.event(timon('turn_3', 'One test failed on Atlas.'));
  assert.equal(await said, 'done');
});

test('a rephrased text is recognized, in scripts without spaces too', () => {
  assert.equal(sameWords('\u8a66\u9a13\u304c\u5931\u6557\u3057\u307e\u3057\u305f', '\u8a66\u9a13\u304c\u5931\u6557\u3057\u305f'), true);
  assert.equal(sameWords('\u8a66\u9a13\u304c\u5931\u6557\u3057\u307e\u3057\u305f', '\u306f\u3044'), false);
  assert.equal(sameWords('One test failed on Atlas.', 'Yes, of course.'), false);
});

test('a text the session gives is said once, and not written a second time', async () => {
  const s = setup();
  await s.start();
  const said = s.engine.speak('One test failed on Atlas.');
  s.event(begins('turn_1'));
  s.event(timon('turn_1', 'One test has failed on Atlas.'));
  assert.equal(await said, 'done');
  assert.equal(s.seen.turns.length, 0);
  // The model answers something else first: that turn is its own, and the text is still to be said.
  const later = s.engine.speak('The review of Boreal is blocked.');
  s.event(begins('turn_x'));
  s.event(timon('turn_x', 'Yes, of course.'));
  assert.equal(s.seen.turns.at(-1)!.text, 'Yes, of course.');
  s.event(begins('turn_y'));
  s.event(timon('turn_y', 'The Boreal review is blocked.'));
  assert.equal(await later, 'done');
  const cut = s.engine.speak('Another one.');
  s.event(begins('turn_2'));
  s.engine.interrupt();
  assert.equal(await cut, 'interrupted');
  const left = s.engine.speak('A last one.');
  s.engine.stop();
  assert.equal(await left, 'stopped');
  assert.equal(s.seen.closed, 1);
});

test('a voice that never starts or goes away leaves the call open in writing', async () => {
  const failed = setup({ fail: true });
  await failed.start();
  assert.equal(failed.seen.lost, 1);
  assert.equal(failed.seen.turns[0]!.text, '[failed]');
  const lost = setup();
  await lost.start();
  lost.lose();
  assert.equal(lost.seen.turns[0]!.text, '[lost]');
  lost.engine.hear('Ask Lea to read the report.');
  await settled();
  assert.deepEqual(lost.seen.turns.slice(1).map((t) => t.text), ['Ask Lea to read the report.', 'Lea reads it.'], 'what is typed is answered in writing');
  assert.equal(lost.seen.proposals.length, 1);
  assert.equal(lost.seen.sent.length, 0);
  const over = setup();
  await over.start();
  over.engine.stop();
  over.lose();
  assert.equal(over.seen.lost, 0, 'nothing is said after a hang-up');
});
