/**
 * The catalog's images: the catalog's origin only (redirects included), a size
 * cap, the type taken from the bytes, a bounded copy that answers offline.
 */
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { CatalogError, MarketplaceClient, catalogMediaUrl } = await import('./client.js');
const { CatalogMediaCache, ICON_MAX_BYTES, MEDIA_DIRNAME, MEDIA_TTL_MS, SCREENSHOT_MAX_BYTES } = await import('./media.js');

const BASE = 'https://catalog.example.com';
const ICON = `${BASE}/media/icon.png`;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const SVG = Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>');

function png(extra = 0): Response {
  return new Response(Buffer.concat([PNG, Buffer.alloc(extra)]), { headers: { 'content-type': 'image/png' } });
}

function harness(opts: { maxCacheBytes?: number } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'timon-marketplace-media-'));
  const calls: string[] = [];
  const state = { now: Date.now(), online: true };
  let responder: (url: string) => Response = () => png();
  const client = new MarketplaceClient({
    baseUrl: () => BASE,
    allowed: () => state.online,
    fetch: async (url) => { calls.push(url); return responder(url); },
  });
  const cache = new CatalogMediaCache({
    dir,
    download: (url, max) => client.media(url, max),
    online: () => state.online,
    now: () => state.now,
    ...(opts.maxCacheBytes ? { maxCacheBytes: opts.maxCacheBytes } : {}),
  });
  return { cache, calls, state, dir, respond: (next: (url: string) => Response) => { responder = next; } };
}

function code(expected: string) {
  return (error: unknown): boolean => error instanceof CatalogError && error.code === expected;
}

test('the rule of an image address: the catalog\'s own origin', () => {
  assert.equal(catalogMediaUrl(BASE, ICON), ICON);
  assert.equal(catalogMediaUrl(`${BASE}/market`, ICON), ICON);
  for (const other of [
    'https://cdn.example.com/icon.png', 'https://catalog.example.com.evil.example/icon.png', 'http://catalog.example.com/icon.png',
    'https://catalog.example.com:8443/icon.png', 'https://user@catalog.example.com/icon.png', 'file:///etc/passwd', 'nonsense',
  ]) assert.equal(catalogMediaUrl(BASE, other), null, other);
  assert.equal(catalogMediaUrl(null, ICON), null);
});

test('another origin is never requested, and a redirect may not leave the catalog', async () => {
  const h = harness();
  await assert.rejects(h.cache.get('https://evil.example.org/icon.png', 1024), code('bad_address'));
  assert.deepEqual(h.calls, []);
  h.respond((url) => (url === ICON ? new Response('', { status: 302, headers: { location: 'https://evil.example.org/x.png' } }) : png()));
  await assert.rejects(h.cache.get(ICON, 1024), code('redirect'));
  assert.deepEqual(h.calls, [ICON]);
});

test('the type comes from the bytes: a response that lies is refused and not asked again at once', async () => {
  const h = harness();
  h.respond(() => new Response('<html></html>', { headers: { 'content-type': 'image/png' } }));
  await assert.rejects(h.cache.get(ICON, 1024), code('invalid_response'));
  await assert.rejects(h.cache.get(ICON, 1024), code('invalid_response'));
  assert.equal(h.calls.length, 1);

  const other = `${BASE}/media/other.png`;
  h.respond(() => new Response(PNG, { headers: { 'content-type': 'text/html' } }));
  await assert.rejects(h.cache.get(other, 1024), code('invalid_response'));

  h.respond(() => new Response(SVG, { headers: { 'content-type': 'image/svg+xml; charset=utf-8' } }));
  assert.equal((await h.cache.get(`${BASE}/media/icon.svg`, 1024)).type, 'image/svg+xml');
});

test('past the cap, declared or streamed, the image is refused and nothing is kept', async () => {
  const h = harness();
  h.respond(() => png(2000));
  await assert.rejects(h.cache.get(ICON, 1024), code('too_large'));
  assert.throws(() => readdirSync(join(h.dir, MEDIA_DIRNAME)));
});

test('a refusal for size holds for that cap and the smaller ones, not for a larger one', async () => {
  const h = harness();
  h.respond(() => png(300 * 1024));
  await assert.rejects(h.cache.get(ICON, ICON_MAX_BYTES), code('too_large'));
  assert.equal((await h.cache.get(ICON, SCREENSHOT_MAX_BYTES)).bytes.length, PNG.length + 300 * 1024);
  assert.equal(h.calls.length, 2);

  // Neither the success nor the copy it left lifts the refusal of the small cap.
  await assert.rejects(h.cache.get(ICON, ICON_MAX_BYTES), code('too_large'));
  await assert.rejects(h.cache.get(ICON, 1024), code('too_large'));
  assert.equal(h.calls.length, 2);
  h.state.online = false;
  await assert.rejects(h.cache.get(ICON, ICON_MAX_BYTES), code('offline'));
});

