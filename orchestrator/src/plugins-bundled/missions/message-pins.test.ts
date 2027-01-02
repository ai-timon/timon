/**
 * A person pins messages of a conversation for themselves: the list comes back
 * most recent pin first, for them alone. Same access rules as the pin of a
 * mission. A message that leaves the conversation leaves the list, and no row
 * outlives the message or the mission it points at.
 */
import Database from 'better-sqlite3';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { postTestAccount } from '../../../tests/helpers/accounts.js';

const home = mkdtempSync(join(tmpdir(), 'timon-message-pins-'));
process.env.TIMON_HOME = home;

// A database written before the feature: the whole file opens on it.
{
  const legacy = new Database(join(home, 'timon.db'));
  legacy.exec(`
    CREATE TABLE missions (
      id TEXT PRIMARY KEY,
      agent_name TEXT NOT NULL,
      mission TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      started_at INTEGER NOT NULL,
      ended_at INTEGER,
      exit_code INTEGER,
      source_channel TEXT,
      source_meta TEXT,
      total_cost_usd REAL,
      tokens_in INTEGER,
      tokens_out INTEGER
    );
    CREATE TABLE mission_user_state (
      user_id TEXT NOT NULL,
      mission_id TEXT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
      archived_at INTEGER,
      pinned_at INTEGER,
      PRIMARY KEY (user_id, mission_id)
    );
    INSERT INTO missions (id, agent_name, mission, status, started_at) VALUES ('m-old', 'sable.main', 'old', 'completed', 1);
    INSERT INTO mission_user_state (user_id, mission_id, pinned_at) VALUES ('someone', 'm-old', 7);
  `);
  legacy.close();
}

await import('../../../tests/helpers/paid-license.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes: registerUserRoutes } = await import('../users/routes.js');
const { registerRoutes: registerMissionRoutes } = await import('./routes.js');
const { db, dbApi } = await import('../../db.js');
const { purgeMissionRows } = await import('../../mission-purge.js');
const { SESSION_COOKIE } = await import('../../users/session.js');

const TOKEN = 'witness-daemon-token';
const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: true }));
app.use(express.json());
registerUserRoutes(app, { setupPolicy: 'free' });
registerMissionRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.close(); });

type Auth = { cookie?: string; bearer?: string };
type Pin = { event_id: number; role: string; timestamp: number; text: string; pinned_at: number };
type PinList = { agent_name: string; owner: { name: string } | null; pins: Pin[] };

async function call(method: string, path: string, auth: Auth, body?: unknown) {
  const headers: Record<string, string> = body === undefined ? {} : { 'content-type': 'application/json' };
  if (auth.cookie) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(auth.cookie)}`;
  if (auth.bearer) headers.authorization = `Bearer ${auth.bearer}`;
  const res = await fetch(`${base}${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, json: await res.json() as Record<string, unknown>, res };
}

async function login(email: string, password: string): Promise<Auth> {
  const { res } = await call('POST', '/api/auth/login', {}, { email, password });
  for (const line of res.headers.getSetCookie()) {
    const match = new RegExp(`(?:^|,\\s*)${SESSION_COOKIE}=([^;]+)`).exec(line);
    if (match?.[1]) return { cookie: decodeURIComponent(match[1]) };
  }
  return assert.fail(`no session for ${email}`);
}

const pin = (mission: string, event: number | string, auth: Auth) => call('POST', `/api/missions/${mission}/messages/${event}/pin`, auth, {});
const unpin = (mission: string, event: number | string, auth: Auth) => call('POST', `/api/missions/${mission}/messages/${event}/unpin`, auth, {});
async function pinsOf(mission: string, auth: Auth): Promise<PinList> {
  const r = await call('GET', `/api/missions/${mission}/message-pins`, auth);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json as unknown as PinList;
}
const idsOf = async (mission: string, auth: Auth) => (await pinsOf(mission, auth)).pins.map((p) => p.event_id);
const rowsOf = (mission: string) => (db.prepare('SELECT COUNT(*) AS n FROM message_pins WHERE mission_id = ?').get(mission) as { n: number }).n;

const setup = await call('POST', '/api/auth/setup', {}, { email: 'alex@example.com', name: 'Alex', password: 'alex-secret' });
assert.equal(setup.status, 201);
const alexId = (setup.json as { user: { id: string } }).user.id;
const made = await postTestAccount(dbApi, { email: 'bea@example.com', name: 'Bea', password: 'bea-secret' });
const beaId = (made.json as { user: { id: string } }).user.id;
const alex = await login('alex@example.com', 'alex-secret');
const bea = await login('bea@example.com', 'bea-secret');

