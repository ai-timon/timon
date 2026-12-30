import { createTestAccount } from '../../tests/helpers/accounts.js';
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { db, dbApi } from '../db.js';
import { agentConfig, agentDir } from '../paths.js';
import { issueMissionApiToken } from '../users/api-tokens.js';
import { hashSessionToken, SESSION_COOKIE } from '../users/session.js';
import { createDaemonAuthMiddleware } from '../plugins-bundled/http/auth.js';
import { registerLayoutProposalRoutes } from '../plugins-bundled/settings/layout-proposals.js';
import { registerComputerRoutes } from '../../../plugins/computer-use/src/routes.js';
import { useTimon } from '../../../plugins/computer-use/src/timon.js';
import { systemApi } from '../../tests/helpers/system-api.js';
import { COMPUTER_USE_PROPOSAL_KIND } from '../computer-use/proposals.js';
import { announceHost, resetHostsForTests } from '../computer-use/hosts.js';
import { issuePairingCode, redeemPairingCode } from '../users/devices.js';

const alice = createTestAccount(dbApi, { email: 'cu-proposal-alice@example.test', name: 'Alice', passwordHash: 'unused', isSuperadmin: true });
const bob = createTestAccount(dbApi, { email: 'cu-proposal-bob@example.test', name: 'Bob', passwordHash: 'unused', isSuperadmin: false });
const bobCookie = randomUUID();
dbApi.createSession({ tokenHash: hashSessionToken(bobCookie), userId: bob.id, expiresAt: Date.now() + 60_000 });
const cookie = randomUUID();
dbApi.createSession({ tokenHash: hashSessionToken(cookie), userId: alice.id, expiresAt: Date.now() + 60_000 });

function writeAgent(name: string, config: object): void {
  mkdirSync(agentDir(name), { recursive: true });
  writeFileSync(agentConfig(name), JSON.stringify(config));
}
const missionToken = (agent: string, owner = alice.id): string => {
  const mission = randomUUID();
  dbApi.createMission(mission, agent, 'ask for the screen', undefined, owner);
  return issueMissionApiToken(mission);
};
const UNTOUCHED = { backend: 'claude', computer_use: 'off' };
const configOf = (name: string): Record<string, unknown> => JSON.parse(readFileSync(agentConfig(name), 'utf8')) as Record<string, unknown>;

writeAgent('cu-boss', { backend: 'claude' });
writeAgent('cu-target', UNTOUCHED);
const bossToken = missionToken('cu-boss');
// A mission of the TARGET agent: its own token must not be able to apply a proposal either.
const targetToken = missionToken('cu-target');
const bobBossToken = missionToken('cu-boss', bob.id);

const delivered: { missionId: string; text: string }[] = [];
const app = express();
app.use(createDaemonAuthMiddleware({ required: true, token: 'cu-proposal-daemon' }));
app.use(express.json());
useTimon(await systemApi('computer-use'));
registerComputerRoutes(app, { call: async () => ({}) });
registerLayoutProposalRoutes(app, { deliver: (missionId, text) => { delivered.push({ missionId, text }); } });
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
test.after(() => server.close());
const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

