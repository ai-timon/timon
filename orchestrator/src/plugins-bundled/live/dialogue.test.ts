/**
 * The chain's dialogue step: the model sees only the allowed targets and the
 * recent turns, and its answer is read from its last LIVE_REPLY line through a
 * schema — anything else is no answer, never a guess.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGUE_HISTORY, MAX_SAY, clipSay, dialogueSystemPrompt, earlySay, dialogueUserMessage, parseDialogueReply } from './dialogue.js';

test('the last LIVE_REPLY line wins, defaults filled, extra text ignored', () => {
  const reply = parseDialogueReply([
    'LIVE_REPLY {"say": "first", "work": null}',
    'some reasoning',
    'LIVE_REPLY {"say": "Paul reviews it.", "work": {"project": "atlas", "jobs": [{"agent": "paul", "kind": "doc-review", "action": "Review the guide."}]}}',
  ].join('\n'));
  assert.deepEqual(reply, {
    say: 'Paul reviews it.',
    work: { project: 'atlas', jobs: [{ agent: 'paul', kind: 'doc-review', action: 'Review the guide.', source: null, announce: 'never' }] },
    standby: false,
    wait: false,
  });
});

test('a thought not finished yet: a silent wait, never with work nor with standby', () => {
  assert.deepEqual(parseDialogueReply('LIVE_REPLY {"say": "", "wait": true, "work": null}'), { say: '', work: null, standby: false, wait: true });
  assert.equal(parseDialogueReply('LIVE_REPLY {"say": "Go on.", "wait": true, "work": null}'), null);
  assert.equal(parseDialogueReply('LIVE_REPLY {"say": "", "wait": true, "standby": true, "work": null}'), null);
  assert.equal(parseDialogueReply('LIVE_REPLY {"say": "", "wait": true, "work": {"project": "atlas", "jobs": [{"agent": "lea", "kind": "test-report", "action": "Read."}]}}'), null);
});

test('a spoken reply a little too long is cut after a whole sentence; a far too long one is refused', () => {
  const sentence = 'This sentence is said aloud to the person. ';
  const long = sentence.repeat(15).trim();
  assert.ok(long.length > MAX_SAY);
  const reply = parseDialogueReply(`LIVE_REPLY ${JSON.stringify({ say: long, work: null })}`);
  assert.ok(reply && reply.say.length <= MAX_SAY && reply.say.endsWith('person.'));
  assert.equal(clipSay('Short.'), 'Short.');
  assert.ok(clipSay('word '.repeat(200)).length <= MAX_SAY);
  assert.equal(parseDialogueReply(`LIVE_REPLY ${JSON.stringify({ say: 'x'.repeat(4_001), work: null })}`), null);
});

test('the cut knows full-width and quoted sentence ends, and never splits a character', () => {
  const japanese = clipSay('これは文です！'.repeat(120));
  assert.ok(japanese.length <= MAX_SAY && japanese.endsWith('！'));
  const quoted = clipSay('He said "go on."\n'.repeat(60));
  assert.ok(quoted.length <= MAX_SAY && quoted.endsWith('."'));
  const emoji = clipSay(`${'a'.repeat(599)}😀${'a'.repeat(10)}`);
  assert.ok(emoji.isWellFormed());
  assert.equal(clipSay('a'.repeat(900)).length, MAX_SAY);
});

test('the turn says the language of the settings, and when the person has stopped talking', () => {
  const message = dialogueUserMessage([], [], 'Timon.', { lang: 'fr-FR', mustAnswer: true });
  assert.match(message, /# About this turn\nThe language of the person's settings: fr-FR\.\nThe person has stopped talking: answer now\.$/);
});

test('words not meant for Timon: a silent standby, which never proposes work', () => {
  assert.deepEqual(parseDialogueReply('LIVE_REPLY {"say": "", "standby": true, "work": null}'), { say: '', work: null, standby: true, wait: false });
  // A standby's few words or its work are dropped, never said nor proposed: the person is not answered aloud.
  const silent = { say: '', work: null, standby: true, wait: false };
  assert.deepEqual(parseDialogueReply('LIVE_REPLY {"say": "", "standby": true, "work": {"project": "atlas", "jobs": [{"agent": "lea", "kind": "test-report", "action": "Read."}]}}'), silent);
  assert.deepEqual(parseDialogueReply('LIVE_REPLY {"say": "Okay.", "standby": true, "work": null}'), silent);
  assert.equal(parseDialogueReply('LIVE_REPLY {"say": "", "standby": false, "work": null}'), null);
});

test('the model is told a bare "stop" pauses and asks, never goes on standby', () => {
  assert.match(dialogueSystemPrompt(['test-report']), /bare "stop".*never a standby.*ask/);
});

test('no tag, broken JSON, an empty say or a job without action is no answer', () => {
  assert.equal(parseDialogueReply('Sure, I started the tests.'), null);
  assert.equal(parseDialogueReply('LIVE_REPLY {"say": '), null);
  assert.equal(parseDialogueReply('LIVE_REPLY {"say": "  ", "work": null}'), null);
  assert.equal(parseDialogueReply('LIVE_REPLY {"say": "ok", "work": {"project": "atlas", "jobs": [{"agent": "lea", "kind": "test-report"}]}}'), null);
  assert.equal(parseDialogueReply('LIVE_REPLY {"say": "ok", "work": {"project": "atlas", "jobs": []}}'), null);
});

test('the model sees the allowed targets and only the latest turns', () => {
  const history = Array.from({ length: DIALOGUE_HISTORY + 5 }, (_, i) => ({ role: 'user' as const, text: `turn ${i}` }));
  const message = dialogueUserMessage([{ project: 'atlas', agents: ['lea'] }], history, 'Now what?');
  assert.match(message, /- atlas: lea/);
  assert.doesNotMatch(message, /turn 4\n/);
  assert.match(message, new RegExp(`turn ${DIALOGUE_HISTORY + 4}`));
  assert.match(message, /# The person just said\nNow what\?$/);
  assert.match(dialogueUserMessage([], [], 'hi'), /\(none: propose no work\)/);
});

test('the first whole sentence of a reply still being written is found, and nothing else', () => {
  const head = 'LIVE_REPLY {"standby": false, "wait": false, "say": "';
  assert.equal(earlySay(''), null);
  assert.equal(earlySay(`${head}Bien sûr, je m'en`), null); // french-ok: French speech is what this reads
  assert.equal(earlySay(`${head}Bien sûr, je m'en occupe.`), null, 'the mark may be the start of "..." or of a number'); // french-ok: French speech is what this reads
  assert.equal(earlySay(`${head}Bien sûr, je m'en occupe. Voulez`), "Bien sûr, je m'en occupe."); // french-ok: French speech is what this reads
  assert.equal(earlySay(`${head}M. Martin a`), null, 'an abbreviation is no sentence');
  assert.equal(earlySay(`${head}Le rapport de M. Martin est`), null);
  assert.equal(earlySay(`${head}Le rapport de M. Martin est prêt. Je`), 'Le rapport de M. Martin est prêt.'); // french-ok: French speech is what this reads
  assert.equal(earlySay(`${head}Oui.", "work": null`), 'Oui.', 'closed words are whole');
  assert.equal(earlySay(`${head}Le titre \\"Atlas\\" me plaît. Et`), 'Le titre "Atlas" me plaît.'); // french-ok: French speech is what this reads
  assert.equal(earlySay(`${head}Un accent coup\\u00`), null, 'a cut escape is left out');
  for (const silent of ['{"standby": true, "wait": false, "say": "Okay. "', '{"standby": false, "wait": true, "say": "Okay, go on. "', '{"say": "Okay, go on. "']) {
    assert.equal(earlySay(`LIVE_REPLY ${silent}`), null, silent);
  }
});

test('the prompt gives the fields in the order the first sentence is read from', () => {
  const prompt = dialogueSystemPrompt(['doc-review']);
  const examples = prompt.match(/LIVE_REPLY \{[^}]*/g) ?? [];
  assert.equal(examples.length, 4);
  for (const example of examples) assert.match(example, /^LIVE_REPLY \{"standby": (true|false), "wait": (true|false), "say": "/);
});
