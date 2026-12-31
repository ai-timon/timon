/**
 * The remote terminal of the mobile app: the plugin's own WebSocket client goes
 * through Node's global one, which must carry the caller's credential and the
 * origin the daemon's web terminal requires.
 */
import '../test-home.js';
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer, WebSocket as NodeWebSocket, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';

const { isSameOriginUpgrade } = await import('../users/upgrade-auth.js');
const { PREFIX, terminals } = await import('../../../plugins/mobile-app/src/host/terminal.js');

const UUID = /^[0-9a-f-]{36}$/;
const TOKEN = 'tdev_sample';

async function daemon(t: TestContext, credential?: (token: string) => Record<string, string>) {
  const upgrades: IncomingHttpHeaders[] = [];
  const received: unknown[] = [];
  const calls: [string, string, unknown][] = [];
  const sockets: WebSocket[] = [];
  const id = randomUUID();
  let answer: 'open' | 'refuse' | 'redirect' | 'hang' = 'open';
  let enabled = true;
  const wss = new WebSocketServer({ noServer: true });
  const server = createServer((_req, res) => res.end());
  server.on('upgrade', (req, socket, head) => {
    upgrades.push(req.headers);
    if (answer === 'hang') return;
    if (answer === 'redirect') {
      socket.end('HTTP/1.1 302 Found\r\nLocation: /elsewhere\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    // The daemon's own check, on the headers this client really sends.
    if (answer === 'refuse' || !isSameOriginUpgrade(req)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      sockets.push(ws);
      ws.on('message', (raw) => received.push(JSON.parse(raw.toString())));
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const api = terminals(port, async (method, path, token, content) => {
    assert.equal(token, TOKEN);
    calls.push([method, path, content]);
    if (method === 'GET') return { enabled, sessions: [{ id }] };
    return method === 'POST' ? { session: { id } } : { ok: true };
  }, credential);
  t.after(() => {
    api.stop();
    for (const ws of wss.clients) ws.terminate();
    server.closeAllConnections();
    server.close();
  });
  const phone = {};
  let allowed = true;
  const run = (action: string, body?: unknown, key: object = phone) => api.run(key, {
    method: body === undefined ? 'GET' : 'POST',
    path: PREFIX + action,
    token: TOKEN,
    body: body === undefined ? null : Buffer.from(JSON.stringify(body)),
  }, () => allowed);
  const attach = async (key?: object): Promise<string> => {
    const { handle } = await run('attach', { id }, key);
    assert(typeof handle === 'string');
    assert.match(handle, UUID);
    return handle;
  };
  const last = (): WebSocket => {
    const ws = sockets.at(-1);
    assert(ws);
    return ws;
  };
  return {
    api, id, phone, port, upgrades, received, calls, sockets, run, attach, last,
    answer: (value: typeof answer) => { answer = value; },
    enabled: (value: boolean) => { enabled = value; },
    allow: (value: boolean) => { allowed = value; },
    output: (data: string) => last().send(JSON.stringify({ type: 'output', data })),
  };
}

async function until(ready: () => boolean): Promise<void> {
  while (!ready()) await new Promise((resolve) => setTimeout(resolve, 5));
}

test('the client is the global WebSocket and carries the token and the origin of a paired phone', async (t) => {
  assert.equal(NodeWebSocket, globalThis.WebSocket);
  const d = await daemon(t);
  await d.attach();
  const [headers] = d.upgrades;
  assert.equal(headers?.authorization, `Bearer ${TOKEN}`);
  assert.equal(headers?.origin, `http://127.0.0.1:${d.port}`);
  assert.equal(headers?.cookie, undefined);
});

test('a direct client is known by its session cookie only', async (t) => {
  const d = await daemon(t, (cookie) => ({ cookie }));
  await d.attach();
  assert.equal(d.upgrades[0]?.cookie, TOKEN);
  assert.equal(d.upgrades[0]?.origin, `http://127.0.0.1:${d.port}`);
  assert.equal(d.upgrades[0]?.authorization, undefined);
});

test('open, read, acknowledge, type, resize and leave without closing the shell', async (t) => {
  const d = await daemon(t);
  assert.deepEqual(await d.run('status'), { enabled: true });
  assert.deepEqual(await d.run('list'), { sessions: [{ id: d.id }] });
  assert.deepEqual(await d.run('create', { scope: null }), { session: { id: d.id } });
  await d.run('create', { scope: { kind: 'project', slug: 'game' } });
  assert.deepEqual(d.calls.filter(([method]) => method === 'POST').map(([, path, content]) => [path, content]), [
    ['/api/terminal/web/sessions', {}],
    ['/api/terminal/web/sessions', { scope: { kind: 'project', slug: 'game' } }],
  ]);

  const handle = await d.attach();
  const waiting = d.run('poll', { handle, offset: 0 });
  d.output('hello');
  assert.deepEqual(await waiting, { data: 'hello', done: false, exit: null });
  // Not acknowledged: the same text again, as after a lost answer.
  assert.deepEqual(await d.run('poll', { handle, offset: 0 }), { data: 'hello', done: false, exit: null });
  d.last().send(JSON.stringify({ type: 'output', data: ' you' }));
  assert.deepEqual(await d.run('poll', { handle, offset: 5 }), { data: ' you', done: false, exit: null });
  await assert.rejects(d.run('poll', { handle, offset: 4 }), { status: 409 });

  assert.deepEqual(await d.run('input', { handle, data: 'ls\r' }), { ok: true });
  assert.deepEqual(await d.run('resize', { handle, cols: 80, rows: 24 }), { ok: true });
  await until(() => d.received.length === 2);
  assert.deepEqual(d.received, [{ type: 'input', data: 'ls\r' }, { type: 'resize', cols: 80, rows: 24 }]);

  const closed = once(d.last(), 'close');
  assert.deepEqual(await d.run('detach', { handle }), { ok: true });
  await closed;
  assert(!d.calls.some(([method]) => method === 'DELETE'));
  await assert.rejects(d.run('input', { handle, data: 'x' }), { status: 409 });
  await d.run('close', { id: d.id });
  assert.deepEqual(d.calls.at(-1), ['DELETE', `/api/terminal/web/sessions/${d.id}`, undefined]);
});

test('the end of the shell is told once everything was read, and nothing is typed after it', async (t) => {
  const d = await daemon(t);
  const handle = await d.attach();
  // A pair of surrogates sits across the cut of a read.
  const text = 'a'.repeat(47_999) + '\u{1F600}' + 'end';
  const waiting = d.run('poll', { handle, offset: 0 });
  d.output(text);
  d.last().send(JSON.stringify({ type: 'exit', code: 3 }));
  const first = await waiting;
  assert.equal(first.data, 'a'.repeat(47_999));
  assert.equal(first.done, false);
  const rest = await d.run('poll', { handle, offset: 47_999 });
  assert.equal(rest.data, '\u{1F600}end');
  assert.deepEqual(await d.run('poll', { handle, offset: text.length }), { data: '', done: true, exit: 3 });
  await assert.rejects(d.run('input', { handle, data: 'x' }), { status: 409 });
});

test('a right withdrawn or a terminal turned off cuts the phone off at once', async (t) => {
  const d = await daemon(t);
  const handle = await d.attach();
  const reading = d.run('poll', { handle, offset: 0 });
  const refused = assert.rejects(reading, { status: 403 });
  await until(() => d.calls.length === 2);
  await new Promise((resolve) => setImmediate(resolve));
  d.allow(false);
  d.output('secret');
  await refused;
  const calls = d.calls.length;
  assert.deepEqual(await d.run('status'), { enabled: false });
  await assert.rejects(d.run('list'), { status: 403 });
  assert.equal(d.calls.length, calls);

  d.allow(true);
  d.enabled(false);
  const closed = once(d.last(), 'close');
  assert.deepEqual(await d.run('status'), { enabled: false });
  await closed;
  await assert.rejects(d.run('list'), { status: 403 });
});

test('one attached tab per phone, and never the tab of another phone', async (t) => {
  const d = await daemon(t);
  const first = await d.attach();
  const left = once(d.last(), 'close');
  const second = await d.attach();
  await left;
  await assert.rejects(d.run('input', { handle: first, data: 'x' }), { status: 409 });
  await assert.rejects(d.run('input', { handle: second, data: 'x' }, {}), { status: 409 });
  assert.deepEqual(await d.run('input', { handle: second, data: 'x' }), { ok: true });
});

test('only known operations, exact fields and sessions of the person', async (t) => {
  const d = await daemon(t);
  await assert.rejects(d.run('attach', { id: randomUUID() }), { status: 404 });
  const handle = await d.attach();
  for (const [action, body] of [
    ['attach', { id: '../x' }],
    ['attach', { id: d.id, more: 1 }],
    ['create', { scope: { kind: 'project', slug: '../x' } }],
    ['create', { scope: { kind: 'agent', name: 'a\nb' } }],
    ['create', { scope: null, cwd: '/' }],
    ['input', { handle, data: '' }],
    ['input', { handle, data: 'x'.repeat(8_193) }],
    ['resize', { handle, cols: 1, rows: 24 }],
    ['resize', { handle, cols: 80.5, rows: 24 }],
    ['poll', { handle, offset: '0' }],
    ['anything', { handle }],
    ['input', { handle, data: 'x', more: 'y'.repeat(33_000) }],
  ] as const) await assert.rejects(d.run(action, body), { status: 400 }, `${action} ${JSON.stringify(body).slice(0, 80)}`);
  await assert.rejects(d.run('anything', null), { status: 409 });
  assert.deepEqual(d.received, []);
});

test('a refused, redirected or silent handshake never opens a terminal', async (t) => {
  const d = await daemon(t);
  for (const answer of ['refuse', 'redirect'] as const) {
    d.answer(answer);
    const before = d.upgrades.length;
    await assert.rejects(d.run('attach', { id: d.id }));
    // The token is never taken to another address.
    assert.equal(d.upgrades.length, before + 1);
  }
  d.answer('hang');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const before = d.upgrades.length;
  const attempt = assert.rejects(d.run('attach', { id: d.id }), /terminal_closed/);
  while (d.upgrades.length === before) await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(6_000);
  await attempt;
  t.mock.timers.reset();
  assert.equal(d.sockets.length, 0);
});

test('a phone that stops reading does not fill the memory, nor keep the shell', async (t) => {
  const d = await daemon(t);
  await d.attach();
  const full = once(d.last(), 'close');
  d.output('x'.repeat(512_001));
  await full;

  t.mock.timers.enable({ apis: ['setTimeout'] });
  await d.attach();
  const idle = once(d.last(), 'close');
  t.mock.timers.tick(30_000);
  await idle;
  t.mock.timers.reset();
});
