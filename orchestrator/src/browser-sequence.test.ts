import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSequence, runSequence } from '../bin/browser-sequence.mjs';

const parse = (step: Record<string, unknown>) => parseSequence({ steps: [step] });

test('an expectation refuses condition fields without a condition', () => {
  for (const step of [
    { op: 'expect', origin: 'https://example.com', text: 'Hi' },
    { op: 'expect', url: '/x', uid: '1' },
    { op: 'expect', url: '/x', selector: '#main' },
    { op: 'expect', url: '/x', timeout: 5000 },
  ]) {
    assert.throws(() => parse(step), /Step 1: uid, selector, text and timeout require a condition\./, JSON.stringify(step));
  }
  assert.doesNotThrow(() => parse({ op: 'expect', origin: 'https://example.com', url: '/x' }));
  assert.doesNotThrow(() => parse({ op: 'expect', origin: 'https://example.com', condition: 'text', text: 'Hi', timeout: 5000 }));
});

test('text is refused with any condition but text, whatever its value', () => {
  for (const op of ['wait', 'expect']) {
    for (const text of ['', 123, null, 'Hi']) {
      assert.throws(() => parse({ op, condition: 'visible', uid: '1', text }), /text goes with the text condition only\./, `${op} ${JSON.stringify(text)}`);
    }
    assert.doesNotThrow(() => parse({ op, condition: 'visible', uid: '1' }));
  }
});

test('the text condition needs a text of 1 to 4096 characters', () => {
  for (const text of [undefined, '', 123, 'x'.repeat(4097)]) {
    assert.throws(() => parse({ op: 'wait', condition: 'text', text }), /the text condition needs a text of 1 to 4096 characters\./);
  }
  assert.doesNotThrow(() => parse({ op: 'wait', condition: 'text', text: 'x'.repeat(4096) }));
});

test('a sequence whose first page read fails still reports zero actions', async () => {
  const result = await runSequence(parse({ op: 'click', uid: '1' }), {
    status: async () => { throw new Error('No page.'); },
    signal: new AbortController().signal,
    gestureBudgetMs: 1000,
    timeoutNote: 'timed out',
  });
  assert.equal(result.actions, 0);
  assert.equal(result.completed, 0);
  assert.deepEqual(result.steps, []);
  assert.equal(result.final, null);
  assert.deepEqual([result.stopped?.step, result.stopped?.reason], [1, 'unexpected']);
});
