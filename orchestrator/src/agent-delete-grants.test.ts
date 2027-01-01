/**
 * TODO #668 — what a deleted agent was granted (secrets, browser profile
 * allowlists) and its own browser profiles must not reach an agent recreated
 * under the same name. Grants are revoked for good; the own profile is parked
 * with the trash entry, back with a restore, gone with a purge.
 */
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-agent-delete-grants-'));
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
delete process.env.TIMON_AGENT_TRASH_ENABLED;
delete process.env.TIMON_AGENT_TRASH_RETENTION_DAYS;

import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

await import('../tests/helpers/claude-provider.js');
const { createEphemeralAgent, deleteAgent, restoreAgent, upsertAgent } = await import('./agent.js');
const { listAgentTrash, trashAgentDir } = await import('./agent-trash.js');
const { db, dbApi } = await import('./db.js');
const { resolveSecretsFor } = await import('./secrets/resolve.js');
const {
  browserProfileAllows, createBrowserProfile, getBrowserProfile, resolveBrowserProfile, TRASHED_AGENT_PROFILE_PREFIX,
} = await import('./browser-profiles.js');
const { sweepDeletedAgentGrants } = await import('./agent-grants-migration.js');
const { browserProfileDir } = await import('./paths.js');
const { createDaemonAuthMiddleware } = await import('./plugins-bundled/http/auth.js');
const { registerRoutes } = await import('./plugins-bundled/agents/routes.js');

const TOKEN = 'witness-daemon-token';
const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: false }));
app.use(express.json());
registerRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.close(); });

function seed(name: string): void {
  upsertAgent({ name, system_prompt: `prompt of ${name}`, config: { role: 'coder' } });
}

let secretSeq = 0;
function secret(name: string, grants: Array<[string, string | null]>): string {
  const id = `s-${++secretSeq}`;
  const now = Date.now();
  db.prepare(`INSERT INTO secrets (id, name, value_enc, mode, created_at, updated_at) VALUES (?, ?, 'sealed', 'inject', ?, ?)`).run(id, name, now, now);
  for (const [kind, ref] of grants) dbApi.addSecretGrant(id, kind as 'agent', ref);
  return id;
}

function injected(agent: string): string[] {
  return resolveSecretsFor({ agent, project: null, secrets: dbApi.listSecrets() }).map((s) => s.name);
}

function ownProfile(agent: string): string {
  const p = createBrowserProfile({ name: `browser of ${agent}`, owner_user_id: null, scope_kind: 'agent', scope_ref: agent });
  // What the desktop keeps under the same home: cookies of a signed-in session.
  mkdirSync(join(browserProfileDir(p.id), 'electron'), { recursive: true });
  writeFileSync(join(browserProfileDir(p.id), 'electron', 'Cookies'), 'session');
  return p.id;
}

function agentProfileOf(agent: string): string | null {
  return resolveBrowserProfile({ ownerUserId: null, agentName: agent })?.id ?? null;
}

test('a homonym recreated after a deletion gets none of the old secrets nor its browser', () => {
  seed('alpha');
  secret('ALPHA_TOKEN', [['agent', 'alpha']]);
  secret('SHARED_TOKEN', [['agent', 'alpha'], ['agent', 'beta']]);
  secret('EVERYONE', [['global', null]]);
  const own = ownProfile('alpha');
  const listed = createBrowserProfile({ name: 'shared', owner_user_id: null, scope_kind: 'custom', grants: { agent_names: ['alpha', 'beta'] } });
  const onlyAlpha = createBrowserProfile({ name: 'alpha only', owner_user_id: null, scope_kind: 'custom', grants: { agent_names: ['alpha'] } });
  assert.deepEqual(injected('alpha'), ['ALPHA_TOKEN', 'EVERYONE', 'SHARED_TOKEN'], 'witness: granted before the deletion');
  assert.equal(agentProfileOf('alpha'), own);

  assert.equal(deleteAgent('alpha'), true);
  seed('alpha');

  assert.deepEqual(injected('alpha'), ['EVERYONE'], 'the homonym is refused what the old agent was granted');
  assert.deepEqual(injected('beta'), ['EVERYONE', 'SHARED_TOKEN'], 'another agent keeps its own grant');
  assert.notEqual(agentProfileOf('alpha'), own, 'the homonym does not open the old signed-in browser');
  const ownRow = getBrowserProfile(own);
  assert.ok(ownRow);
  assert.match(String(ownRow.scope_ref), /^trash:\d{8}-\d{9}-alpha$/);
  assert.equal(browserProfileAllows(ownRow, { ownerUserId: null, agentName: 'alpha' }), false);
  assert.ok(existsSync(join(browserProfileDir(own), 'electron', 'Cookies')), 'parked, not erased: the trash can bring it back');

  const shared = getBrowserProfile(listed.id);
  assert.ok(shared);
  assert.deepEqual(shared.grants.agent_names, ['beta']);
  assert.equal(browserProfileAllows(shared, { ownerUserId: null, agentName: 'alpha' }), false);
  assert.equal(browserProfileAllows(shared, { ownerUserId: null, agentName: 'beta' }), true);
  const emptied = getBrowserProfile(onlyAlpha.id);
  assert.ok(emptied);
  assert.deepEqual(emptied.grants.agent_names, [], 'the allowlist stays, emptied: it does not open to everyone');
  assert.equal(browserProfileAllows(emptied, { ownerUserId: null, agentName: 'alpha' }), false);
  assert.equal(browserProfileAllows(emptied, { ownerUserId: null, agentName: 'gamma' }), false);
});

