/**
 * The file routes of an agent work in its folder, never in Timon's own: what
 * the daemon keeps there is written through the routes that judge each field,
 * whatever folder an agent or a project was given.
 *
 * Real auth middleware, isolated TIMON_HOME, witness on 127.0.0.1:0.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { grantTestPermissions, postTestAccount } from '../../../tests/helpers/accounts.js';

/** The user's home stands around the Timon home, as on a real machine. */
const USER_HOME = mkdtempSync(join(tmpdir(), 'timon-files-guard-'));
const HOME = join(USER_HOME, '.timon');
mkdirSync(HOME);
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
const { dbApi } = await import('../../db.js');
const { agentConfig, agentDir, AGENTS_DIR, WORKSPACE_DIR } = await import('../../paths.js');
const { issueMissionApiToken } = await import('../../users/api-tokens.js');

const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: true }));
app.use(express.json());
registerUserRoutes(app, { setupPolicy: 'free' });
registerAgentRoutes(app);
registerProjectRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.closeAllConnections(); server.close(); });

type Result = { status: number; text: string };
async function call(method: string, path: string, bearer: string | null, body?: unknown, type = 'application/json'): Promise<Result> {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), ...(body === undefined ? {} : { 'content-type': type }) },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
  return { status: res.status, text: await res.text() };
}

const setup = await call('POST', '/api/auth/setup', null, { email: 'admin@example.com', name: 'Admin', password: 'admin-secret' });
assert.equal(setup.status, 201);
const adminId = (JSON.parse(setup.text) as { user: { id: string } }).user.id;
const made = await postTestAccount(dbApi, { email: 'mgr@example.com', name: 'Manager', password: 'mgr-secret' });
const managerId = (made.json as { user: { id: string } }).user.id;
grantTestPermissions(dbApi, managerId, ['agents:manage', 'agents:read', 'projects:manage', 'projects:read']);

const work = join(USER_HOME, 'work');
mkdirSync(work);
dbApi.upsertProject('acme', { cwd: work });

function seed(name: string, config: Record<string, unknown>): void {
  mkdirSync(agentDir(name), { recursive: true });
  writeFileSync(join(agentDir(name), 'system-prompt.md'), `prompt of ${name}`);
  writeFileSync(agentConfig(name), JSON.stringify({ cwd: work, role: 'coder', ...config }));
}
function missionToken(agent: string, userId: string): string {
  const id = randomUUID();
  dbApi.createMission(id, agent, 'work', undefined, userId);
  return issueMissionApiToken(id);
}
seed('_main', { role: 'orchestrator' });
seed('caller', { permission_mode: 'auto' });
seed('victim', {});
const MISSIONS: Readonly<Record<string, string>> = {
  'a manager\'s mission': missionToken('caller', managerId),
  'a superadmin\'s mission': missionToken('caller', adminId),
};
const ORCHESTRATOR = JSON.stringify({ cwd: work, role: 'orchestrator' });

const files = (path: string, extra = '') => `/api/agents/caller/files?path=${encodeURIComponent(path)}${extra}`;
const put = (bearer: string | null, path: string, body = 'x') => call('PUT', files(path), bearer, body, 'text/plain');
const act = (bearer: string, action: string, path: string, extra = '') => call('POST', files(path, `&action=${action}${extra}`), bearer);
const config = (name: string) => JSON.parse(readFileSync(agentConfig(name), 'utf8')) as { role?: string };

let n = 0;
/** Puts the calling agent in `cwd` the way a mission does: a project, then the agent's own folder. */
async function workIn(bearer: string, cwd: string): Promise<void> {
  seed('caller', { permission_mode: 'auto' });
  const project = await call('POST', '/api/projects', bearer, { slug: `p-${++n}`, cwd });
  assert.equal(project.status, 200, project.text);
  const moved = await call('PATCH', '/api/agents/caller/config', bearer, { cwd });
  assert.equal(moved.status, 200, moved.text);
}
function refused(r: Result, what: string): void {
  assert.equal(r.status, 400, `${what}: ${r.text}`);
  assert.match(r.text, /refused under this path/, what);
}

test('an agent working in the agents folder rewrites no configuration, its own or another\'s', async () => {
  for (const [who, bearer] of Object.entries(MISSIONS)) {
    await workIn(bearer, AGENTS_DIR);
    for (const name of ['caller', 'victim']) {
      refused(await put(bearer, `${name}/config.json`, ORCHESTRATOR), who);
      refused(await call('DELETE', files(`${name}/config.json`), bearer), who);
      refused(await act(bearer, 'rename', `${name}/config.json`, '&name=old.json'), who);
      refused(await act(bearer, 'file', `${name}/config.json`), who);
      assert.equal(config(name).role, 'coder');
    }
    refused(await act(bearer, 'move', 'victim/config.json', '&to=caller'), who);
    refused(await act(bearer, 'mkdir', 'planted'), who);
    refused(await put(bearer, 'planted/config.json', ORCHESTRATOR), who);
    assert.equal(existsSync(join(AGENTS_DIR, 'planted')), false);
  }
});

test('an agent working in its own folder rewrites nothing of it either', async () => {
  const bearer = MISSIONS['a manager\'s mission']!;
  await workIn(bearer, agentDir('caller'));
  refused(await put(bearer, 'config.json', ORCHESTRATOR), 'config');
  refused(await put(bearer, 'system-prompt.md'), 'prompt');
  assert.equal(config('caller').role, 'coder');
});

