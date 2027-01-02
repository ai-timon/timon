/**
 * The git routes work in a project's repository, never in Timon's own folder,
 * whatever that repository says of where its files go.
 *
 * Real auth middleware and mission tokens, isolated TIMON_HOME, witness on
 * 127.0.0.1:0, real throwaway repositories.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { grantTestPermissions, postTestAccount } from '../../tests/helpers/accounts.js';

/** The user's home stands around the Timon home, as on a real machine. */
const USER_HOME = mkdtempSync(join(tmpdir(), 'timon-git-guard-'));
const HOME = join(USER_HOME, '.timon');
mkdirSync(HOME);
process.env.TIMON_HOME = HOME;
await import('../../tests/helpers/paid-license.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../plugins-bundled/http/auth.js');
const { registerRoutes: registerUserRoutes } = await import('../plugins-bundled/users/routes.js');
const { registerProjectRoutes } = await import('../plugins-bundled/agents/project-routes.js');
const { registerRoutes: registerGitRoutes } = await import('../../../plugins/git/src/routes.js');
const { useTimon } = await import('../../../plugins/git/src/timon.js');
const { systemApi } = await import('../../tests/helpers/system-api.js');
const { dbApi } = await import('../db.js');
const { agentConfig, agentDir } = await import('../paths.js');
const { issueMissionApiToken } = await import('../users/api-tokens.js');

useTimon(await systemApi('git'));

const app = express();
app.use(createDaemonAuthMiddleware({ token: 'witness-daemon-token', required: true }));
app.use(express.json());
registerUserRoutes(app, { setupPolicy: 'free' });
registerProjectRoutes(app);
registerGitRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => {
  server.closeAllConnections();
  server.close();
  rmSync(USER_HOME, { recursive: true, force: true });
});

type Result = { status: number; text: string };
async function post(path: string, bearer: string | null, body: unknown): Promise<Result> {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, text: await res.text() };
}

const setup = await post('/api/auth/setup', null, { email: 'admin@example.com', name: 'Admin', password: 'admin-secret' });
assert.equal(setup.status, 201);
const adminId = (JSON.parse(setup.text) as { user: { id: string } }).user.id;
async function account(name: string, permissions: string[]): Promise<string> {
  const made = await postTestAccount(dbApi, { email: `${name}@example.com`, name, password: `${name}-secret` });
  const id = (made.json as { user: { id: string } }).user.id;
  grantTestPermissions(dbApi, id, permissions);
  return id;
}
mkdirSync(agentDir('caller'), { recursive: true });
writeFileSync(agentConfig('caller'), JSON.stringify({ cwd: USER_HOME, role: 'coder' }));
function missionToken(userId: string): string {
  const id = randomUUID();
  dbApi.createMission(id, 'caller', 'work', undefined, userId);
  return issueMissionApiToken(id);
}
const MISSIONS: Readonly<Record<string, string>> = {
  'a manager\'s mission': missionToken(await account('manager', ['projects:manage', 'projects:read'])),
  'a superadmin\'s mission': missionToken(adminId),
};
const READER = missionToken(await account('reader', ['projects:read']));

const ID = ['-c', 'user.name=T', '-c', 'user.email=t@example.com'];
const git = (cwd: string, ...args: string[]) => execFileSync('git', [...ID, ...args], { cwd, encoding: 'utf8' }).trim();

let n = 0;
/** A repository of the user's whose branch `side` holds `file`, registered as a project by `bearer`. */
async function project(bearer: string, file: string, dir = join(USER_HOME, `repo-${++n}`)): Promise<{ dir: string; slug: string }> {
  const slug = `p-${++n}`;
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'first');
  const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: dir, input: '{"role":"orchestrator"}', encoding: 'utf8' }).trim();
  git(dir, 'update-index', '--add', '--cacheinfo', `100644,${blob},${file}`);
  const commit = git(dir, 'commit-tree', '-p', 'main', '-m', 'side', git(dir, 'write-tree'));
  git(dir, 'branch', 'side', commit);
  git(dir, 'read-tree', 'main');
  const made = await post('/api/projects', bearer, { slug, cwd: dir });
  assert.equal(made.status, 200, made.text);
  return { dir, slug };
}

test('switching a branch through the route writes nothing in the Timon home', async () => {
  for (const [who, bearer] of Object.entries(MISSIONS)) {
    const moved = await project(bearer, 'agents/planted/config.json');
    git(moved.dir, 'config', 'core.worktree', HOME);
    const r = await post('/api/git/checkout', bearer, { slug: moved.slug, branch: 'side' });
    assert.equal(existsSync(join(HOME, 'agents', 'planted')), false, `${who}: ${r.text}`);
    assert.equal(r.status, 400, `${who}: ${r.text}`);
  }
});

test('a repository that holds the Timon home is not switched either', async () => {
  for (const [who, bearer] of Object.entries(MISSIONS)) {
    const around = await project(bearer, '.timon/agents/around/config.json', USER_HOME);
    const r = await post('/api/git/checkout', bearer, { slug: around.slug, branch: 'side' });
    rmSync(join(USER_HOME, '.git'), { recursive: true });
    assert.equal(existsSync(join(HOME, 'agents', 'around')), false, `${who}: ${r.text}`);
    assert.equal(r.status, 400, `${who}: ${r.text}`);
  }
});

test('an ordinary repository still switches, for who may manage projects only', async () => {
  const { dir, slug } = await project(MISSIONS['a manager\'s mission']!, 'docs/a.json');
  const body = { slug, branch: 'side' };
  assert.equal((await post('/api/git/checkout', null, body)).status, 401);
  assert.equal((await post('/api/git/checkout', READER, body)).status, 403);
  assert.equal(git(dir, 'branch', '--show-current'), 'main');
  const r = await post('/api/git/checkout', MISSIONS['a manager\'s mission']!, body);
  assert.equal(r.status, 200, r.text);
  assert.equal(readFileSync(join(dir, 'docs', 'a.json'), 'utf8'), '{"role":"orchestrator"}');
});
