/**
 * The chain's dialogue step: the model sees only the allowed targets and the
 * recent turns, and its answer is read from its last LIVE_REPLY line through a
 * schema — anything else is no answer, never a guess.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGUE_HISTORY, dialogueUserMessage, parseDialogueReply } from './dialogue.js';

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

test('the turn says the language of the settings, and when the person has stopped talking', () => {
  const message = dialogueUserMessage([], [], 'Timon.', { lang: 'fr-FR', mustAnswer: true });
  assert.match(message, /# About this turn\nThe language of the person's settings: fr-FR\.\nThe person has stopped talking: answer now\.$/);
});

test('words not meant for Timon: a silent standby, which never proposes work', () => {
  assert.deepEqual(parseDialogueReply('LIVE_REPLY {"say": "", "standby": true, "work": null}'), { say: '', work: null, standby: true, wait: false });
  assert.equal(parseDialogueReply('LIVE_REPLY {"say": "", "standby": true, "work": {"project": "atlas", "jobs": [{"agent": "lea", "kind": "test-report", "action": "Read."}]}}'), null);
  assert.equal(parseDialogueReply('LIVE_REPLY {"say": "", "standby": false, "work": null}'), null);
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
