/**
 * `/api/live/*`: an anonymous caller is refused on every route, a token
 * (daemon, mission) is refused too, nothing opens while the setting is off,
 * and one account never reaches another's call. Isolated TIMON_HOME, witness
 * on 127.0.0.1:0, the read-only inspector against a temporary folder.
 */
import { createTestAccount } from '../../../tests/helpers/accounts.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-live-routes-'));
await import('../../../tests/helpers/paid-license.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes: registerUserRoutes } = await import('../users/routes.js');
const { registerRoutes, LIVE_SETTING } = await import('./routes.js');
const { LiveLedger } = await import('./ledger.js');
const { LiveService } = await import('./service.js');
const { inspectExecutor } = await import('./executor.js');
const { setSetting } = await import('../../settings.js');
const { SESSION_COOKIE } = await import('../../users/session.js');
const { db, dbApi } = await import('../../db.js');
const { hashPassword } = await import('../../users/password.js');
const { settingBool } = await import('../../settings.js');

const TOKEN = 'witness-daemon-token';
const folder = mkdtempSync(join(tmpdir(), 'timon-live-project-'));
const ledger = new LiveLedger({ db, enabled: () => settingBool(LIVE_SETTING), canAccess: (_user, project) => project === 'atlas' });
const service = new LiveService(ledger, inspectExecutor({ projectDir: () => folder, agentInProject: () => true }));

const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: true }));
app.use(express.json());
registerUserRoutes(app, { setupPolicy: 'free' });
let launchAllowed = true;
registerRoutes(app, service, () => settingBool(LIVE_SETTING), { mayLaunch: () => launchAllowed });

const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const { port } = server.address() as AddressInfo;
const base = `http://127.0.0.1:${port}`;
test.after(() => { server.close(); });

