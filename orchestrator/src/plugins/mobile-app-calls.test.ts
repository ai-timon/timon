/**
 * Voice calls of the phone on Timon 0.1.18, where one set of routes holds the call, the voice and the
 * answers. `mobile-app-calls-engine.test.ts` holds the same calls on the Timon that follows.
 */
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { createCalls, registerCalls, type AskTimon } from '../../../plugins/mobile-app/src/host/calls.js';
import { isAllowed } from '../../../plugins/mobile-app/src/host/bridge.js';

type Reply = { status: number; json: Record<string, unknown> };
type Over = Record<string, (body: unknown) => unknown>;
type Seen = { method: string; path: string; body: Record<string, unknown>; headers: unknown };

const CALLS = '/api/gpt-live/codex/calls';
const headers = { authorization: 'Bearer tdev_test' };
const start = { sdp: 'v=0 offer', agent: 'main', name: 'Tim', mission: 'm1', language: 'fr', history: [{ role: 'user', text: 'Before' }] };
const tick = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check: () => unknown) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await tick();
  }
  assert.fail('never happened');
}
/** An answer the test gives when it wants: `asked` once the call waits for it. */
function held() {
  let give: (reply?: Reply) => void = () => {};
  const reply = new Promise<Reply | undefined>((resolve) => { give = resolve; });
  const door = { asked: false, release: (value?: Reply) => give(value), answer: () => { door.asked = true; return reply; } };
  return door;
}

/** A Timon 0.1.18 seen from its routes: events are pushed by the test. Any other route is unknown to it. */
function fakeTimon(over: Over = {}) {
  const seen: Seen[] = [];
  const events: Record<string, unknown>[] = [];
  const state = { ended: null as unknown, turn: { status: 'running', turn_active: true } as Record<string, unknown> };
  const timon: AskTimon = async (sent, method, path, body) => {
    seen.push({ method, path, body: (body ?? {}) as Record<string, unknown>, headers: sent });
    const answer = await over[`${method} ${path.split('?')[0]}`]?.(body);
    if (answer) return answer as Reply;
    if (path === CALLS) return { status: 201, json: { callId: 'c1', sdp: 'v=0 answer' } };
    if (path.startsWith(`${CALLS}/c1/events`)) {
      const after = Number(path.split('after=')[1]);
      await tick();
      return { status: 200, json: { events: events.filter((e) => Number(e.seq) > after), ended: state.ended } };
    }
    if (path === '/api/missions') return { status: 201, json: { mission_id: 'new-1' } };
    if (/^\/api\/agents\/[^/]+\/send$/.test(path)) return { status: 200, json: { ok: true } };
    if (/^\/api\/missions\/[^/]+\?view=status$/.test(path)) return { status: 200, json: state.turn };
    if (path.startsWith(`${CALLS}/c1`)) return { status: 204, json: {} };
    return { status: 404, json: {} };
  };
  const find = (method: string, path: string) => seen.filter((s) => s.method === method && s.path === path);
  return {
    timon, seen, state, find,
    ask: (id: string, request: string) => events.push({ seq: events.length + 1, type: 'delegation', id, request }),
    /** The one request there was. */
    only(method: string, path: string): Seen {
      const [first, ...others] = find(method, path);
      assert.ok(first && !others.length, `${method} ${path} once`);
      return first;
    },
  };
}
function make(t: TestContext, fake: ReturnType<typeof fakeTimon>, times = {}) {
  const calls = createCalls({ timon: fake.timon, times: { hold: 30, retry: 2, ...times } });
  t.after(() => calls.close());
  return calls;
}
async function live(calls: ReturnType<typeof createCalls>) {
  const { id } = calls.start('alice', headers, start);
  let view = await calls.read('alice', id, 0);
  while (view.state === 'opening') view = await calls.read('alice', id, view.revision);
  return view;
}

test('the phone gets the answer of the voice service, once, under its own identity', async (t) => {
  const fake = fakeTimon();
  const calls = make(t, fake);
  const opened = await live(calls);
  assert.equal(opened.state, 'live');
  assert.equal(opened.sdp, 'v=0 answer');
  assert.equal('sdp' in (await calls.read('alice', opened.id, opened.revision)), false);
  const { body } = fake.only('POST', CALLS);
  assert.equal(body.sdp, 'v=0 offer');
  assert.match(String(body.instructions), /French.*Tim/);
  assert.deepEqual(body.history, [{ role: 'user', text: 'Before' }, { role: 'assistant', text: '(Already handled in the chat.)' }]);
  assert.ok(fake.seen.every((s) => s.headers === headers));
});

