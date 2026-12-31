/**
 * The same calls as in `mobile-app-calls.test.ts`, on the Timon that follows 0.1.18: the `call`
 * plugin keeps the call, `gpt-live` is its voice, and no read is held.
 */
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createCalls, type AskTimon } from '../../../plugins/mobile-app/src/host/calls.js';

type Json = Record<string, unknown>;
type Reply = { status: number; json: Json };
type Over = Record<string, (body: Json) => unknown>;
type Live = {
  id: string; mission: unknown; ended: unknown; session: { ended: unknown } | null;
  events: Json[]; delegations: Json[]; pending: Map<string, Json>;
};

const ENGINE = '/api/plugins/gpt-live';
const VOICE = { pluginId: 'gpt-live', engineId: 'gpt-live' };
const headers = { authorization: 'Bearer tdev_test' };
const start = { sdp: 'v=0 offer', agent: 'main', name: 'Tim', mission: 'm1', language: 'fr', history: [] };
const pause = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check: () => unknown) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await pause();
  }
  assert.fail('never happened');
}
const reply = (status: number, json: Json = {}): Reply => ({ status, json });
const only = (body: Json, ...keys: string[]) => Object.keys(body).every((key) => keys.includes(key));
/** An answer the test gives when it wants: `asked` once the call waits for it. */
function held() {
  let give: (value?: Reply) => void = () => {};
  const answer = new Promise<Reply | undefined>((resolve) => { give = resolve; });
  const door = { asked: false, release: (value?: Reply) => give(value), answer: () => { door.asked = true; return answer; } };
  return door;
}