test('a restore brings the agent\'s own browser back, not its secret grants', () => {
  const own = db.prepare(`SELECT id FROM browser_profiles WHERE scope_ref LIKE 'trash:%alpha'`).get() as { id: string };
  // The homonym leaves for good so the trashed one can come back under its name.
  deleteAgent('alpha', { purge: true });
  const entry = listAgentTrash().find((e) => e.name === 'alpha');
  assert.ok(entry);
  const r = restoreAgent(entry.id);
  assert.equal(r.ok, true);
  assert.equal(agentProfileOf('alpha'), own.id, 'its signed-in browser is back');
  assert.deepEqual(injected('alpha'), ['EVERYONE'], 'secrets need the user to grant them again');
});

test('a deletion that keeps nothing deletes the own profile and its stored session', () => {
  seed('gone');
  const own = ownProfile('gone');
  secret('GONE_TOKEN', [['agent', 'gone']]);
  deleteAgent('gone', { purge: true });
  assert.equal(getBrowserProfile(own), null);
  assert.equal(existsSync(browserProfileDir(own)), false);
  seed('gone');
  assert.deepEqual(injected('gone'), ['EVERYONE']);
  assert.notEqual(agentProfileOf('gone'), own);
});

test('an ephemeral agent gives its grants back too', () => {
  const name = createEphemeralAgent({ system_prompt: 'scratch' }).name;
  secret('SCRATCH_TOKEN', [['agent', name]]);
  deleteAgent(name);
  assert.deepEqual(dbApi.listSecretGrantAgents().filter((n) => n === name), []);
});

