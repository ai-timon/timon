/**
 * A script trigger an agent sets up in a no-safeguard mission (maintainers' decision,
 * 30/11/2026): created at once, its scripts fingerprinted and `approved_at`
 * stamped, when the mission runs in `bypassPermissions` AND its owner's account
 * holds `scripts:run`. Every other case keeps the card (202).
 *
 * The same mode for a trigger without a script: saved as asked and stamped
 * `approved_at`, switched on by the agent, left on when the agent reshapes it.
 * Every other mode keeps it off until the user switches it on.
 *
 * A script trigger already approved is switched on and edited by that same
 * mission while its actions stay as they were (#781); a webhook, another mode,
 * an owner without `scripts:run` or a script to approve again stay refused.
 */
import { createTestAccount } from '../../tests/helpers/accounts.js';
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { RequestAuth } from '../users/identity.js';

const { db, dbApi } = await import('../db.js');
const { createDaemonAuthMiddleware } = await import('../plugins-bundled/http/auth.js');
const { registerRoutes } = await import('../../../plugins/triggers/src/routes.js');
(await import('../../../plugins/triggers/src/timon.js')).useTimon(await (await import('../../tests/helpers/system-api.js')).systemApi('triggers'));
const { TRIGGER_CREATED_UNATTENDED_EVENT } = await import('./unattended.js');
const { createBodyParser } = await import('../kernel/body-parser.js');
const { getScriptPins, getTriggerRow, disableUnapprovedAgentTriggers, setScriptPins } = await import('./store.js');

const admin = createTestAccount(dbApi, { email: 'bypass-admin@example.com', name: 'Admin', passwordHash: 'x', isSuperadmin: true });
const bob = createTestAccount(dbApi, { email: 'bypass-bob@example.com', name: 'Bob', passwordHash: 'x', isSuperadmin: false });

function mission(owner: string, mode: string | null): string {
  const id = randomUUID();
  dbApi.createMission(id, 'helper', 'test', undefined, owner);
  dbApi.setMissionPermissionModeOverride(id, mode);
  // The test home has no backend installed: name one, as a running mission has.
  dbApi.setMissionLlmOverrides(id, 'claude', null);
  return id;
}
const bypass = mission(admin.id, 'bypassPermissions');
const auto = mission(admin.id, 'auto');
const bobBypass = mission(bob.id, 'bypassPermissions');
/** One mission of the same owner per mode that keeps safeguards, by its `x-test-as` name. */
const MODE_MISSIONS = {
  auto, default: mission(admin.id, 'default'), 'accept-edits': mission(admin.id, 'acceptEdits'), plan: mission(admin.id, 'plan'),
};

// A mission token never holds `scripts:run`: what counts is its owner's account.
const TOKEN = ['triggers:manage', 'notify'];
const IDENTITIES: Record<string, RequestAuth> = {
  bypass: { kind: 'api-token', user: admin, isSuperadmin: false, permissions: TOKEN, missionId: bypass },
  ...Object.fromEntries(Object.entries(MODE_MISSIONS).map(([as, missionId]): [string, RequestAuth] => (
    [as, { kind: 'api-token', user: admin, isSuperadmin: false, permissions: TOKEN, missionId }]))),
  'inactive-bypass': { kind: 'api-token', user: { ...admin, status: 'disabled' }, isSuperadmin: false, permissions: TOKEN, missionId: bypass },
  'bob-bypass': { kind: 'api-token', user: bob, isSuperadmin: false, permissions: TOKEN, missionId: bobBypass },
};

const app = express();
app.use((req, res, next) => {
  const as = req.header('x-test-as');
  if (as && IDENTITIES[as]) { req.auth = IDENTITIES[as]; next(); return; }
  createDaemonAuthMiddleware({ token: 'daemon-test-token', required: true })(req, res, next);
});
app.use(createBodyParser());
registerRoutes(app, { listensOnLoopback: () => true });
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.closeAllConnections(); server.close(); });

type Json = Record<string, unknown>;
async function api(method: string, path: string, body: unknown, as: string | null) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (as) headers['x-test-as'] = as;
  const res = await fetch(`${base}${path}`, { method, headers, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() as Json };
}

const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'timon-script-bypass-')));
const projectDir = join(root, 'growth');
mkdirSync(projectDir, { recursive: true });
dbApi.upsertProject('growth-bypass', { cwd: projectDir });

const script = { type: 'script', command: process.execPath, args: ['-e', '1'], cwd: projectDir };
const create = (as: string | null, extra: Json = {}) => api('POST', '/api/triggers', {
  source: 'schedule', name: `script ${randomUUID().slice(0, 8)}`, config: { cron: '*/5 7-22 * * *' }, actions: [script], ...extra,
}, as);
const triggerCount = () => (db.prepare(`SELECT COUNT(*) AS n FROM triggers`).get() as { n: number }).n;

