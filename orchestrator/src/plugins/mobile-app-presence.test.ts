/** Phones connected to Timon by its address, without the relay. */
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { PluginCaller, PluginUser } from '../../../packages/sdk/src/contract/core.js';
import { registerPresence, type PresentPhone } from '../../../plugins/mobile-app/src/host/presence.js';

async function setup(t: TestContext) {
  let owner: string | null = 'alice';
  let kind: PluginCaller['kind'] = 'person';
  const user = (): PluginUser | undefined => (owner ? { id: owner, email: '', name: owner, is_superadmin: false } : undefined);
  const app = express();
  app.use(express.json());
  const phones = registerPresence(app, { user, caller: () => ({ kind }) });
  app.get('/state', (_req, res) => { res.json(phones()); });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = async (session: string, body: unknown, extra: Record<string, string> = {}): Promise<number> => {
    const res = await fetch(`${base}/presence`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: session ? `other=abc; timon_session=${session}` : '', ...extra },
      body: JSON.stringify(body),
    });
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return res.status;
  };
  return {
    phones,
    identify(id: string | null, role: PluginCaller['kind'] = 'person') { owner = id; kind = role; },
    state: async () => await (await fetch(`${base}/state`)).json() as PresentPhone[],
    announce: (session: string, name: unknown, headers?: Record<string, string>) => post(session, { name }, headers),
    leave: (session: string) => post(session, { remove: true }),
    post,
  };
}

test('the list shows two phones by address without a relay and removes only the disconnected one', async (t) => {
  const app = await setup(t);
  await app.announce('session-fold', 'Galaxy Fold');
  const first = await app.state();
  assert.deepEqual(first.map((p) => p.name), ['Galaxy Fold']);
  assert.deepEqual(Object.keys(first[0] ?? {}), ['id', 'name', 'seen']);
  assert.ok(!JSON.stringify(first).includes('session-fold'));
  await app.announce('session-fold', 'Galaxy Fold');
  await app.announce('session-s25', 'Galaxy S25');
  const again = await app.state();
  assert.equal(again.length, 2);
  assert.equal(again[0]?.id, first[0]?.id);
  app.identify('bob');
  assert.deepEqual(await app.state(), []);
  await app.leave('session-fold');
  app.identify('alice');
  assert.equal((await app.state()).length, 2);
  await app.leave('session-s25');
  assert.deepEqual((await app.state()).map((p) => p.name), ['Galaxy Fold']);
});

test('the plugin forgets an interrupted presence, even without an explicit disconnection', async (t) => {
  const app = await setup(t);
  t.mock.timers.enable({ apis: ['Date'], now: 10_000 });
  await app.announce('one', 'Android');
  await app.announce('two', 'Android');
  t.mock.timers.tick(80_000);
  await app.announce('two', 'Android');
  t.mock.timers.tick(41_000);
  assert.equal((await app.state()).length, 1);
  t.mock.timers.tick(120_000);
  assert.deepEqual(await app.state(), []);
});

test('only a web session of the account can announce its phone', async (t) => {
  const app = await setup(t);
  assert.equal(await app.announce('', 'Test'), 403);
  assert.equal(await app.announce('one', 'Test', { authorization: 'Bearer test' }), 403);
  for (const bad of [null, 1, ' ', 'a'.repeat(65), 'a\nb']) assert.equal(await app.announce('one', bad), 400);
  assert.equal(await app.post('one', []), 400);
  app.identify('alice', 'mission');
  assert.equal(await app.announce('one', 'Test'), 403);
  app.identify(null);
  assert.equal(await app.announce('one', 'Test'), 403);
  assert.deepEqual(app.phones(), []);
});

test('an account announces a bounded number of phones', async (t) => {
  const app = await setup(t);
  for (let i = 0; i < 20; i++) assert.equal(await app.announce(`s${i}`, 'Test'), 200);
  assert.equal(await app.announce('one-more', 'Test'), 429);
  assert.equal(await app.announce('s0', 'Renamed'), 200);
  app.identify('bob');
  assert.equal(await app.announce('bob', 'Test'), 200);
});
