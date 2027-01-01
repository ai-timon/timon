// french-ok-file: French dictation samples, the language the engine was captured in
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { mergeSegments, readResults } from './stt-transcript';

const res = (segments: Array<[string, boolean]>) =>
  segments.map(([transcript, isFinal]) => ({ 0: { transcript }, isFinal }));

test('disjoint segments: plain concatenation', () => {
  assert.equal(mergeSegments(['ok je fais', 'un test de voix']), 'ok je fais un test de voix');
});

test('engine that rewrites the whole sentence: a single copy', () => {
  const steps = ['ok', 'ok je', 'ok je fais', 'ok je fais un nouveau test de voix'];
  assert.equal(mergeSegments(steps), 'ok je fais un nouveau test de voix');
});

test('punctuation and case do not break the rewrite detection', () => {
  assert.equal(mergeSegments(['ok je', 'OK, je fais.']), 'OK, je fais.');
});

test('an identical redelivery is ignored', () => {
  assert.equal(mergeSegments(['bonjour Alice', 'bonjour Alice']), 'bonjour Alice');
});

test('a segment already contained at the end of the text is ignored', () => {
  assert.equal(mergeSegments(['ok je fais un test', 'un test']), 'ok je fais un test');
});

test('partial overlap: only the new tail is glued', () => {
  assert.equal(
    mergeSegments(['ok je fais un test', 'un test de voix']),
    'ok je fais un test de voix',
  );
});

test('a word that merely starts with the previous text is not a rewrite', () => {
  assert.equal(mergeSegments(['cat', 'caterpillar']), 'cat caterpillar');
});

test('a word that is merely the tail of the last one is kept', () => {
  assert.equal(mergeSegments(['check the dashboard', 'board']), 'check the dashboard board');
});

test('partial overlap across an apostrophe or a hyphen keeps every new word', () => {
  assert.equal(mergeSegments(["we don't stop", "don't stop now"]), "we don't stop now");
  assert.equal(mergeSegments(['a well-known', 'well-known fact']), 'a well-known fact');
});

test('an overlap that ends inside a compound keeps the rest of the compound', () => {
  assert.equal(mergeSegments(['this is well', 'is well-Known fact']), 'this is well Known fact');
  assert.equal(mergeSegments(['this is well', 'is well-known']), 'this is well known');
});

test('partial overlap: a token without any word does not count as one', () => {
  assert.equal(mergeSegments(['ok un test', '- un test de voix']), 'ok un test de voix');
  assert.equal(mergeSegments(['ok un test', 'un - test de voix']), 'ok un test de voix');
});

test('punctuation-only entries ignored', () => {
  assert.equal(mergeSegments(['...', 'ok', ' - ', 'ok.', '?']), 'ok.');
});

test('empty entries ignored', () => {
  assert.equal(mergeSegments(['', null, '  ', 'ok', undefined]), 'ok');
});

test('readResults separates final and interim, without duplicates', () => {
  const r = readResults(
    res([
      ['ok', true],
      ['ok je fais', true],
      ['ok je fais un', false],
    ]),
  );
  assert.equal(r.final, 'ok je fais');
  assert.equal(r.interim, 'ok je fais un');
});

test('readResults reads all the results, not only the last ones', () => {
  const r = readResults(
    res([
      ['bonjour', true],
      ['comment ça va', false],
    ]),
  );
  assert.equal(r.final, 'bonjour');
  assert.equal(r.interim, 'comment ça va');
});

test('the text sent to the agent repeats no word', () => {
  const settled = 'ok je fais';
  const session = 'ok je fais un nouveau test de voix pour voir comment ça marche';
  const sent = mergeSegments([settled, session]);
  assert.equal(sent, session);
});
