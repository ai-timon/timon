import './test-home.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { safeAttachmentName } from './attachments.js';

/** The longest stem a `.png` name can keep: 120 characters, dot and extension included. */
const MAX_PNG_STEM = 120 - '.png'.length;

test('an ordinary name is kept, up to exactly 120 characters', () => {
  assert.equal(safeAttachmentName('final report (v2).pdf', 'pdf'), 'final report (v2).pdf');
  const full = `${'x'.repeat(MAX_PNG_STEM)}.png`;
  assert.equal(full.length, 120);
  assert.equal(safeAttachmentName(full, 'png'), full);
  assert.equal(safeAttachmentName(`x${full}`, 'png'), full);
});

test('truncating a long name never exposes a dot or a space before the extension', () => {
  const kept = 'x'.repeat(MAX_PNG_STEM - 3);
  for (const edge of ['...', '   ', '. .', 'x .']) {
    const name = safeAttachmentName(`${kept}${edge}tail.png`, 'png');
    assert.equal(name, `${kept}${edge.replace(/[. ]+$/, '')}.png`, JSON.stringify(edge));
  }
});

test('a Windows device name padded with spaces is prefixed', () => {
  assert.equal(safeAttachmentName('con .foo.png', 'png'), '_con .foo.png');
  assert.equal(safeAttachmentName('LPT1  .a.b.png', 'png'), '_LPT1  .a.b.png');
  assert.equal(safeAttachmentName('NUL .txt', 'txt'), '_NUL.txt');
  // Only the whole first segment is a device name.
  assert.equal(safeAttachmentName('con foo.png', 'png'), 'con foo.png');
  assert.equal(safeAttachmentName('console.png', 'png'), 'console.png');
});

test('the prefix of a device name fits in the 120 characters', () => {
  const name = safeAttachmentName(`con.${'x'.repeat(300)}.png`, 'png');
  assert.equal(name, `_con.${'x'.repeat(MAX_PNG_STEM - 5)}.png`);
  assert.equal(name.length, 120);

  // The prefix pushes the last character out, which leaves a dot at the end.
  const stem = `con.${'x'.repeat(MAX_PNG_STEM - 6)}.y`;
  assert.equal(stem.length, MAX_PNG_STEM);
  assert.equal(safeAttachmentName(`${stem}.png`, 'png'), `_con.${'x'.repeat(MAX_PNG_STEM - 6)}.png`);
});

test('a device name that only truncation reveals is prefixed', () => {
  assert.equal(safeAttachmentName(`con${' '.repeat(200)}x.png`, 'png'), '_con.png');
});

test('a name made only of dots and spaces falls back to a default', () => {
  for (const stem of ['', '...', ' . . ', '. '.repeat(200)]) {
    assert.equal(safeAttachmentName(`${stem}.png`, 'png'), '_file.png', JSON.stringify(stem));
  }
  assert.equal(safeAttachmentName(`${'. '.repeat(200)}a.png`, 'png'), 'a.png');
});