test('no-safeguard mission whose owner may run scripts: created, switched on, approved, and told in the thread', async () => {
  const created = await create('bypass');
  assert.equal(created.status, 201);
  assert.equal(created.body.created_unattended, true);
  assert.match(String(created.body.message), /without asking the user/);
  const trigger = created.body.trigger as Json;
  assert.equal(trigger.enabled, true);
  assert.equal(trigger.created_by, 'agent');
  assert.equal(trigger.creator_agent, 'helper');
  assert.equal(trigger.owner_user_id, admin.id);
  assert.equal(trigger.script_approval, 'approved');
  const id = String(trigger.id);
  const row = getTriggerRow(id)!;
  assert.ok(typeof row.approved_at === 'number');
  assert.ok((JSON.parse(row.grants ?? '[]') as string[]).includes('scripts:run'));
  assert.equal(getScriptPins(id).length, 1);
  // The boot sweep leaves it on: `approved_at` is the consent it looks for.
  assert.ok(!disableUnapprovedAgentTriggers().some((t) => t.id === id));
  assert.equal(getTriggerRow(id)!.enabled, 1);
  const events = dbApi.listEvents(bypass).filter((e) => e.type === TRIGGER_CREATED_UNATTENDED_EVENT);
  assert.equal(events.length, 1);
  const payload = JSON.parse(events[0]!.payload) as { trigger_id: string; scripts: Array<{ command: string; cwd: string }> };
  assert.equal(payload.trigger_id, id);
  assert.deepEqual(payload.scripts.map((s) => s.cwd), [projectDir]);
});

test('no-safeguard mission, the owner cannot run scripts: still a card, nothing created', async () => {
  const before = triggerCount();
  const proposed = await create('bob-bypass');
  assert.equal(proposed.status, 202);
  assert.equal(proposed.body.status, 'pending');
  assert.equal(triggerCount(), before);
});

test('any other mode keeps the card', async () => {
  const before = triggerCount();
  const proposed = await create('auto');
  assert.equal(proposed.status, 202);
  assert.equal(triggerCount(), before);
});

test('still refused: a webhook source running a script, an anonymous request', async () => {
  const before = triggerCount();
  const hook = await api('POST', '/api/triggers', {
    source: 'webhook', name: 'h', slug: 'bypass-hook', config: { auth: 'github' }, actions: [script],
  }, 'bypass');
  assert.equal(hook.status, 403);
  assert.equal((await create(null)).status, 401);
  assert.equal(triggerCount(), before);
});

const notifyAction = { type: 'notify', title: 'ping' };
const createPlain = (as: string | null, extra: Json = {}) => api('POST', '/api/triggers', {
  source: 'schedule', name: `plain ${randomUUID().slice(0, 8)}`, config: { cron: '*/5 7-22 * * *' }, actions: [notifyAction], ...extra,
}, as);
const threadEvents = (missionId: string, triggerId: string) => dbApi.listEvents(missionId)
  .filter((e) => e.type === TRIGGER_CREATED_UNATTENDED_EVENT && (JSON.parse(e.payload) as { trigger_id: string }).trigger_id === triggerId);

test('no-safeguard mission, no script: saved on, approved, kept by the boot sweep, told in the thread', async () => {
  const created = await createPlain('bypass');
  assert.equal(created.status, 201);
  assert.equal(created.body.needs_activation, undefined);
  assert.equal(created.body.created_unattended, true);
  assert.match(String(created.body.message), /^Created and switched on without asking the user/);
  const trigger = created.body.trigger as Json;
  assert.equal(trigger.enabled, true);
  assert.equal(trigger.created_by, 'agent');
  const id = String(trigger.id);
  assert.ok(typeof getTriggerRow(id)!.approved_at === 'number');
  assert.ok(!disableUnapprovedAgentTriggers().some((t) => t.id === id));
  assert.equal(getTriggerRow(id)!.enabled, 1);
  const events = threadEvents(bypass, id);
  assert.equal(events.length, 1);
  assert.deepEqual((JSON.parse(events[0]!.payload) as { scripts: unknown[] }).scripts, []);
});

