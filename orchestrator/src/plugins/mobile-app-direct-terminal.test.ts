/** The remote terminal of a phone connected by address: approved from another session, per phone. */
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { RequestAuth } from '../../../packages/sdk/system/index.js';
import { isAllowed } from '../../../plugins/mobile-app/src/host/bridge.js';
import { registerDirect, type DirectPhoneView } from '../../../plugins/mobile-app/src/host/direct-terminal.js';
import { statusOf, type Terminals } from '../../../plugins/mobile-app/src/host/terminal.js';

interface Device { phone: string; model: string }
interface Answer { status: number; data: Record<string, unknown> }
const key = (): string => randomUUID() + randomUUID();
const a: Device = { phone: key(), model: 'Phone' };
const b: Device = { phone: key(), model: 'Phone' };

async function fixture(t: TestContext, store = new Map<string, unknown>()) {
  const dropped: string[] = [];
  const calls: string[] = [];
  let now = 1_000_000_000;
  let user = 'one';
  let kind: 'person' | 'mission' = 'person';
  let auth: RequestAuth['kind'] = 'session';
  let web = true;
  let failSave = false;
  let runError: number | undefined;
  let pending: Promise<void> | undefined;
  let started = (): void => {};
  const terminal: Terminals = {
    drop: (p) => { dropped.push('id' in p ? String(p.id) : ''); },
    stop() {},
    async run(_phone, r, allowed) {
      assert(!r.token.includes('other='));
      calls.push(r.path);
      if (!allowed()) throw Object.assign(new Error(), { status: 403 });
      if (runError) throw Object.assign(new Error(), { status: runError });
      if (r.path.endsWith('/status')) return { enabled: web };
      started();
      if (pending) await pending;
      return { sessions: [] };
    },
  };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.auth = { kind: auth, user: null, isSuperadmin: false };
    next();
  });
  const api = registerDirect(app, {
    storage: { kv: {
      get: async <T,>(k: string) => structuredClone(store.get(k)) as T | undefined,
      set: async (k, v) => {
        if (failSave) throw new Error('disk full');
        store.set(k, structuredClone(v));
      },
    } },
    caller: () => ({ kind }),
    user: () => ({ id: user, email: '', name: user, is_superadmin: false }),
  }, terminal, () => now);
  app.get('/list', async (req, res) => { res.json(await api.list(req)); });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { api.stop(); server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function send(name: string, path: string, body: unknown, headers: Record<string, string> = {}): Promise<Answer> {
    const res = await fetch(base + path, {
      method: 'POST',
      headers: { cookie: `other=abc; timon_session=${name}`, 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return { status: res.status, data: await res.json() as Record<string, unknown> };
  }
  const list = async (): Promise<DirectPhoneView[]> =>
    await (await fetch(`${base}/list`, { headers: { cookie: 'timon_session=desktop' } })).json() as DirectPhoneView[];
  const status = (device = a, name = 'fold') => send(name, '/direct-terminal/status', device);
  const use = (device = a, name = 'fold') => send(name, '/direct-terminal/list', { phone: device.phone, params: {} });
  const toggle = (id: string, on = true, name = 'desktop') => send(name, `/direct-phones/${id}/terminal`, { on });
  /** Announces the first phone and gives its public identifier. */
  const announced = async (): Promise<string> => {
    await status();
    const [phone] = await list();
    assert(phone);
    return phone.id;
  };
  return {
    api, store, send, status, use, toggle, list, announced, calls, dropped,
    advance: (ms: number) => { now += ms; },
    user: (id: string) => { user = id; },
    as: (value: typeof kind, how: RequestAuth['kind'] = 'session') => { kind = value; auth = how; },
    web: (v: boolean) => { web = v; },
    failSave: (v: boolean) => { failSave = v; },
    runError: (v: number | undefined) => { runError = v; },
    /** Holds the next calls; resolves once one has started. */
    hold: (p: Promise<void>) => {
      pending = p;
      return new Promise<void>((resolve) => { started = resolve; });
    },
  };
}

test('two identical phones on the same account are independent, approval kept after a restart', async (t) => {
  const f = await fixture(t);
  const first = (await f.status()).data;
  assert.equal(first.enabled, false);
  assert.match(String(first.code), /^\d{6}$/);
  assert.equal((await f.use()).status, 403);
  await f.status(b, 'second');
  const phones = await f.list();
  assert.equal(phones.length, 2);
  const p = phones.find((x) => x.code === first.code);
  assert(p);
  assert.equal(p.terminal, false);
  assert.equal((await f.toggle(p.id, true, 'fold')).status, 403);
  assert.equal((await f.toggle(p.id, true, 'second')).status, 403);
  assert.equal((await f.toggle(p.id)).status, 200);
  assert.equal((await f.status()).data.enabled, true);
  assert.equal((await f.status(b, 'second')).data.enabled, false);
  assert.equal((await f.use(a, 'second')).status, 403);
  assert.equal((await f.use(b, 'fold')).status, 403);
  assert.equal((await f.use()).status, 200);
  // The phones already approved read this format.
  const saved = f.store.get('terminal.direct.v1.one');
  assert(Array.isArray(saved) && saved.length === 1);
  assert.deepEqual(Object.keys(saved[0]), ['id', 'model', 'session', 'fingerprint', 'code', 'terminal', 'expires']);

  const other = await fixture(t, f.store);
  assert.equal((await other.status()).data.enabled, true);
  assert.equal((await other.status(a, 'new-login')).data.enabled, false);
  other.user('two');
  assert.equal((await other.list()).length, 0);
  assert.equal((await other.toggle(p.id)).status, 403);
  assert.equal((await other.use()).status, 403);
  const publicData = JSON.stringify([phones, first, [...f.store]]);
  assert(!publicData.includes(a.phone) && !publicData.includes('timon_session='));
});

test('explicit and recent approval, with the web terminal’s rights, removal possible offline', async (t) => {
  const f = await fixture(t);
  const id = await f.announced();
  f.web(false);
  assert.deepEqual(await f.toggle(id), { status: 403, data: { error: 'terminal_disabled' } });
  f.web(true);
  f.advance(180_000);
  assert.equal((await f.toggle(id)).status, 403);
  await f.status();
  await f.toggle(id);
  assert.equal((await f.status()).data.enabled, true);
  f.web(false);
  assert.equal((await f.status()).data.enabled, false);
  f.advance(180_000);
  assert.equal((await f.toggle(id, false)).status, 200);
  f.web(true);
  assert.equal((await f.use()).status, 403);
  assert(f.dropped.includes(id));
});

test('an expired approval survives neither the next call nor a restart', async (t) => {
  const f = await fixture(t);
  const id = await f.announced();
  await f.toggle(id);
  const next = await fixture(t, f.store);
  for (const app of [f, next]) {
    app.advance(30 * 86_400_000);
    assert.equal((await app.use()).status, 403);
    assert.equal((await app.status()).data.authorized, false);
    assert.notEqual((await app.list())[0]?.id, id);
  }
});

test('immediate cut-off even if a read ends after a new approval', async (t) => {
  const f = await fixture(t);
  const id = await f.announced();
  await f.toggle(id);
  let release = (): void => {};
  const started = f.hold(new Promise<void>((resolve) => { release = resolve; }));
  const request = f.use();
  await started;
  await f.toggle(id, false);
  await f.toggle(id, true);
  release();
  assert.equal((await request).status, 403);
  assert.equal((await f.use()).status, 200);
  await f.send('fold', '/direct-terminal/forget', { phone: a.phone, params: {} });
  assert.equal((await f.use()).status, 403);
  assert.equal((await f.list()).length, 0);
});

test('an approval that could not be saved is not given, and a daemon’s refusal is passed on', async (t) => {
  const f = await fixture(t);
  const id = await f.announced();
  f.failSave(true);
  assert.deepEqual(await f.toggle(id), { status: 502, data: { error: 'terminal_unavailable' } });
  assert.equal((await f.use()).status, 403);
  f.failSave(false);
  await f.toggle(id);
  for (const [error, status] of [[401, 403], [403, 403], [404, 404], [409, 409], [500, 502]] as const) {
    f.runError(error);
    assert.equal((await f.use()).status, status);
  }
  assert.equal(statusOf(new Error()), undefined);
});

test('no arbitrary route, device token, cross-site request or misleading model', async (t) => {
  const f = await fixture(t);
  const path = '/direct-terminal/status';
  const refused: Record<string, string>[] = [
    { authorization: 'Bearer x' },
    { cookie: '' },
    { cookie: 'timon_session=x; timon_session=y' },
    { 'sec-fetch-site': 'cross-site' },
    { 'content-type': 'text/plain' },
  ];
  for (const headers of refused) assert.equal((await f.send('fold', path, a, headers)).status, 403, JSON.stringify(headers));
  f.as('person', 'device');
  assert.equal((await f.send('fold', path, a)).status, 403);
  f.as('mission');
  assert.equal((await f.send('fold', path, a)).status, 403);
  f.as('person');
  for (const x of [{ ...a, model: 'x\nx' }, { ...a, on: true }, { ...a, phone: 'no' }]) {
    assert.equal((await f.send('fold', path, x)).status, 400);
  }
  assert.equal((await f.send('fold', `${path}?x=1`, a)).status, 400);
  assert.equal((await f.send('fold', '/direct-terminal/anything', a)).status, 400);
  assert.equal((await f.list()).length, 0);
  assert.deepEqual(f.calls, []);
  assert.equal(isAllowed('POST', `/api/plugins/timon-remote-phone${path}`), false);
});
