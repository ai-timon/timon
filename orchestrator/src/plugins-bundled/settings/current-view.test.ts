/**
 * The page a person is on, as their browser reports it and as the screen tools
 * read it when an agent names no view. The refusals matter most: an anonymous
 * caller, an agent or the daemon token saying where someone is, another
 * account's page, a mission nobody drives.
 */
import { createTestAccount } from '../../../tests/helpers/accounts.js';
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';

await import('../../../tests/helpers/paid-license.js');
const { registerIslandRoutes } = await import('./island-routes.js');
const { registerCurrentViewRoutes, currentViewOf, reportCurrentView, CURRENT_VIEW_TTL_MS } = await import('./current-view.js');
const { callControl } = await import('../../plugins/voice-facade.js');
const { dbApi } = await import('../../db.js');

const owner = createTestAccount(dbApi, { email: 'v-owner@example.com', name: 'owner', passwordHash: 'x', isSuperadmin: true });
const other = createTestAccount(dbApi, { email: 'v-other@example.com', name: 'other', passwordHash: 'x', isSuperadmin: true });
dbApi.createMission('v-mission', 'acme.coder', 'arrange my page', undefined, owner.id);
dbApi.createMission('v-routine', 'acme.coder', 'nightly', { channel: 'routine' }, owner.id);

type Fake = { kind: 'daemon-token' | 'session' | 'api-token'; userId?: string; missionId?: string | null };
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use((req, _res, next) => {
  const raw = req.header('x-test-auth');
  if (raw) {
    const fake = JSON.parse(raw) as Fake;
    const user = fake.userId ? dbApi.getUserById(fake.userId) ?? null : null;
    req.auth = {
      kind: fake.kind, user,
      isSuperadmin: fake.kind === 'daemon-token' || !!user?.is_superadmin,
      missionId: fake.missionId ?? null,
      ...(fake.kind === 'api-token' ? { permissions: [] } : {}),
    };
  }
  next();
});
registerIslandRoutes(app, { plugins: () => [] });
registerCurrentViewRoutes(app);
const server = createServer(app);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.close(); });

const asOwner: Fake = { kind: 'session', userId: owner.id };
const asAgent: Fake = { kind: 'api-token', userId: owner.id, missionId: 'v-mission' };
const asRoutine: Fake = { kind: 'api-token', userId: owner.id, missionId: 'v-routine' };
const TAB = 'tab-00000001';

async function call(method: string, path: string, who: Fake | null, body?: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(who ? { 'x-test-auth': JSON.stringify(who) } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, json: await res.json() as Record<string, unknown> };
}

const read = async (who: Fake, query = '') => {
  const { json } = await call('GET', `/api/islands${query}`, who);
  return [json.view, json.project, json.viewFrom];
};

test('only a signed-in browser says where its account is', async () => {
  const report = { tab: TAB, view: '/kanban', project: 'acme', focusedAgoMs: 0 };
  assert.equal((await call('PUT', '/api/current-view', null, report)).status, 401);
  assert.equal((await call('PUT', '/api/current-view', asAgent, report)).status, 403);
  assert.equal((await call('PUT', '/api/current-view', { kind: 'daemon-token', userId: owner.id }, report)).status, 403);
  assert.equal(currentViewOf(owner.id), null);
  for (const body of [{}, { ...report, view: 'kanban' }, { ...report, project: '../x' }, { ...report, extra: 1 }, { tab: 'x', gone: true }]) {
    assert.equal((await call('PUT', '/api/current-view', asOwner, body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await call('PUT', '/api/current-view', asOwner, report)).status, 200);
  assert.deepEqual(currentViewOf(owner.id), { view: '/kanban', project: 'acme' });
  assert.equal(currentViewOf(other.id), null);
});

test('a mission the person drives reads their page when it names none', async () => {
  assert.deepEqual(await read(asAgent), ['/kanban', 'acme', 'current-page']);
  assert.deepEqual(await read(asAgent, '?view=/agents'), ['/agents', null, 'requested']);
  assert.deepEqual(await read(asAgent, '?project=beta'), ['/kanban', 'beta', 'current-page']);
  await call('PUT', '/api/current-view', asOwner, { tab: TAB, gone: true });
  assert.deepEqual(await read(asAgent), ['/chat', null, 'default']);
});

test('a mission nobody drives never reads it, until the person calls it', async () => {
  await call('PUT', '/api/current-view', asOwner, { tab: TAB, view: '/kanban', project: null, focusedAgoMs: 0 });
  assert.deepEqual(await read(asRoutine), ['/chat', null, 'default']);
  const calls = callControl();
  assert.ok(calls.begin({ auth: { kind: 'session', user: { id: owner.id } } }, 'call-1', '@timon/call', 'engine'));
  calls.follow('call-1', 'v-routine');
  try {
    assert.deepEqual(await read(asRoutine), ['/kanban', null, 'current-page']);
  } finally {
    calls.end('call-1');
  }
});

test('the tab focused last wins, and a silent one is forgotten', () => {
  const now = Date.now();
  reportCurrentView(other.id, { tab: 'tab-aaaaaaaa', view: '/kanban', project: null, focusedAgoMs: 1_000 }, now);
  reportCurrentView(other.id, { tab: 'tab-bbbbbbbb', view: '/agents', project: null, focusedAgoMs: 60_000 }, now);
  reportCurrentView(other.id, { tab: 'tab-cccccccc', view: '/never', project: null, focusedAgoMs: null }, now);
  assert.equal(currentViewOf(other.id, now)?.view, '/kanban');
  // A page with no name of its own, focused last: unknown, not the tab before it.
  reportCurrentView(other.id, { tab: 'tab-bbbbbbbb', view: null, project: null, focusedAgoMs: 0 }, now);
  assert.equal(currentViewOf(other.id, now), null);
  reportCurrentView(other.id, { tab: 'tab-bbbbbbbb', gone: true }, now);
  assert.equal(currentViewOf(other.id, now)?.view, '/kanban');
  assert.equal(currentViewOf(other.id, now + CURRENT_VIEW_TTL_MS + 1), null);
});