test('a refusal that is not about size holds for every cap', async () => {
  const h = harness();
  h.respond(() => new Response('', { status: 404 }));
  await assert.rejects(h.cache.get(ICON, ICON_MAX_BYTES), code('not_found'));
  await assert.rejects(h.cache.get(ICON, SCREENSHOT_MAX_BYTES), code('not_found'));
  assert.equal(h.calls.length, 1);
});

test('requests at the same time share a download only under the same cap', async () => {
  for (const caps of [[ICON_MAX_BYTES, SCREENSHOT_MAX_BYTES], [SCREENSHOT_MAX_BYTES, ICON_MAX_BYTES]]) {
    const h = harness();
    h.respond(() => png(300 * 1024));
    const outcomes = await Promise.all([...caps, ...caps].map((max) => h.cache.get(ICON, max).then(
      (media) => ({ max, got: media.bytes.length }),
      (error: unknown) => ({ max, got: error instanceof CatalogError ? error.code : 'other' }),
    )));
    for (const { max, got } of outcomes) {
      assert.equal(got, max === ICON_MAX_BYTES ? 'too_large' : PNG.length + 300 * 1024);
    }
    assert.equal(h.calls.length, 2);
  }
});

test('the refusal of a small cap leaves the copy a larger one has just renewed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'timon-marketplace-media-'));
  const state = { now: Date.now() };
  const grown = Buffer.concat([PNG, Buffer.alloc(2000)]);
  let body = PNG;
  let refuse = (): void => {};
  const cache = new CatalogMediaCache({
    dir,
    online: () => true,
    now: () => state.now,
    download: (_url, max) => (body.length <= max
      ? Promise.resolve({ body, contentType: 'image/png' })
      : new Promise((_resolve, reject) => { refuse = () => reject(new CatalogError('too_large', 'too large')); })),
  });
  await cache.get(ICON, 1024);
  state.now += 2 * MEDIA_TTL_MS;
  body = grown;
  const small = assert.rejects(cache.get(ICON, 1024), code('too_large'));
  const large = cache.get(ICON, 4096);
  await new Promise((resolve) => { setImmediate(resolve); });
  refuse();
  assert.equal((await large).bytes.length, grown.length);
  await small;
  assert.equal(readdirSync(join(dir, MEDIA_DIRNAME)).length, 1);
});

test('a copy answers while fresh,offline and when the catalog fails; an altered one does not', async () => {
  const h = harness();
  assert.equal((await h.cache.get(ICON, 1024)).type, 'image/png');
  await h.cache.get(ICON, 1024);
  assert.equal(h.calls.length, 1);

  h.state.now += 2 * MEDIA_TTL_MS;
  h.respond(() => new Response('', { status: 503 }));
  assert.deepEqual((await h.cache.get(ICON, 1024)).bytes, PNG);
  assert.equal(h.calls.length, 2);

  h.state.online = false;
  assert.deepEqual((await h.cache.get(ICON, 1024)).bytes, PNG);
  await assert.rejects(h.cache.get(`${BASE}/media/absent.png`, 1024), code('offline'));
  assert.equal(h.calls.length, 2);

  const [name] = readdirSync(join(h.dir, MEDIA_DIRNAME));
  writeFileSync(join(h.dir, MEDIA_DIRNAME, name ?? ''), '<html></html>');
  await assert.rejects(h.cache.get(ICON, 1024), code('offline'));
});

test('a 404 drops the copy', async () => {
  const h = harness();
  await h.cache.get(ICON, 1024);
  h.state.now += 2 * MEDIA_TTL_MS;
  h.respond(() => new Response('', { status: 404 }));
  await assert.rejects(h.cache.get(ICON, 1024), code('not_found'));
  assert.deepEqual(readdirSync(join(h.dir, MEDIA_DIRNAME)), []);
});

test('the folder stays under its total size, the oldest removed first', async () => {
  const h = harness({ maxCacheBytes: PNG.length * 2 });
  for (let i = 0; i < 5; i += 1) await h.cache.get(`${BASE}/media/${i}.png`, 1024);
  assert.equal(readdirSync(join(h.dir, MEDIA_DIRNAME)).length, 2);
  h.calls.length = 0;
  await h.cache.get(`${BASE}/media/4.png`, 1024);
  assert.deepEqual(h.calls, [], 'the last written stays');
});
