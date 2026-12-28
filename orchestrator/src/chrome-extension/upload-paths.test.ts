/** What `upload_file` may attach: every refusal the daemon makes before Chrome is asked. */
import '../test-home.js';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { linkFileOrSkip } from '../../tests/helpers/symlinks.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIMON_HOME } from '../paths.js';
import { UPLOAD_MAX_FILES, UploadPathError, validateUploadPaths } from './upload-paths.js';

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'timon-upload-')));
const photo = join(dir, 'photo.png');
writeFileSync(photo, 'png-bytes');
const refused = (paths: string[], pattern: RegExp) => assert.rejects(validateUploadPaths(paths), (e: unknown) => e instanceof UploadPathError && pattern.test(e.message));

test('upload paths: an ordinary file passes, as its real path with its size', async (t) => {
  assert.deepEqual(await validateUploadPaths([photo]), { paths: [photo], sizes: [9] });
  await t.test('a symlink to an ordinary file resolves to its real path', async (st) => {
    const link = join(dir, 'link.png');
    if (!linkFileOrSkip(st, photo, link)) return;
    assert.deepEqual(await validateUploadPaths([photo, link]), { paths: [photo, photo], sizes: [9, 9] });
  });
});

test('upload paths: relative, missing and folder paths are refused with a reason', async () => {
  await refused(['photo.png'], /not an absolute path/);
  await refused([join(dir, 'nope.png')], /does not exist/);
  await refused([dir], /not an ordinary file.*folder/);
  await refused([''], /non-empty/);
});

test('upload paths: hidden locations are refused, also through a link', async (t) => {
  const hidden = join(dir, '.ssh');
  mkdirSync(hidden);
  writeFileSync(join(hidden, 'id_rsa'), 'secret');
  await refused([join(hidden, 'id_rsa')], /hidden folder or file "\.ssh"/);
  await t.test('through a file symlink', async (st) => {
    const link = join(dir, 'innocent.txt');
    if (!linkFileOrSkip(st, join(hidden, 'id_rsa'), link)) return;
    await refused([link], /resolves into the hidden location/);
  });
});

test('upload paths: Timon\'s own data is refused', async (t) => {
  mkdirSync(TIMON_HOME, { recursive: true });
  const inside = join(TIMON_HOME, 'timon.db');
  writeFileSync(inside, 'db');
  await refused([inside], /Timon's own data folder/);
  await t.test('through a file symlink', async (st) => {
    const link = join(dir, 'db-link.txt');
    if (!linkFileOrSkip(st, inside, link)) return;
    await refused([link], /Timon's own data folder/);
  });
});

test('upload paths: more than ten files are refused, and so is an empty list', async () => {
  await refused(Array.from({ length: UPLOAD_MAX_FILES + 1 }, () => photo), /1 to 10 files/);
  await refused([], /1 to 10 files/);
});
