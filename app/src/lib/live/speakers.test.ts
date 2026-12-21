/**
 * The chain's voices: the one the settings name when it can speak, else the
 * others in order, said so; an id that names no voice is reported.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LiveSpeaker } from './chain';
import { chooseLiveSpeaker, expectedLiveSpeaker, type LiveSpeakerEntry } from './speakers';

const speaker = (part: string): LiveSpeaker => ({ part, locality: 'local', speak: async () => 'done', cancel: () => {} });
const entry = (id: string, can: boolean): LiveSpeakerEntry => ({ id, label: id.toUpperCase(), locality: 'local', create: () => (can ? speaker(id) : null) });

test('nothing named: the first voice that can speak', () => {
  const c = chooseLiveSpeaker('', '', [entry('system', true), entry('piper', true)]);
  assert.equal(c.entry?.id, 'system');
  assert.deepEqual(c.skipped, []);
  assert.equal(c.unknown, null);
});

test('a voice named that can speak comes first', () => {
  assert.equal(chooseLiveSpeaker('piper', '', [entry('system', true), entry('piper', true)]).entry?.id, 'piper');
});

test('a voice named that cannot speak is passed over, and said so', () => {
  const c = chooseLiveSpeaker('piper', '', [entry('system', true), entry('piper', false)]);
  assert.equal(c.entry?.id, 'system');
  assert.deepEqual(c.skipped.map((s) => s.id), ['piper']);
});

test('an id naming no voice is reported, and the default speaks', () => {
  const c = chooseLiveSpeaker('nope', '', [entry('system', true)]);
  assert.equal(c.entry?.id, 'system');
  assert.equal(c.unknown, 'nope');
});

test('the system voice name reaches the voice', () => {
  let asked = '';
  const named: LiveSpeakerEntry = { id: 'system', label: 'S', locality: 'unknown', create: ({ voiceName }) => { asked = voiceName; return speaker('system'); } };
  chooseLiveSpeaker('', 'Denise', [named]);
  assert.equal(asked, 'Denise');
});

test('the voice shown before a call is the one it would speak with, and nothing is started to tell', () => {
  const absent: LiveSpeakerEntry = { ...entry('desktop', true), available: () => false, create: () => assert.fail('started') };
  const system: LiveSpeakerEntry = { ...entry('system', true), create: () => assert.fail('started') };
  assert.equal(expectedLiveSpeaker('', '', [absent, system])?.id, 'system');
  assert.equal(expectedLiveSpeaker('desktop', '', [absent, system])?.id, 'system');
  assert.equal(expectedLiveSpeaker('', '', [{ ...absent, available: () => true }, system])?.id, 'desktop');
  assert.equal(expectedLiveSpeaker('', '', []), null);
});
