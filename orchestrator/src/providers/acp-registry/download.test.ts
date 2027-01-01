import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DownloadError, downloadVerified, type Fetcher } from './download.js';

const dest = () => join(mkdtempSync(join(tmpdir(), 'timon-download-')), 'file');
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const refused = (code: string) => (err: unknown) => err instanceof DownloadError && err.code === code;

const serve = (routes: Record<string, () => Response>, seen: string[] = []): Fetcher => async (url) => {
  seen.push(url);
  const route = routes[url];
  return route ? route() : new Response('missing', { status: 404 });
};

test('https only, on the first request and on every redirect', async () => {
  await assert.rejects(() => downloadVerified('http://x.example/a', dest(), { maxBytes: 100, fetchFn: serve({}) }), refused('insecure'));
  const fetchFn = serve({ 'https://x.example/a': () => new Response(null, { status: 302, headers: { location: 'http://evil.example/a' } }) });
  await assert.rejects(() => downloadVerified('https://x.example/a', dest(), { maxBytes: 100, fetchFn }), refused('insecure'));
});

test('release-style redirects are followed (relative ones too), a loop is cut', async () => {
  const seen: string[] = [];
  const fetchFn = serve({
    'https://github.example/r': () => new Response(null, { status: 302, headers: { location: '/objects/r' } }),
    'https://github.example/objects/r': () => new Response(null, { status: 301, headers: { location: 'https://cdn.example/r' } }),
    'https://cdn.example/r': () => new Response('payload'),
  }, seen);
  const file = dest();
  const out = await downloadVerified('https://github.example/r', file, { maxBytes: 100, fetchFn });
  assert.equal(readFileSync(file, 'utf8'), 'payload');
  assert.equal(out.sha256, sha('payload'));
  assert.equal(seen.length, 3);

  const loop = serve({ 'https://l.example/a': () => new Response(null, { status: 302, headers: { location: 'https://l.example/a' } }) });
  await assert.rejects(() => downloadVerified('https://l.example/a', dest(), { maxBytes: 100, fetchFn: loop, maxRedirects: 3 }), refused('redirects'));
});

test('a published sha256 is enforced and the file removed; without one the hash is still returned', async () => {
  const fetchFn = serve({ 'https://x.example/f': () => new Response('hello') });
  const bad = dest();
  await assert.rejects(() => downloadVerified('https://x.example/f', bad, { maxBytes: 100, fetchFn, expectedSha256: 'a'.repeat(64) }), refused('checksum'));
  assert.equal(existsSync(bad), false);
  const good = dest();
  const ok = await downloadVerified('https://x.example/f', good, { maxBytes: 100, fetchFn, expectedSha256: sha('hello').toUpperCase() });
  assert.equal(ok.sha256, sha('hello'));
  assert.equal((await downloadVerified('https://x.example/f', dest(), { maxBytes: 100, fetchFn })).bytes, 5);
});

test('the size ceiling holds on the declared length and on the stream itself', async () => {
  const declared = serve({ 'https://x.example/big': () => new Response('x', { headers: { 'content-length': '5000' } }) });
  await assert.rejects(() => downloadVerified('https://x.example/big', dest(), { maxBytes: 100, fetchFn: declared }), refused('too-large'));
  const liar = serve({ 'https://x.example/liar': () => new Response('y'.repeat(500)) });
  const file = dest();
  await assert.rejects(() => downloadVerified('https://x.example/liar', file, { maxBytes: 100, fetchFn: liar }), refused('too-large'));
  assert.equal(existsSync(file), false);
});

test('an HTTP error is reported without a partial file', async () => {
  const file = dest();
  await assert.rejects(() => downloadVerified('https://x.example/gone', file, { maxBytes: 100, fetchFn: serve({}) }), refused('http'));
  assert.equal(existsSync(file), false);
});

test('a download refused before it writes leaves the file already there alone', async () => {
  const fetchFn = serve({
    'https://x.example/lost': () => new Response(null, { status: 302 }),
    'https://x.example/downgrade': () => new Response(null, { status: 302, headers: { location: 'http://x.example/a' } }),
    'https://x.example/big': () => new Response('x', { headers: { 'content-length': '5000' } }),
  });
  const offline: Fetcher = async () => { throw new TypeError('fetch failed'); };
  const cases: Array<[string, string, Fetcher]> = [
    ['https://x.example/gone', 'http', fetchFn],
    ['http://x.example/a', 'insecure', fetchFn],
    ['https://x.example/lost', 'http', fetchFn],
    ['https://x.example/downgrade', 'insecure', fetchFn],
    ['https://x.example/big', 'too-large', fetchFn],
    ['https://x.example/a', 'network', offline],
  ];
  for (const [url, code, fetcher] of cases) {
    const file = dest();
    writeFileSync(file, 'previous');
    await assert.rejects(() => downloadVerified(url, file, { maxBytes: 100, fetchFn: fetcher }), refused(code), url);
    assert.equal(readFileSync(file, 'utf8'), 'previous', url);
  }
});

