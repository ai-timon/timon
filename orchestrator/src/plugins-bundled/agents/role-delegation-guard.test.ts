/**
 * The orchestrator role carries the right to hand work to every agent, so it is
 * written like the delegation list: by a person or an operator, never by a
 * mission. Every route that can set it is covered, with what stays allowed.
 *
 * Real auth middleware, isolated TIMON_HOME, witness on 127.0.0.1:0.
 */
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { grantTestPermissions, postTestAccount } from '../../../tests/helpers/accounts.js';

const HOME = mkdtempSync(join(tmpdir(), 'timon-role-guard-'));
process.env.TIMON_HOME = HOME;
await import('../../../tests/helpers/paid-license.js');
await import('../../../tests/helpers/claude-provider.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
const TOKEN = 'witness-daemon-token';
writeFileSync(join(HOME, 'daemon-token'), TOKEN, { encoding: 'utf8', mode: 0o600 });

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes: registerUserRoutes } = await import('../users/routes.js');
const { registerRoutes: registerAgentRoutes } = await import('./routes.js');
const { registerProjectRoutes } = await import('./project-routes.js');
const { registerRoutes: registerMissionRoutes } = await import('../missions/routes.js');
const { createDelegationHandler } = await import('../../mission-delegation.js');
const { loadConfig } = await import('../../agent-config.js');
const { dbApi } = await import('../../db.js');
const { agentDir } = await import('../../paths.js');
const { readRoles } = await import('../../projects.js');
const { issueMissionApiToken } = await import('../../users/api-tokens.js');
const { SESSION_COOKIE } = await import('../../users/session.js');

const launched: string[] = [];
const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: true }));
app.use(express.json());
registerUserRoutes(app, { setupPolicy: 'free' });
registerMissionRoutes(app, createDelegationHandler(async (agent, brief, source, opts) => {
  launched.push(agent);
  const id = randomUUID();
  dbApi.createMission(id, agent, brief, source, opts?.ownerUserId);
  return id;
}));
registerAgentRoutes(app);
registerProjectRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.closeAllConnections(); server.close(); });

type Caller = { cookie?: string; bearer?: string; mission?: string };
type Result = { status: number; json: Record<string, unknown>; cookie?: string };

async function call(method: string, path: string, caller: Caller, body?: unknown): Promise<Result> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (caller.cookie) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(caller.cookie)}`;
  if (caller.bearer) headers.authorization = `Bearer ${caller.bearer}`;
  if (caller.mission) headers['x-timon-mission'] = caller.mission;
  const res = await fetch(`${base}${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { json = { raw: text }; }
  const set = res.headers.getSetCookie().map((line) => new RegExp(`^${SESSION_COOKIE}=([^;]+)`).exec(line)?.[1]).find(Boolean);
  return { status: res.status, json, ...(set ? { cookie: decodeURIComponent(set) } : {}) };
}

const setup = await call('POST', '/api/auth/setup', {}, { email: 'admin@example.com', name: 'Admin', password: 'admin-secret' });
assert.equal(setup.status, 201);
const adminId = (setup.json as { user: { id: string } }).user.id;
const made = await postTestAccount(dbApi, { email: 'mgr@example.com', name: 'Manager', password: 'mgr-secret' });
assert.equal(made.status, 201);
const managerId = (made.json as { user: { id: string } }).user.id;
grantTestPermissions(dbApi, managerId, ['agents:manage', 'agents:read']);
const login = await call('POST', '/api/auth/login', {}, { email: 'mgr@example.com', password: 'mgr-secret' });
assert.ok(login.cookie);

const cwd = mkdtempSync(join(tmpdir(), 'timon-role-guard-cwd-'));
dbApi.upsertProject('acme', { cwd });

/** Written on disk, as a person left it. */
function seed(name: string, config: Record<string, unknown>): void {
  mkdirSync(agentDir(name), { recursive: true });
  writeFileSync(join(agentDir(name), 'system-prompt.md'), `prompt of ${name}`);
  writeFileSync(join(agentDir(name), 'config.json'), JSON.stringify({ cwd, ...config }));
}
function mission(agent: string, userId: string, mode?: string): { id: string; bearer: string } {
  const id = randomUUID();
  dbApi.createMission(id, agent, 'work', undefined, userId);
  if (mode) dbApi.setMissionPermissionModeOverride(id, mode);
  return { id, bearer: issueMissionApiToken(id) };
}

