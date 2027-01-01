/**
 * `readAvatarFile` containment: only a real `..` path segment leaves the
 * working directory. A name that merely starts with two dots stays inside.
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const { readAvatarFile } = await import('../bin/avatar-file.mjs') as {
  readAvatarFile: (file: string, root?: string) => { mime: string; data: string };
};

const BYTES = Buffer.from('picture');
const OUTSIDE = /must lie inside the working directory/;

// The parent carries an image extension so that a path resolving to exactly
// `..` gets past the type check and reaches the containment check.
const base = mkdtempSync(join(tmpdir(), 'timon-avatar-file-'));
const parent = join(base, 'parent.png');
const root = join(parent, 'root');
mkdirSync(join(root, '..assets'), { recursive: true });
mkdirSync(join(parent, '..sibling'));
writeFileSync(join(root, '..avatar.png'), BYTES);
writeFileSync(join(root, '..assets', 'me.png'), BYTES);
writeFileSync(join(parent, 'outside.png'), BYTES);
writeFileSync(join(parent, '..sibling', 'me.png'), BYTES);
// A junction needs no privilege on Windows; the type is ignored elsewhere.
symlinkSync(join(parent, '..sibling'), join(root, '..link'), 'junction');

after(() => rmSync(base, { recursive: true, force: true }));

for (const file of ['..avatar.png', '..assets/me.png', join(root, '..avatar.png')]) {
  test(`accepts a name starting with ".." inside the root: ${file.replace(root, '<root>')}`, () => {
    assert.deepEqual(readAvatarFile(file, root), { mime: 'image/png', data: BYTES.toString('base64') });
  });
}

test('refuses a file outside the root', () => {
  assert.throws(() => readAvatarFile('../outside.png', root), OUTSIDE);
  assert.throws(() => readAvatarFile(join(parent, 'outside.png'), root), OUTSIDE);
  assert.throws(() => readAvatarFile('../..sibling/me.png', root), OUTSIDE);
});

test('refuses the parent folder itself', () => {
  assert.throws(() => readAvatarFile('..', root), /unsupported image type/);
  assert.throws(() => readAvatarFile('../../parent.png', root), OUTSIDE);
});

test('refuses a link inside the root that leads out of it', () => {
  assert.throws(() => readAvatarFile('..link/me.png', root), OUTSIDE);
});