test('purging a trash entry deletes its parked profile; an anonymous purge is refused and touches nothing', async () => {
  seed('purged');
  const own = ownProfile('purged');
  const del = await fetch(`${base}/api/agents/purged`, { method: 'DELETE', headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(del.status, 200);
  const id = String(((await del.json()) as { trash_id?: unknown }).trash_id);
  assert.equal(getBrowserProfile(own)?.scope_ref, `${TRASHED_AGENT_PROFILE_PREFIX}${id}`);

  const anon = await fetch(`${base}/api/agent-trash/${encodeURIComponent(id)}`, { method: 'DELETE' });
  assert.equal(anon.status, 401);
  assert.ok(getBrowserProfile(own), 'an anonymous caller deletes nothing');

  const purge = await fetch(`${base}/api/agent-trash/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(purge.status, 200);
  assert.equal(getBrowserProfile(own), null);
  assert.equal(existsSync(browserProfileDir(own)), false);
});

test('the boot sweep settles agents deleted before the fix', () => {
  seed('beta');
  // As a deletion did before TODO #668: the folder left, the grants stayed.
  seed('legacy');
  secret('LEGACY_TOKEN', [['agent', 'legacy']]);
  const parked = ownProfile('legacy');
  const legacyEntry = trashAgentDir('legacy');
  secret('GHOST_TOKEN', [['agent', 'ghost'], ['agent', 'plugin:acme']]);
  const ghostProfile = ownProfile('ghost');
  const allow = createBrowserProfile({ name: 'ghost list', owner_user_id: null, scope_kind: 'custom', grants: { agent_names: ['ghost', 'beta'] } });
  seed('living');
  secret('LIVING_TOKEN', [['agent', 'living']]);
  const living = ownProfile('living');
  const orphan = ownProfile('orphan');
  db.prepare('UPDATE browser_profiles SET scope_ref = ? WHERE id = ?').run(`${TRASHED_AGENT_PROFILE_PREFIX}20200101-000000000-orphan`, orphan);

  const out = sweepDeletedAgentGrants();
  assert.equal(out.secretGrants, 2, 'legacy and ghost');
  assert.equal(out.parked, 1);
  assert.equal(out.dropped, 2, 'ghost has no trash entry, orphan lost its own');

  seed('legacy');
  seed('ghost');
  assert.deepEqual(injected('legacy'), ['EVERYONE']);
  assert.deepEqual(injected('ghost'), ['EVERYONE']);
  assert.ok(dbApi.listSecrets().some((row) => row.grants.some((g) => g.scope_kind === 'plugin' && g.scope_ref === 'acme')), 'a plugin recipient is not an agent name: the sweep leaves it');
  assert.deepEqual(injected('living'), ['EVERYONE', 'LIVING_TOKEN'], 'a living agent keeps its grants');
  assert.equal(getBrowserProfile(parked)?.scope_ref, `${TRASHED_AGENT_PROFILE_PREFIX}${legacyEntry.id}`);
  assert.equal(getBrowserProfile(ghostProfile), null);
  assert.equal(getBrowserProfile(orphan), null);
  assert.equal(getBrowserProfile(living)?.scope_ref, 'living');
  assert.deepEqual(getBrowserProfile(allow.id)?.grants.agent_names, ['beta']);

  assert.deepEqual(sweepDeletedAgentGrants(), { secretGrants: 0, allowlists: 0, parked: 0, dropped: 0 }, 'idempotent');
});

function workflow(slug: string, nodes: Array<{ id: string; type: string }>, published?: Array<{ id: string; type: string }>): string {
  const id = `id-${slug}`;
  const now = Date.now();
  const definition = (list: Array<{ id: string; type: string }>) => JSON.stringify({ nodes: list.map((node) => ({ ...node, config: {} })), edges: [] });
  dbApi.insertWorkflow({
    id, slug, name: slug, description: null, project: null, owner_user_id: null, draft: definition(nodes),
    published_version: published ? 1 : null, enabled: 1, created_at: now, updated_at: now, agent_name: null,
  });
  if (published) dbApi.insertWorkflowVersion({ workflow_id: id, version: 1, definition: definition(published), published_at: now, published_by: null });
  return id;
}

test('the boot sweep keeps the grants of a workflow\'s script and HTTP nodes, which have no agent folder', () => {
  workflow('x', [{ id: 'y', type: 'script' }, { id: 'call', type: 'http' }, { id: 'inline', type: 'agent' }], [{ id: 'old', type: 'script' }]);
  secret('NODE_TOKEN', [['agent', 'wf.x.y'], ['agent', 'wf.x.call'], ['agent', 'wf.x.old']]);
  secret('STALE_TOKEN', [['agent', 'wf.x.inline'], ['agent', 'wf.x.absent'], ['agent', 'wf.never.y']]);

  assert.equal(sweepDeletedAgentGrants().secretGrants, 3, 'a deleted inline agent, an unknown node and an unknown workflow');

  assert.deepEqual(injected('wf.x.y'), ['EVERYONE', 'NODE_TOKEN']);
  assert.deepEqual(injected('wf.x.call'), ['EVERYONE', 'NODE_TOKEN']);
  assert.deepEqual(injected('wf.x.old'), ['EVERYONE', 'NODE_TOKEN'], 'the published version still runs a node the draft dropped');
  assert.deepEqual(injected('wf.x.inline'), ['EVERYONE']);
  assert.deepEqual(injected('wf.x.absent'), ['EVERYONE']);
  assert.deepEqual(injected('wf.never.y'), ['EVERYONE']);
});

test('the boot sweep revokes the node grants a workflow deleted earlier left', () => {
  const id = workflow('left', [{ id: 'y', type: 'script' }]);
  secret('LEFT_TOKEN', [['agent', 'wf.left.y']]);
  // As a deletion did before: the row left, the grants stayed.
  db.prepare('DELETE FROM workflows WHERE id = ?').run(id);
  assert.equal(sweepDeletedAgentGrants().secretGrants, 1);
  assert.deepEqual(injected('wf.left.y'), ['EVERYONE']);
});

test('the boot sweep revokes the left node grants whose node id is no agent name, so a recreation gets nothing', () => {
  const nodes = [{ id: 'odd name', type: 'script' }, { id: 'call/2', type: 'http' }, { id: 'two\nlines', type: 'script' }];
  const names = nodes.map((node) => `wf.oddleft.${node.id}`);
  const id = workflow('oddleft', nodes);
  workflow('oddstay', nodes);
  secret('ODD_TOKEN', [
    ...names.map((name): [string, string] => ['agent', name]),
    ['agent', 'wf.oddstay.odd name'], ['agent', 'wf.oddstay.call/2'],
    // Neither a node's name nor an agent's: nothing says what it is, the sweep leaves it.
    ['agent', 'some principal'], ['agent', 'wf. principal'],
  ]);
  for (const name of names) assert.deepEqual(injected(name), ['EVERYONE', 'ODD_TOKEN'], 'witness: granted before the deletion');
  // As a deletion did before: the row left, the grants stayed.
  db.prepare('DELETE FROM workflows WHERE id = ?').run(id);

  assert.equal(sweepDeletedAgentGrants().secretGrants, names.length);
  workflow('oddleft', nodes);

  for (const name of names) assert.deepEqual(injected(name), ['EVERYONE'], name);
  assert.deepEqual(injected('wf.oddstay.odd name'), ['EVERYONE', 'ODD_TOKEN'], 'a node of a workflow that stays');
  assert.deepEqual(injected('wf.oddstay.call/2'), ['EVERYONE', 'ODD_TOKEN']);
  assert.deepEqual(injected('some principal'), ['EVERYONE', 'ODD_TOKEN']);
  assert.deepEqual(injected('wf. principal'), ['EVERYONE', 'ODD_TOKEN']);
  assert.equal(sweepDeletedAgentGrants().secretGrants, 0, 'idempotent');
});

test('a workflow recreated under the same slug gets none of the old node grants', () => {
  const id = workflow('twin', [{ id: 'y', type: 'script' }]);
  // `wf.twin.a.b` is node `a.b` of `twin` and node `b` of `twin.a`: names may hold dots.
  workflow('twin.a', [{ id: 'b', type: 'script' }]);
  secret('TWIN_TOKEN', [['agent', 'wf.twin.y'], ['agent', 'wf.twin.a.b']]);

  assert.equal(dbApi.deleteWorkflow(id), true);
  workflow('twin', [{ id: 'y', type: 'script' }]);
  sweepDeletedAgentGrants();

  assert.deepEqual(injected('wf.twin.y'), ['EVERYONE']);
  assert.deepEqual(injected('wf.twin.a.b'), ['EVERYONE', 'TWIN_TOKEN'], 'another workflow keeps its own');
});

test('deleting a workflow revokes the grant of a node an unpublished draft had dropped, with no sweep', () => {
  const node = { id: 'y', type: 'script' };
  const id = workflow('drafty', [node, { id: 'odd name', type: 'script' }]);
  // Same letters, no dot: not a node of `drafty`.
  workflow('drafty2', [node]);
  secret('DRAFTY_TOKEN', [['agent', 'wf.drafty.y'], ['agent', 'wf.drafty.odd name'], ['agent', 'wf.drafty2.y'], ['project', 'wf.drafty.y']]);
  dbApi.updateWorkflow(id, { draft: JSON.stringify({ nodes: [], edges: [] }) });

  assert.equal(dbApi.deleteWorkflow(id), true);
  workflow('drafty', [node]);

  assert.deepEqual(injected('wf.drafty.y'), ['EVERYONE']);
  assert.deepEqual(injected('wf.drafty.odd name'), ['EVERYONE'], 'a node id no agent could be named after');
  assert.deepEqual(injected('wf.drafty2.y'), ['DRAFTY_TOKEN', 'EVERYONE']);
  assert.equal((db.prepare(`SELECT COUNT(*) AS n FROM secret_grants WHERE scope_kind = 'project' AND scope_ref = 'wf.drafty.y'`).get() as { n: number }).n, 1, 'only agent grants go');
});

test('deleting a workflow settles the dotted names it shares a prefix with', () => {
  const id = workflow('dot', [{ id: 'y', type: 'script' }]);
  workflow('dot.a', [{ id: 'b', type: 'script' }, { id: 'inline', type: 'agent' }]);
  // The inline agent of `dot.a`: a real agent, with its folder.
  seed('wf.dot.a.inline');
  secret('DOT_TOKEN', [['agent', 'wf.dot.a.b'], ['agent', 'wf.dot.a.inline'], ['agent', 'wf.dot.a.gone']]);

  assert.equal(dbApi.deleteWorkflow(id), true);

  assert.deepEqual(injected('wf.dot.a.b'), ['DOT_TOKEN', 'EVERYONE'], 'a node of a workflow that stays');
  assert.deepEqual(injected('wf.dot.a.inline'), ['DOT_TOKEN', 'EVERYONE'], 'an agent that exists');
  assert.deepEqual(injected('wf.dot.a.gone'), ['EVERYONE'], 'nobody has it any more: revoked rather than left for the next one');
});
