/** The mobile app's read-only gateway to an agent's files. */
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { realpathSync } from 'node:fs';
import { link, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import express from 'express';
import type { PluginCaller, PluginUser } from '../../../packages/sdk/src/contract/core.js';
import { isAllowed } from '../../../plugins/mobile-app/src/host/bridge.js';
import {
  fileRequest, fileScope, readArchive, registerFiles, visibleFile, type LocalDaemon,
} from '../../../plugins/mobile-app/src/host/files.js';

const prefix = '/api/plugins/timon-remote-phone/files/';
const base = `${prefix}browse?agent=jeu.main`;

/** A folder and its ZIP, as the daemon lists them: canonical, with the system's separators. */
async function archive(t: TestContext) {
  const root = realpathSync(await mkdtemp(join(tmpdir(), 'timon-test-files-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const data = Buffer.alloc(22);
  data.writeUInt32LE(0x06054b50);
  await mkdir(join(root, 'docs'));
  const listing = (path: string, name: string) => ({
    kind: 'dir', path, abs: path ? join(root, path) : root,
    entries: [{ name, kind: 'file', size: data.length, abs: path ? join(root, path, name) : join(root, name) }],
  });
  return { root, data, listing };
}

test('read-only files, without a hidden, absolute or ambiguous path or an external URL', () => {
  assert(isAllowed('GET', base));
  const raw = '/api/agents/jeu.main/files/raw?path=';
  assert(isAllowed('GET', raw + encodeURIComponent('app/[id]/fond@2x.png')));
  assert(!isAllowed('GET', raw + encodeURIComponent('app/.dossier/fond@2x.png')));
  assert(!isAllowed('GET', `${raw}fichier.exe`));
  // french-ok: an accented file name under test
  assert(isAllowed('GET', `${base}&path=${encodeURIComponent('app/[id]/Été 8.tsx')}`));
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert(!isAllowed(method, base));
  for (const suffix of [
    '', '..', '%2E%2E', '%252e%252e', '%2Fetc%2Fx', 'x%2F.git%2Fconfig', '%20x', 'a%5Cb', 'C%3A%2Fx', 'x%3Fy',
    'x&path=b', 'x%2fy', '.env', 'a/../../b', 'x%00', '%FF',
  ]) {
    assert(!isAllowed('GET', `${base}&path=${suffix}`), suffix);
    assert.equal(fileRequest(`${base}&path=${suffix}`), undefined, suffix);
  }
  assert(!isAllowed('GET', `${prefix}zip?agent=a&path=notes.md`));
  assert(!isAllowed('GET', `${prefix}scope?agent=a&path=notes.md`));
  assert(!isAllowed('GET', '/api/agents/a/files/external?path=t'));
  assert(!isAllowed('GET', '/api/agents/a/files?path=secret'));
  assert.deepEqual(fileRequest(`${prefix}zip?agent=a&path=docs%2Fgame.zip`), { action: 'zip', agent: 'a', path: 'docs/game.zip' });
});

test('Timon’s listing keeps its absolute paths on the computer', () => {
  const listing = {
    kind: 'dir',
    abs: '/private/folder',
    path: '',
    entries: [
      { name: 'guide.md', kind: 'file', abs: '/private/folder/guide.md', size: 10 },
      { name: '.env', kind: 'file' },
      { name: 'alias', kind: 'symlink' },
      { name: '../secret', kind: 'file' },
      null,
    ],
  };
  assert.deepEqual(visibleFile(listing, ''), { kind: 'dir', path: '', entries: [{ name: 'guide.md', size: 10, kind: 'file' }] });
  assert.throws(() => visibleFile(listing, 'other'), { status: 403 });
  assert.throws(() => visibleFile({ kind: 'file', path: '.env', content: 'x' }, 'alias'), { status: 403 });
  assert.throws(() => visibleFile({ kind: 'other', path: 'x' }, 'x'), { status: 502 });
  assert.deepEqual(visibleFile({ kind: 'file', path: 'data', content: 'binary', binary: true }, 'data'), {
    kind: 'file', path: 'data', size: 0, binary: true, truncated: false, content: '',
  });
});

test('only offers the project root if an agent of the same project provides it', async () => {
  // Absolute on the system the test runs on: `/p` has no drive on Windows.
  const root = resolve('/p');
  const agents = [
    { name: 'work', project: 'jeu', cwd: join(root, 'src') },
    { name: 'wrong', project: 'autre', cwd: root },
  ];
  const get = async (path: string): Promise<unknown> => (path === '/api/agents' ? { agents } : { meta: { cwd: join(root, 'x', '..') + '/' } });
  assert.deepEqual(await fileScope('work', get), { agent: 'work', project: false });
  const withoutMeta = async (path: string): Promise<unknown> => {
    if (path === '/api/agents') return { agents };
    throw Object.assign(new Error(), { status: 404 });
  };
  assert.deepEqual(await fileScope('work', withoutMeta), { agent: 'work', project: false });
  agents.push({ name: 'jeu.main', project: 'jeu', cwd: root });
  assert.deepEqual(await fileScope('work', get), { agent: 'jeu.main', project: true });
  await assert.rejects(fileScope('unknown', get), { status: 403 });
});

test('a ZIP is an ordinary entry of the canonical folder, aliases refused', async (t) => {
  const { root, data, listing } = await archive(t);
  const zip = join(root, 'jeu.zip');
  await writeFile(zip, data);
  const list = (name: string) => async () => listing('', name);
  assert.deepEqual(await readArchive('jeu.zip', list('jeu.zip')), data);
  await assert.rejects(readArchive('autre.zip', list('jeu.zip')), { status: 403 });
  await assert.rejects(readArchive('../jeu.zip', list('jeu.zip')), { status: 400 });

  // In a sub-folder: forward slashes in the request, the system's own on disk.
  await writeFile(join(root, 'docs', 'jeu.zip'), data);
  const browse = async (rel: string) => listing(rel, 'jeu.zip');
  assert.deepEqual(await readArchive('docs/jeu.zip', browse), data);
  await assert.rejects(readArchive('docs/jeu.zip', async (rel) => ({ ...listing(rel, 'jeu.zip'), abs: root })), { status: 403 });

  await writeFile(zip, Buffer.alloc(22));
  await assert.rejects(readArchive('jeu.zip', list('jeu.zip')), { status: 422 });
  await writeFile(zip, Buffer.alloc(23));
  await assert.rejects(readArchive('jeu.zip', list('jeu.zip')), { status: 403 });

  await link(join(root, 'docs', 'jeu.zip'), join(root, 'dur.zip'));
  await assert.rejects(readArchive('dur.zip', list('dur.zip')), { status: 403 });
  await rm(join(root, 'dur.zip'));
  try {
    await symlink(join(root, 'docs', 'jeu.zip'), join(root, 'lien.zip'));
  } catch (error) {
    // Windows asks for a privilege to create a link to a file.
    if (process.platform !== 'win32') throw error;
    t.diagnostic('symbolic link not tested: not allowed on this computer');
    return;
  }
  await assert.rejects(readArchive('lien.zip', list('lien.zip')), { status: 403 });
});

test('reads the folder again with the person’s session and passes on Timon’s refusal', async (t) => {
  const { data, root, listing } = await archive(t);
  await writeFile(join(root, 'jeu.zip'), data);
  const calls: unknown[] = [];
  let statusCode = 200;
  let type = 'application/json';
  const daemon: LocalDaemon = async (port, request, _timeout, cookie) => {
    calls.push({ port, ...request, cookie });
    return Object.assign(Readable.from([Buffer.from(JSON.stringify(listing('', 'jeu.zip')))]), {
      statusCode, headers: { 'content-type': type },
    });
  };
  let kind: PluginCaller['kind'] = 'person';
  let person: PluginUser | undefined = { id: 'person', email: '', name: '', is_superadmin: false };
  const app = express();
  registerFiles(app, { user: () => person, caller: () => ({ kind }) }, 2222, daemon);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const call = (headers: Record<string, string>, target = 'browse?agent=guide') =>
    fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/files/${target}`, { headers });

  assert.equal((await call({})).status, 403);
  assert.equal((await call({ authorization: 'Bearer daemon-token', cookie: 'timon_session=sample' })).status, 403);
  const device = { authorization: 'Bearer tdev_sample' };
  assert.equal((await call(device, 'browse?agent=guide&path=.env')).status, 400);
  assert.equal((await call(device, 'browse')).status, 400);
  kind = 'mission';
  assert.equal((await call(device)).status, 403);
  kind = 'person';
  const known = person;
  person = undefined;
  assert.equal((await call(device)).status, 403);
  person = known;
  assert.equal(calls.length, 0);

  const out = await call(device);
  assert.equal(out.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await out.json(), { kind: 'dir', path: '', entries: [{ name: 'jeu.zip', kind: 'file', size: 22 }] });
  assert.deepEqual(calls[0], { port: 2222, method: 'GET', path: '/api/agents/guide/files', token: 'tdev_sample', cookie: undefined });
  const zip = await call(device, 'zip?agent=guide&path=jeu.zip');
  assert.equal(zip.headers.get('content-type'), 'application/zip');
  assert.equal(zip.headers.get('content-disposition'), 'attachment');
  assert.deepEqual(Buffer.from(await zip.arrayBuffer()), data);

  statusCode = 403;
  calls.length = 0;
  const refused = await call({ cookie: 'other=1; timon_session=sample' });
  assert.equal(refused.status, 403);
  assert.deepEqual(await refused.json(), { error: 'files_unavailable' });
  assert.deepEqual(calls, [{ port: 2222, method: 'GET', path: '/api/agents/guide/files', token: undefined, cookie: 'timon_session=sample' }]);
  statusCode = 200;
  type = 'text/html';
  assert.equal((await call(device)).status, 502);
});