/** That Timon seen from its routes, with the rules of its two plugins. `aloud` is all the person hears. */
function fakeTimon(over: Over = {}) {
  const seen: { method: string; path: string; body: Json; headers: unknown }[] = [];
  const aloud: unknown[] = [];
  const calls = new Map<string, Live>();
  const state = {
    engineSpeaks: true,
    gptLive: { enabled: true, state: 'ready' },
    turn: { status: 'running', turn_active: true } as Json,
  };
  let live: Live | null = null;
  const push = (list: Json[], event: Json) => void list.push({ seq: list.length + 1, ...event });
  const end = (call: Live, reason: string) => {
    if (call.ended) return;
    call.ended = reason;
    if (live === call) live = null;
  };
  const since = (list: Json[], path: string) => list.filter((e) => Number(e.seq) > Number(path.split('after=')[1]));
  const begin = (body: Json) => {
    const engine = body.engine as Json | undefined;
    if (!only(body, 'engine', 'missionId', 'replace') || engine?.engineId !== 'gpt-live') return reply(400, { code: 'call_invalid' });
    if (live && !body.replace) return reply(409, { code: 'call_in_progress' });
    if (live) end(live, 'replaced');
    live = { id: `c${calls.size + 1}`, mission: body.missionId, events: [], delegations: [], pending: new Map(), session: null, ended: null };
    calls.set(live.id, live);
    return reply(201, { callId: live.id });
  };
  const route: Record<string, (body: Json) => Reply> = {
    'GET /api/call/status': () => reply(200, { engine: VOICE }),
    [`GET ${ENGINE}/status`]: () => reply(200, { ...state.gptLive, required: '0.179.0', pace: 'normal' }),
    'POST /api/call': begin,
    'POST /api/missions': () => reply(201, { mission_id: 'new-1' }),
    'POST /api/agents/m1/send': () => reply(200, { ok: true }),
    'POST /api/agents/new-1/send': () => reply(200, { ok: true }),
    'GET /api/missions/m1': () => reply(200, state.turn),
  };
  const onCall = (call: Live, method: string, rest: string, body: Json, path: string) => {
    if (method === 'GET' && rest === '/events') return reply(200, { events: since(call.events, path), ended: call.ended });
    if (method === 'DELETE' && !rest) {
      end(call, 'hung-up');
      return reply(204);
    }
    if (method !== 'POST' || rest !== '/requests' || call.ended) return reply(404, { code: 'call_not_found' });
    if (!only(body, 'requestId', 'missionId', 'text', 'fallback', 'askedMsAgo') || !Number.isInteger(body.askedMsAgo)) return reply(400, { code: 'call_invalid' });
    call.mission = body.missionId;
    call.pending.set(String(body.requestId), body);
    return reply(204);
  };
  const onSession = (call: Live | undefined, method: string, rest: string, body: Json, path: string) => {
    // Its owner is only known while the call goes on.
    if (!call || call.ended) return reply(404, { code: 'gpt_live_codex_call_not_found' });
    if (method === 'POST' && !rest) {
      call.session = { ended: null };
      return reply(201, { sdp: 'v=0 answer' });
    }
    if (!call.session) return reply(404, { code: 'gpt_live_codex_call_not_found' });
    if (method === 'GET' && rest === '/events') return reply(200, { events: since(call.delegations, path), ended: call.session.ended });
    if (method !== 'POST' || rest !== '/say' || !only(body, 'text', 'kind') || !['answer', 'note', 'notice'].includes(String(body.kind))) return reply(400);
    aloud.push(body.text);
    return reply(204);
  };
  const timon: AskTimon = async (sent, method, path, sentBody) => {
    const body = (sentBody ?? {}) as Json;
    seen.push({ method, path, body, headers: sent });
    const bare = path.split('?')[0] ?? '';
    const key = `${method} ${bare}`;
    const answer = await over[key]?.(body);
    if (answer) return answer as Reply;
    const known = route[key];
    if (known) return known(body);
    const [, session, id = '', rest = ''] = /^(\/api\/call|\/api\/plugins\/gpt-live\/calls)\/([^/]+)(.*)$/.exec(bare) ?? [];
    const call = calls.get(id);
    if (session === ENGINE + '/calls') return onSession(call, method, rest, body, path);
    return call ? onCall(call, method, rest, body, path) : reply(404, id ? { code: 'call_not_found' } : {});
  };
  const current = (): Live => live ?? assert.fail('no call');
  return {
    timon, seen, aloud, state,
    get live() { return live; },
    /** The call in progress; fails without one. */
    get call() { return current(); },
    /** `cut`: what the service passed on, `request`: the same completed by Timon with what came before a pause. */
    ask: (id: string, request: string, cut = request) => push(current().delegations, { type: 'delegation', id, request, cut }),
    /** The agent ends a turn: Timon answers the oldest request, or tells it as a note. */
    turn(text: string) {
      const call = current();
      const [id] = call.pending.keys();
      if (id) call.pending.delete(id);
      if (state.engineSpeaks) aloud.push(text);
      push(call.events, { type: 'utterance', utterance: { id: id ?? 'note-1', kind: id ? 'answer' : 'note', text }, said: state.engineSpeaks });
    },
    tell: (event: Json) => push(current().events, event),
    /** The person calls from the computer. */
    elsewhere: () => begin({ engine: VOICE, replace: true }),
    find: (method: string, path: string) => seen.filter((s) => s.method === method && s.path.split('?')[0] === path),
  };
}
type Fake = ReturnType<typeof fakeTimon>;
type Calls = ReturnType<typeof createCalls>;
function make(t: TestContext, fake: Fake, times = {}): Calls {
  const calls = createCalls({ timon: fake.timon, times: { hold: 30, retry: 2, poll: 2, beat: 4, ...times } });
  t.after(() => calls.close());
  return calls;
}
async function settled(calls: Calls, body: Json = start) {
  const { id } = calls.start('alice', headers, body);
  let view = await calls.read('alice', id, 0);
  while (view.state === 'opening') view = await calls.read('alice', id, view.revision);
  return view;
}
async function ended(calls: Calls, { id }: { id: string }) {
  let view = await calls.read('alice', id, -1);
  while (view.state !== 'ended') view = await calls.read('alice', id, view.revision);
  return view.error;
}

