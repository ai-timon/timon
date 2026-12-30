/**
 * Every `/api/missions/:id…` route from a mission whose agent is in a team.
 *
 * The routes check the account (owner, project), which all the agents of one
 * person share: the team gate is what holds a mission to its team there, with
 * the rule of `POST /api/agents/:id/send` (`send-team.test.ts`). Real
 * middleware, real tokens and the real routes, in the order of `kernel-boot.ts`.
 * The routes are read from the router, so one added later is covered too.
 */
import '../../test-home.js';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

await import('../../../tests/helpers/paid-license.js');
await import('../../../tests/helpers/claude-provider.js');
await import('../../../tests/helpers/trusted-members.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes: registerMissionRoutes } = await import('./routes.js');
const { registerMissionShareRoutes } = await import('./share-routes.js');
const { registerFenceGrantRoutes } = await import('./fence-grant-routes.js');
const { registerEgressRoutes } = await import('../../egress/routes.js');
const { sseHandler } = await import('../../sse.js');
const { dbApi } = await import('../../db.js');
const { AGENTS_DIR } = await import('../../paths.js');
const { issueMissionApiToken } = await import('../../users/api-tokens.js');
const { hashSessionToken, SESSION_COOKIE } = await import('../../users/session.js');
const { createProjectSharingGate, missionPathTargetOf } = await import('../../users/sharing-gate.js');
const { createTeamGate } = await import('../../users/team-access.js');
const { createTestAccount, grantTestPermissions } = await import('../../../tests/helpers/accounts.js');

const DAEMON_TOKEN = 'mission-routes-team-daemon-token';
const app = express();
app.use(createDaemonAuthMiddleware({ token: DAEMON_TOKEN, required: true }));
app.use(createProjectSharingGate());
app.use(createTeamGate());
app.use(express.json());
registerMissionShareRoutes(app);
registerMissionRoutes(app);
registerEgressRoutes(app);
registerFenceGrantRoutes(app);
app.get('/api/missions/:id/stream', sseHandler);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => { server.closeAllConnections(); server.close(); });

type Layer = { route?: { path: unknown; methods: Record<string, boolean> } };
const missionRoutes = (app as unknown as { _router: { stack: Layer[] } })._router.stack.flatMap(({ route }) => {
  if (typeof route?.path !== 'string' || !route.path.startsWith('/api/missions/')) return [];
  const path = route.path;
  return Object.keys(route.methods).map((verb) => ({ method: verb.toUpperCase(), path }));
});
const byId = missionRoutes.filter((route) => route.path.startsWith('/api/missions/:id'));

const alice = createTestAccount(dbApi, { email: 'routes-team-alice@test.local', name: 'Alice', passwordHash: 'unused' });
const bob = createTestAccount(dbApi, { email: 'routes-team-bob@test.local', name: 'Bob', passwordHash: 'unused' });
grantTestPermissions(dbApi, alice.id, ['missions:read', 'missions:spawn', 'missions:stop', 'agents:read']);
const red = dbApi.createTeam(`tm-${randomUUID()}`, 'Red');
const blue = dbApi.createTeam(`tm-${randomUUID()}`, 'Blue');

function seedAgent(name: string, config: Record<string, unknown>): void {
  mkdirSync(join(AGENTS_DIR, name), { recursive: true });
  writeFileSync(join(AGENTS_DIR, name, 'system-prompt.md'), 'You are a witness.');
  writeFileSync(join(AGENTS_DIR, name, 'config.json'), JSON.stringify({
    backend: 'claude', cwd: mkdtempSync(join(tmpdir(), 'timon-routes-team-')),
    skills: [], mcp_servers: [], memory_scope: 'NONE', permission_mode: 'default', ...config,
  }));
}
seedAgent('pilot', {});
seedAgent('boss', { team: blue.id });
seedAgent('red-a', { team: red.id, reports_to: 'boss' });
seedAgent('red-b', { team: red.id });
seedAgent('blue-a', { team: blue.id });
seedAgent('free', {});

function mission(agent: string, opts: { owner?: string; pilot?: { id: string; agent: string } } = {}): string {
  const id = randomUUID();
  dbApi.createMission(id, agent, 'hello', { channel: 'chat' }, opts.owner ?? alice.id);
  if (opts.pilot) dbApi.setMissionLineage(id, { parentMissionId: opts.pilot.id, parentAgent: opts.pilot.agent });
  dbApi.insertEvent(id, 'user', { type: 'user', message: { role: 'user', content: 'hello' } });
  return id;
}
const pilot = mission('pilot');
const caller = mission('red-a', { pilot: { id: pilot, agent: 'pilot' } });
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
const RED = bearer(issueMissionApiToken(caller));

const sessionToken = `routes-team-${randomUUID()}`;
dbApi.createSession({ tokenHash: hashSessionToken(sessionToken), userId: alice.id, expiresAt: Date.now() + 3_600_000 });
const ALICE = { cookie: `${SESSION_COOKIE}=${sessionToken}` };

type Reply = { status: number; json: Record<string, unknown> };
async function call(method: string, path: string, headers: Record<string, string>, body: unknown = {}): Promise<Reply> {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
  });
  if (res.headers.get('content-type')?.includes('text/event-stream')) {
    await res.body?.cancel();
    return { status: res.status, json: {} };
  }
  return { status: res.status, json: await res.json().catch(() => ({})) as Record<string, unknown> };
}
/** The path of `route` for mission `id`, its other parameters filled in. */
const pathOf = (route: string, id: string) => route.replace(':id', id).replace(/:\w+/g, '1');
const stateOf = (id: string) => JSON.stringify([dbApi.getMission(id), dbApi.listEvents(id)]);