test('a slow opening does not hold the phone', async (t) => {
  const door = held();
  const calls = make(t, fakeTimon({ [`POST ${CALLS}`]: door.answer }));
  const { id, state } = calls.start('alice', headers, start);
  assert.equal(state, 'opening');
  assert.equal((await calls.read('alice', id, 0)).state, 'opening');
  door.release();
  assert.equal((await calls.read('alice', id, 0)).state, 'live');
});

test('a spoken request goes to the conversation, then Timon reads the answer', async (t) => {
  const fake = fakeTimon();
  const calls = make(t, fake);
  const { id } = await live(calls);
  fake.ask('d1', ' Run the tests ');
  await until(() => fake.find('POST', `${CALLS}/c1/delegations`).length);
  const send = fake.only('POST', '/api/agents/m1/send').body;
  assert.equal(send.input, 'Run the tests');
  assert.ok(send.voiceContext);
  const { fallback, ...rest } = fake.only('POST', `${CALLS}/c1/delegations`).body;
  assert.deepEqual(rest, { delegationId: 'd1', missionId: 'm1', request: 'Run the tests' });
  assert.ok(fallback);
  assert.equal((await calls.read('alice', id, 0)).asked, 'Run the tests');
});

test('without a conversation, the first request opens it and the next one follows', async (t) => {
  const fake = fakeTimon();
  const calls = make(t, fake);
  const { id } = calls.start('alice', headers, { ...start, mission: undefined });
  fake.ask('d1', 'One');
  fake.ask('d2', 'Two');
  await until(() => fake.find('POST', `${CALLS}/c1/delegations`).length === 2);
  assert.equal(fake.find('POST', '/api/missions').length, 1);
  assert.equal(fake.only('POST', '/api/agents/new-1/send').body.input, 'Two');
  const view = await calls.read('alice', id, 0);
  assert.deepEqual([view.mission, view.requests], ['new-1', 2]);
});

test('a refused or empty request is said aloud and never sent twice', async (t) => {
  const fake = fakeTimon({ 'POST /api/agents/m1/send': () => ({ status: 409, json: {} }) });
  await live(make(t, fake));
  fake.ask('d1', 'Run the tests');
  fake.ask('d2', '  ');
  await until(() => fake.find('POST', `${CALLS}/c1/speech`).length === 2);
  assert.equal(fake.find('POST', '/api/agents/m1/send').length, 1);
  assert.equal(fake.find('POST', `${CALLS}/c1/delegations`).length, 0);
  assert.deepEqual(fake.find('POST', `${CALLS}/c1/speech`).map((s) => s.body.delegationId), ['d1', 'd2']);
});

test('a request passed on twice reaches the agent once, and the voice is told in silence', async (t) => {
  const fake = fakeTimon();
  await live(make(t, fake));
  fake.ask('d1', 'Run the tests.');
  fake.ask('d2', 'run  the tests');
  fake.ask('d3', 'Start the server');
  await until(() => fake.find('POST', `${CALLS}/c1/delegations`).length === 2);
  assert.deepEqual(fake.find('POST', '/api/agents/m1/send').map((s) => s.body.input), ['Run the tests.', 'Start the server']);
  assert.deepEqual(fake.find('POST', `${CALLS}/c1/delegations`).map((s) => s.body.delegationId), ['d1', 'd3']);
  assert.deepEqual(fake.find('POST', `${CALLS}/c1/speech`).map((s) => s.body.kind), ['note']);
});

test('a request really repeated goes through: once answered, or later', async (t) => {
  const answered = fakeTimon();
  await live(make(t, answered));
  answered.ask('d1', 'Next');
  await until(() => answered.find('POST', '/api/agents/m1/send').length === 1);
  answered.state.turn = { status: 'running', turn_active: false, turn_complete: true };
  answered.ask('d2', 'Next');
  await until(() => answered.find('POST', '/api/agents/m1/send').length === 2);

  const busy = fakeTimon();
  await live(make(t, busy, { twice: 20 }));
  busy.ask('d1', 'Next');
  await until(() => busy.find('POST', '/api/agents/m1/send').length === 1);
  await tick(40);
  busy.ask('d2', 'Next');
  await until(() => busy.find('POST', '/api/agents/m1/send').length === 2);
});