test('no-safeguard mission asking for it off: saved off, not approved, the message says so, nothing in the thread', async () => {
  const plain = await createPlain('bypass', { enabled: false });
  assert.equal(plain.status, 201);
  assert.equal((plain.body.trigger as Json).enabled, false);
  assert.match(String(plain.body.message), /^Created switched off, as asked/);
  const plainId = String((plain.body.trigger as Json).id);
  assert.equal(getTriggerRow(plainId)!.approved_at, null);
  assert.equal(threadEvents(bypass, plainId).length, 0);

  const scripted = await create('bypass', { enabled: false });
  assert.equal(scripted.status, 201);
  assert.equal((scripted.body.trigger as Json).enabled, false);
  assert.match(String(scripted.body.message), /^Created switched off, as asked/);
  assert.doesNotMatch(String(scripted.body.message), /switched on without/);
  assert.equal(threadEvents(bypass, String((scripted.body.trigger as Json).id)).length, 0);
});

test('no-safeguard mission: switching on, and reshaping an enabled trigger, leave it on and approved', async () => {
  const created = await createPlain('bypass', { enabled: false });
  const id = String((created.body.trigger as Json).id);
  const on = await api('PATCH', `/api/triggers/${id}`, { enabled: true }, 'bypass');
  assert.equal(on.status, 200);
  assert.equal((on.body.trigger as Json).enabled, true);
  assert.ok(typeof getTriggerRow(id)!.approved_at === 'number');

  const reshaped = await api('PATCH', `/api/triggers/${id}`, { actions: [{ ...notifyAction, title: 'pong' }] }, 'bypass');
  assert.equal(reshaped.status, 200);
  assert.equal(reshaped.body.needs_activation, undefined);
  assert.equal((reshaped.body.trigger as Json).enabled, true);
  assert.ok(typeof getTriggerRow(id)!.approved_at === 'number');
  assert.ok(!disableUnapprovedAgentTriggers().some((t) => t.id === id));
});

test('no-safeguard mission, webhook: on at once, its secret shown once; unauthenticated still refused', async () => {
  const hook = await api('POST', '/api/triggers', {
    source: 'webhook', name: 'gh', slug: `bypass-plain-${randomUUID().slice(0, 8)}`, config: { auth: 'github' }, actions: [notifyAction],
  }, 'bypass');
  assert.equal(hook.status, 201);
  assert.equal((hook.body.trigger as Json).enabled, true);
  assert.equal(typeof hook.body.secret, 'string');
  const open = await api('POST', '/api/triggers', {
    source: 'webhook', name: 'open', slug: `bypass-open-${randomUUID().slice(0, 8)}`, config: { auth: 'none' }, actions: [notifyAction],
  }, 'bypass');
  assert.equal(open.status, 403);
});

test('any other mode: saved off and waiting for the user; reshaping an enabled trigger switches it off; switching on refused', async () => {
  const created = await createPlain('auto');
  assert.equal(created.status, 201);
  assert.equal((created.body.trigger as Json).enabled, false);
  assert.equal(created.body.needs_activation, true);
  assert.equal(created.body.created_unattended, undefined);
  const offId = String((created.body.trigger as Json).id);
  assert.equal(getTriggerRow(offId)!.approved_at, null);
  assert.equal((await api('PATCH', `/api/triggers/${offId}`, { enabled: true }, 'auto')).status, 403);

  const enabled = await createPlain('bypass');
  const id = String((enabled.body.trigger as Json).id);
  const reshaped = await api('PATCH', `/api/triggers/${id}`, { actions: [{ ...notifyAction, title: 'other' }] }, 'auto');
  assert.equal(reshaped.status, 200);
  assert.equal(reshaped.body.needs_activation, true);
  assert.equal((reshaped.body.trigger as Json).enabled, false);
  assert.equal(getTriggerRow(id)!.approved_at, null);
});

test('anonymous: neither creates nor edits', async () => {
  const enabled = await createPlain('bypass');
  const id = String((enabled.body.trigger as Json).id);
  assert.equal((await createPlain(null)).status, 401);
  assert.equal((await api('PATCH', `/api/triggers/${id}`, { enabled: false }, null)).status, 401);
  assert.equal(getTriggerRow(id)!.enabled, 1);
});

const patch = (id: string, body: Json, as: string | null) => api('PATCH', `/api/triggers/${id}`, body, as);
const errorCode = (body: Json) => (body as { code?: string }).code ?? (body as { error?: { code?: string } }).error?.code;
/** An approved script trigger of the no-safeguard mission, switched off again unless asked otherwise. */
async function scriptTrigger(options: { off?: boolean; extra?: Json } = {}): Promise<string> {
  const created = await create('bypass', options.extra);
  assert.equal(created.status, 201);
  const id = String((created.body.trigger as Json).id);
  if (options.off !== false) assert.equal((await patch(id, { enabled: false }, 'bypass')).status, 200);
  return id;
}

