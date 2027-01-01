// The writer (memory-promote.ts) and the reader (memory-view.ts) of
// proposals.md must agree on the target line: when #628 translated it, the
// reader still looked for the French label and every new proposal reached the
// Memory page without its target file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proposalBlock } from './memory-promote.js';
import { parseProposals, scoreHit } from './memory-view.js';

test('a block written by the promotion scan is read back with its target', () => {
  const block = proposalBlock(
    { hash: 'abc123', kind: 'pitfall', count: 4, agent: 'timon.coder', text: 'Never kill 0 in a trap' },
    '2026-10-31T00:00:00.000Z',
  );
  const [p] = parseProposals('\n' + block + '\n');
  assert.ok(p, 'the block must be parsed');
  assert.equal(p.text, 'Never kill 0 in a trap');
  assert.notEqual(p.target, '');
  assert.match(block, new RegExp(p.target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('a block written before #628, with the French label, keeps its target', () => {
  const legacy =
    '<!-- proposal hash:def456 kind:decision count:3 agent:timon.coder ts:2026-09-01T00:00:00.000Z -->\n' +
    '- [decision ×3] Use node:path everywhere\n' +
    '  → cible suggérée : `decisions.md`\n' + // french-ok: the French line of the legacy proposal format
    '<!-- /proposal hash:def456 -->';
  const [p] = parseProposals(legacy);
  assert.equal(p?.target, 'decisions.md');
});

// proposals.md is a text file people edit by hand: a damaged marker must never
// take the whole page down with it.
const block = (hash: string, text: string, opts: { count?: string; target?: string } = {}): string =>
  `<!-- proposal hash:${hash} kind:pitfall ${opts.count ?? 'count:3'} agent:timon.coder ts:2026-10-31T00:00:00.000Z -->\n` +
  `- [pitfall ×3] ${text}\n` +
  (opts.target ? `  → suggested target: \`${opts.target}\`\n` : '') +
  `<!-- /proposal hash:${hash} -->\n`;

test('a hash holding regex characters neither throws nor hides the other blocks', () => {
  for (const hash of ['[bad', '(bad', 'bad(', 'bad*', 'a.c']) {
    const parsed = parseProposals(block(hash, 'Damaged') + block('abc123', 'Intact', { target: 'instructions.md' }));
    assert.deepEqual(
      parsed.map((p) => [p.hash, p.text, p.target]),
      // an empty target proves the first body stops at its own closing marker
      [[hash, 'Damaged', ''], ['abc123', 'Intact', 'instructions.md']],
    );
  }
});

test('a closing marker whose hash only starts the same does not close the block', () => {
  const content = block('abc', 'First', { target: 'decisions.md' })
    .replace('  → suggested', '<!-- /proposal hash:abc-2 -->\n  → suggested');
  assert.equal(parseProposals(content)[0]?.target, 'decisions.md');
});

test('a count that is empty, missing, not a number or not positive falls back to 1', () => {
  for (const count of ['count:', '', 'count:many', 'count:0', 'count:-2']) {
    assert.equal(parseProposals(block('abc123', 'Fact', { count }))[0]?.count, 1, `for "${count}"`);
  }
  assert.equal(parseProposals(block('abc123', 'Fact', { count: 'count:7' }))[0]?.count, 7);
});

test('a file or a hash named like an Object.prototype member scores as an unknown one', () => {
  const hit = { scope: 'agent' as const, id: 'timon.coder', text: 'some fact' };
  const unknown = scoreHit({ ...hit, file: 'other.md', hash: 'abc123' }, ['fact'], {}, 0);
  assert.ok(Number.isFinite(unknown));
  assert.equal(scoreHit({ ...hit, file: 'constructor', hash: 'abc123' }, ['fact'], {}, 0), unknown);
  assert.equal(scoreHit({ ...hit, file: 'other.md', hash: 'toString' }, ['fact'], {}, 0), unknown);
});