test('the call opens in two steps, under the identity of the phone, and hangs up in one', async (t) => {
  const fake = fakeTimon();
  const calls = make(t, fake);
  const view = await settled(calls);
  assert.equal(view.state, 'live');
  assert.equal(view.sdp, 'v=0 answer');
  assert.deepEqual(fake.find('POST', '/api/call').map((s) => s.body), [{ engine: VOICE, missionId: 'm1' }]);
  const [body = {}] = fake.find('POST', `${ENGINE}/calls/c1`).map((s) => s.body);
  assert.deepEqual(Object.keys(body).sort(), ['history', 'instructions', 'sdp']);
  assert.match(String(body.instructions), /French[^]*- Agent: Tim\n/);
  assert.ok(fake.seen.every((s) => s.headers === headers));
  assert.ok(fake.seen.every((s) => !s.path.startsWith('/api/gpt-live')));
  calls.stop('alice', view.id);
  await until(() => fake.live === null);
  assert.equal(fake.find('DELETE', '/api/call/c1').length, 1);
});

test('an answer is read aloud once, whether Timon could say it or not', async (t) => {
  const fake = fakeTimon();
  await settled(make(t, fake));
  fake.ask('d1', ' Run the tests ');
  await until(() => fake.call.pending.size === 1);
  const { requestId, missionId, text, fallback, askedMsAgo } = fake.call.pending.get('d1') ?? {};
  assert.deepEqual([requestId, missionId, text], ['d1', 'm1', 'Run the tests']);
  assert.ok(fallback && Number(askedMsAgo) < 1000);
  fake.turn('All green.');
  await pause(30);
  assert.deepEqual(fake.aloud, ['All green.']);

  fake.state.engineSpeaks = false;
  fake.ask('d2', 'And the server?');
  await until(() => fake.call.pending.size === 1);
  fake.turn('It runs.');
  fake.turn('A task is done.');
  await until(() => fake.aloud.length === 3);
  await pause(30);
  assert.deepEqual(fake.aloud, ['All green.', 'It runs.', 'A task is done.']);
});

test('an answer told while the voice opens waits for it', async (t) => {
  const door = held();
  const fake = fakeTimon({ [`POST ${ENGINE}/calls/c1`]: door.answer });
  const opening = settled(make(t, fake));
  await until(() => door.asked);
  fake.state.engineSpeaks = false;
  fake.turn('Already done.');
  await pause(20);
  assert.deepEqual(fake.aloud, []);
  // Read all along: Timon ends a call nobody asks about, and a voice can be slow to open.
  assert.ok(fake.find('GET', '/api/call/c1/events').length > 1);
  door.release();
  assert.equal((await opening).state, 'live');
  await until(() => fake.aloud.length === 1);
});

test('cards, news and pages of the computer are left there', async (t) => {
  const fake = fakeTimon();
  await settled(make(t, fake));
  const before = fake.live;
  fake.tell({ type: 'cards', screen: true });
  fake.tell({ type: 'news' });
  fake.tell({ type: 'page', ask: null, path: '/board', params: {} });
  await pause(30);
  assert.equal(fake.live, before);
  assert.deepEqual(fake.aloud, []);
  assert.equal(fake.find('POST', '/api/call/c1/news').length, 0);
});

test('without a conversation, the first request opens it and Timon follows it', async (t) => {
  const fake = fakeTimon();
  const calls = make(t, fake);
  const { id } = await settled(calls, { ...start, mission: undefined });
  assert.deepEqual(fake.find('POST', '/api/call').map((s) => 'missionId' in s.body), [false]);
  fake.ask('d1', 'One');
  fake.ask('d2', 'Two');
  await until(() => fake.call.pending.size === 2);
  assert.equal(fake.find('POST', '/api/missions').length, 1);
  assert.deepEqual(fake.find('POST', '/api/agents/new-1/send').map((s) => s.body.input), ['Two']);
  assert.equal((await calls.read('alice', id, -1)).mission, 'new-1');
});