test('no-safeguard mission: an approved script trigger is switched back on, still approved and allowed to run, and told in the thread', async () => {
  const id = await scriptTrigger();
  const pins = getScriptPins(id);
  const told = threadEvents(bypass, id).length;
  const on = await patch(id, { enabled: true }, 'bypass');
  assert.equal(on.status, 200);
  const trigger = on.body.trigger as Json;
  assert.equal(trigger.enabled, true);
  assert.equal(trigger.script_approval, 'approved');
  const row = getTriggerRow(id)!;
  assert.ok(typeof row.approved_at === 'number');
  assert.ok(typeof row.next_run_at === 'number');
  assert.ok((JSON.parse(row.grants ?? '[]') as string[]).includes('scripts:run'));
  // The approval is the one it had: switching on vouches for nothing new.
  assert.deepEqual(getScriptPins(id), pins);
  assert.ok(!disableUnapprovedAgentTriggers().some((t) => t.id === id));
  const events = threadEvents(bypass, id);
  assert.equal(events.length, told + 1);
  const payload = JSON.parse(events.at(-1)!.payload) as { scripts: Array<{ cwd: string }> };
  assert.deepEqual(payload.scripts.map((s) => s.cwd), [projectDir]);
});

test('no-safeguard mission: a script trigger saved off can be switched on by the agent, as its message says', async () => {
  const created = await create('bypass', { enabled: false });
  assert.match(String(created.body.message), /or by you while this mission runs with no safeguards/);
  const id = String((created.body.trigger as Json).id);
  assert.equal((await patch(id, { enabled: true }, 'bypass')).status, 200);
  assert.equal(getTriggerRow(id)!.enabled, 1);
});

test('no-safeguard mission: editing an approved script trigger without touching its actions keeps it on and able to run', async () => {
  const id = await scriptTrigger({ off: false });
  const pins = getScriptPins(id);
  const told = threadEvents(bypass, id).length;
  const renamed = await patch(id, { name: 'renamed' }, 'bypass');
  assert.equal(renamed.status, 200);
  assert.equal((renamed.body.trigger as Json).name, 'renamed');
  assert.equal((renamed.body.trigger as Json).enabled, true);
  // The mission token has no `scripts:run`: the grant the trigger held must survive the edit.
  assert.ok((JSON.parse(getTriggerRow(id)!.grants ?? '[]') as string[]).includes('scripts:run'));
  // The same actions sent back are no change.
  const same = await patch(id, { name: 'again', actions: (renamed.body.trigger as Json).actions }, 'bypass');
  assert.equal(same.status, 200);
  assert.deepEqual(getScriptPins(id), pins);
  assert.equal(threadEvents(bypass, id).length, told);
});

test('no-safeguard mission: an edit never gives a script trigger the scripts:run it did not hold', async () => {
  const id = await scriptTrigger();
  db.prepare(`UPDATE triggers SET grants = ? WHERE id = ?`).run(JSON.stringify(['notify']), id);
  const refused = await patch(id, { name: 'widened' }, 'bypass');
  assert.equal(refused.status, 403);
  assert.equal(errorCode(refused.body), 'trigger_action_not_permitted');
  assert.deepEqual(JSON.parse(getTriggerRow(id)!.grants ?? 'null'), ['notify']);
});

test('a script trigger stays closed to another mode, to an owner without scripts:run or not active, and to an anonymous request', async () => {
  const id = await scriptTrigger();
  const name = getTriggerRow(id)!.name;
  for (const as of Object.keys(MODE_MISSIONS)) {
    // Another mode may not switch anything on: refused before the script is looked at.
    assert.equal((await patch(id, { enabled: true }, as)).status, 403, as);
    const renamed = await patch(id, { name: 'no' }, as);
    assert.equal(renamed.status, 403, as);
    assert.equal(errorCode(renamed.body), 'trigger_script_agent_refused', as);
  }
  for (const body of [{ enabled: true }, { name: 'no' }]) {
    assert.equal((await patch(id, body, null)).status, 401);
    assert.equal((await patch(id, body, 'inactive-bypass')).status, 403);
  }
  // Bob's own trigger: only the missing `scripts:run` stands in the way.
  db.prepare(`UPDATE triggers SET owner_user_id = ? WHERE id = ?`).run(bob.id, id);
  for (const body of [{ enabled: true }, { name: 'no' }]) {
    const refused = await patch(id, body, 'bob-bypass');
    assert.equal(refused.status, 403);
    assert.equal(errorCode(refused.body), 'trigger_script_agent_refused');
  }
  assert.equal(getTriggerRow(id)!.enabled, 0);
  assert.equal(getTriggerRow(id)!.name, name);
});