seed('_main', { role: 'orchestrator' });
seed('caller', { role: 'coder', permission_mode: 'auto' });
seed('caller.sub', { role: 'coder', reports_to: 'caller' });
seed('outsider', { role: 'coder' });
seed('chief', { role: 'orchestrator' });

const operator: Caller = { bearer: TOKEN };
const person: Caller = { cookie: login.cookie };
const narrow = mission('caller', managerId);
/** Every token an agent may hold, the widest included. */
const MISSIONS: Readonly<Record<string, Caller>> = {
  'agents:manage only': { bearer: narrow.bearer },
  'a superadmin\'s mission': { bearer: mission('caller', adminId).bearer },
  'a superadmin\'s mission without guardrails': { bearer: mission('caller', adminId, 'bypassPermissions').bearer },
  'the daemon token claimed from a mission': { bearer: TOKEN, mission: narrow.id },
};

const patchRole = (who: Caller, name: string, role: unknown) => call('PATCH', `/api/agents/${name}/config`, who, { role });
const save = (who: Caller, name: string, config: Record<string, unknown>) =>
  call('POST', '/api/agents', who, { name, system_prompt: 'x', config });
const delegate = (who: Caller, agent_name: string) =>
  call('POST', '/api/missions/delegate', who, { agent_name, mission: 'Do the thing' });
const role = (name: string) => loadConfig(name).role;

test('a mission gains no delegation right by changing a role, its own or another\'s', async () => {
  for (const [who, caller] of Object.entries(MISSIONS)) {
    for (const target of ['caller', 'caller.sub', 'outsider']) {
      const r = await patchRole(caller, target, 'orchestrator');
      assert.equal(r.status, 403, `${who} on ${target}: ${JSON.stringify(r.json)}`);
      assert.match(JSON.stringify(r.json), /orchestrator role.*person/, who);
      assert.equal(role(target), 'coder');
      assert.equal((await save(caller, target, { cwd, role: 'orchestrator' })).status, 403, `${who} saving ${target}`);
      assert.equal(role(target), 'coder');
    }
  }
  assert.equal((await delegate({ bearer: narrow.bearer }, 'outsider')).status, 403);
  assert.deepEqual(launched, []);
});

test('an agent a mission creates is never an orchestrator, named or by default', async () => {
  let n = 0;
  for (const [who, caller] of Object.entries(MISSIONS)) {
    const named = `made.named-${++n}`;
    assert.equal((await save(caller, named, { cwd, role: 'orchestrator' })).status, 403, who);
    assert.equal(existsSync(agentDir(named)), false);

    for (const [suffix, config] of [['bare', { cwd }], ['null', { cwd, role: null }], ['empty', { cwd, role: '' }]] as const) {
      const name = `made.${suffix}-${n}`;
      const r = await save(caller, name, config);
      assert.equal(r.status, 200, `${who}: ${JSON.stringify(r.json)}`);
      assert.ok(!role(name), `${who}: no role is given on its behalf`);
      assert.equal(r.json.orchestrator, false);
      assert.equal((await delegate({ bearer: mission(name, adminId).bearer }, 'outsider')).status, 403, who);
    }
    const coder = await save(caller, `made.coder-${n}`, { cwd, role: 'coder' });
    assert.equal(coder.status, 200, 'any other role is still given');
  }
  assert.deepEqual(launched, []);
});

test('a mission still saves an orchestrator it does not promote, and may demote one', async () => {
  seed('standing', { role: 'orchestrator' });
  const admin: Caller = { bearer: mission('_main', adminId).bearer };
  assert.equal((await patchRole(admin, 'standing', 'orchestrator')).status, 200);
  assert.equal((await save(admin, 'standing', { cwd, role: 'orchestrator' })).status, 200);
  assert.equal(role('standing'), 'orchestrator');
  assert.equal((await patchRole(admin, 'standing', 'coder')).status, 200);
  assert.equal((await patchRole(admin, 'standing', 'orchestrator')).status, 403, 'the main agent included');
});

