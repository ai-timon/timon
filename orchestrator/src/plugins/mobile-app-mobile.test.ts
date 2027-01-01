/**
 * Views of other plugins on the phone: who may read them, what stops a view while it loads, what the
 * relay lets through. One real server plays the daemon: it serves the gallery and the plugin that
 * has a view, and mounts the routes under test.
 */
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import http, { type IncomingHttpHeaders, type OutgoingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import express, { type Request, type Response } from 'express';
import type { PluginContext } from '../../../packages/sdk/system/index.js';
import { isAllowed } from '../../../plugins/mobile-app/src/host/bridge.js';
import { credentials, registerMobile } from '../../../plugins/mobile-app/src/host/mobile.js';
import { checkIcon, checkPage, parseView, ViewFault } from '../../../plugins/mobile-app/src/protocol/view.js';

const root = '/api/plugins/timon-remote-phone';
const catalog = '/mobile/v1/catalog';
const view = '/mobile/v1/views/mission-pulse/home?lang=en';
const cookie = { cookie: 'other=a; timon_session=me' };
const phone = { authorization: `Bearer tdev_${'a'.repeat(30)}` };
const entry = { id: 'mission-pulse', schema: 1, label: 'Mission Pulse' };
const shown = { schema: 1, title: 'Mission Pulse', blocks: [{ type: 'metric', label: 'Missions', value: 3 }] };

test('only the two strict mobile reads go through the relay', () => {
  for (const path of [catalog, view, view.replace('=en', '=fr')]) {
    assert.equal(isAllowed('GET', root + path), true);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(isAllowed(method, root + path), false);
  }
  for (const path of [
    `${view}&x=1`,
    `${catalog}?`,
    view.replace('=en', '=de'),
    view.replace('?lang=en', ''),
    view.replace('mission-pulse', 'timon-remote-phone'),
    view.replace('mission-pulse', 'ab%2Fcd'),
    '/mobile/settings',
    '/mobile/settings/mission-pulse',
    '/mobile/v1/catalog/extra',
  ]) assert.equal(isAllowed('GET', root + path), false, path);
  assert.equal(isAllowed('GET', '/api/plugins'), false);
  assert.equal(isAllowed('GET', '/api/plugins/mission-pulse/mobile/v1/home?lang=en'), false);
});

test('the relay lets through the answers to a proposed command, and nothing else on it', () => {
  const proposal = '/api/terminal/web/proposals/12345678-1234-1234-1234-123456789012';
  for (const path of ['/resolve', '/done']) {
    assert.equal(isAllowed('POST', proposal + path), true);
    assert.equal(isAllowed('GET', proposal + path), false);
  }
  for (const path of ['', '/done/x', '/other']) assert.equal(isAllowed('POST', proposal + path), false);
  // Only an agent proposes a command.
  assert.equal(isAllowed('POST', '/api/terminal/web/proposals'), false);
});

type Plugin = { id: string; label: string; pkg: string; version?: string; source: string; state: string; modifies: string[] };
type Json = Record<string, unknown>;
type Answer = { status: number; data: Json; headers: IncomingHttpHeaders };

async function fixture(t: TestContext) {
  const calls: [url: string, authorization?: string, cookie?: string][] = [];
  const kv = new Map<string, unknown>();
  const state = {
    owner: 'alice' as string | null,
    kind: 'person' as 'person' | 'mission' | 'service',
    visible: true,
    reply: (_req: Request, res: Response): unknown => res.json(shown),
  };
  const plugin: Plugin = {
    id: 'mission-pulse', label: 'Mission Pulse', pkg: 'timon-plugin-mission-pulse', version: '0.1.0',
    source: 'third-party', state: 'active', modifies: ['timonapp.mobile.v1'],
  };
  const gallery: Plugin[] = [
    plugin,
    { ...plugin, id: 'inactive', state: 'disabled' },
    { ...plugin, id: 'plain', modifies: [] },
    { ...plugin, id: 'invisible' },
    { ...plugin, id: 'builtin', source: 'bundled' },
  ];
  const listed = (): Awaited<ReturnType<PluginContext['plugins']['list']>> =>
    gallery.filter((p) => state.visible && p.id !== 'invisible').map(({ id, label, state: now }) => ({
      id, label, state: now, version: '0.1.0', source: 'third-party', tier: null, wanted: null, kind: [], description: null,
      author: null, signed: null, builtin: false, reason: null, route: null,
    }));

  const app = express();
  const router = express.Router();
  app.use(root, express.json(), (req, _res, next) => {
    // What the daemon's own middleware tells of the request.
    req.auth = { kind: req.headers.authorization ? 'device' : 'session', user: null, isSuperadmin: false };
    next();
  }, router);
  app.use((req, res) => {
    calls.push([req.url, req.headers.authorization, req.headers.cookie]);
    if (req.url === '/api/plugins') return void res.json({ plugins: gallery });
    if (!req.url.startsWith('/api/plugins/mission-pulse/')) return void res.status(404).json({});
    return state.reply(req, res);
  });
  const server = http.createServer(app).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  registerMobile(router, {
    user: () => (state.owner ? { id: state.owner, email: '', name: '', is_superadmin: false } : undefined),
    caller: () => ({ kind: state.kind }),
    plugins: { list: async () => listed() },
    storage: { kv: {
      get: async <T>(key: string) => kv.get(key) as T | undefined,
      set: async (key, value) => { kv.set(key, value); },
    } },
  }, port);

  /** `node:http` rather than `fetch`, which writes the `sec-fetch-*` headers itself. */
  async function call(path: string, headers: OutgoingHttpHeaders = phone, body?: Json, method = body ? 'POST' : 'GET'): Promise<Answer> {
    const request = http.request({ host: '127.0.0.1', port, path: root + path, method, headers: { ...headers, 'content-type': 'application/json' } });
    request.end(body && JSON.stringify(body));
    const [response] = (await once(request, 'response')) as [http.IncomingMessage];
    let text = '';
    for await (const part of response) text += String(part);
    assert.equal(response.headers['cache-control'], 'no-store');
    return { status: response.statusCode ?? 0, data: JSON.parse(text) as Json, headers: response.headers };
  }
  const choose = (body: Json, headers: OutgoingHttpHeaders = cookie) => call('/mobile/settings/mission-pulse', headers, body, 'PUT');
  const grant = (enabled = true) => choose({ enabled });
  return { state, plugin, gallery, call, choose, grant, calls, kv };
}

test('shown by default and removed per account, web session and device token kept separate', async (t) => {
  const { call, choose, grant, state, calls, plugin } = await fixture(t);
  assert.deepEqual((await call(catalog)).data.plugins, [entry]);
  assert.equal((await call(view)).status, 200);
  assert.deepEqual((await call('/mobile/settings', cookie)).data.plugins, [{ ...entry, enabled: true }]);
  await grant(false);
  assert.deepEqual((await call(catalog)).data.plugins, []);
  assert.equal((await call(view)).status, 404);
  assert.equal((await choose({ enabled: true }, phone)).status, 403);
  assert.equal((await call('/mobile/settings', phone)).status, 403);
  assert.equal((await choose({ enabled: true, extra: 1 })).status, 400);
  assert.equal((await choose({ enabled: 'yes' })).status, 400);
  assert.equal((await choose({ enabled: true }, { ...cookie, 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await grant()).status, 200);
  assert.deepEqual((await call(catalog)).data, { plugins: [entry] });
  const result = await call(view);
  assert.equal(result.status, 200);
  assert.deepEqual(result.data, shown);
  assert.deepEqual(calls.at(-2), ['/api/plugins/mission-pulse/mobile/v1/home?lang=en', phone.authorization, undefined]);
  assert.equal((await call(view.replace('=en', '=fr'), cookie)).status, 200);
  assert.deepEqual(calls.at(-2), ['/api/plugins/mission-pulse/mobile/v1/home?lang=fr', undefined, 'timon_session=me']);

  state.owner = 'bob';
  assert.equal((await call(view)).status, 200);
  await grant(false);
  assert.equal((await call(view)).status, 404);
  state.owner = 'alice';
  assert.equal((await call(view)).status, 200);
  state.visible = false;
  assert.equal((await call(view)).status, 404);
  state.visible = true;
  plugin.state = 'disabled';
  assert.equal((await call(view)).status, 404);
  plugin.state = 'active';
  plugin.pkg = 'replacement';
  assert.equal((await call(view)).status, 404, 'the choice was made for another package');
});

test('no service identity, no forwarding of redirects or unreadable responses', async (t) => {
  const { call, state, calls } = await fixture(t);
  for (const headers of [{}, { authorization: 'Bearer service' }, { cookie: 'timon_session=a; timon_session=b' }])
    assert.equal((await call(catalog, headers)).status, 403);
  for (const kind of ['mission', 'service'] as const) {
    state.kind = kind;
    assert.equal((await call(view)).status, 403);
  }
  state.kind = 'person';
  state.owner = null;
  assert.equal((await call(view)).status, 403);
  state.owner = 'alice';
  assert.equal(calls.length, 0);
  assert.equal((await call(`${view}&lang=fr`)).status, 400);
  for (const [status, body, type, expected] of [
    [200, '{}', 'application/json', 502],
    [200, 'private', 'text/html', 502],
    [200, 'x'.repeat(65537), 'application/json', 502],
    [401, 'private', 'application/json', 502],
    [302, 'private', 'application/json', 502],
    [403, 'private', 'application/json', 403],
  ] as const) {
    state.reply = (_req, res) => res.writeHead(status, { 'content-type': type, location: '/other' }).end(body);
    const result = await call(view);
    assert.equal(result.status, expected);
    assert.equal(/private|other/.test(JSON.stringify([result.data, result.headers.location ?? ''])), false);
    assert.ok(!calls.some(([path]) => path === '/other'));
  }
});

test('only one session cookie or a device token passes as an identity', () => {
  const of = (headers: IncomingHttpHeaders) => () => credentials({ headers, auth: undefined }, false);
  assert.deepEqual(of(cookie)(), { cookie: 'timon_session=me' });
  assert.deepEqual(of({ ...phone, ...cookie })(), phone);
  assert.throws(of({ authorization: 'Bearer daemon', ...cookie }), { message: 'session_required' });
  assert.throws(() => credentials({ headers: cookie, auth: undefined }, true), { message: 'session_required' });
});

test('a revocation during the read prevents the view from being delivered', async (t) => {
  const { call, state, grant } = await fixture(t);
  state.reply = async (_req, res) => {
    await grant(false);
    res.json(shown);
  };
  assert.equal((await call(view)).status, 404);
});

test('replacing the package during the automatic read blocks the response', async (t) => {
  const { call, state, plugin } = await fixture(t);
  state.reply = (_req, res) => {
    plugin.pkg = 'replacement';
    res.json(shown);
  };
  assert.equal((await call(view)).status, 404);
});

test('a missing choice creates nothing, a past removal stays closed on two phones', async (t) => {
  const { call, kv, state, grant } = await fixture(t);
  const second = { authorization: `Bearer tdev_${'b'.repeat(30)}` };
  assert.equal((await call(view)).status, 200);
  assert.equal(kv.size, 0);
  state.owner = 'user:alice';
  kv.set('mobile.v1.user%3Aalice.mission-pulse', null);
  for (const caller of [phone, second]) {
    assert.deepEqual((await call(catalog, caller)).data.plugins, []);
    assert.equal((await call(view, caller)).status, 404);
  }
  await grant(true);
  assert.equal(kv.get('mobile.v1.user%3Aalice.mission-pulse'), 'timon-plugin-mission-pulse');
  assert.equal((await call(view, second)).status, 200);
});

test('a label the phone would refuse gives way to the id', async (t) => {
  const { call, plugin } = await fixture(t);
  plugin.label = 'x'.repeat(200);
  assert.deepEqual((await call(catalog)).data.plugins, [{ ...entry, label: 'mission-pulse' }]);
});

const pageRoot = '/mobile/v2/views/mission-pulse/';
const open = `${pageRoot}home?lang=fr&theme=dark`;
const send = `${pageRoot}action`;
const catalog2 = '/mobile/v2/catalog';
const mark = 'timonapp.mobile.v2';
const doc = { schema: 2, title: 'Pulse', html: '<main>OK</main>', actions: [{ id: 'save', label: 'Save' }] };
const requestId = 'c32dc026-d260-4baa-bc21-3f0941a9804c';
/** A 1x1 picture, which the contract takes from its first bytes. */
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('v2 limits destinations, methods and parameters', () => {
  for (const path of [catalog2, open, `${pageRoot}icon`]) {
    assert.equal(isAllowed('GET', root + path), true);
    assert.equal(isAllowed('POST', root + path), false);
  }
  assert.equal(isAllowed('POST', root + send), true);
  assert.equal(isAllowed('GET', root + send), false);
  for (const path of [
    `${open}&token=abc`,
    open.replace('fr', 'de'),
    open.replace('dark', 'none'),
    `${send}?`,
    send.replace('mission-pulse', 'hooks'),
    send.replace('mission-pulse', 'a%2Fb'),
    `${send}/other`,
    `${pageRoot}icon?url=test`,
  ]) for (const method of ['GET', 'POST']) assert.equal(isAllowed(method, root + path), false, path);
});

test('v2 alone, double declaration and revocation while loading', async (t) => {
  const { plugin, call, grant, state } = await fixture(t);
  assert.deepEqual((await call(catalog2)).data.plugins, [entry]);
  plugin.modifies = [...plugin.modifies, mark];
  assert.deepEqual((await call(catalog)).data.plugins, [entry]);
  assert.deepEqual((await call(catalog2)).data.plugins, [{ ...entry, schema: 2 }]);
  plugin.modifies = [mark];
  assert.deepEqual((await call(catalog)).data.plugins, []);
  assert.equal((await call(view)).status, 404);
  assert.equal((await call(`${open}&x=1`)).status, 400);
  state.reply = (_req, res) => res.json({ png });
  assert.deepEqual((await call(`${pageRoot}icon`)).data, { png });
  state.reply = (_req, res) => res.json({ ...doc, url: 'https://example.org' });
  assert.deepEqual((await call(open)).data, { error: 'view_invalid' });
  state.reply = (_req, res) => {
    plugin.version = 'changed';
    res.json(doc);
  };
  assert.equal((await call(open)).status, 404);
  await grant(false);
  assert.deepEqual((await call(catalog2)).data.plugins, []);
  assert.equal((await call(`${pageRoot}icon`)).status, 404);
});

test('declared action, tied to the account and the version, deduplicated even in parallel', async (t) => {
  const { plugin, call, grant, state } = await fixture(t);
  plugin.modifies = [mark];
  const posts: unknown[] = [];
  state.reply = async (req, res) => {
    if (req.method === 'GET') return res.json(doc);
    let body = '';
    for await (const part of req) body += String(part);
    posts.push([req.url, JSON.parse(body)]);
    return res.json({ result: { saved: true } });
  };
  const { data } = await call(open);
  assert.deepEqual(data.page, doc);
  const input = { ticket: data.ticket, action: 'save', requestId, params: { x: 1 } };
  const post = (body: Json = input, headers: OutgoingHttpHeaders = phone) => call(send, headers, body);
  assert.equal((await post({ ...input, action: 'erase' })).status, 403);
  assert.equal((await post(input, { ...phone, 'sec-fetch-site': 'cross-site' })).status, 403);
  state.owner = 'bob';
  assert.equal((await post()).status, 403);
  state.owner = 'alice';
  plugin.version = 'other';
  assert.equal((await post()).status, 404);
  plugin.version = '0.1.0';
  const both = await Promise.all([post(), post()]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.deepEqual(both.find((r) => r.status === 200)?.data, { result: { saved: true } });
  assert.deepEqual(posts, [
    ['/api/plugins/mission-pulse/mobile/v2/action', { action: 'save', requestId, params: { x: 1 }, lang: 'fr', theme: 'dark' }],
  ]);
  await grant(false);
  await grant(true);
  assert.equal((await post()).status, 403, 'a removal withdraws the open pages');
  assert.equal(posts.length, 1);
});

test('the contract takes known shapes only', () => {
  const refused = (check: () => unknown, path: string) =>
    assert.throws(check, (e: unknown) => e instanceof ViewFault && e.path === path);
  const blocks = (...items: Json[]) => () => parseView(JSON.stringify({ schema: 1, title: 'T', blocks: items }));
  assert.deepEqual(blocks({ type: 'empty', value: 'Nothing' })().blocks, [{ type: 'empty', value: 'Nothing' }]);
  refused(blocks({ type: 'constructor' }), '$.blocks[0].type');
  refused(blocks({ type: 'section', label: 'A', url: 'x' }), '$.blocks[0].url');
  refused(blocks({ type: 'section', label: 'A\u202e' }), '$.blocks[0].label');
  refused(blocks({ type: 'empty', value: 'x' }, { type: 'section', label: 'A' }), '$.blocks');
  refused(blocks({ type: 'progress', label: 'A', value: 3, total: 2 }), '$.blocks[0]');
  refused(() => parseView('{'), '$');
  refused(() => checkPage({ ...doc, actions: [...doc.actions, ...doc.actions] }), '$.actions');
  assert.deepEqual(checkIcon({ png }), { png });
  // The width, four bytes from the sixteenth, says 0 then 256.
  const wide = (byte: number, value: number) => {
    const bytes = Buffer.from(png, 'base64');
    bytes[byte] = value;
    return () => checkIcon({ png: bytes.toString('base64') });
  };
  refused(wide(19, 0), '$.png');
  refused(wide(18, 1), '$.png');
  refused(wide(23, 193), '$.png');
});
