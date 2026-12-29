/**
 * Only a signed-in person changes the computer-use level of an agent: whatever the route (the config PATCH, the
 * save, an ephemeral agent), an agent's or a mission's token, the daemon's token and an anonymous request are
 * refused, up and down alike.
 * Isolated TIMON_HOME, witness on 127.0.0.1:0.
 */
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { grantTestPermissions, postTestAccount } from '../../../tests/helpers/accounts.js';

const HOME = mkdtempSync(join(tmpdir(), 'timon-computer-level-'));
process.env.TIMON_HOME = HOME;
await import('../../../tests/helpers/paid-license.js');
await import('../../../tests/helpers/claude-provider.js');

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
const TOKEN = 'witness-daemon-token';
writeFileSync(join(HOME, 'daemon-token'), TOKEN, { encoding: 'utf8', mode: 0o600 });

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes: registerUserRoutes } = await import('../users/routes.js');
const { registerRoutes: registerAgentRoutes } = await import('./routes.js');
const { dbApi } = await import('../../db.js');
const { agentConfig, agentDir } = await import('../../paths.js');
const { hashApiToken, issueMissionApiToken } = await import('../../users/api-tokens.js');
const { issuePairingCode, redeemPairingCode } = await import('../../users/devices.js');
const { SESSION_COOKIE } = await import('../../users/session.js');

const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: true }));
app.use(express.json());
registerUserRoutes(app, { setupPolicy: 'free' });
registerAgentRoutes(app);

const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const { port } = server.address() as AddressInfo;
const base = `http://127.0.0.1:${port}`;
test.after(() => { server.close(); });

type Caller = { cookie?: string; bearer?: string };

function sessionCookie(res: Response): string | undefined {
  for (const line of res.headers.getSetCookie()) {
    const match = new RegExp(`(?:^|,\\s*)${SESSION_COOKIE}=([^;]+)`).exec(line);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return undefined;
}

async function call(method: string, path: string, caller: Caller, body?: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (caller.cookie) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(caller.cookie)}`;
  if (caller.bearer) headers.authorization = `Bearer ${caller.bearer}`;
  const res = await fetch(`${base}${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { json = { raw: text }; }
  return { status: res.status, json };
}

const setup = await call('POST', '/api/auth/setup', {}, { email: 'admin@example.com', name: 'Admin', password: 'admin-secret' });
assert.equal(setup.status, 201);
const adminId = (setup.json as { user: { id: string } }).user.id;

async function account(email: string, permissions: string[]): Promise<{ id: string; cookie: string }> {
  const created = await postTestAccount(dbApi, { email, name: email, password: 'pass-secret' });
  assert.equal(created.status, 201);
  const id = (created.json as { user: { id: string } }).user.id;
  grantTestPermissions(dbApi, id, permissions);
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'pass-secret' }),
  });
  const cookie = sessionCookie(res);
  assert.ok(cookie);
  return { id, cookie };
}

const manager = await account('manager@example.com', ['agents:manage', 'agents:read', 'missions:read']);
const reader = await account('reader@example.com', ['agents:read', 'missions:read']);
const paired = redeemPairingCode({ code: issuePairingCode(manager.id).code, name: 'Laptop', ip: null, userAgent: null });
if (paired.kind !== 'ok') throw new Error('pairing failed');

function missionToken(agent: string, ownerId: string, mode?: string): string {
  const missionId = randomUUID();
  dbApi.createMission(missionId, agent, 'work', undefined, ownerId);
  if (mode) dbApi.setMissionPermissionModeOverride(missionId, mode);
  const raw = issueMissionApiToken(missionId);
  assert.ok(dbApi.getLiveApiToken(hashApiToken(raw)));
  return raw;
}