async function call(method: string, path: string, opts: { body?: unknown; cookie?: string; bearer?: string } = {}) {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.cookie) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(opts.cookie)}`;
  if (opts.bearer) headers.authorization = `Bearer ${opts.bearer}`;
  const res = await fetch(`${base}${path}`, { method, headers, ...(opts.body === undefined ? {} : { body: JSON.stringify(opts.body) }) });
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) as Record<string, unknown> : null, res };
}

function sessionCookie(res: Response): string {
  const line = res.headers.getSetCookie().find((l) => l.startsWith(`${SESSION_COOKIE}=`));
  assert.ok(line);
  return decodeURIComponent(line.split(';')[0]!.slice(SESSION_COOKIE.length + 1));
}

const setup = await call('POST', '/api/auth/setup', { body: { email: 'admin@example.com', name: 'Admin', password: 'admin-secret' } });
assert.equal(setup.status, 201);
const admin = sessionCookie(setup.res);

const OPEN = { deviceId: 'device-1', engine: { id: 'simulation' } };
const ROUTES: Array<[string, string, unknown?]> = [
  ['GET', '/api/live/status'],
  ['GET', '/api/live/thread'],
  ['DELETE', '/api/live/thread'],
  ['POST', '/api/live/calls', OPEN],
  ['GET', '/api/live/calls/lcall_x'],
  ['POST', '/api/live/calls/lcall_x/close', { mode: 'hangup' }],
  ['POST', '/api/live/calls/lcall_x/finish', {}],
  ['POST', '/api/live/calls/lcall_x/turns', { turnId: 'u1', role: 'user', text: 'hi' }],
  ['POST', '/api/live/calls/lcall_x/proposals', {}],
  ['POST', '/api/live/calls/lcall_x/jobs/ljob_x/policy', { policy: 'never', announceHere: false }],
  ['POST', '/api/live/jobs/stop', { jobIds: ['ljob_x'] }],
  ['POST', '/api/live/calls/lcall_x/announcements/next', { userSpeaking: false, playerBusy: false }],
  ['POST', '/api/live/calls/lcall_x/announcements/lann_x/confirm', {}],
];

test('an anonymous caller is refused on every route', async () => {
  for (const [method, path, body] of ROUTES) {
    assert.equal((await call(method, path, { body })).status, 401, `${method} ${path}`);
  }
});

test('the daemon token is refused on every route: a call is a person speaking', async () => {
  for (const [method, path, body] of ROUTES) {
    const res = await call(method, path, { body, bearer: TOKEN });
    assert.equal(res.status, 403, `${method} ${path}`);
    assert.equal(res.json?.code, 'live_person_only');
  }
});

test('nothing opens while Live is off; the status says so', async () => {
  const status = await call('GET', '/api/live/status', { cookie: admin });
  assert.equal(status.json?.enabled, false);
  const off = await call('POST', '/api/live/calls', { cookie: admin, body: OPEN });
  assert.equal(off.status, 409);
  assert.equal(off.json?.code, 'live_disabled');
});

test('strict local mode refuses a remote engine and names it', async () => {
  assert.deepEqual(setSetting(LIVE_SETTING, '1'), { ok: true });
  const res = await call('POST', '/api/live/calls', { cookie: admin, body: { ...OPEN, engine: { id: 'gpt-live' }, strictLocal: true } });
  assert.equal(res.status, 409);
  assert.equal(res.json?.code, 'live_not_local');
  assert.deepEqual(res.json?.params, { blockers: 'gpt-live' });
});

test('a call, a turn and a proposal; another account reaches none of it', async () => {
  assert.deepEqual(setSetting(LIVE_SETTING, '1'), { ok: true });
  const opened = await call('POST', '/api/live/calls', { cookie: admin, body: OPEN });
  assert.equal(opened.status, 201);
  const callId = (opened.json?.call as { id: string }).id;
  assert.equal((await call('POST', `/api/live/calls/${callId}/turns`, { cookie: admin, body: { turnId: 'u1', role: 'user', text: 'On Atlas, read the report.' } })).status, 201);
  const proposal = { proposalKey: 'D42', turnId: 'u1', project: 'atlas', jobs: [{ key: 'T1', agent: 'lea', kind: 'test-report', action: 'Read the report.', source: 'report.json', announce: 'on_failure' }] };
  const reserved = await call('POST', `/api/live/calls/${callId}/proposals`, { cookie: admin, body: proposal });
  assert.equal(reserved.status, 201);
  assert.equal((reserved.json?.jobs as unknown[]).length, 1);
  const again = await call('POST', `/api/live/calls/${callId}/proposals`, { cookie: admin, body: proposal });
  assert.equal(again.json?.replayed, true);
  assert.equal((await call('POST', `/api/live/calls/${callId}/proposals`, { cookie: admin, body: { ...proposal, jobs: [] } })).status, 400);
  launchAllowed = false;
  const denied = await call('POST', `/api/live/calls/${callId}/proposals`, { cookie: admin, body: { ...proposal, proposalKey: 'D43' } });
  assert.equal(denied.status, 403);
  assert.equal(denied.json?.code, 'live_launch_denied');
  launchAllowed = true;

  createTestAccount(dbApi, { email: 'ada@example.com', name: 'Ada', passwordHash: await hashPassword('ada-secret'), isSuperadmin: false });
  const login = await call('POST', '/api/auth/login', { body: { email: 'ada@example.com', password: 'ada-secret' } });
  assert.equal(login.status, 200);
  const ada = sessionCookie(login.res);
  assert.equal((await call('GET', `/api/live/calls/${callId}`, { cookie: ada })).status, 404);
  assert.equal((await call('POST', `/api/live/calls/${callId}/close`, { cookie: ada, body: { mode: 'abandon' } })).status, 404);
  const thread = await call('GET', '/api/live/thread', { cookie: ada });
  assert.deepEqual(thread.json, { messages: [], jobs: [] });
  // Her refusals change nothing for the owner.
  const mine = await call('GET', `/api/live/calls/${callId}`, { cookie: admin });
  assert.equal((mine.json?.call as { status: string }).status, 'open');
});

test('switching Live off refuses new work but keeps the thread readable', async () => {
  assert.deepEqual(setSetting(LIVE_SETTING, '0'), { ok: true });
  const thread = await call('GET', '/api/live/thread', { cookie: admin });
  assert.equal(thread.status, 200);
  assert.equal((thread.json?.jobs as unknown[]).length, 1);
  assert.equal((await call('POST', '/api/live/calls', { cookie: admin, body: OPEN })).json?.code, 'live_disabled');
});