test('no-safeguard mission: a webhook running a script is neither switched on nor edited', async () => {
  const id = await scriptTrigger();
  db.prepare(`UPDATE triggers SET source = 'webhook', slug = ?, config = ? WHERE id = ?`)
    .run(`bypass-script-${randomUUID().slice(0, 8)}`, JSON.stringify({ auth: 'github' }), id);
  for (const body of [{ enabled: true }, { name: 'no' }]) {
    const refused = await patch(id, body, 'bypass');
    assert.equal(refused.status, 403);
    assert.equal(errorCode(refused.body), 'trigger_script_agent_refused');
  }
  assert.equal(getTriggerRow(id)!.enabled, 0);
});

test('no-safeguard mission: a script not approved, or changed since, is not switched on until approved again', async () => {
  const file = join(projectDir, `watch-${randomUUID().slice(0, 8)}.mjs`);
  writeFileSync(file, 'console.log(1);\n');
  const id = await scriptTrigger({ extra: { actions: [{ ...script, args: [file] }] } });
  const refusedNow = async (state: string) => {
    for (const body of [{ enabled: true }, { name: 'no' }]) {
      const refused = await patch(id, body, 'bypass');
      assert.equal(refused.status, 403, state);
      assert.equal(errorCode(refused.body), 'trigger_script_agent_refused', state);
    }
    assert.equal(getTriggerRow(id)!.enabled, 0, state);
  };
  writeFileSync(file, 'console.log(2);\n');
  await refusedNow('changed');
  setScriptPins(id, []);
  await refusedNow('unapproved');
  assert.equal((await approveScript(id, 'bypass')).status, 200);
  assert.equal((await patch(id, { enabled: true }, 'bypass')).status, 200);
});

test('no-safeguard mission: changing the actions of a script trigger, or adding a script to another, is refused', async () => {
  const id = await scriptTrigger({ off: false });
  const pins = getScriptPins(id);
  const before = getTriggerRow(id)!.actions;
  const other = { ...script, args: ['-e', '2'] };
  for (const actions of [[other], [script, other], [script, notifyAction]]) {
    const refused = await patch(id, { actions }, 'bypass');
    assert.equal(refused.status, 403);
    assert.equal(errorCode(refused.body), 'trigger_script_agent_refused');
  }
  assert.equal(getTriggerRow(id)!.actions, before);
  assert.deepEqual(getScriptPins(id), pins);

  const plain = String(((await createPlain('bypass')).body.trigger as Json).id);
  const added = await patch(plain, { actions: [script] }, 'bypass');
  assert.equal(added.status, 403);
  assert.equal(errorCode(added.body), 'trigger_script_agent_refused');
  assert.equal(getScriptPins(plain).length, 0);
});

const approveScript = (id: string, as: string | null) => api('POST', `/api/triggers/${id}/approve-script`, {}, as);

test('approve-script by an agent: allowed in a no-safeguard mission whose owner may run scripts, told in the thread', async () => {
  const created = await create('bypass');
  const id = String((created.body.trigger as Json).id);
  const before = threadEvents(bypass, id).length;
  const approved = await approveScript(id, 'bypass');
  assert.equal(approved.status, 200);
  assert.equal(getScriptPins(id).length, 1);
  const events = threadEvents(bypass, id);
  assert.equal(events.length, before + 1);
  const payload = JSON.parse(events.at(-1)!.payload) as { scripts: Array<{ cwd: string }> };
  assert.deepEqual(payload.scripts.map((s) => s.cwd), [projectDir]);
});

test('approve-script by an agent: still refused in another mode, without scripts:run, or on another account\'s trigger', async () => {
  const created = await create('bypass');
  const id = String((created.body.trigger as Json).id);
  for (const as of ['auto', 'bob-bypass']) {
    const refused = await approveScript(id, as);
    assert.equal(refused.status, 403, as);
    assert.equal((refused.body as { code?: string }).code ?? (refused.body as { error?: { code?: string } }).error?.code, 'trigger_script_approve_by_agent');
  }
  // Allowed mode and capability, but not its owner's trigger: not found.
  const adminOnly = await api('POST', '/api/triggers', {
    source: 'schedule', name: 'bob-owned', config: { cron: '*/5 7-22 * * *' }, actions: [script],
  }, 'bypass');
  const other = String((adminOnly.body.trigger as Json).id);
  db.prepare(`UPDATE triggers SET owner_user_id = ? WHERE id = ?`).run(bob.id, other);
  assert.equal((await approveScript(other, 'bypass')).status, 404);
});