test('a request passed on twice reaches the agent once and is answered once', async (t) => {
  const fake = fakeTimon();
  await settled(make(t, fake));
  fake.ask('d1', 'Run the tests.');
  await until(() => fake.call.pending.size === 1);
  fake.ask('d2', 'Run the tests');
  await until(() => fake.find('GET', '/api/missions/m1').length === 1);
  fake.turn('All green.');
  await pause(30);
  assert.equal(fake.find('POST', '/api/agents/m1/send').length, 1);
  assert.equal(fake.find('POST', '/api/call/c1/requests').length, 1);
  assert.deepEqual(fake.aloud, ['All green.']);
  // The agent is done: the same words are a new request.
  fake.state.turn = { status: 'running', turn_active: false, turn_complete: true };
  fake.ask('d3', 'Run the tests');
  await until(() => fake.find('POST', '/api/agents/m1/send').length === 2);
});

test('a request completed by Timon is recognised when only its cut comes back', async (t) => {
  const fake = fakeTimon();
  await settled(make(t, fake));
  fake.ask('d1', 'On the Timon project. Run the tests.', 'Run the tests.');
  await until(() => fake.call.pending.size === 1);
  fake.ask('d2', 'Run the tests.');
  // The same end after another beginning is another request.
  fake.ask('d3', 'On the Kiwi project. Run the tests.', 'Run the tests.');
  await until(() => fake.call.pending.size === 2);
  assert.deepEqual(
    fake.find('POST', '/api/agents/m1/send').map((s) => s.body.input),
    ['On the Timon project. Run the tests.', 'On the Kiwi project. Run the tests.'],
  );
  assert.deepEqual([...fake.call.pending.keys()], ['d1', 'd3']);
});

test('a second call needs the agreement of the person', async (t) => {
  const fake = fakeTimon();
  const calls = make(t, fake);
  fake.elsewhere();
  assert.equal((await settled(calls)).error, 'call_in_progress');
  assert.equal(fake.call.id, 'c1');
  const mine = await settled(calls, { ...start, replace: true });
  assert.equal(mine.state, 'live');
  assert.equal(fake.call.id, 'c2');
  // The same between two phones of the person, and from the computer.
  assert.equal((await settled(calls)).error, 'call_in_progress');
  const other = await settled(calls, { ...start, replace: true });
  assert.equal(await ended(calls, mine), 'call_replaced');
  assert.equal(fake.call.id, 'c3');
  fake.elsewhere();
  assert.equal(await ended(calls, other), 'call_replaced');
  assert.equal(fake.call.id, 'c4');
});

test('a call just hung up does not stand in the way of the next one', async (t) => {
  const calls = make(t, fakeTimon({ 'DELETE /api/call/c1': async () => { await pause(20); } }));
  calls.stop('alice', (await settled(calls)).id);
  assert.equal((await settled(calls)).state, 'live');

  const door = held();
  const opening = fakeTimon({ 'POST /api/call': () => (door.asked ? undefined : door.answer()) });
  const others = make(t, opening);
  const first = others.start('alice', headers, start);
  await until(() => door.asked);
  others.stop('alice', first.id);
  const next = settled(others);
  door.release();
  assert.equal((await next).state, 'live');
  assert.equal(opening.call.id, 'c2');
});

test('a call taken over while it opens says so, and a refused voice leaves nothing open', async (t) => {
  const door = held();
  const cut = fakeTimon({ [`POST ${ENGINE}/calls/c1`]: door.answer });
  const taken = settled(make(t, cut, { beat: 10_000 }));
  await until(() => door.asked);
  cut.elsewhere();
  door.release(reply(502, { code: 'gpt_live_codex_failed' }));
  assert.equal((await taken).error, 'call_replaced');

  const limit = fakeTimon({ [`POST ${ENGINE}/calls/c1`]: () => reply(429, { code: 'gpt_live_codex_usage_limit' }) });
  assert.equal((await settled(make(t, limit))).error, 'gpt_live_codex_usage_limit');
  await until(() => limit.live === null);
});