test('a lost answer to the registration is asked again, never the message', async (t) => {
  let tries = 0;
  const fake = fakeTimon({
    [`POST ${CALLS}/c1/delegations`]: () => { if (!tries++) throw new Error('daemon_timeout'); },
  });
  await live(make(t, fake));
  fake.ask('d1', 'Run the tests');
  await until(() => fake.find('POST', `${CALLS}/c1/delegations`).length === 2);
  await tick();
  assert.equal(fake.find('POST', '/api/agents/m1/send').length, 1);
  assert.equal(fake.find('POST', `${CALLS}/c1/speech`).length, 0);
});

test('an answer that may not be read is announced, without closing the request', async (t) => {
  const fake = fakeTimon({ [`POST ${CALLS}/c1/delegations`]: () => ({ status: 500, json: {} }) });
  await live(make(t, fake));
  fake.ask('d1', 'Run the tests');
  await until(() => fake.find('POST', `${CALLS}/c1/speech`).length === 1);
  assert.equal('delegationId' in fake.only('POST', `${CALLS}/c1/speech`).body, false);
});

test('hanging up, a new call and an absent phone all end the call in Timon', async (t) => {
  const fake = fakeTimon();
  const calls = make(t, fake, { idle: 60, sweep: 10 });
  const ended = () => fake.find('DELETE', `${CALLS}/c1`).length;
  const first = await live(calls);
  calls.stop('alice', first.id);
  assert.equal(ended(), 1);
  await live(calls);
  const third = await live(calls);
  assert.equal(ended(), 2);
  await until(() => ended() === 3);
  assert.equal((await calls.read('alice', third.id, 0)).state, 'ended');
});

test('a call hung up while it opens does not stay open in Timon', async (t) => {
  const door = held();
  const fake = fakeTimon({ [`POST ${CALLS}`]: door.answer });
  const calls = make(t, fake);
  const { id } = calls.start('alice', headers, start);
  await until(() => door.asked);
  calls.stop('alice', id);
  door.release();
  await until(() => fake.find('DELETE', `${CALLS}/c1`).length === 1);
});

test('the reason given by Timon reaches the phone, unknown ones do not', async (t) => {
  const limit = fakeTimon({ [`POST ${CALLS}`]: () => ({ status: 429, json: { code: 'gpt_live_codex_usage_limit' } }) });
  assert.equal((await live(make(t, limit))).error, 'gpt_live_codex_usage_limit');
  const other = fakeTimon({ [`POST ${CALLS}`]: () => ({ status: 500, json: { code: 'secret detail' } }) });
  assert.equal((await live(make(t, other))).error, 'call_failed');
  const thrown = fakeTimon({ [`POST ${CALLS}`]: () => { throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }); } });
  assert.equal((await live(make(t, thrown))).error, 'call_failed');
  const cut = fakeTimon();
  const calls = make(t, cut);
  let last = await live(calls);
  cut.state.ended = { error: { code: 'gpt_live_codex_max_duration' } };
  while (last.state !== 'ended') last = await calls.read('alice', last.id, last.revision);
  assert.equal(last.error, 'gpt_live_codex_max_duration');
});

test('status names what is missing on the computer', async (t) => {
  const status = (enabled: Reply, codex?: Reply) => make(t, fakeTimon({
    'GET /api/gpt-live/status': () => enabled, 'GET /api/gpt-live/codex/status': () => codex,
  })).status(headers);
  const on = { status: 200, json: { enabled: true } };
  assert.deepEqual(await status(on, { status: 200, json: { state: 'ready' } }), { ready: true, reason: null });
  assert.equal((await status(on, { status: 200, json: { state: 'signed_out' } })).reason, 'gpt_live_codex_signed_out');
  assert.equal((await status(on, { status: 200, json: { state: 'constructor' } })).reason, 'call_failed');
  assert.equal((await status({ status: 200, json: { enabled: false } })).reason, 'gpt_live_disabled');
  assert.equal((await status({ status: 404, json: {} })).reason, 'timon_unsupported');
});