function conversation(ownerId = alexId) {
  const id = randomUUID();
  dbApi.createMission(id, 'sable.main', 'shop', { channel: 'chat' }, ownerId);
  const say = (text: string) => dbApi.insertEvent(id, 'user', { type: 'user', message: { role: 'user', content: text } }).id;
  const answer = (text: string) => dbApi.insertEvent(id, 'assistant', { type: 'assistant', message: { content: [{ type: 'text', text }] } }).id;
  return {
    id,
    question: say('When is delivery free?'),
    reply: answer('From **60 euros**.'),
    tool: dbApi.insertEvent(id, 'user', { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: 'ok' }] } }).id,
    second: say('Show me the screens.'),
  };
}

test('a database written before message pins opens, keeps its mission pins and takes the new ones', () => {
  assert.equal(dbApi.missionUserState('someone', 'm-old').pinned_at, 7);
  assert.deepEqual(dbApi.listMessagePins('someone', 'm-old'), []);
  dbApi.pinMessage('someone', 'm-old', 1);
  assert.equal(dbApi.listMessagePins('someone', 'm-old').length, 1);
});

test('an anonymous request neither reads, pins nor unpins', async () => {
  const c = conversation();
  assert.equal((await call('GET', `/api/missions/${c.id}/message-pins`, {})).status, 401);
  assert.equal((await pin(c.id, c.reply, {})).status, 401);
  assert.equal((await unpin(c.id, c.reply, {})).status, 401);
  assert.equal(rowsOf(c.id), 0);
});

test('the daemon token has no pins of its own', async () => {
  const c = conversation();
  const daemon = { bearer: TOKEN };
  assert.equal((await call('GET', `/api/missions/${c.id}/message-pins`, daemon)).status, 403);
  assert.equal((await pin(c.id, c.reply, daemon)).status, 403);
  assert.equal(rowsOf(c.id), 0);
});

test('pinned messages come back most recent pin first, with what the panel shows', async () => {
  const c = conversation();
  assert.equal((await pin(c.id, c.question, alex)).status, 200);
  assert.equal((await pin(c.id, c.reply, alex)).status, 200);
  const list = await pinsOf(c.id, alex);
  assert.equal(list.agent_name, 'sable.main');
  assert.equal(list.owner?.name, 'Alex');
  assert.deepEqual(list.pins.map((p) => [p.event_id, p.role, p.text]), [
    [c.reply, 'agent', 'From **60 euros**.'],
    [c.question, 'user', 'When is delivery free?'],
  ]);
  assert.ok(list.pins.every((p) => p.timestamp > 0 && p.pinned_at > 0));

  // Pinning again neither doubles the row nor moves it.
  await pin(c.id, c.question, alex);
  assert.deepEqual(await idsOf(c.id, alex), [c.reply, c.question]);

  assert.equal((await unpin(c.id, c.reply, alex)).status, 200);
  assert.deepEqual(await idsOf(c.id, alex), [c.question]);
  assert.equal((await unpin(c.id, c.reply, alex)).status, 200, 'unpinning twice is no error');
});

test('each account has its own pins on a conversation both can open', async () => {
  const c = conversation(beaId);
  await pin(c.id, c.reply, alex);
  await pin(c.id, c.question, bea);
  assert.deepEqual(await idsOf(c.id, alex), [c.reply]);
  assert.deepEqual(await idsOf(c.id, bea), [c.question]);
  await unpin(c.id, c.reply, bea);
  assert.deepEqual(await idsOf(c.id, alex), [c.reply], 'nobody removes the pin of another');
});

test('a conversation the caller cannot open, or only reads through a share, answers 404', async () => {
  const c = conversation();
  const refused = async () => {
    assert.equal((await call('GET', `/api/missions/${c.id}/message-pins`, bea)).status, 404);
    assert.equal((await pin(c.id, c.reply, bea)).status, 404);
    assert.equal((await unpin(c.id, c.reply, bea)).status, 404);
  };
  await refused();
  dbApi.addMissionShare(c.id, beaId, alexId);
  await refused();
  assert.equal(rowsOf(c.id), 0);
});

