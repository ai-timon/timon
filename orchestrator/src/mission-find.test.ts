/**
 * `GET /api/missions/find` and `GET /api/missions/days` — the Missions widget's search.
 *
 * What we protect: an anonymous caller is refused, the query goes through zod,
 * a mission is found by its id (full or prefix) and by what was said in it
 * (AND, exact phrase, prefix), one row per mission with a highlighted excerpt,
 * and nobody finds a mission they could not open.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { RequestAuth } from './users/identity.js';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-mission-find-test-'));

const { db, dbApi } = await import('./db.js');
const { registerRoutes } = await import('./plugins-bundled/missions/routes.js');
const { excerptParts, groupMissionResults, missionIdPrefix, EXCERPT_OPEN, EXCERPT_CLOSE } = await import('./mission-search-results.js');

type Result = {
  mission_id: string;
  agent_name: string;
  match: 'id' | 'title' | 'text' | 'period';
  active_at: number;
  conversation_id: string;
  project: string | null;
  excerpt: { text: string; match: boolean }[];
  fragments: number;
  mission: string;
};
type Body = { results?: Result[]; next?: string | null; days?: string[]; error?: string; indexing?: boolean };

async function call(query: string, auth: RequestAuth | null, route = 'find'): Promise<{ status: number; body: Body }> {
  const app = express();
  app.use((req, _res, next) => {
    if (auth) req.auth = auth;
    next();
  });
  registerRoutes(app);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/missions/${route}?${query}`);
    return { status: r.status, body: await r.json() as Body };
  } finally {
    server.close();
  }
}

const ROOT: RequestAuth = { kind: 'api-token', user: null, isSuperadmin: true, permissions: ['*'] };
const asUser = (id: string): RequestAuth => ({ kind: 'api-token', user: null, isSuperadmin: false, actorId: id, permissions: ['missions:read'] });

const say = (id: string, text: string) =>
  dbApi.insertEvent(id, 'assistant', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } });

const MOBILE = '51e1a754-0000-4000-8000-000000000001';
const BILLING = '51e1b000-0000-4000-8000-000000000002';
const THEIRS = '9a0b0c0d-0000-4000-8000-000000000003';
dbApi.createMission(MOBILE, 'acme.main', 'plan the mobile apps', undefined, 'user-a');
say(MOBILE, 'the mobile apps ship with React Native');
say(MOBILE, 'the mobile apps need push notifications');
dbApi.createMission(BILLING, 'acme.coder', 'refactor the billing worker', undefined, 'user-a');
say(BILLING, 'the billing worker retries on rate limit');
dbApi.createMission(THEIRS, 'acme.main', 'secret mobile roadmap', undefined, 'user-b');

test('an anonymous caller is refused', async () => {
  const r = await call('q=mobile', null);
  assert.equal(r.status, 401);
  assert.equal(r.body.results, undefined);
});

test('the query goes through zod: empty, too long, unknown field or bad limit is a 400', async () => {
  assert.equal((await call('q=', ROOT)).status, 400);
  assert.equal((await call('q=%20%20', ROOT)).status, 400);
  assert.equal((await call(`q=${'a'.repeat(501)}`, ROOT)).status, 400);
  assert.equal((await call('q=mobile&limit=0', ROOT)).status, 400);
  assert.equal((await call('q=mobile&limit=x', ROOT)).status, 400);
  assert.equal((await call('q=mobile&token=x', ROOT)).status, 400);
  assert.equal((await call('q=mobile&q=apps', ROOT)).status, 400);
});

test('several words are an AND, one row per mission, with a highlighted excerpt', async () => {
  const r = await call('q=mobile%20apps', asUser('user-a'));
  assert.equal(r.status, 200);
  const results = r.body.results ?? [];
  assert.deepEqual(results.map((x) => x.mission_id), [MOBILE]);
  const row = results[0] as Result;
  assert.equal(row.match, 'text');
  assert.equal(row.agent_name, 'acme.main');
  assert.equal(row.fragments, 3, 'the brief and both turns, grouped on one row');
  assert.ok(row.excerpt.some((p) => p.match && /mobile/i.test(p.text)));
  assert.ok(row.excerpt.every((p) => !p.text.includes(EXCERPT_OPEN) && !p.text.includes(EXCERPT_CLOSE)));
  assert.equal((await call('q=mobile%20billing', asUser('user-a'))).body.results?.length, 0);
});

test('an exact phrase and a word prefix', async () => {
  assert.deepEqual((await call(`q=${encodeURIComponent('"rate limit"')}`, ROOT)).body.results?.map((x) => x.mission_id), [BILLING]);
  assert.equal((await call(`q=${encodeURIComponent('"limit rate"')}`, ROOT)).body.results?.length, 0);
  assert.deepEqual((await call(`q=${encodeURIComponent('bill*')}`, ROOT)).body.results?.map((x) => x.mission_id), [BILLING]);
});

test('a full id or a prefix finds the mission, id matches first', async () => {
  const full = await call(`q=${MOBILE}`, asUser('user-a'));
  assert.deepEqual(full.body.results?.map((x) => [x.mission_id, x.match]), [[MOBILE, 'id']]);
  const prefix = await call('q=51E1', asUser('user-a'));
  assert.deepEqual(new Set(prefix.body.results?.map((x) => x.mission_id)), new Set([MOBILE, BILLING]));
  assert.ok(prefix.body.results?.every((x) => x.match === 'id'));
});

test('nobody finds a mission they cannot open, by text or by id', async () => {
  const a = await call('q=mobile', asUser('user-a'));
  assert.ok(!a.body.results?.some((x) => x.mission_id === THEIRS));
  assert.equal((await call('q=9a0b0c0d', asUser('user-a'))).body.results?.length, 0);
  assert.deepEqual((await call('q=9a0b0c0d', asUser('user-b'))).body.results?.map((x) => x.mission_id), [THEIRS]);
  assert.ok((await call('q=mobile', ROOT)).body.results?.some((x) => x.mission_id === THEIRS));
});

test('the agent filter narrows the results', async () => {
  assert.deepEqual((await call('q=51e1&agent=acme.coder', ROOT)).body.results?.map((x) => x.mission_id), [BILLING]);
  assert.equal((await call('q=mobile&agent=acme.coder', ROOT)).body.results?.length, 0);
});

const at = (iso: string) => Date.parse(iso);
/** A mission started then, with something said at each of the other instants. */
function past(id: string, start: string, said: string[] = [], owner = 'user-c') {
  dbApi.createMission(id, 'acme.coder', 'an old brief', undefined, owner);
  db.prepare('UPDATE missions SET started_at = ? WHERE id = ?').run(at(start), id);
  db.prepare('UPDATE mission_search SET ts = ? WHERE mission_id = ?').run(at(start), id);
  for (const when of said) {
    const event = say(id, 'something about invoices');
    db.prepare('UPDATE mission_search SET ts = ? WHERE event_id = ?').run(at(when), event.id);
  }
}
const LONG = 'aaaa0001-0000-4000-8000-000000000001';
const SHORT = 'aaaa0002-0000-4000-8000-000000000002';
const LATER = 'aaaa0003-0000-4000-8000-000000000003';
past(LONG, '2025-03-03T10:00:00Z', ['2025-03-06T23:30:00Z']);
past(SHORT, '2025-03-05T10:00:00Z');
past(LATER, '2025-04-02T10:00:00Z');
const C = asUser('user-c');
const found = async (query: string, auth = C) => (await call(query, auth)).body.results?.map((x) => x.mission_id);