type Who = 'person' | 'bob' | 'bobBoss' | 'boss' | 'target' | 'daemon' | 'anonymous';
async function send(path: string, who: Who, body: object): Promise<{ status: number; json: any }> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (who === 'person') headers.cookie = `${SESSION_COOKIE}=${cookie}`;
  if (who === 'bob') headers.cookie = `${SESSION_COOKIE}=${bobCookie}`;
  if (who === 'bobBoss') headers.authorization = `Bearer ${bobBossToken}`;
  if (who === 'boss') headers.authorization = `Bearer ${bossToken}`;
  if (who === 'target') headers.authorization = `Bearer ${targetToken}`;
  if (who === 'daemon') headers.authorization = 'Bearer cu-proposal-daemon';
  const res = await fetch(`${root}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  return { status: res.status, json: await res.json() as any };
}
const propose = (body: object, who: Who = 'boss') => send('/api/computer/proposals', who, body);
const decide = (id: string, who: Who, decision: 'applied' | 'dismissed' = 'applied') => send(`/api/layout/proposals/${id}/resolve`, who, { decision });
const NO_MACHINE = { id: null, name: null };

test('a mission token proposes: a pending card with the level now and after, and nothing changes on the agent', async () => {
  const res = await propose({ agent: 'cu-target', level: 'write', note: 'to answer the community' });
  assert.equal(res.status, 202, JSON.stringify(res.json));
  assert.equal(res.json.status, 'pending');
  const row = dbApi.getLayoutProposal(res.json.id)!;
  assert.equal(row.kind, COMPUTER_USE_PROPOSAL_KIND);
  assert.equal(row.status, 'pending');
  const { expiresAt, ...payload } = JSON.parse(row.payload);
  assert.deepEqual(payload, { agent: 'cu-target', level: 'write', before: { level: 'off', machine: NO_MACHINE } });
  assert.ok(expiresAt > Date.now());
  assert.deepEqual(configOf('cu-target'), UNTOUCHED);
});

test('a proposal is refused for a person, the daemon token, an anonymous caller; and validated', async () => {
  const read = { agent: 'cu-target', level: 'read' };
  assert.equal((await propose(read, 'person')).status, 403);
  assert.equal((await propose(read, 'daemon')).status, 403);
  assert.equal((await propose(read, 'anonymous')).status, 401);
  assert.equal((await propose({ agent: 'cu-target' })).json.code, 'computer_proposal_empty');
  assert.equal((await propose({ agent: 'cu-target', level: 'off' })).json.code, 'computer_proposal_empty', 'it already has that level');
  for (const wrong of [{ level: 'full' }, { level: true }, { level: 'read', extra: 1 }, { addApps: ['Notes'] }, { enable: true }, { level: 'read', allApps: true }]) {
    const res = await propose({ agent: 'cu-target', ...wrong });
    assert.equal(res.status, 400, JSON.stringify(wrong));
    assert.equal(res.json.code, 'computer_proposal_invalid', JSON.stringify(wrong));
  }
  assert.equal((await propose({ agent: 'cu-nobody', level: 'read' })).status, 404);
});

test('applying is refused to an agent token (the proposer and the target), the daemon token and an anonymous caller', async () => {
  const id = (await propose({ agent: 'cu-target', level: 'write' })).json.id as string;
  assert.equal((await decide(id, 'boss')).status, 403);
  assert.equal((await decide(id, 'target')).status, 403);
  assert.equal((await decide(id, 'daemon')).status, 403);
  assert.equal((await decide(id, 'anonymous')).status, 401);
  assert.equal(dbApi.getLayoutProposal(id)?.status, 'pending');
  assert.deepEqual(configOf('cu-target'), UNTOUCHED);
});

test('a person applies it once: config written, the mission told, a second click refused', async () => {
  const before = delivered.length;
  const id = (await propose({ agent: 'cu-target', level: 'read' })).json.id as string;
  const res = await decide(id, 'person');
  assert.equal(res.status, 200, JSON.stringify(res.json));
  assert.deepEqual(configOf('cu-target'), { backend: 'claude', computer_use: 'read' });
  assert.equal(delivered.length, before + 1);
  assert.match(delivered.at(-1)!.text, /^\[computer-use proposal\] The user allowed it: cu-target: computer use read only/);
  // A proposal applies once.
  assert.equal((await decide(id, 'person')).status, 409);
  assert.equal(delivered.length, before + 1);
});

test('refusing changes nothing and tells the mission', async () => {
  const before = delivered.length;
  const id = (await propose({ agent: 'cu-target', level: 'write' })).json.id as string;
  assert.equal((await decide(id, 'person', 'dismissed')).status, 200);
  assert.equal(configOf('cu-target').computer_use, 'read');
  assert.match(delivered.at(-1)!.text, /refused your computer-use proposal/);
  assert.equal(delivered.length, before + 1);
});

/** Rewrites what a pending card holds, as an older version or a long wait would have left it. */
function rewritePayload(id: string, change: (payload: Record<string, unknown>) => Record<string, unknown>): void {
  const payload = change(JSON.parse(dbApi.getLayoutProposal(id)!.payload) as Record<string, unknown>);
  db.prepare('UPDATE layout_proposals SET payload = ? WHERE id = ?').run(JSON.stringify(payload), id);
}

test('an expired proposal is not applied, and stays untouched', async () => {
  const id = (await propose({ agent: 'cu-target', level: 'write' })).json.id as string;
  rewritePayload(id, (payload) => ({ ...payload, expiresAt: Date.now() - 1 }));
  const res = await decide(id, 'person');
  assert.equal(res.status, 409);
  assert.equal(res.json.problems[0].code, 'expired');
  assert.equal(configOf('cu-target').computer_use, 'read');
});

test('a card drawn before the levels, for some applications, can no longer be applied', async () => {
  const id = (await propose({ agent: 'cu-target', level: 'write' })).json.id as string;
  rewritePayload(id, ({ agent, expiresAt }) => ({
    agent, expiresAt, addApps: [{ app: 'Discord', mode: 'foreground' }], removeApps: [], enable: true, before: { enabled: false, apps: [], defaultMode: 'foreground' },
  }));
  const res = await decide(id, 'person');
  assert.equal(res.status, 409);
  assert.equal(res.json.problems[0].code, 'invalid_payload');
  assert.equal(configOf('cu-target').computer_use, 'read');
});

test('a person without agents:manage cannot apply, and another account never sees the card', async () => {
  const mine = (await propose({ agent: 'cu-target', level: 'write' }, 'bobBoss')).json.id as string;
  const refused = await decide(mine, 'bob');
  assert.equal(refused.status, 409);
  assert.equal(refused.json.problems[0].code, 'forbidden');
  const alices = (await propose({ agent: 'cu-target', level: 'write' })).json.id as string;
  assert.equal((await decide(alices, 'bob')).status, 404);
  assert.equal(configOf('cu-target').computer_use, 'read');
});

/** A mission of `agent` running at `mode`, as the composer's selector would have set it. */
function missionAt(agent: string, mode: string, owner = alice.id): { id: string; token: string } {
  const id = randomUUID();
  dbApi.createMission(id, agent, 'drive the screen', undefined, owner);
  dbApi.setMissionPermissionModeOverride(id, mode);
  return { id, token: issueMissionApiToken(id) };
}
async function proposeAs(token: string, body: object): Promise<{ status: number; json: any }> {
  const res = await fetch(`${root}/api/computer/proposals`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() as any };
}

test('every permission mode goes through the card, a superadmin\'s mission without guardrails included', async () => {
  writeAgent('cu-guarded', UNTOUCHED);
  for (const mode of ['bypassPermissions', 'auto', 'default', 'acceptEdits']) {
    for (const level of ['read', 'write']) {
      const res = await proposeAs(missionAt('cu-boss', mode).token, { agent: 'cu-guarded', level });
      assert.equal(res.status, 202, `${mode}: ${JSON.stringify(res.json)}`);
      assert.equal(res.json.status, 'pending');
      assert.equal(dbApi.getLayoutProposal(res.json.id)?.status, 'pending');
    }
  }
  assert.deepEqual(configOf('cu-guarded'), UNTOUCHED);
});

function pairDevice(userId: string, name: string): string {
  const out = redeemPairingCode({ code: issuePairingCode(userId).code, name, ip: null, userAgent: null });
  if (out.kind !== 'ok') throw new Error('pairing failed');
  return out.device.id;
}

test('a proposal names the computer to drive: the card shows it before and after, and nothing changes yet', async () => {
  const mac = pairDevice(alice.id, 'Flash MacBook');
  writeAgent('cu-remote', { backend: 'claude', computer_use: 'write' });
  resetHostsForTests();
  announceHost({ id: mac, ownerUserId: alice.id, name: 'MacBook de Flash', platform: 'darwin', status: {} });
  const mission = missionAt('cu-boss', 'default');
  // The current name (as the host announced it) names the device; the card carries the settled id and name.
  const res = await proposeAs(mission.token, { agent: 'cu-remote', machine: 'macbook de flash' });
  assert.equal(res.status, 202, JSON.stringify(res.json));
  const payload = JSON.parse(dbApi.getLayoutProposal(res.json.id)!.payload);
  assert.deepEqual(payload.machine, { id: mac, name: 'MacBook de Flash' });
  assert.deepEqual(payload.before.machine, NO_MACHINE);
  assert.equal('computer_use_machine' in configOf('cu-remote'), false);
  // The person applies it: the target is written, the level stays.
  assert.equal((await decide(res.json.id, 'person')).status, 200);
  assert.deepEqual(configOf('cu-remote'), { backend: 'claude', computer_use: 'write', computer_use_machine: mac });
  // The same target again asks for nothing, by its id as well.
  assert.equal((await proposeAs(mission.token, { agent: 'cu-remote', machine: mac })).json.code, 'computer_proposal_empty');
  // "" sends the agent back to its own machine.
  const back = await proposeAs(mission.token, { agent: 'cu-remote', machine: '' });
  assert.equal(back.status, 202, JSON.stringify(back.json));
  assert.equal(JSON.parse(dbApi.getLayoutProposal(back.json.id)!.payload).before.machine.id, mac);
  assert.equal((await decide(back.json.id, 'person')).status, 200);
  assert.equal('computer_use_machine' in configOf('cu-remote'), false);
  resetHostsForTests();
});

test('a machine that is not the proposer\'s own is refused, whether it exists or not', async () => {
  const bobMac = pairDevice(bob.id, 'Bob Mac');
  writeAgent('cu-remote2', { backend: 'claude', computer_use: 'write' });
  const mission = missionAt('cu-boss', 'default');
  for (const machine of [bobMac, 'Bob Mac', 'no-such-machine']) {
    const res = await proposeAs(mission.token, { agent: 'cu-remote2', machine });
    assert.equal(res.status, 403, machine);
    assert.equal(res.json.code, 'computer_machine_not_yours');
  }
  assert.equal(dbApi.listLayoutProposals({ ownerUserId: alice.id, missionId: mission.id }).length, 0);
});
