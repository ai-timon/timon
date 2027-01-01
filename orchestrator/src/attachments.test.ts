import './test-home.js';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import {
  AttachmentError, listTaskAttachments, listTodoAttachments, safeAttachmentName, saveTaskAttachment,
  saveTodoAttachment, saveTodoAttachmentBytes, taskAttachmentsRoot, todoAttachmentsRoot,
} from './attachments.js';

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

/**
 * Extensions named after a member of `Object.prototype`. The lookup is done in
 * lower case: only the names already in that case, `constructor` and
 * `__proto__`, ever reached an inherited member.
 */
const PROTOTYPE_NAMES = [
  'a.constructor', 'a.CONSTRUCTOR', 'a.__proto__', 'a.toString', 'a.valueOf', 'a.hasOwnProperty',
];

const refusedType = (err: unknown): boolean =>
  err instanceof AttachmentError && err.status === 415 && err.code === 'attachment_type_refused';

test('an extension inherited from Object.prototype is refused as an unknown type', () => {
  const bytes = Buffer.from('hello');
  const data = bytes.toString('base64');
  for (const name of PROTOTYPE_NAMES) {
    assert.throws(() => saveTaskAttachment('proto-task', { name, data }), refusedType, name);
    assert.throws(() => saveTodoAttachment(1149, { name, data }), refusedType, name);
    assert.throws(() => saveTodoAttachmentBytes(1149, name, bytes), refusedType, name);
  }
  assert.equal(existsSync(join(taskAttachmentsRoot(), 'proto-task')), false);
  assert.equal(existsSync(join(todoAttachmentsRoot(), '1149')), false);
});

test('a file already on disk with such an extension is not listed', () => {
  PROTOTYPE_NAMES.forEach((name, i) => {
    const folder = join(taskAttachmentsRoot(), 'proto-disk', `00000000-0000-4000-8000-00000000000${i}`);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, name), 'hello');
  });
  assert.deepEqual(listTaskAttachments('proto-disk'), []);
});

test('the listed types are still accepted, whatever the case of the extension', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const image = saveTaskAttachment('plain-task', { name: 'shot.PNG', data: png.toString('base64') });
  assert.deepEqual([image.name, image.mime, image.kind, image.inline], ['shot.png', 'image/png', 'image', true]);
  const text = saveTodoAttachmentBytes(1150, 'constructor.txt', Buffer.from('hello'));
  assert.deepEqual([text.name, text.mime, text.kind, text.inline], ['constructor.txt', 'text/plain', 'document', false]);
  assert.deepEqual(listTaskAttachments('plain-task').map((a) => a.id), [image.id]);
  assert.deepEqual(listTodoAttachments(1150).map((a) => a.id), [text.id]);
});