test('an anonymous request is refused', async () => {
  assert.equal((await patchRole({}, 'outsider', 'orchestrator')).status, 401);
  assert.equal((await save({}, 'made.anonymous', { cwd })).status, 401);
  assert.equal(role('outsider'), 'coder');
});

test('a person and an operator give the role, by name or by default', async () => {
  for (const [i, who] of [person, operator].entries()) {
    const name = `by.person-${i}`;
    const created = await save(who, name, { ...(i === 0 ? {} : { cwd }) });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    assert.equal(role(name), 'orchestrator');
    assert.equal((await patchRole(who, name, 'coder')).status, 200);
    assert.equal((await patchRole(who, name, 'orchestrator')).status, 200);
    assert.equal(role(name), 'orchestrator');
  }
});

test('a mission does not bring an orchestrator back from the trash; the operator does', async () => {
  seed('binned', { role: 'orchestrator' });
  const gone = await call('DELETE', '/api/agents/binned', operator);
  assert.equal(gone.status, 200);
  const path = `/api/agent-trash/${encodeURIComponent(String(gone.json.trash_id))}/restore`;
  for (const [who, caller] of Object.entries(MISSIONS)) assert.equal((await call('POST', path, caller)).status, 403, who);
  assert.equal(existsSync(agentDir('binned')), false);
  assert.equal((await call('POST', path, operator)).status, 200);
});

test('a mission takes no name the main seat is found by', async () => {
  const caller: Caller = { bearer: narrow.bearer };
  assert.equal((await save(caller, 'TIMON.main', { cwd, role: 'coder' })).status, 403);
  assert.equal((await call('POST', '/api/agents/caller.sub/rename', caller, { newName: 'TIMON.main' })).status, 403);
  assert.equal(existsSync(agentDir('TIMON.main')), false);
  // A project called `timon` has an orchestrator of that name: not the seat.
  assert.equal((await save(caller, 'timon.main', { cwd, role: 'coder' })).status, 200);
});

test('a mission gets a project orchestrator only when it already hands work to everybody', async () => {
  const body = (slug: string) => ({ slug, cwd: mkdtempSync(join(tmpdir(), 'timon-role-guard-p-')), with_orchestrator: true });
  const narrowAdmin: Caller = { bearer: mission('caller', adminId).bearer };
  const refused = await call('POST', '/api/projects', narrowAdmin, body('p-refused'));
  assert.equal(refused.status, 403, JSON.stringify(refused.json));
  assert.equal(dbApi.getProjectRow('p-refused'), undefined, 'nothing is half created');
  assert.equal(existsSync(agentDir('p-refused.main')), false);
  assert.equal((await call('POST', '/api/projects/demo', narrowAdmin, {})).status, 403);

  const made = await call('POST', '/api/projects', { bearer: mission('_main', adminId).bearer }, body('p-main'));
  assert.equal(made.status, 200, JSON.stringify(made.json));
  assert.equal(role('p-main.main'), 'orchestrator');
  const { with_orchestrator: _asked, ...plain } = body('p-plain');
  assert.equal((await call('POST', '/api/projects', narrowAdmin, plain)).status, 200, 'a project alone is no delegation');
});

test('a mission pins to a project role only an agent it may hand work to', async () => {
  const caller: Caller = { bearer: mission('caller', adminId).bearer };
  const pin = (who: Caller, agent: string) => call('PATCH', '/api/projects/acme/roles/code', who, { agent });
  assert.equal((await pin(caller, 'outsider')).status, 403);
  assert.equal((await call('PUT', '/api/projects/acme/roles', caller, { code: { agent: 'outsider' } })).status, 403);
  assert.equal(readRoles('acme').code, undefined);
  assert.equal((await pin(caller, 'caller.sub')).status, 200);
  assert.equal((await pin(operator, 'outsider')).status, 200);
  // Sending the stored pin back with the others is no new delegation.
  assert.equal((await call('PUT', '/api/projects/acme/roles', caller, { code: { agent: 'outsider' }, review: { agent: 'caller.sub' } })).status, 200);
  assert.equal(readRoles('acme').review?.agent, 'caller.sub');
});