test('a period lists the missions at work then, not only those that started, the last to move first', async () => {
  const r = await call(`since=${at('2025-03-04T00:00:00Z')}&until=${at('2025-03-08T00:00:00Z')}`, C);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.results?.map((x) => [x.mission_id, x.match, x.active_at]), [
    [LONG, 'period', at('2025-03-06T23:30:00Z')], [SHORT, 'period', at('2025-03-05T10:00:00Z')],
  ]);
  // The date is the one of the period asked, not of the latest thing said.
  const first = await call('since=2025-03-03&until=2025-03-04', C);
  assert.deepEqual(first.body.results?.map((x) => [x.mission_id, x.active_at]), [[LONG, at('2025-03-03T10:00:00Z')]]);
  assert.deepEqual(await found('until=2025-03-04'), [LONG]);
  assert.deepEqual(await found('since=2025-03-04&until=2025-03-08', asUser('user-a')), [], 'another account has none');
  assert.deepEqual(await found('since=2025-03-04&until=2025-03-08&agent=acme.main'), []);
});

test('a period is read page by page, without a hole or a repeat', async () => {
  const seen: string[] = [];
  let next: string | null | undefined;
  do {
    const r = await call(`until=2025-12-31&limit=1${next ? `&before=${next}` : ''}`, C);
    seen.push(...r.body.results!.map((x) => x.mission_id));
    next = r.body.next;
  } while (next && seen.length < 10);
  assert.deepEqual(seen, [LATER, LONG, SHORT]);
});