test('the router serves the mission routes this file is about', () => {
  const served = new Set(byId.map((route) => `${route.method} ${route.path}`));
  for (const route of [
    'GET /api/missions/:id', 'DELETE /api/missions/:id', 'POST /api/missions/:id/steer', 'POST /api/missions/:id/interrupt',
    'POST /api/missions/:id/permission-mode', 'POST /api/missions/:id/backend', 'POST /api/missions/:id/fork',
    'PUT /api/missions/:id/shares/:userId', 'GET /api/missions/:id/egress', 'POST /api/missions/:id/fence-grants/:refusalId',
  ]) assert.ok(served.has(route), route);
});

test('a mission out of the team answers every route like one that does not exist, and nothing happens to it', async () => {
  const hidden = {
    'another team': mission('blue-a'),
    'another team, launched by the caller': mission('blue-a', { pilot: { id: caller, agent: 'red-a' } }),
    'an agent in no team': mission('free'),
    'an agent deleted since': mission('gone'),
  };
  for (const [what, id] of Object.entries(hidden)) {
    const before = stateOf(id);
    for (const { method, path } of byId) {
      const reply = await call(method, pathOf(path, id), RED, { input: 'stop there' });
      assert.equal(reply.status, 404, `${what}: ${method} ${path} ${JSON.stringify(reply.json)}`);
      assert.equal(reply.json.code, 'mission_not_found', `${what}: ${method} ${path}`);
      assert.deepEqual(await call(method, pathOf(path, randomUUID()), RED, { input: 'stop there' }), reply, `${method} ${path}: a missing mission`);
    }
    assert.equal(stateOf(id), before, what);
    assert.ok(dbApi.listAuditLog().some((row) => row.action === 'authz.denied' && row.target === `mission:${id}`), `${what}: audited`);
  }
});

test('another spelling of a route does not open it', async () => {
  const id = mission('blue-a');
  for (const path of [`/API/Missions/${id}/STEER`, `/api/missions/${id}/steer/`, `/api/missions/${id.replace('-', '%2D')}/steer`]) {
    const reply = await call('POST', path, RED, { input: 'stop there' });
    assert.deepEqual([reply.status, reply.json.code], [404, 'mission_not_found'], path);
  }
  assert.equal((await fetch(`${base}/api/missions/${id}`, { method: 'HEAD', headers: RED })).status, 404);
});

test('its own mission, its team, its pilot and the agent it reports to stay within reach', async () => {
  assert.equal((await call('POST', `/api/missions/${caller}/messages`, RED, { text: 'done' })).status, 201);
  for (const agent of ['red-b', 'pilot', 'boss']) {
    const id = mission(agent);
    assert.equal((await call('GET', `/api/missions/${id}`, RED)).status, 200, agent);
    // The route answers, not the gate: it knows the mission and finds no turn to act on.
    assert.equal((await call('POST', `/api/missions/${id}/steer`, RED)).json.code, 'steer_input_invalid', agent);
    const title = await call('POST', `/api/missions/${id}/title`, RED, { title: `Renamed ${agent}` });
    assert.equal(title.status, 200, `${agent} ${JSON.stringify(title.json)}`);
    assert.notEqual((await call('POST', `/api/missions/${id}/interrupt`, RED)).json.code, 'mission_not_found', agent);
    const killed = await call('DELETE', `/api/missions/${id}`, RED);
    assert.equal(killed.status, 200, `${agent} ${JSON.stringify(killed.json)}`);
  }
});

test('a conversation shared with the account is read within the team only', async () => {
  const same = mission('red-b', { owner: bob.id });
  const other = mission('blue-a', { owner: bob.id });
  for (const id of [same, other]) dbApi.addMissionShare(id, alice.id, bob.id);
  assert.equal((await call('GET', `/api/missions/${same}`, RED)).status, 200);
  assert.equal((await call('POST', `/api/missions/${same}/steer`, RED, { input: 'x' })).status, 404, 'a share only reads');
  assert.equal((await call('GET', `/api/missions/${other}`, RED)).status, 404);
});

test('the owner, the operator and a mission in no team are held to no team', async () => {
  const callers = { owner: ALICE, operator: bearer(DAEMON_TOKEN), 'free mission': bearer(issueMissionApiToken(mission('free'))) };
  for (const [who, headers] of Object.entries(callers)) {
    const id = mission('blue-a');
    assert.equal((await call('GET', `/api/missions/${id}`, headers)).status, 200, who);
    assert.equal((await call('POST', `/api/missions/${id}/steer`, headers)).json.code, 'steer_input_invalid', who);
    assert.notEqual((await call('POST', `/api/missions/${id}/interrupt`, headers)).json.code, 'mission_not_found', who);
    assert.equal((await call('DELETE', `/api/missions/${id}`, headers)).status, 200, who);
  }
});

test('an anonymous request is refused on every route', async () => {
  const id = mission('red-b');
  const before = stateOf(id);
  for (const { method, path } of byId) assert.equal((await call(method, pathOf(path, id), {})).status, 401, `${method} ${path}`);
  assert.equal(stateOf(id), before);
});

test('the routes about no single mission are not read as one', async () => {
  const fixed = missionRoutes.filter((route) => !route.path.startsWith('/api/missions/:id'));
  assert.ok(fixed.length > 0);
  for (const { method, path } of fixed) assert.equal(missionPathTargetOf(method, path), null, `${method} ${path}`);
  assert.equal((await call('GET', '/api/missions/latest?agent=red-b', RED)).status, 200);
  assert.equal((await call('GET', '/api/missions/search?q=hello', RED)).status, 200);
});