const cwd = mkdtempSync(join(tmpdir(), 'timon-computer-level-cwd-'));
dbApi.upsertProject('computer-level', { cwd });
const operator: Caller = { bearer: TOKEN };
// Coders, so that only the explicit reports_to tree decides who orchestrates whom.
for (const name of ['level.lead', 'level.target', 'level.former']) {
  const r = await call('POST', '/api/agents', operator, { name, system_prompt: 'witness', config: { cwd, role: 'coder' } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
}
const stored = (name: string): Record<string, unknown> => JSON.parse(readFileSync(agentConfig(name), 'utf8')) as Record<string, unknown>;
const patch = (name: string, caller: Caller, body: unknown) => call('PATCH', `/api/agents/${name}/config`, caller, body);
const person: Caller = { cookie: manager.cookie };

/** Everyone who is not a person, the strongest tokens included. */
const TOKENS: Readonly<Record<string, Caller>> = {
  'the agent\'s own token': { bearer: missionToken('level.target', adminId) },
  'another agent\'s token': { bearer: missionToken('level.lead', manager.id) },
  'a superadmin\'s mission without guardrails': { bearer: missionToken('level.lead', adminId, 'bypassPermissions') },
  'the daemon token (CLI, MCP servers)': operator,
};

test('no token changes the level, up or down; an anonymous request neither', async () => {
  for (const [from, wanted] of [['off', ['read', 'write']], ['read', ['off', 'write']], ['write', ['off', 'read']]] as const) {
    assert.equal((await patch('level.target', person, { computer_use: from })).status, 200);
    for (const level of wanted) {
      for (const [who, caller] of Object.entries(TOKENS)) {
        const r = await patch('level.target', caller, { computer_use: level });
        assert.equal(r.status, 403, `${who}, ${from} to ${level}: ${JSON.stringify(r.json)}`);
        assert.match(JSON.stringify(r.json), /only a signed-in person changes it/, who);
      }
      assert.equal((await patch('level.target', {}, { computer_use: level })).status, 401, 'anonymous');
      assert.equal((await patch('level.target', { bearer: 'nope' }, { computer_use: level })).status, 401, 'a wrong token');
      assert.equal(stored('level.target').computer_use, from, 'nothing changed');
    }
  }
});

test('a token that sends the stored level back is accepted: it changes nothing', async () => {
  assert.equal((await patch('level.target', person, { computer_use: 'read' })).status, 200);
  for (const [who, caller] of Object.entries(TOKENS)) {
    const r = await patch('level.target', caller, { computer_use: 'read' });
    assert.equal(r.status, 200, `${who}: ${JSON.stringify(r.json)}`);
  }
});

test('a signed-in person who manages agents changes it, from their browser or a paired device; another one does not', async () => {
  for (const caller of [person, { bearer: paired.token }]) {
    for (const level of ['write', 'read', 'off']) {
      const r = await patch('level.target', caller, { computer_use: level });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal(r.json.computer_use, level);
      assert.equal(stored('level.target').computer_use, level);
    }
  }
  assert.equal((await patch('level.target', { cookie: reader.cookie }, { computer_use: 'write' })).status, 403);
  assert.equal(stored('level.target').computer_use, 'off');
});

test('a token creates no agent that already has a level, saved or ephemeral', async () => {
  for (const [who, caller] of Object.entries(TOKENS)) {
    for (const level of ['read', 'write']) {
      const r = await call('POST', '/api/agents', caller, { name: 'level.new', system_prompt: 'witness', config: { cwd, role: 'coder', computer_use: level } });
      assert.equal(r.status, 403, `${who}: ${JSON.stringify(r.json)}`);
      assert.equal(existsSync(agentDir('level.new')), false);
    }
  }
  const ephemeral = await call('POST', '/api/agents/ephemeral', operator, { mission: 'm', system_prompt: 'p', config: { computer_use: 'read' } });
  assert.equal(ephemeral.status, 403, JSON.stringify(ephemeral.json));
  const saved = await call('POST', '/api/agents', operator, { name: 'level.target', system_prompt: 'witness', config: { cwd, role: 'coder', computer_use: 'write' } });
  assert.equal(saved.status, 403, 'nor through a save of an existing agent');
  assert.equal(stored('level.target').computer_use, 'off');
});

test('only the three levels are accepted, even from a person', async () => {
  for (const nonsense of [true, false, 'yes', 1, null, ['write']]) {
    const r = await patch('level.target', person, { computer_use: nonsense });
    assert.equal(r.status, 400, JSON.stringify(nonsense));
  }
  assert.equal(stored('level.target').computer_use, 'off');
});

test('a former agent is migrated to "read"; no token raises it, nor brings the retired fields back', async () => {
  const former = { computer_use: true, computer_use_apps: [{ app: 'Notes', mode: 'foreground' }], computer_use_all_apps: true };
  writeFileSync(agentConfig('level.former'), JSON.stringify({ ...stored('level.former'), ...former }));
  for (const [who, caller] of Object.entries(TOKENS)) {
    assert.equal((await patch('level.former', caller, { computer_use: 'write' })).status, 403, who);
  }
  const raised = await patch('level.former', person, { computer_use: 'write' });
  assert.equal(raised.status, 200, JSON.stringify(raised.json));
  assert.equal(stored('level.former').computer_use, 'write');
  for (const key of ['computer_use_apps', 'computer_use_all_apps']) assert.equal(key in stored('level.former'), false, key);
});

test('a change is audited and noted in the agent\'s journal, once', async () => {
  const levels = () => dbApi.listComputerJournal('level.lead', 10).filter((row) => row.command === 'level').map((row) => row.args);
  assert.equal((await patch('level.lead', person, { computer_use: 'read' })).status, 200);
  assert.equal((await patch('level.lead', person, { computer_use: 'read' })).status, 200);
  assert.deepEqual(levels(), [{ level: 'read' }], 'the same level again adds no line');
  assert.equal((await patch('level.lead', person, { computer_use: 'write' })).status, 200);
  assert.deepEqual(levels(), [{ level: 'write' }, { level: 'read' }]);
  const audited = dbApi.listAuditLog(1000).filter((row) => row.action === 'computer_use.level' && row.target?.startsWith('agent:level.lead'));
  assert.equal(audited.length, 2);
  assert.ok(audited.every((row) => row.user_id === manager.id));
});

test("an agent's token cannot set or clear computer_use_machine, a person's own computer aside", async () => {
  const lead = TOKENS['another agent\'s token']!;
  const set = await patch('level.lead', lead, { computer_use_machine: 'dev-mac' });
  assert.equal(set.status, 403, JSON.stringify(set.json));
  assert.match(JSON.stringify(set.json), /computer_use_machine/);
  assert.equal(stored('level.lead').computer_use_machine, undefined);
  const ok = await patch('level.lead', operator, { computer_use_machine: 'dev-mac' });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.equal(stored('level.lead').computer_use_machine, 'dev-mac');
  assert.equal((await patch('level.lead', lead, { computer_use_machine: 'dev-mac' })).status, 200, 'sending it unchanged is accepted');
  assert.equal((await patch('level.lead', lead, { computer_use_machine: null })).status, 403);
  assert.equal((await patch('level.lead', operator, { computer_use_machine: '../x y' })).status, 400);
  assert.equal((await patch('level.lead', operator, { computer_use_machine: null })).status, 200);
  assert.equal(stored('level.lead').computer_use_machine, undefined);
});