test('words and a period narrow each other', async () => {
  assert.deepEqual(await found('q=invoices&since=2025-03-01&until=2025-03-31'), [LONG]);
  // The day the mission only started still holds it: a word never adds or hides what the day shows for another reason.
  assert.deepEqual(await found('q=invoices&since=2025-03-03&until=2025-03-04'), [LONG]);
  assert.deepEqual(await found('q=invoices&since=2025-04-01&until=2025-04-30'), []);
  assert.deepEqual(await found('q=aaaa&since=2025-04-01&until=2025-04-30'), [LATER], 'by id too');
});

test('a bad or missing period is refused, never ignored', async () => {
  for (const query of ['', 'limit=5', 'since=yesterday', 'until=', 'since=2025-03-04&until=2025-03-01', 'q=invoices&before=1,aaaa', 'since=7d&before=oops']) {
    assert.equal((await call(query, C)).status, 400, query);
  }
  assert.equal((await call('since=7d', null)).status, 401);
});

test('a title answers a search, the mission\'s and its task\'s, as they read now', async () => {
  dbApi.setMissionTitle(SHORT, 'Checkout redesign');
  const r = await call('q=checkout', C);
  assert.deepEqual(r.body.results?.map((x) => [x.mission_id, x.match, x.fragments]), [[SHORT, 'title', 0]]);
  assert.deepEqual(r.body.results?.[0]?.excerpt, [{ text: 'Checkout', match: true }, { text: ' redesign', match: false }]);
  dbApi.setMissionTitle(SHORT, 'Basket');
  assert.deepEqual(await found('q=checkout'), []);
  assert.deepEqual(await found('q=basket', asUser('user-a')), [], 'another account has none');

  dbApi.createTask('task-1', 'Delivery costs', 'acme.coder', { ownerUserId: 'user-c' });
  dbApi.setMissionLineage(LATER, { taskId: 'task-1' });
  assert.deepEqual(await found('q=delivery'), [LATER]);
  db.prepare("UPDATE tasks SET title = 'Shipping costs' WHERE id = 'task-1'").run();
  assert.deepEqual(await found('q=delivery'), []);
  assert.deepEqual(await found('q=shipping&since=2025-04-01&until=2025-04-30'), [LATER]);
  assert.deepEqual(await found('q=shipping&since=2025-03-01&until=2025-03-31'), []);

  // Said as well: what was said is the better excerpt.
  dbApi.setMissionTitle(LONG, 'Invoices of March');
  const both = (await call('q=invoices', C)).body.results?.[0];
  assert.deepEqual([both?.mission_id, both?.match, both?.fragments], [LONG, 'title', 1]);
  assert.match(both!.excerpt.map((p) => p.text).join(''), /something about/);
});

