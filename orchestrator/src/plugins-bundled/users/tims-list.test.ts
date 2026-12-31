/**
 * The TIMs list of an account — GET / PUT /api/prefs/tims-list. Anonymous is
 * refused, a daemon-token without an account reads empty lists and cannot
 * write, one account never reads or overwrites another's, and a renamed or
 * deleted agent is carried over.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { createTestAccount } from '../../../tests/helpers/accounts.js';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-tims-list-'));
await import('../../../tests/helpers/paid-license.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes } = await import('./routes.js');
const { dbApi } = await import('../../db.js');
const { SESSION_COOKIE, hashSessionToken, issueSessionToken } = await import('../../users/session.js');
const { TIMS_LIST_MAX, parseStoredTimsList } = await import('../../users/tims-list.js');

const TOKEN = 'witness-tims-list-daemon-token';
const PATH = '/api/prefs/tims-list';
const EMPTY = { order: [], hidden: [] };

const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: false }));
app.use(express.json());
registerRoutes(app, { setupPolicy: 'free' });
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const { port } = server.address() as AddressInfo;
assert.notEqual(port, 3000, 'the witness must not take the production port');
test.after(() => { server.close(); });

function sessionFor(userId: string): string {
  const raw = issueSessionToken();
  dbApi.createSession({ tokenHash: hashSessionToken(raw), userId, expiresAt: Date.now() + 60_000 });
  return raw;
}

async function call(method: string, opts: { body?: unknown; cookie?: string; bearer?: string } = {}) {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.cookie) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(opts.cookie)}`;
  if (opts.bearer) headers.authorization = `Bearer ${opts.bearer}`;
  const res = await fetch(`http://127.0.0.1:${port}${PATH}`, {
    method, headers, ...(opts.body === undefined ? {} : { body: JSON.stringify(opts.body) }),
  });
  return { status: res.status, json: await res.json() as unknown };
}

test('anonymous is refused, a daemon-token without an account reads empty lists and cannot write', async () => {
  assert.equal((await call('GET')).status, 401);
  assert.equal((await call('PUT', { body: { order: ['nina'], hidden: [] } })).status, 401);
  const get = await call('GET', { bearer: TOKEN });
  assert.equal(get.status, 200);
  assert.deepEqual(get.json, EMPTY);
  assert.equal((await call('PUT', { bearer: TOKEN, body: { order: ['nina'], hidden: [] } })).status, 403);
});

test('each account keeps its own list; a rename follows, a deletion frees the name', async () => {
  const ada = createTestAccount(dbApi, { email: 'ada@example.com', name: 'Ada', passwordHash: 'x', isSuperadmin: false });
  const bob = createTestAccount(dbApi, { email: 'bob@example.com', name: 'Bob', passwordHash: 'x', isSuperadmin: false });
  const cookie = sessionFor(ada.id);
  const bobCookie = sessionFor(bob.id);
  assert.deepEqual((await call('GET', { cookie })).json, EMPTY);

  const put = await call('PUT', { cookie, body: { order: ['zoe', 'lou', 'zoe'], hidden: ['nina'] } });
  assert.equal(put.status, 200);
  assert.deepEqual(put.json, { order: ['zoe', 'lou'], hidden: ['nina'] });
  assert.deepEqual((await call('GET', { cookie: bobCookie })).json, EMPTY);

  for (const body of [{}, { order: [] }, { order: 'zoe', hidden: [] }, { order: [''], hidden: [] }, { order: [3], hidden: [] },
    { order: [], hidden: [], extra: 1 }, { order: Array.from({ length: TIMS_LIST_MAX + 1 }, (_, i) => `a${i}`), hidden: [] }]) {
    assert.equal((await call('PUT', { cookie, body })).status, 400, JSON.stringify(body).slice(0, 60));
  }
  assert.deepEqual((await call('GET', { cookie })).json, { order: ['zoe', 'lou'], hidden: ['nina'] }, 'a refused write changes nothing');

  dbApi.renameAgentRefs('nina', 'nora');
  dbApi.renameAgentRefs('zoe', 'zed');
  assert.deepEqual((await call('GET', { cookie })).json, { order: ['zed', 'lou'], hidden: ['nora'] });

  dbApi.dropAgentFromTimsLists('nora');
  dbApi.dropAgentFromTimsLists('zed');
  assert.deepEqual((await call('GET', { cookie })).json, { order: ['lou'], hidden: [] });
});

test('a malformed stored value is the untouched list', () => {
  assert.deepEqual(parseStoredTimsList('not json'), EMPTY);
  assert.deepEqual(parseStoredTimsList('{"order":["a"]}'), EMPTY);
  assert.deepEqual(parseStoredTimsList(null), EMPTY);
});