test('every end and refusal of that Timon has a reason for the phone', async (t) => {
  const refused = async (key: string, status: number, code?: string) =>
    (await settled(make(t, fakeTimon({ [key]: () => reply(status, { code }) })))).error;
  assert.equal(await refused('POST /api/call', 404, 'mission_not_found'), 'mission_not_found');
  assert.equal(await refused('POST /api/call', 404, 'module_unavailable'), 'voice_plugin_off');
  assert.equal(await refused('POST /api/call', 500, 'call_failed'), 'call_failed');
  assert.equal(await refused(`POST ${ENGINE}/calls/c1`, 404), 'voice_plugin_off');
  assert.equal(await refused(`POST ${ENGINE}/calls/c1`, 404, 'module_unavailable'), 'voice_plugin_off');
  assert.equal(await refused(`POST ${ENGINE}/calls/c1`, 409, 'gpt_live_codex_account_unavailable'), 'gpt_live_codex_account_unavailable');

  const ends = [['hung-up', null], ['expired', 'gpt_live_codex_expired'], ['stopped', 'gpt_live_codex_stopped'], ['new one', 'call_failed']] as const;
  for (const [reason, code] of ends) {
    const fake = fakeTimon();
    const calls = make(t, fake);
    const view = await settled(calls);
    fake.call.ended = reason;
    assert.equal(await ended(calls, view), code);
  }
  for (const error of [{ code: 'gpt_live_codex_closed' }, null]) {
    const fake = fakeTimon();
    const calls = make(t, fake);
    const view = await settled(calls);
    fake.call.session = { ended: { error } };
    assert.equal(await ended(calls, view), error?.code ?? null);
    // The voice is gone, the call is not: Timon must hear it is over.
    await until(() => fake.live === null);
  }
  const reloaded = fakeTimon();
  const calls = make(t, reloaded);
  const view = await settled(calls);
  reloaded.call.session = null;
  assert.equal(await ended(calls, view), 'gpt_live_codex_call_not_found');
});

test('a plugin turned off during a call is named to the phone', async (t) => {
  const CALL = 'GET /api/call/c1/events';
  const SESSION = `GET ${ENGINE}/calls/c1/events`;
  const absent = reply(404, { code: 'module_unavailable' });
  const bare = reply(404);
  for (const answers of [[[CALL, absent], [SESSION, bare]], [[SESSION, absent]], [[SESSION, bare]], [[CALL, absent]]] as [string, Reply][][]) {
    let off = false;
    const calls = make(t, fakeTimon(Object.fromEntries(answers.map(([key, answer]) => [key, () => off && answer]))));
    const view = await settled(calls);
    off = true;
    assert.equal(await ended(calls, view), 'voice_plugin_off');
  }
});

test('a daemon that hiccups loses no request, one that is gone ends the call', async (t) => {
  let down = false;
  const fake = fakeTimon({ 'GET /api/call/c1/events': () => down && reply(500) });
  const calls = make(t, fake, { retry: 10 });
  const view = await settled(calls);
  down = true;
  fake.ask('d1', 'Run the tests');
  await until(() => fake.find('POST', '/api/agents/m1/send').length === 1);
  down = false;
  await pause(60);
  assert.equal((await calls.read('alice', view.id, -1)).state, 'live');
  down = true;
  assert.equal(await ended(calls, view), 'call_failed');
});

test('status names what is missing on that computer', async (t) => {
  const status = (gptLive: Partial<Fake['state']['gptLive']>, over?: Over) => {
    const fake = fakeTimon(over);
    Object.assign(fake.state.gptLive, gptLive);
    return make(t, fake).status(headers);
  };
  assert.deepEqual(await status({}), { ready: true, reason: null });
  assert.equal((await status({ enabled: false })).reason, 'gpt_live_disabled');
  assert.equal((await status({ state: 'cli_outdated' })).reason, 'gpt_live_codex_cli_outdated');
  const off = {
    'GET /api/call/status': () => reply(404, { code: 'module_unavailable' }),
    [`GET ${ENGINE}/status`]: () => reply(404),
  };
  assert.equal((await status({}, off)).reason, 'voice_plugin_off');
});