test('a result says its conversation, as far as the caller may read', async () => {
  const [child, grandchild] = ['bbbb0001-0000-4000-8000-000000000001', 'bbbb0002-0000-4000-8000-000000000002'];
  for (const [id, parent] of [[child, LONG], [grandchild, child]] as const) {
    dbApi.createMission(id, 'acme.coder', 'handed over', undefined, 'user-c');
    dbApi.setMissionLineage(id, { parentMissionId: parent });
  }
  const heads = async () => (await call('q=bbbb', C)).body.results?.map((x) => x.conversation_id);
  assert.deepEqual(await heads(), [LONG, LONG]);
  db.prepare("UPDATE missions SET owner_user_id = 'user-a' WHERE id = ?").run(child);
  assert.deepEqual(await heads(), [grandchild], 'nothing above a mission of someone else');
});

test('the days of a month with a mission at work, in the time zone of the reader', async () => {
  const days = async (query: string, auth: RequestAuth | null = C) => await call(query, auth, 'days');
  assert.equal((await days('month=2025-03', null)).status, 401);
  for (const query of ['', 'month=2025-13', 'month=2025-3', 'month=2025-03&tz=Mars/Olympus', 'month=2025-03&token=x']) {
    assert.equal((await days(query)).status, 400, query);
  }
  assert.deepEqual((await days('month=2025-03&tz=UTC')).body.days, ['2025-03-03', '2025-03-05', '2025-03-06']);
  assert.deepEqual((await days('month=2025-03&tz=Europe/Paris')).body.days, ['2025-03-03', '2025-03-05', '2025-03-07'], '23:30 UTC is the next day');
  assert.deepEqual((await days('month=2025-03&tz=UTC', asUser('user-a'))).body.days, []);
  assert.deepEqual((await days('month=2025-03&tz=UTC&agent=acme.main')).body.days, []);
  // The first hours of a month belong to the one before for somebody further west.
  past('aaaa0004-0000-4000-8000-000000000004', '2025-06-01T02:00:00Z');
  assert.deepEqual((await days('month=2025-05&tz=America/New_York')).body.days, ['2025-05-31']);
  assert.deepEqual((await days('month=2025-06&tz=America/New_York')).body.days, []);
});

test('missionIdPrefix: four hex characters at least, nothing else', () => {
  assert.equal(missionIdPrefix('51E1a'), '51e1a');
  assert.equal(missionIdPrefix(MOBILE), MOBILE);
  assert.equal(missionIdPrefix('51e'), null);
  assert.equal(missionIdPrefix('mobile'), null);
  assert.equal(missionIdPrefix('-51e1'), null);
});

test('excerptParts splits on the markers and survives an unclosed one', () => {
  assert.deepEqual(excerptParts(`…the ${EXCERPT_OPEN}mobile${EXCERPT_CLOSE} apps`), [
    { text: '…the ', match: false },
    { text: 'mobile', match: true },
    { text: ' apps', match: false },
  ]);
  assert.deepEqual(excerptParts(`${EXCERPT_OPEN}a${EXCERPT_CLOSE}${EXCERPT_OPEN}b`), [{ text: 'ab', match: true }]);
});

test('groupMissionResults caps at the limit and trims the brief', () => {
  const hit = (id: string) => ({
    mission_id: id, role: 'assistant' as const, ts: 1, event_id: 1, agent_name: 'a', status: 'completed',
    started_at: 1, mission: 'x'.repeat(5_000), title: null, task_id: null, task_title: null, snippet: 'y',
  });
  const rows = groupMissionResults([], [hit('m1'), hit('m1'), hit('m2'), hit('m3')], 2);
  assert.deepEqual(rows.map((r) => [r.mission_id, r.fragments]), [['m1', 2], ['m2', 1]]);
  assert.ok((rows[0]?.mission.length ?? 0) <= 240);
});
