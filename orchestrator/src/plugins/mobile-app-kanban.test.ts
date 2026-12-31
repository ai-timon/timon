/** The mobile app's direct retry of a blocked task: the engine decides, with the person's session. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { PluginCaller, PluginUser } from '../../../packages/sdk/src/contract/core.js';
import { registerKanban } from '../../../plugins/mobile-app/src/host/kanban.js';

test('the direct retry keeps the session and the engine refusals', async (t) => {
  const calls: unknown[] = [];
  let status = 409;
  const engine = createServer((req, res) => {
    calls.push([req.method, req.url, req.headers.cookie, req.headers.origin]);
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end('{"task":"abc"}');
  });
  engine.listen(0, '127.0.0.1');
  await once(engine, 'listening');
  let person: PluginUser | undefined = { id: 'person', email: '', name: '', is_superadmin: false };
  let kind: PluginCaller['kind'] = 'person';
  const app = express();
  app.use(express.json());
  registerKanban(app, { user: () => person, caller: () => ({ kind }) }, (engine.address() as AddressInfo).port);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    for (const s of [server, engine]) { s.closeAllConnections(); s.close(); }
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (body: unknown, cookie = '', extra: Record<string, string> = {}): Promise<[number, unknown]> => {
    const res = await fetch(`${base}/kanban/retry`, {
      method: 'POST', headers: { 'content-type': 'application/json', cookie, ...extra }, body: JSON.stringify(body),
    });
    return [res.status, await res.json()];
  };
  const session = 'timon_session=test';
  assert.deepEqual(await (await fetch(`${base}/kanban/status`)).json(), { ideas: true, retry: true, ideaFiles: true });
  assert.deepEqual(await call({ id: 'abc' }), [403, { error: 'session_required' }]);
  assert.deepEqual(await call({ id: 'abc' }, session, { authorization: 'Bearer x' }), [403, { error: 'session_required' }]);
  assert.deepEqual(await call({ id: 'a/b' }, session), [400, { error: 'task_invalid' }]);
  assert.deepEqual(await call({ id: 'abc', agent_name: 'other' }, session), [400, { error: 'task_invalid' }]);
  assert.deepEqual(calls, []);
  assert.deepEqual(await call({ id: 'abc' }, `other=1; ${session}`, { origin: 'http://timon.test' }), [409, { error: 'retry_failed' }]);
  assert.deepEqual(calls, [['POST', '/api/tasks/abc/retry', session, 'http://timon.test']]);
  status = 200;
  assert.deepEqual(await call({ id: 'abc' }, session), [200, { task: 'abc' }]);

  kind = 'mission';
  assert.deepEqual(await call({ id: 'abc' }, session), [403, { error: 'person_required' }]);
  kind = 'person';
  person = undefined;
  assert.deepEqual(await call({ id: 'abc' }, session), [403, { error: 'person_required' }]);
  assert.equal((await fetch(`${base}/kanban/status`)).status, 403);
  assert.equal(calls.length, 2);
});
