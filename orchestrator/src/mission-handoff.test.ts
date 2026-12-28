/**
 * `POST /api/agents/:id/send` with an `idempotency_key` (#146): the message is
 * queued for that very mission, delivered once when a turn can open, and the
 * same call again reads its status instead of sending it twice.
 *
 * Real auth middleware, mission tokens, route and wake loop.
 */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import '../tests/helpers/trusted-members.js';
import '../tests/helpers/no-load-gate.js';
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';

const { emit, finishTurn, LIVE, sleep, until } = await import('../tests/helpers/fake-cli.js');
const { createTestAccount } = await import('../tests/helpers/accounts.js');
const { isRunning, killAgent, spawnAgent, upsertAgent } = await import('./agent.js');
const { dbApi } = await import('./db.js');
const { createDaemonAuthMiddleware } = await import('./plugins-bundled/http/auth.js');
const { registerRoutes } = await import('./plugins-bundled/missions/routes.js');
const { setSetting } = await import('./settings.js');
const { issueMissionApiToken } = await import('./users/api-tokens.js');
const { startWake } = await import('./wake.js');

const DAEMON_TOKEN = 'handoff-daemon-token';
const app = express();
app.use(createDaemonAuthMiddleware({ token: DAEMON_TOKEN, required: true }));
app.use(express.json());
registerRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const ada = createTestAccount(dbApi, { email: 'handoff-ada@example.test', name: 'Ada', passwordHash: 'x' });
const SENDER = 'handoff.sender';
const WORKER = 'handoff.worker';
for (const name of [SENDER, WORKER]) {
  upsertAgent({ name, system_prompt: 'Test agent.',
    config: { cwd: process.env.TIMON_HOME, backend: LIVE, skills: [], mcp_servers: [], memory_scope: 'NONE' } });
}
const started: string[] = [];
after(() => { server.close(); });
afterEach(() => {
  for (const id of started.splice(0)) if (isRunning(id)) killAgent(id, { source: 'test' });
});

async function open(name: string, ownerUserId = ada.id): Promise<string> {
  const id = await spawnAgent(name, 'Work.', undefined, { explicitResume: null, ownerUserId });
  started.push(id);
  emit(id, { type: 'system', payload: { subtype: 'init', session_id: randomUUID() } });
  await until(() => !!dbApi.getMission(id)?.session_id, 'the session');
  return id;
}

type Reply = { status: number; body: Record<string, unknown> };
async function send(target: string, body: Record<string, unknown>, token: string | null): Promise<Reply> {
  const res = await fetch(`${base}/api/agents/${target}/send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() as Record<string, unknown> };
}
const deliveries = (id: string, needle: string): number =>
  dbApi.listEvents(id).filter((e) => e.type === 'user' && e.payload.includes(needle)).length;

test('a handoff to a full agent waits, reaches the mission it names once, and answers its sender', { timeout: 30_000 }, async () => {
  const sender = await open(SENDER);
  await finishTurn(sender, 'Ready.');
  const token = issueMissionApiToken(sender);
  const target = await open(WORKER);
  await finishTurn(target, 'First part done.');
  assert.deepEqual(setSetting('TIMON_MAX_ACTIVE_TURNS_PER_AGENT', '1'), { ok: true });
  const busy = await open(WORKER);
  const missions = dbApi.listMissions(50).length;
  const stop = startWake();
  try {
    const direct = await send(target, { input: 'no key' }, token);
    assert.deepEqual([direct.status, direct.body.code], [409, 'agent_turn_limit'], 'without a key the refusal is immediate, as for a busy turn');

    const handoff = { input: 'HANDOFF second part\n', idempotency_key: 'part-2' };
    const [first, again] = await Promise.all([send(target, handoff, token), send(target, handoff, token)]);
    assert.deepEqual([first.status, again.status], [202, 202]);
    assert.deepEqual([first.body.status, first.body.queued], ['pending', true]);
    assert.equal(again.body.message_id, first.body.message_id);
    const id = String(first.body.message_id);
    assert.equal(dbApi.listInbox(WORKER).filter((m) => m.to_mission === target).length, 1);

    // Past the wake debounce: the agent is still full.
    await sleep(1_500);
    assert.equal(deliveries(target, 'HANDOFF'), 0);
    assert.equal(dbApi.getMessage(id)?.status, 'pending');

    await finishTurn(busy, 'Done.');
    await until(() => dbApi.getMessage(id)?.status === 'picked', 'the delivery');
    assert.equal(deliveries(target, 'HANDOFF second part'), 1);

    const replay = await send(target, handoff, token);
    assert.deepEqual(replay, { status: 200, body: { queued: false, status: 'picked', message_id: id, idempotent: true } });
    await sleep(1_500);
    assert.equal(deliveries(target, 'HANDOFF second part'), 1, 'a retry delivers nothing more');
    assert.equal(dbApi.listMissions(50).length, missions, 'no mission was created on the way');

    await finishTurn(target, 'Second part done.');
    await until(() => deliveries(sender, 'Second part done.') === 1, 'the answer in the sending mission');
  } finally {
    stop();
    setSetting('TIMON_MAX_ACTIVE_TURNS_PER_AGENT', null);
  }
});

test('a key names one message: another text or mission is refused, another sender has its own keys', async () => {
  const [one, two, target, elsewhere] = [await open(SENDER), await open(SENDER), await open(WORKER), await open(WORKER)];
  const [first, second] = [issueMissionApiToken(one), issueMissionApiToken(two)];
  const queued = await send(target, { input: 'A', idempotency_key: 'k' }, first);
  assert.equal(queued.status, 202);
  for (const [mission, input] of [[target, 'B'], [elsewhere, 'A']] as const) {
    const refused = await send(mission, { input, idempotency_key: 'k' }, first);
    assert.deepEqual([refused.status, refused.body.code], [409, 'handoff_key_conflict']);
  }
  const other = await send(target, { input: 'B', idempotency_key: 'k' }, second);
  assert.equal(other.status, 202);
  assert.notEqual(other.body.message_id, queued.body.message_id);
});

test('only a mission may queue under a key, and only for a mission it can write to', async () => {
  const [sender, target] = [await open(SENDER), await open(WORKER)];
  const token = issueMissionApiToken(sender);
  const keyed = { input: 'A', idempotency_key: 'guard' };
  const queued = (): number => dbApi.listInbox(WORKER).filter((m) => m.to_mission === target).length;

  assert.equal((await send(target, keyed, null)).status, 401);
  assert.equal((await send(target, keyed, DAEMON_TOKEN)).status, 403);
  const invalid: Record<string, unknown>[] = [
    { ...keyed, idempotency_key: '' }, { ...keyed, idempotency_key: 7 }, { ...keyed, idempotency_key: 'x'.repeat(201) },
    { ...keyed, input: ' \n' }, { ...keyed, images: [] },
  ];
  for (const body of invalid) {
    const refused = await send(target, body, token);
    assert.deepEqual([refused.status, refused.body.code], [400, 'handoff_invalid'], JSON.stringify(body).slice(0, 80));
  }
  assert.equal(queued(), 0);

  const bob = createTestAccount(dbApi, { email: 'handoff-bob@example.test', name: 'Bob', passwordHash: 'x' });
  const foreign = await open(WORKER, bob.id);
  assert.deepEqual([(await send(foreign, keyed, token)).body.code], ['mission_not_found']);
});
