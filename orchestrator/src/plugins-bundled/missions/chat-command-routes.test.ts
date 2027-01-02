/**
 * Plugin commands through the real chat routes: a new conversation, a message,
 * a redirected turn, and the list the `/` menu reads. Real middleware and real
 * credentials: the difference between a person and the agent acting for them is
 * made there.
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
import type { Dialect, NormalizedEvent } from '../../backends/types.js';

await import('../../../tests/helpers/paid-license.js');
await import('../../../tests/helpers/trusted-members.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes } = await import('./routes.js');
const { dbApi } = await import('../../db.js');
const { AGENTS_DIR } = await import('../../paths.js');
const { killAgent } = await import('../../agent.js');
const { registerChatCommand } = await import('../../chat-commands.js');
const { issueMissionApiToken } = await import('../../users/api-tokens.js');
const { hashSessionToken, issueSessionToken, SESSION_COOKIE } = await import('../../users/session.js');
const { registerDialect, registerProfile } = await import('../../backends/registry.js');
const { witnessCli } = await import('../../../tests/helpers/witness-cli.js');
const { createTestAccount, grantTestPermissions } = await import('../../../tests/helpers/accounts.js');

const BACKEND = 'chat-command-oneshot';
const CLI = witnessCli(tmpdir());
const SCRIPT = `
const out = (e) => console.log(JSON.stringify(e));
out({ type: 'system', payload: { subtype: 'init', session_id: 'chat-command-session' } });
out({ type: 'result', payload: { subtype: 'success', is_error: false, result: 'ok' } });
setInterval(() => {}, 1000);
`;
const ONE_SHOT: Dialect = {
  defaultCmd: CLI, persistentProcess: false, finishMissionOnExit: false,
  sessionResumable: true, sessionStore: 'global', permissionModel: 'mcp-bridge', rateLimitReporting: 'none', hostedConnectors: false,
  async buildSpawn(opts) { return { cmd: CLI, args: ['-e', SCRIPT], cwd: opts.cfg.cwd, initialStdin: null, env: {} }; },
  writeUserInput(proc, text) { proc.stdin.write(`${text.replace(/\n/g, ' ')}\n`); },
  parseLine(line) { return [JSON.parse(line) as NormalizedEvent]; },
  extractSessionId(event) { return (event.payload as { session_id?: string }).session_id ?? null; },
};
const PLUGIN = 'goals';
const calls: Array<{ missionId: string; args: string; newConversation: boolean }> = [];
const disposers: Array<() => void> = [
  registerDialect('chat-command-test', BACKEND, ONE_SHOT),
  registerProfile('chat-command-test', {
    id: BACKEND, dialect: BACKEND, label: 'ChatCommand', vendor: 'Test', custom: true,
    defaultModel: 'witness', models: [{ slug: 'witness', label: 'Witness' }],
  }),
  registerChatCommand(PLUGIN, {
    name: 'goal', description: 'Sets a goal.', argumentHint: '<text>',
    run({ missionId, args, newConversation }) {
      calls.push({ missionId, args, newConversation });
      if (args === 'break') throw new Error('private detail');
      return args === 'status' ? { kind: 'done', message: 'No goal yet.' } : { kind: 'send', text: `GOAL ${args}` };
    },
  }).dispose,
];

const app = express();
app.use(createDaemonAuthMiddleware({ token: 'chat-command-daemon-token', required: true }));
app.use(express.json());
registerRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const missions: string[] = [];
after(() => {
  server.close();
  for (const id of missions) killAgent(id, { source: 'test' });
  for (const dispose of disposers.reverse()) dispose();
});

const AGENT = 'chat-command-agent';
mkdirSync(join(AGENTS_DIR, AGENT), { recursive: true });
writeFileSync(join(AGENTS_DIR, AGENT, 'system-prompt.md'), 'You are a witness.');
writeFileSync(join(AGENTS_DIR, AGENT, 'config.json'), JSON.stringify({
  backend: BACKEND, cwd: mkdtempSync(join(tmpdir(), 'timon-chat-command-')),
  skills: [], mcp_servers: [], memory_scope: 'NONE', permission_mode: 'default',
}));

const alice = createTestAccount(dbApi, { email: 'chat-command-alice@test.local', name: 'Alice', passwordHash: 'unused' });
const bob = createTestAccount(dbApi, { email: 'chat-command-bob@test.local', name: 'Bob', passwordHash: 'unused' });
grantTestPermissions(dbApi, alice.id, [`plugin:${PLUGIN}`, 'missions:spawn']);
function cookie(userId: string): Record<string, string> {
  const raw = issueSessionToken();
  dbApi.createSession({ tokenHash: hashSessionToken(raw), userId, expiresAt: Date.now() + 3_600_000 });
  return { cookie: `${SESSION_COOKIE}=${raw}` };
}
const asAlice = cookie(alice.id);

function mission(): string {
  const id = randomUUID();
  missions.push(id);
  dbApi.createMission(id, AGENT, 'hello', { channel: 'chat' }, alice.id);
  dbApi.insertEvent(id, 'user', { type: 'user', message: { role: 'user', content: 'hello' } });
  return id;
}
type Reply = { status: number; json: Record<string, unknown> };
async function call(method: 'GET' | 'POST', path: string, who: Record<string, string>, body?: unknown): Promise<Reply> {
  const res = await fetch(`${base}${path}`, {
    method, headers: { 'content-type': 'application/json', ...who }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) as Record<string, unknown> };
}
const kept = (id: string, text: string) => dbApi.listEvents(id).filter((e) => e.type === 'user' && e.payload.includes(text)).length;

test('the menu lists the commands of the plugins the account may use, and nothing to an anonymous', async () => {
  assert.equal((await call('GET', '/api/chat/commands', {})).status, 401);
  assert.deepEqual((await call('GET', '/api/chat/commands', cookie(bob.id))).json, { commands: [] });
  assert.deepEqual((await call('GET', '/api/chat/commands', { authorization: 'Bearer chat-command-daemon-token' })).json, { commands: [] });
  assert.deepEqual((await call('GET', '/api/chat/commands', asAlice)).json, {
    commands: [{ name: 'goal', id: 'goals:goal', plugin: PLUGIN, description: 'Sets a goal.', argumentHint: '<text>' }],
  });
});

test('a command the plugin answers alone opens no turn; one it rewrites sends its text', { timeout: 60_000 }, async () => {
  const id = mission();
  calls.length = 0;
  const done = await call('POST', `/api/agents/${id}/send`, asAlice, { input: '/goal status' });
  assert.equal(done.status, 200);
  assert.deepEqual(done.json, { ok: true, command: { name: 'goal', plugin: PLUGIN, message: 'No goal yet.' } });
  assert.equal(kept(id, 'status'), 0);
  const sent = await call('POST', `/api/agents/${id}/send`, asAlice, { input: '/goal ship it' });
  assert.equal(sent.status < 300, true, JSON.stringify(sent.json));
  assert.equal(kept(id, 'GOAL ship it'), 1);
  assert.deepEqual(calls.map(({ missionId, newConversation }) => [missionId, newConversation]), [[id, false], [id, false]]);
});

test('a command that breaks sends nothing and says so', async () => {
  const id = mission();
  const broken = await call('POST', `/api/agents/${id}/send`, asAlice, { input: '/goal break' });
  assert.equal(broken.status, 502);
  assert.equal(broken.json.code, 'chat_command_failed');
  assert.ok(!JSON.stringify(broken.json).includes('private detail'));
  assert.equal(kept(id, 'break'), 0);
});

test('the text of an agent, or one the person did not write, stays text', { timeout: 60_000 }, async () => {
  calls.length = 0;
  const fromAgent = mission();
  const token = { authorization: `Bearer ${issueMissionApiToken(mission())}` };
  assert.ok((await call('POST', `/api/agents/${fromAgent}/send`, token, { input: '/goal from-agent' })).status < 300);
  const fromPage = mission();
  assert.ok((await call('POST', `/api/agents/${fromPage}/send`, asAlice, { input: '/goal from-page', commands: false })).status < 300);
  const spoken = mission();
  assert.ok((await call('POST', `/api/agents/${spoken}/send`, asAlice, { input: '/goal spoken', voiceContext: 'A call.' })).status < 300);
  assert.equal(calls.length, 0);
  assert.equal(kept(fromAgent, '/goal from-agent'), 1);
  assert.equal(kept(fromPage, '/goal from-page'), 1);
  assert.equal((await call('POST', `/api/agents/${fromPage}/send`, {}, { input: '/goal anonymous' })).status, 401);
});

test('a redirected turn and a new conversation take the same path', { timeout: 60_000 }, async () => {
  const id = mission();
  const steered = await call('POST', `/api/missions/${id}/steer`, asAlice, { input: '/goal status' });
  assert.equal(steered.status, 200);
  assert.equal((steered.json.command as { name: string }).name, 'goal');

  const before = dbApi.listMissions(500).length;
  calls.length = 0;
  const answered = await call('POST', '/api/missions', asAlice, { agent_name: AGENT, mission: '/goal status', fresh: true });
  assert.equal(answered.status, 200, JSON.stringify(answered.json));
  assert.equal((answered.json.command as { message: string }).message, 'No goal yet.');
  assert.equal(dbApi.listMissions(500).length, before, 'no conversation was opened');
  const opened = await call('POST', '/api/missions', asAlice, { agent_name: AGENT, mission: '/goal ship it', fresh: true });
  const openedId = opened.json.mission_id as string;
  assert.ok(openedId, JSON.stringify(opened.json));
  missions.push(openedId);
  assert.deepEqual(calls[1], { missionId: openedId, args: 'ship it', newConversation: true }, 'the plugin knows the conversation before it opens');
  assert.equal(kept(openedId, 'GOAL ship it'), 1);
});
