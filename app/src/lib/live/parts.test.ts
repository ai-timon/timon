/**
 * The chain's listening part: where the voice goes decides the part the
 * server is told about (an undeclared engine is never used), and a
 * recognizer's results hand over each finalized phrase once, whether it
 * lists phrases one by one (Web Speech) or joins them (an engine).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listeningPart, pickVoice, readResults } from './parts';

const result = (transcript: string, isFinal: boolean) => ({ 0: { transcript }, isFinal });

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

test('the voice is the most natural one of the language, never another language', () => {
  const voice = (name: string, lang: string, isDefault = false) => ({ name, lang, default: isDefault });
  const voices = [voice('Zira', 'en-US', true), voice('Hortense', 'fr-FR'), voice('Denise Online (Natural)', 'fr-FR'), voice('Sylvie', 'fr-CA')];
  assert.equal(pickVoice(voices, 'fr-FR'), 2);
  assert.equal(pickVoice(voices.slice(0, 2), 'fr-FR'), 1);
  assert.equal(pickVoice([voice('Sylvie', 'fr-CA')], 'fr-FR'), 0, 'the same language from another country beats none');
  assert.equal(pickVoice([voice('Zira', 'en-US', true)], 'fr-FR'), -1, 'no voice of the language: the browser picks');
});
