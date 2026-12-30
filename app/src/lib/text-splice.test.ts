import assert from 'node:assert/strict';
import test from 'node:test';

import { asFieldText, asInsertMarkup, spliceText } from './text-splice';

test('text goes in at the caret, and the caret ends after it', () => {
  assert.deepEqual(spliceText('Hello world', 5, 5, ', dear'), { value: 'Hello, dear world', caret: 11 });
  assert.deepEqual(spliceText('', 0, 0, 'notes'), { value: 'notes', caret: 5 });
  assert.deepEqual(spliceText('Hi', 2, 2, '\nnotes'), { value: 'Hi\nnotes', caret: 8 });
  assert.deepEqual(spliceText('Hi', 0, 0, 'Oh. '), { value: 'Oh. Hi', caret: 4 });
});

test('a selection is replaced by the text', () => {
  assert.deepEqual(spliceText('Read THIS please', 5, 9, 'the notes'), { value: 'Read the notes please', caret: 14 });
  assert.deepEqual(spliceText('all of it', 0, 9, 'new'), { value: 'new', caret: 3 });
  // A backward selection reads the same.
  assert.deepEqual(spliceText('Read THIS please', 9, 5, 'it'), { value: 'Read it please', caret: 7 });
});

test('a range past the end of the text is brought back within it', () => {
  assert.deepEqual(spliceText('short', 40, 50, '!'), { value: 'short!', caret: 6 });
  assert.deepEqual(spliceText('short', -3, 2, 'S'), { value: 'Sort', caret: 1 });
});

test('Windows and old Mac line ends become plain \\n', () => {
  assert.equal(asFieldText('one\r\ntwo\rthree\nfour'), 'one\ntwo\nthree\nfour');
  assert.equal(asFieldText('\r\n\r\n'), '\n\n');
  // The caret lands right after the text once it is in the field.
  const text = asFieldText('a\r\nb\r\nc');
  assert.deepEqual(spliceText('[]', 1, 1, text), { value: '[a\nb\nc]', caret: 6 });
});

test('the markup of a text says the text, and nothing else', () => {
  assert.equal(asInsertMarkup('<b>bold</b> &amp; & "q"'), '&lt;b&gt;bold&lt;/b&gt; &amp;amp; &amp; "q"');
  assert.equal(asInsertMarkup('  two  spaces\n\ttab\n'), '  two  spaces\n\ttab\n');
});
