import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canCreateFileSymlink,
  FILE_SYMLINK_SKIP_REASON,
  linkDirectory,
  linkDirectoryIfMissing,
  linkFileOrSkip,
  skipWithoutFileSymlinks,
} from './symlinks.js';

test('linkDirectory and linkDirectoryIfMissing link directories without symlink privileges', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'timon-symlinks-helper-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const target = join(root, 'target');
  mkdirSync(target);
  writeFileSync(join(target, 'ok.txt'), 'ok');
  const dest = join(root, 'dest');

  linkDirectory(target, dest);
  assert.equal(lstatSync(dest).isSymbolicLink(), true);
  assert.equal(readFileSync(join(dest, 'ok.txt'), 'utf8'), 'ok');

  // Repeating linkDirectoryIfMissing ignores EEXIST without failing.
  linkDirectoryIfMissing(target, dest);
  assert.equal(existsSync(dest), true);
});

test('skipWithoutFileSymlinks matches canCreateFileSymlink', () => {
  const skip = skipWithoutFileSymlinks();
  assert.equal(skip, canCreateFileSymlink() ? false : FILE_SYMLINK_SKIP_REASON);
});

test('linkFileOrSkip creates a file symlink or skips with a stated reason', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'timon-symlinks-file-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const target = join(root, 'a.txt');
  const dest = join(root, 'b.txt');
  writeFileSync(target, 'hello');
  if (!linkFileOrSkip(t, target, dest)) return;
  assert.equal(lstatSync(dest).isSymbolicLink(), true);
  assert.equal(readFileSync(dest, 'utf8'), 'hello');
});