test('only a message of that conversation can be pinned', async () => {
  const c = conversation();
  const other = conversation();
  assert.equal((await pin(c.id, c.tool, alex)).status, 404, 'a tool result is no message');
  assert.equal((await pin(c.id, other.reply, alex)).status, 404);
  assert.equal((await pin(c.id, 'x', alex)).status, 400);
  assert.equal((await call('POST', `/api/missions/${c.id}/messages/${c.reply}/pin`, alex, { at: 1 })).status, 400);
  assert.equal(rowsOf(c.id), 0);
});

test('a message removed by an edit leaves the list, and comes back when the edit is undone', async () => {
  const c = conversation();
  await pin(c.id, c.reply, alex);
  await pin(c.id, c.second, alex);
  const rewindId = dbApi.rewindMission(c.id, c.second);
  dbApi.setPendingRewind(c.id, null, rewindId);
  assert.deepEqual(await idsOf(c.id, alex), [c.reply]);
  assert.equal((await pin(c.id, c.second, alex)).status, 404);
  assert.notEqual(dbApi.undoRewind(c.id), null);
  assert.deepEqual(await idsOf(c.id, alex), [c.second, c.reply]);
});

test('no pin outlives its mission, purged or deleted, nor a message the retention took', async () => {
  const purged = conversation();
  await pin(purged.id, purged.reply, alex);
  assert.equal(purgeMissionRows(purged.id)?.['message_pins.mission_id'], 1);
  assert.equal(rowsOf(purged.id), 0);

  const deleted = conversation();
  dbApi.pinMessage(alexId, deleted.id, deleted.reply);
  db.prepare('DELETE FROM mission_search WHERE mission_id = ?').run(deleted.id);
  db.prepare('DELETE FROM events WHERE mission_id = ?').run(deleted.id);
  db.prepare('DELETE FROM missions WHERE id = ?').run(deleted.id);
  assert.equal(rowsOf(deleted.id), 0);

  const expired = conversation();
  await pin(expired.id, expired.reply, alex);
  dbApi.finishMission(expired.id, 'completed', 0);
  assert.ok(dbApi.pruneMissionEventsBatch('events', expired.id, Date.now() + 86_400_000, false, 100, 30) > 0);
  assert.equal(rowsOf(expired.id), 0);
});

// A screenshot sent with no words is a bubble of its own, with the Pin button under it.
test('a message made of an image only can be pinned', async () => {
  const c = conversation();
  const picture = dbApi.insertEvent(c.id, 'user', {
    type: 'user',
    message: { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } }] },
  }).id;
  assert.equal((await pin(c.id, picture, alex)).status, 200);
  assert.deepEqual(await idsOf(c.id, alex), [picture]);
});

test('an agent running for the person neither reads nor changes their pins', async () => {
  const { issueMissionApiToken } = await import('../../users/api-tokens.js');
  const c = conversation();
  await pin(c.id, c.reply, alex);
  const agent = { bearer: issueMissionApiToken(c.id) };
  assert.equal((await call('GET', `/api/missions/${c.id}/message-pins`, agent)).status, 403);
  assert.equal((await pin(c.id, c.question, agent)).status, 403);
  assert.equal((await unpin(c.id, c.reply, agent)).status, 403);
  assert.deepEqual(await idsOf(c.id, alex), [c.reply]);
});

test('hostile ids and a hostile conversation id are refused without a row or a crash', async () => {
  const c = conversation();
  for (const id of ['0', '-1', '1.5', 'NaN', 'Infinity', '9'.repeat(30), '1%27%20OR%201%3D1', '%00', '..%2F..']) {
    const status = (await pin(c.id, id, alex)).status;
    assert.ok(status === 400 || status === 404, `${id}: ${status}`);
  }
  for (const mission of ['%27%20OR%201%3D1--', '..%2F..%2Fx', 'x'.repeat(4000)]) {
    assert.equal((await call('GET', `/api/missions/${mission}/message-pins`, alex)).status, 404);
    assert.equal((await pin(mission, c.reply, alex)).status, 404);
  }
  assert.equal(rowsOf(c.id), 0);
});

test('many pins sent at once leave one row each, and a very long message is cut in the list', async () => {
  const c = conversation();
  const long = dbApi.insertEvent(c.id, 'user', { type: 'user', message: { role: 'user', content: 'x'.repeat(200_000) } }).id;
  const all = await Promise.all(Array.from({ length: 30 }, () => pin(c.id, long, alex)));
  assert.ok(all.every((r) => r.status === 200));
  assert.equal(rowsOf(c.id), 1);
  assert.equal((await pinsOf(c.id, alex)).pins[0]!.text.length, 600);
});
