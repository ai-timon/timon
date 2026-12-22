import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import type { PendingAttachment } from './pending-attachments';
import { draftTurn } from './send-preview';

const quote = { id: 'q', eventId: 1, author: 'Agent', excerpt: 'x', markdown: 'first\n\nsecond' };

test('the turn is the quotes, then the draft, then the deposited text', () => {
  const boxed = [{ id: 'a', kind: 'text', text: ' note ', name: 'n', size: 6 }] as unknown as PendingAttachment[];
  assert.equal(draftTurn('  hello  ', [quote], boxed).text, '> first\n>\n> second\n\n  hello\n\nnote');
});

test('an empty draft with nothing deposited sends no text', () => {
  assert.equal(draftTurn('   ', [], []).text, '');
});
