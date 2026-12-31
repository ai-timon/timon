/** Who may call the routes of the installed app for notifications and dictation: a signed-in person, nobody else. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { registerPhoneRoutes } from '../../../plugins/mobile-app/src/phone-routes.js';
import type { Context } from '../../../plugins/mobile-app/src/timon.js';

type Push = Parameters<typeof registerPhoneRoutes>[2];

test('notifications and dictation answer a signed-in person only, for their own account', async (t) => {
  const asked: unknown[][] = [];
  const push = new Proxy({}, {
    get: (_, name) => async (...args: unknown[]) => { asked.push([name, args[0]]); return { ok: true }; },
  }) as unknown as Push;
  let user: { id: string } | undefined;
  let kind = 'person';
  const app = express();
  app.use(express.json());
  registerPhoneRoutes(app, { user: () => user, caller: () => ({ kind }) } as unknown as Context, push);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (method: string, path: string): Promise<[number, unknown]> => {
    const response = await fetch(base + path, { method, ...(method === 'POST' && { headers: { 'content-type': 'application/json' }, body: '{"id":"phone"}' }) });
    return [response.status, await response.json()];
  };
  const routes = [
    ['GET', '/push/status'], ['POST', '/push/devices'], ['POST', '/push/devices/remove'], ['POST', '/push/test'],
    ['GET', '/voice/status'], ['POST', '/voice/transcribe'],
  ] as const;

  const refused = async (who: string): Promise<void> => {
    for (const [method, path] of routes) assert.deepEqual(await call(method, path), [403, { error: 'person_required' }], `${who}: ${path}`);
  };
  await refused('anonymous');
  user = { id: 'alice' };
  for (kind of ['mission', 'system']) await refused(kind);
  assert.deepEqual(asked, []);

  kind = 'person';
  for (const [method, path] of routes.slice(0, 4)) assert.equal((await call(method, path))[0], 200, path);
  assert.deepEqual(asked, [['status', 'alice'], ['register', 'alice'], ['remove', 'alice'], ['test', 'alice']]);
});