test('a download that fails once it writes removes the partial file', async () => {
  let pulls = 0;
  const fetchFn = serve({
    'https://x.example/cut': () => new Response(new ReadableStream({
      pull: (stream) => {
        pulls += 1;
        if (pulls === 1) stream.enqueue(new TextEncoder().encode('half'));
        else stream.error(new Error('connection reset'));
      },
    })),
    'https://x.example/f': () => new Response('hello'),
  });
  const cut = dest();
  writeFileSync(cut, 'previous');
  await assert.rejects(() => downloadVerified('https://x.example/cut', cut, { maxBytes: 100, fetchFn }), refused('network'));
  assert.equal(existsSync(cut), false);
  const mismatch = dest();
  writeFileSync(mismatch, 'previous');
  await assert.rejects(() => downloadVerified('https://x.example/f', mismatch, { maxBytes: 100, fetchFn, expectedSha256: 'a'.repeat(64) }), refused('checksum'));
  assert.equal(existsSync(mismatch), false);
});

test('a refused answer has its body cancelled, so its connection is freed', async () => {
  const cases: Array<[string, ResponseInit]> = [
    ['http', { status: 500 }],
    ['http', { status: 302 }],
    ['insecure', { status: 302, headers: { location: 'http://x.example/a' } }],
    ['too-large', { headers: { 'content-length': '5000' } }],
  ];
  for (const [code, init] of cases) {
    let cancelled = 0;
    // A cancellation that fails must not surface as an unhandled rejection.
    const body = () => new ReadableStream({ cancel: () => { cancelled += 1; throw new Error('already closed'); } });
    const fetchFn = serve({ 'https://x.example/a': () => new Response(body(), init) });
    await assert.rejects(() => downloadVerified('https://x.example/a', dest(), { maxBytes: 100, fetchFn }), refused(code));
    assert.equal(cancelled, 1, JSON.stringify(init));
  }
});

/** Replaces `fs.writeSync` for the duration of `run`, for the module's named import too. */
async function withWriteSync(fake: (fd: number, chunk: Uint8Array, offset: number, length: number) => number, run: () => Promise<void>): Promise<void> {
  const mocked = mock.method(fs, 'writeSync', fake as typeof fs.writeSync);
  syncBuiltinESMExports();
  try { await run(); } finally {
    mocked.mock.restore();
    syncBuiltinESMExports();
  }
}

test('a short write is completed, so the file holds everything the hash covers', async () => {
  const realWrite = fs.writeSync;
  let calls = 0;
  const file = dest();
  await withWriteSync((fd, chunk, offset, length) => {
    calls += 1;
    return realWrite(fd, chunk, offset, Math.min(3, length));
  }, async () => {
    const fetchFn = serve({ 'https://x.example/f': () => new Response('hello world') });
    const out = await downloadVerified('https://x.example/f', file, { maxBytes: 100, fetchFn, expectedSha256: sha('hello world') });
    assert.equal(out.bytes, 11);
  });
  assert.equal(calls, 4);
  assert.equal(readFileSync(file, 'utf8'), 'hello world');
});

test('a write that makes no progress fails, removes the file and cancels the body', async () => {
  let cancelled = 0;
  const file = dest();
  await withWriteSync(() => 0, async () => {
    const body = () => new ReadableStream({
      start: (stream) => stream.enqueue(new TextEncoder().encode('hello')),
      cancel: () => { cancelled += 1; },
    });
    const fetchFn = serve({ 'https://x.example/f': () => new Response(body()) });
    await assert.rejects(() => downloadVerified('https://x.example/f', file, { maxBytes: 100, fetchFn }), refused('network'));
  });
  assert.equal(existsSync(file), false);
  assert.equal(cancelled, 1);
});

test('a network or system error names neither a file of this machine nor the address', async () => {
  const quoting: Fetcher = async () => { throw new TypeError('Failed to parse https://user:secret@x.example/a?token=abc'); };
  await assert.rejects(() => downloadVerified('https://x.example/a', dest(), { maxBytes: 100, fetchFn: quoting }), (err: unknown) => {
    assert.ok(err instanceof DownloadError);
    assert.equal(err.message, 'download failed: Failed to parse <address>');
    return true;
  });
  // What a failing disk write says: the file system's message quotes the path.
  const system = Object.assign(new Error("ENOSPC: no space left on device, write '/home/someone/file'"), { code: 'ENOSPC', syscall: 'write' });
  const fetchFn = serve({ 'https://x.example/a': () => new Response(new ReadableStream({ start: (stream) => stream.error(system) })) });
  await assert.rejects(() => downloadVerified('https://x.example/a', dest(), { maxBytes: 100, fetchFn }), (err: unknown) => {
    assert.ok(err instanceof DownloadError);
    assert.equal(err.message, 'download failed: ENOSPC');
    return true;
  });
});

test('a download that fails with something other than an Error still says why', async () => {
  const fetchFn = serve({ 'https://x.example/a': () => new Response(new ReadableStream({ start: (stream) => stream.error('reset by https://x.example/a?token=abc') })) });
  await assert.rejects(() => downloadVerified('https://x.example/a', dest(), { maxBytes: 100, fetchFn }), (err: unknown) => {
    assert.ok(err instanceof DownloadError);
    assert.equal(err.message, 'download failed: reset by <address>');
    return true;
  });
  const silent: Fetcher = async () => { throw undefined; };
  await assert.rejects(() => downloadVerified('https://x.example/a', dest(), { maxBytes: 100, fetchFn: silent }), (err: unknown) => {
    assert.ok(err instanceof DownloadError);
    assert.equal(err.message, 'download failed: undefined');
    return true;
  });
});