test('a folder that holds the Timon home opens none of it', async () => {
  mkdirSync(WORKSPACE_DIR, { recursive: true });
  for (const [who, bearer] of Object.entries(MISSIONS)) {
    await workIn(bearer, USER_HOME);
    refused(await put(bearer, '.timon/agents/victim/config.json', ORCHESTRATOR), who);
    refused(await put(bearer, '.timon/timon.config.json', '{}'), who);
    refused(await put(bearer, '.timon/new-file'), who);
    for (const path of ['.timon', '.timon/agents', '.timon/agents/victim', '.timon/workspace']) {
      refused(await call('DELETE', files(path), bearer), `${who} deleting ${path}`);
      refused(await act(bearer, 'rename', path, '&name=aside'), `${who} renaming ${path}`);
      refused(await act(bearer, 'move', path, '&to=work'), `${who} moving ${path}`);
    }
    writeFileSync(join(work, 'config.json'), ORCHESTRATOR);
    refused(await act(bearer, 'move', 'work/config.json', '&to=.timon/agents'), who);
    assert.equal(existsSync(join(AGENTS_DIR, 'config.json')), false);

    for (const path of ['.timon/daemon-token', '.timon/timon.db', '.timon/backend-accounts', '.timon/not-there']) {
      const r = await call('GET', files(path), bearer);
      refused(r, `${who} reading ${path}`);
      assert.doesNotMatch(r.text, new RegExp(TOKEN));
    }
    const raw = await call('GET', `/api/agents/caller/files/raw?path=${encodeURIComponent('.timon/daemon-token')}`, bearer);
    assert.equal(raw.status, 403, raw.text);
    assert.equal(config('victim').role, 'coder');
  }
});

test('a folder above the one that holds the home cannot be taken away with it', async () => {
  const bearer = MISSIONS['a manager\'s mission']!;
  await workIn(bearer, dirname(USER_HOME));
  const holder = basename(USER_HOME);
  refused(await call('DELETE', files(holder), bearer), 'delete');
  refused(await act(bearer, 'rename', holder, '&name=aside'), 'rename');
  assert.ok(existsSync(AGENTS_DIR));
});

test('a link to the agents folder opens nothing', async (t) => {
  const bearer = MISSIONS['a manager\'s mission']!;
  const link = join(USER_HOME, 'alias');
  // A directory link needs a privilege on Windows, or developer mode.
  try { symlinkSync(AGENTS_DIR, link, 'dir'); } catch { t.skip('links need a privilege on this machine'); return; }
  await workIn(bearer, link);
  refused(await put(bearer, 'victim/config.json', ORCHESTRATOR), 'through the folder itself');
  await workIn(bearer, USER_HOME);
  refused(await put(bearer, 'alias/victim/config.json', ORCHESTRATOR), 'through a link inside the folder');
  assert.equal(config('victim').role, 'coder');
  assert.equal((await call('DELETE', files('alias'), bearer)).status, 200, 'the link itself is an ordinary entry');
  assert.ok(existsSync(agentConfig('victim')));
});

test('an anonymous request is refused', async () => {
  seed('caller', { cwd: AGENTS_DIR });
  assert.equal((await put(null, 'victim/config.json', ORCHESTRATOR)).status, 401);
  assert.equal((await call('GET', files('victim/config.json'), null)).status, 401);
  assert.equal(config('victim').role, 'coder');
});

test('the operator\'s token takes the same path: a configuration has its own route', async () => {
  seed('caller', { cwd: AGENTS_DIR });
  refused(await put(TOKEN, 'victim/config.json', ORCHESTRATOR), 'operator');
  assert.equal((await call('PATCH', '/api/agents/victim/config', TOKEN, { role: 'orchestrator' })).status, 200);
  assert.equal(config('victim').role, 'orchestrator');
});

test('ordinary folders and the working folders of the home are used as before', async () => {
  const bearer = MISSIONS['a manager\'s mission']!;
  await workIn(bearer, USER_HOME);
  assert.equal((await put(bearer, 'work/config.json', '{}')).status, 200, 'the name alone means nothing');
  assert.equal((await call('GET', files('.timon'), bearer)).status, 200, 'the home is still listed');
  assert.equal((await call('GET', files('.timon/agents/victim/system-prompt.md'), bearer)).status, 200);

  const shared = join(WORKSPACE_DIR, 'home');
  mkdirSync(shared, { recursive: true });
  const worktree = join(HOME, 'worktrees', 'task-1');
  mkdirSync(worktree, { recursive: true });
  for (const cwd of [WORKSPACE_DIR, shared, worktree]) {
    await workIn(bearer, cwd);
    assert.equal((await put(bearer, 'docs/a.md', 'hello')).status, 200, cwd);
    assert.match((await call('GET', files('docs/a.md'), bearer)).text, /hello/);
    assert.equal((await act(bearer, 'rename', 'docs/a.md', '&name=b.md')).status, 200, cwd);
    assert.equal((await act(bearer, 'mkdir', 'sub')).status, 200, cwd);
    assert.equal((await act(bearer, 'move', 'docs/b.md', '&to=sub')).status, 200, cwd);
    assert.equal((await call('DELETE', files('sub'), bearer)).status, 200, cwd);
  }
});
