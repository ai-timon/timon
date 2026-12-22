// french-ok-file: French sentences as they are said
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PIECE_CHARS, spokenPieces, spokenText } from './speech-tts-text.js';

const texts = (text: string): string[] => spokenPieces(text).map((piece) => piece.text);

test('one piece per sentence, a pause between them, none after the last', () => {
  const pieces = spokenPieces('C\'est lancé. Je lis le rapport ! Vous venez ?');
  assert.deepEqual(pieces.map((piece) => piece.text), ['C\'est lancé.', 'Je lis le rapport !', 'Vous venez ?']);
  assert.ok(pieces[0]!.pauseMs > 0 && pieces[1]!.pauseMs > 0);
  assert.equal(pieces[2]!.pauseMs, 0);
});

test('a stop that ends no sentence does not cut it', () => {
  assert.deepEqual(texts('M. Dupont lit la version 3.5 du guide, p. 12.'), ['M. Dupont lit la version 3.5 du guide, p. 12.']);
  assert.deepEqual(texts('J. Martin est là.'), ['J. Martin est là.']);
});

test('a very short sentence is said with the next one', () => {
  assert.deepEqual(texts('Oui. Je vous écoute.'), ['Oui. Je vous écoute.']);
  assert.deepEqual(texts('Oui.'), ['Oui.']);
});

test('a long first sentence starts with its first clause, the following ones stay whole', () => {
  const long = 'Je vous préviens seulement si un test échoue, sinon je reste discret jusqu\'à la fin.';
  assert.deepEqual(texts(`${long} ${long}`), ['Je vous préviens seulement si un test échoue,', 'sinon je reste discret jusqu\'à la fin.', long]);
  // "Oui," alone would be a worse start than a later one.
  assert.equal(texts('Oui, je regarde tout de suite le rapport de tests du projet, puis je reviens.')[0], 'Oui, je regarde tout de suite le rapport de tests du projet,');
});

test('no piece is over the bound, and no word is lost', () => {
  const words = Array.from({ length: 300 }, (_, i) => `mot${i}`).join(' ');
  const pieces = texts(words);
  assert.ok(pieces.every((piece) => piece.length <= MAX_PIECE_CHARS));
  assert.equal(pieces.join(' '), words);
  const unbroken = '漢'.repeat(450);
  assert.ok(texts(unbroken).every((piece) => piece.length <= MAX_PIECE_CHARS));
  assert.equal(texts(unbroken).join(''), unbroken);
  // An astral character is never cut in two.
  const astral = `a${'𠮷'.repeat(300)}`;
  assert.equal(texts(astral).join(''), astral);
  assert.ok(texts(astral).every((piece) => piece.isWellFormed()));
});

test('what is written for the eye is not said', () => {
  assert.equal(spokenText('**Bravo** 🎉 : voir [le guide](https://example.com/a) et `npm`'), 'Bravo : voir le guide et npm');
  assert.equal(spokenText('# Titre\n- un\n- deux'), 'Titre. un. deux');
  assert.equal(spokenText('« Bonjour » — dit-il…'), 'Bonjour, dit-il...');
  assert.deepEqual(texts('🎉 ... ```code```'), []);
  assert.deepEqual(texts(''), []);
});

test('a number that is the answer is said; the numbers and dashes of a list are not', () => {
  assert.equal(spokenText('12. Voulez-vous la liste ?'), '12. Voulez-vous la liste ?');
  assert.equal(spokenText('- 5 degrés dehors.'), '- 5 degrés dehors.');
  assert.equal(spokenText('1. Atlas\n2. Boréal'), 'Atlas. Boréal');
  assert.equal(spokenText('- Atlas\n- Boréal'), 'Atlas. Boréal');
});