test('a call belongs to its account, a bad request opens nothing', async (t) => {
  const calls = make(t, fakeTimon());
  const { id } = await live(calls);
  await assert.rejects(calls.read('bob', id, 0), { code: 'call_not_found' });
  assert.throws(() => calls.stop('bob', id), { code: 'call_not_found' });
  const patches = [
    { sdp: '' }, { agent: '../x' }, { mission: 'a/b' }, { language: 'xx' }, { replace: 'yes' },
    { history: [{ role: 'system', text: 'x' }] }, { history: [null] }, { history: 'x' },
  ];
  for (const patch of patches) assert.throws(() => calls.start('alice', headers, { ...start, ...patch }), { code: 'call_invalid' });
  assert.throws(() => calls.start('alice', headers, undefined), { code: 'call_invalid' });
});

/** The routes on a real server, which also plays the daemon they call back. */
async function served(t: TestContext) {
  const who = { id: 'alice' as string | null, kind: 'person' as 'person' | 'mission' };
  const seen: { path: string; authorization?: string; cookie?: string }[] = [];
  const router = express.Router();
  const app = express();
  app.use('/api/plugins/timon-remote-phone', express.json(), router);
  app.use((req, res) => {
    const { authorization, cookie } = req.headers;
    seen.push({ path: req.url, authorization, cookie });
    if (req.url === '/api/gpt-live/status') return void res.json({ enabled: false });
    res.status(404).end();
  });
  const server = createServer(app).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const user = () => (who.id ? { id: who.id, email: '', name: '', is_superadmin: false } : undefined);
  const calls = registerCalls(router, { user, caller: () => ({ kind: who.kind }) }, port);
  t.after(() => { calls.close(); server.close(); });
  const call = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/plugins/timon-remote-phone/voice/calls${path}`, init);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  return { who, seen, call };
}

test('the routes answer a signed-in person only, and ask Timon with the identity of the request', async (t) => {
  const { who, seen, call } = await served(t);
  const bearer = `Bearer tdev_${'a'.repeat(30)}`;
  const phone = { headers: { authorization: bearer, 'content-type': 'application/json' } };
  for (const [id, kind] of [[null, 'person'], ['alice', 'mission']] as const) {
    Object.assign(who, { id, kind });
    for (const [path, method] of [['/status', 'GET'], ['', 'POST'], ['/x', 'GET'], ['/x/end', 'POST']] as const)
      assert.deepEqual(await call(path, { ...phone, method }), { status: 403, body: { error: 'person_required' } });
  }
  Object.assign(who, { id: 'alice', kind: 'person' });
  assert.deepEqual(await call('/status'), { status: 403, body: { error: 'session_required' } });
  assert.equal(seen.length, 0);
  assert.deepEqual(await call('/status', phone), { status: 200, body: { ready: false, reason: 'gpt_live_disabled' } });
  assert.deepEqual(seen.map((s) => [s.authorization, s.cookie]), [[bearer, undefined], [bearer, undefined]]);

  assert.deepEqual(await call('', { ...phone, method: 'POST', body: '{}' }), { status: 400, body: { error: 'call_invalid' } });
  const started = await call('', { ...phone, method: 'POST', body: JSON.stringify(start) });
  assert.equal(started.status, 202);
  assert.equal(started.body.state, 'opening');
  assert.deepEqual(await call(`/${String(started.body.id)}/end`, { ...phone, method: 'POST' }), { status: 200, body: { ok: true } });
  assert.equal((await call(`/${String(started.body.id)}?after=0`, phone)).body.state, 'ended');
  who.id = 'bob';
  assert.deepEqual(await call(`/${String(started.body.id)}`, phone), { status: 404, body: { error: 'call_not_found' } });
});

test('the relay lets through these routes only, never the voice routes of Timon', () => {
  const base = '/api/plugins/timon-remote-phone/voice/calls';
  const id = '/12345678-1234-1234-1234-123456789012';
  for (const [method, path] of [['GET', '/status'], ['GET', `${id}?after=2`], ['POST', ''], ['POST', `${id}/end`]] as const)
    assert.equal(isAllowed(method, base + path, 'phone'), true, method + path);
  for (const [method, path] of [['GET', ''], ['POST', id], ['POST', `${id}/other`], ['DELETE', id]] as const)
    assert.equal(isAllowed(method, base + path, 'phone'), false, method + path);
  assert.equal(isAllowed('POST', CALLS, 'phone'), false);
});
