/**
 * `/api/live/*`: an anonymous caller is refused on every route, a token
 * (daemon, mission) is refused too, nothing opens while the setting is off,
 * and one account never reaches another's call. Isolated TIMON_HOME, witness
 * on 127.0.0.1:0, the read-only inspector against a temporary folder.
 */
import { createTestAccount } from '../../../tests/helpers/accounts.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-live-routes-'));
await import('../../../tests/helpers/paid-license.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes: registerUserRoutes } = await import('../users/routes.js');
const { registerRoutes, LIVE_SETTING } = await import('./routes.js');
const { RealtimeFailure } = await import('./realtime.js');
const { LiveLedger } = await import('./ledger.js');
const { LiveService } = await import('./service.js');
const { inspectExecutor } = await import('./executor.js');
const { setSetting } = await import('../../settings.js');
const { SESSION_COOKIE } = await import('../../users/session.js');
const { db, dbApi } = await import('../../db.js');
const { hashPassword } = await import('../../users/password.js');
const { settingBool } = await import('../../settings.js');

const TOKEN = 'witness-daemon-token';
const folder = mkdtempSync(join(tmpdir(), 'timon-live-project-'));
const ledger = new LiveLedger({ db, enabled: () => settingBool(LIVE_SETTING), canAccess: (_user, project) => project === 'atlas' });
const service = new LiveService(ledger, inspectExecutor({ projectDir: () => folder, agentInProject: () => true }));

const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: true }));
app.use(express.json());
registerUserRoutes(app, { setupPolicy: 'free' });
let launchAllowed = true;
// The dialogue model's stand-in: records what it was shown, answers what the test sets.
let modelAnswer: () => Promise<string> = async () => 'LIVE_REPLY {"say": "Hello.", "work": null}';
let writeText: ((soFar: string) => void) | null = null;
const shown: string[] = [];
let providerReady = false;
// The held dialogue models, as the routes start and end them.
const warmed: string[] = [];
const ended: string[] = [];
const voice = { preferred: 'chatgpt-voice', localOnly: false, ready: true, fail: false, opened: [] as string[], ended: [] as string[] };
registerRoutes(app, service, () => settingBool(LIVE_SETTING), {
  mayLaunch: () => launchAllowed,
  warmDialogue: (callId) => { warmed.push(callId); },
  endDialogue: (callId) => { ended.push(callId); },
  think: async (system, user, _callId, onText) => { shown.push(`${system}\n${user}`); writeText = onText ?? null; return modelAnswer(); },
  dialogueReady: async () => providerReady,
  engineRule: () => ({ preferred: voice.preferred, localOnly: voice.localOnly, nearVoice: true }),
  endVoice: (id) => { voice.ended.push(id); },
  realtime: {
    ready: () => voice.ready,
    open: async (id) => { if (voice.fail) throw new RealtimeFailure('sign-in'); voice.opened.push(id); return 'ANSWER'; },
    say: async (id) => voice.opened.includes(id),
  },
  targets: () => [{ project: 'atlas', agents: ['lea', 'paul'] }],
  kinds: ['test-report', 'doc-review'],
});

const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const { port } = server.address() as AddressInfo;
const base = `http://127.0.0.1:${port}`;
test.after(() => { server.close(); });

async function call(method: string, path: string, opts: { body?: unknown; cookie?: string; bearer?: string } = {}) {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.cookie) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(opts.cookie)}`;
  if (opts.bearer) headers.authorization = `Bearer ${opts.bearer}`;
  const res = await fetch(`${base}${path}`, { method, headers, ...(opts.body === undefined ? {} : { body: JSON.stringify(opts.body) }) });
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) as Record<string, unknown> : null, res };
}

function sessionCookie(res: Response): string {
  const line = res.headers.getSetCookie().find((l) => l.startsWith(`${SESSION_COOKIE}=`));
  assert.ok(line);
  return decodeURIComponent(line.split(';')[0]!.slice(SESSION_COOKIE.length + 1));
}

const setup = await call('POST', '/api/auth/setup', { body: { email: 'admin@example.com', name: 'Admin', password: 'admin-secret' } });
assert.equal(setup.status, 201);
const admin = sessionCookie(setup.res);

const OPEN = { deviceId: 'device-1', engine: { id: 'simulation' } };
const ROUTES: Array<[string, string, unknown?]> = [
  ['GET', '/api/live/status'],
  ['GET', '/api/live/thread'],
  ['DELETE', '/api/live/thread'],
  ['POST', '/api/live/calls', OPEN],
  ['GET', '/api/live/calls/lcall_x'],
  ['POST', '/api/live/calls/lcall_x/close', { mode: 'hangup' }],
  ['POST', '/api/live/calls/lcall_x/finish', {}],
  ['POST', '/api/live/calls/lcall_x/turns', { turnId: 'u1', role: 'user', text: 'hi' }],
  ['DELETE', '/api/live/calls/lcall_x/turns/u1'],
  ['POST', '/api/live/calls/lcall_x/proposals', {}],
  ['POST', '/api/live/calls/lcall_x/jobs/ljob_x/policy', { policy: 'never', announceHere: false }],
  ['POST', '/api/live/jobs/stop', { jobIds: ['ljob_x'] }],
  ['POST', '/api/live/calls/lcall_x/announcements/next', { userSpeaking: false, playerBusy: false }],
  ['POST', '/api/live/calls/lcall_x/announcements/lann_x/confirm', {}],
  ['POST', '/api/live/calls/lcall_x/think', { turnId: 'u1', text: 'hi' }],
  ['POST', '/api/live/calls/lcall_x/realtime', { sdp: 'v=0' }],
  ['POST', '/api/live/calls/lcall_x/realtime/say', { kind: 'speech', text: 'hi' }],
];

test('an anonymous caller is refused on every route', async () => {
  for (const [method, path, body] of ROUTES) {
    assert.equal((await call(method, path, { body })).status, 401, `${method} ${path}`);
  }
});

test('the daemon token is refused on every route: a call is a person speaking', async () => {
  for (const [method, path, body] of ROUTES) {
    const res = await call(method, path, { body, bearer: TOKEN });
    assert.equal(res.status, 403, `${method} ${path}`);
    assert.equal(res.json?.code, 'live_person_only');
  }
});

test('nothing opens while Live is off; the status says so', async () => {
  const status = await call('GET', '/api/live/status', { cookie: admin });
  assert.equal(status.json?.enabled, false);
  // A dialogue step wired with no provider behind it is not offered.
  assert.equal(status.json?.dialogue, false);
  providerReady = true;
  assert.equal((await call('GET', '/api/live/status', { cookie: admin })).json?.dialogue, true);
  const off = await call('POST', '/api/live/calls', { cookie: admin, body: OPEN });
  assert.equal(off.status, 409);
  assert.equal(off.json?.code, 'live_disabled');
});

test('strict local mode refuses a remote engine and names it', async () => {
  assert.deepEqual(setSetting(LIVE_SETTING, '1'), { ok: true });
  const res = await call('POST', '/api/live/calls', { cookie: admin, body: { ...OPEN, engine: { id: 'gpt-live' }, strictLocal: true } });
  assert.equal(res.status, 409);
  assert.equal(res.json?.code, 'live_not_local');
  assert.deepEqual(res.json?.params, { blockers: 'gpt-live' });
});

test('a call, a turn and a proposal; another account reaches none of it', async () => {
  assert.deepEqual(setSetting(LIVE_SETTING, '1'), { ok: true });
  const opened = await call('POST', '/api/live/calls', { cookie: admin, body: OPEN });
  assert.equal(opened.status, 201);
  const callId = (opened.json?.call as { id: string }).id;
  assert.equal((await call('POST', `/api/live/calls/${callId}/turns`, { cookie: admin, body: { turnId: 'u1', role: 'user', text: 'On Atlas, read the report.' } })).status, 201);
  const proposal = { proposalKey: 'D42', turnId: 'u1', project: 'atlas', jobs: [{ key: 'T1', agent: 'lea', kind: 'test-report', action: 'Read the report.', source: 'report.json', announce: 'on_failure' }] };
  const reserved = await call('POST', `/api/live/calls/${callId}/proposals`, { cookie: admin, body: proposal });
  assert.equal(reserved.status, 201);
  assert.equal((reserved.json?.jobs as unknown[]).length, 1);
  const again = await call('POST', `/api/live/calls/${callId}/proposals`, { cookie: admin, body: proposal });
  assert.equal(again.json?.replayed, true);
  assert.equal((await call('POST', `/api/live/calls/${callId}/proposals`, { cookie: admin, body: { ...proposal, jobs: [] } })).status, 400);
  launchAllowed = false;
  const denied = await call('POST', `/api/live/calls/${callId}/proposals`, { cookie: admin, body: { ...proposal, proposalKey: 'D43' } });
  assert.equal(denied.status, 403);
  assert.equal(denied.json?.code, 'live_launch_denied');
  launchAllowed = true;

  createTestAccount(dbApi, { email: 'ada@example.com', name: 'Ada', passwordHash: await hashPassword('ada-secret'), isSuperadmin: false });
  const login = await call('POST', '/api/auth/login', { body: { email: 'ada@example.com', password: 'ada-secret' } });
  assert.equal(login.status, 200);
  const ada = sessionCookie(login.res);
  assert.equal((await call('GET', `/api/live/calls/${callId}`, { cookie: ada })).status, 404);
  assert.equal((await call('POST', `/api/live/calls/${callId}/close`, { cookie: ada, body: { mode: 'abandon' } })).status, 404);
  const thread = await call('GET', '/api/live/thread', { cookie: ada });
  assert.deepEqual(thread.json, { messages: [], jobs: [] });
  // Her refusals change nothing for the owner.
  const mine = await call('GET', `/api/live/calls/${callId}`, { cookie: admin });
  assert.equal((mine.json?.call as { status: string }).status, 'open');
});

test('the dialogue answers the owner only, with only what the account may launch, and never guesses', async () => {
  assert.deepEqual(setSetting(LIVE_SETTING, '1'), { ok: true });
  const opened = await call('POST', '/api/live/calls', { cookie: admin, body: { deviceId: 'device-2', engine: { id: 'chain', parts: { stt: 'sherpa-local', dialogue: 'timon-dialogue', tts: 'piper' } } } });
  assert.equal(opened.status, 201);
  const callId = (opened.json?.call as { id: string }).id;
  const say = { turnId: 'u9', text: 'On Atlas, ask Lea to read the latest report.' };

  modelAnswer = async () => 'Thinking…\nLIVE_REPLY {"say": "Lea reads it.", "work": {"project": "atlas", "jobs": [{"agent": "lea", "kind": "test-report", "action": "Read the report.", "source": "reports/latest.json", "announce": "on_failure"}]}}';
  const ok = await call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body: say });
  assert.equal(ok.status, 200);
  assert.equal(ok.json?.say, 'Lea reads it.');
  assert.equal((ok.json?.work as { project: string }).project, 'atlas');
  assert.match(shown.at(-1) ?? '', /- atlas: lea, paul/);
  assert.match(shown.at(-1) ?? '', /ask Lea to read the latest report/);

  modelAnswer = async () => 'I would start the tests now.';
  const unreadable = await call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body: say });
  assert.equal(unreadable.status, 502);
  assert.equal(unreadable.json?.code, 'live_dialogue_unreadable');

  modelAnswer = async () => { throw new Error('provider down'); };
  assert.equal((await call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body: say })).json?.code, 'live_dialogue_failed');

  // One answer at a time per call: a second turn while the first is thought about waits its turn.
  let release: (v: string) => void = () => {};
  modelAnswer = () => new Promise<string>((r) => { release = r; });
  const first = call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body: say });
  await new Promise((r) => setTimeout(r, 50));
  const busy = await call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body: say });
  assert.equal(busy.json?.code, 'live_dialogue_busy');
  release('LIVE_REPLY {"say": "Done.", "work": null}');
  assert.equal((await first).status, 200);

  // A window that asks for it gets the first sentence, then the whole reply, on two lines.
  const start = 'LIVE_REPLY {"standby": false, "wait": false, "say": "Lea reads it now. ';
  const lines = async (body: object): Promise<unknown[]> => {
    const res = await fetch(`${base}/api/live/calls/${callId}/think`, { method: 'POST', headers: { cookie: `${SESSION_COOKIE}=${encodeURIComponent(admin)}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return (await res.text()).trim().split('\n').map((l) => JSON.parse(l) as unknown);
  };
  modelAnswer = async () => { writeText?.(start); writeText?.(`${start}Paul`); return `${start}Paul waits.", "work": null}`; };
  assert.deepEqual(await lines({ ...say, stream: true }), [
    { early: 'Lea reads it now.' },
    { reply: { say: 'Lea reads it now. Paul waits.', work: null, standby: false, wait: false } },
  ]);
  assert.deepEqual(await lines(say), [{ say: 'Lea reads it now. Paul waits.', work: null, standby: false, wait: false }], 'one plain reply when not asked for');
  modelAnswer = async () => { writeText?.(start); throw new Error('provider down'); };
  const cut = await lines({ ...say, stream: true }) as Array<{ failed?: { code: string } }>;
  assert.equal(cut[1]?.failed?.code, 'live_dialogue_failed');

  // Waiting once the person has stopped talking: asked once more, then unreadable, never a silence.
  let asks = 0;
  modelAnswer = async () => { asks += 1; return 'LIVE_REPLY {"say": "", "wait": true, "work": null}'; };
  const stillWaiting = await call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body: { ...say, mustAnswer: true } });
  assert.equal(stillWaiting.json?.code, 'live_dialogue_unreadable');
  assert.equal(asks, 2);
  asks = 0;
  modelAnswer = async () => { asks += 1; return asks === 1 ? 'LIVE_REPLY {"say": "", "wait": true, "work": null}' : 'LIVE_REPLY {"say": "Go on, I am listening.", "work": null}'; };
  const answered = await call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body: { ...say, mustAnswer: true } });
  assert.equal(answered.json?.say, 'Go on, I am listening.');
  // An empty answer that says neither "wait" nor "standby": asked once more, told to answer.
  asks = 0;
  modelAnswer = async () => { asks += 1; return `LIVE_REPLY {"standby": false, "wait": false, "say": "${asks === 1 ? '' : 'All right, I am pausing.'}", "work": null}`; };
  const refilled = await call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body: say });
  assert.equal(refilled.json?.say, 'All right, I am pausing.');
  assert.equal(asks, 2);
  assert.match(shown.at(-1) ?? '', /has stopped talking: answer now/);
  // Never once its first sentence is out: a second answer could contradict it.
  asks = 0;
  modelAnswer = async () => { asks += 1; writeText?.(start); return 'not a reply'; };
  const broken = await lines({ ...say, stream: true }) as Array<{ failed?: { code: string } }>;
  assert.equal(broken[1]?.failed?.code, 'live_dialogue_unreadable');
  assert.equal(asks, 1);
  // Without mustAnswer, a wait is a silent wait.
  modelAnswer = async () => 'LIVE_REPLY {"say": "", "wait": true, "work": null}';
  assert.equal((await call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body: say })).json?.wait, true);
  // A malformed language or flag never reaches the model.
  const before = shown.length;
  for (const body of [{ ...say, lang: '../../etc' }, { ...say, lang: 'f' }, { ...say, mustAnswer: 'yes' }, { ...say, extra: 1 }]) {
    assert.equal((await call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body })).status, 400, JSON.stringify(body));
  }
  assert.equal(shown.length, before);

  // Someone without the right to run a model (`missions:spawn`) is refused the dialogue, as a chat would refuse them.
  const login = await call('POST', '/api/auth/login', { body: { email: 'ada@example.com', password: 'ada-secret' } });
  const ada = sessionCookie(login.res);
  assert.equal((await call('POST', `/api/live/calls/${callId}/think`, { cookie: ada, body: say })).status, 403);
  // Someone who may run a model still never reaches another account's call: 404, like a missing one.
  createTestAccount(dbApi, { email: 'sam@example.com', name: 'Sam', passwordHash: await hashPassword('sam-secret'), isSuperadmin: true });
  const sam = sessionCookie((await call('POST', '/api/auth/login', { body: { email: 'sam@example.com', password: 'sam-secret' } })).res);
  assert.equal((await call('POST', `/api/live/calls/${callId}/think`, { cookie: sam, body: say })).status, 404);
  assert.equal(shown.length, before);

  assert.equal((await call('POST', `/api/live/calls/${callId}/close`, { cookie: admin, body: { mode: 'abandon' } })).status, 200);
  assert.equal((await call('POST', `/api/live/calls/${callId}/think`, { cookie: admin, body: say })).json?.code, 'live_call_not_open');
});

test('the real-time voice opens only for its own engine, its owner, and while the call is on', async () => {
  const path = (id: string, end = '') => `/api/live/calls/${id}/realtime${end}`;
  const open = async (id: string) => ((await call('POST', '/api/live/calls', { cookie: admin, body: { deviceId: 'device-rt', engine: { id } } })).json?.call as { id: string }).id;
  const other = await open('simulation');
  assert.equal((await call('POST', path(other), { cookie: admin, body: { sdp: 'v=0' } })).status, 409);
  assert.deepEqual(voice.opened, [], 'a call opened with another engine never reaches the provider');
  const callId = await open('chatgpt-voice');
  assert.equal((await call('POST', path(callId), { cookie: admin, body: { sdp: '' } })).status, 400);
  voice.localOnly = true;
  assert.equal((await call('POST', path(callId), { cookie: admin, body: { sdp: 'v=0' } })).json?.code, 'live_not_local');
  voice.localOnly = false;
  voice.preferred = 'auto';
  assert.equal((await call('POST', path(callId), { cookie: admin, body: { sdp: 'v=0' } })).json?.code, 'live_realtime_unavailable', 'the settings must name it');
  voice.preferred = 'chatgpt-voice';
  voice.ready = false;
  assert.equal((await call('POST', path(callId), { cookie: admin, body: { sdp: 'v=0' } })).json?.code, 'live_realtime_unavailable');
  voice.ready = true;
  const ada = sessionCookie((await call('POST', '/api/auth/login', { body: { email: 'ada@example.com', password: 'ada-secret' } })).res);
  assert.equal((await call('POST', path(callId), { cookie: ada, body: { sdp: 'v=0' } })).status, 403);
  const sam = sessionCookie((await call('POST', '/api/auth/login', { body: { email: 'sam@example.com', password: 'sam-secret' } })).res);
  assert.equal((await call('POST', path(callId), { cookie: sam, body: { sdp: 'v=0' } })).status, 404);
  assert.deepEqual((await call('POST', path(callId), { cookie: admin, body: { sdp: 'v=0', lang: 'fr-FR' } })).json, { sdp: 'ANSWER' });
  assert.deepEqual(voice.opened, [callId]);
  assert.equal((await call('POST', path(callId, '/say'), { cookie: admin, body: { kind: 'speech', text: 'Hello.' } })).status, 204);
  voice.fail = true;
  const failed = await call('POST', path(callId), { cookie: admin, body: { sdp: 'v=0' } });
  assert.equal(failed.status, 502);
  assert.deepEqual(failed.json?.params, { reason: 'sign-in' });
  voice.ended.length = 0;
  await call('POST', `/api/live/calls/${callId}/close`, { cookie: admin, body: { mode: 'hangup' } });
  assert.ok(voice.ended.includes(callId), 'the voice goes with the call');
  assert.equal((await call('POST', path(callId), { cookie: admin, body: { sdp: 'v=0' } })).json?.code, 'live_call_not_open');
});

test('switching Live off refuses new work but keeps the thread readable', async () => {
  assert.deepEqual(setSetting(LIVE_SETTING, '0'), { ok: true });
  const thread = await call('GET', '/api/live/thread', { cookie: admin });
  assert.equal(thread.status, 200);
  assert.equal((thread.json?.jobs as unknown[]).length, 1);
  assert.equal((await call('POST', '/api/live/calls', { cookie: admin, body: OPEN })).json?.code, 'live_disabled');
});

test('a superseded, erased or forgotten call takes its held dialogue model with it; an account keeps four calls at most', async () => {
  assert.deepEqual(setSetting(LIVE_SETTING, '1'), { ok: true });
  const CHAIN = { id: 'chain', parts: { stt: 'sherpa-local', dialogue: 'timon-dialogue', tts: 'piper' } };
  const open = async (deviceId: string): Promise<string> => {
    const res = await call('POST', '/api/live/calls', { cookie: admin, body: { deviceId, engine: CHAIN } });
    assert.equal(res.status, 201);
    return (res.json?.call as { id: string }).id;
  };
  const first = await open('device-a');
  assert.ok(warmed.includes(first), 'a chain call warms its model up');
  const second = await open('device-a');
  assert.ok(ended.includes(first), 'the call it supersedes on the same device');

  // A device id is the browser's word: past four open calls, the oldest goes.
  const more = [await open('device-b'), await open('device-c'), await open('device-d')];
  assert.ok(!ended.includes(second));
  const fifth = await open('device-e');
  assert.ok(ended.includes(second), 'the oldest of five');
  assert.equal(((await call('GET', `/api/live/calls/${second}`, { cookie: admin })).json?.call as { status: string }).status, 'closed');

  // Erasing a turn replaces the model that heard it with a fresh one.
  assert.equal((await call('POST', `/api/live/calls/${fifth}/turns`, { cookie: admin, body: { turnId: 'u20', role: 'user', text: 'Not for you.' } })).status, 201);
  const warmedBefore = warmed.filter((id) => id === fifth).length;
  assert.equal((await call('DELETE', `/api/live/calls/${fifth}/turns/u20`, { cookie: admin })).status, 200);
  assert.ok(ended.includes(fifth));
  assert.equal(warmed.filter((id) => id === fifth).length, warmedBefore + 1);
  assert.equal((await call('DELETE', `/api/live/calls/${fifth}/turns/..%2Fx`, { cookie: admin })).status, 400);

  // Someone without the right to run a model opens a call, but no model warms up for it.
  const login = await call('POST', '/api/auth/login', { body: { email: 'ada@example.com', password: 'ada-secret' } });
  const ada = sessionCookie(login.res);
  const hers = await call('POST', '/api/live/calls', { cookie: ada, body: { deviceId: 'device-z', engine: CHAIN } });
  assert.equal(hers.status, 201);
  assert.ok(!warmed.includes((hers.json?.call as { id: string }).id));

  // A turn erased on a closed call warms nothing: nobody would end that model.
  const closed = await open('device-f');
  assert.equal((await call('POST', `/api/live/calls/${closed}/turns`, { cookie: admin, body: { turnId: 'u21', role: 'user', text: 'Among us.' } })).status, 201);
  assert.equal((await call('POST', `/api/live/calls/${closed}/close`, { cookie: admin, body: { mode: 'abandon' } })).status, 200);
  const warmedClosed = warmed.filter((id) => id === closed).length;
  assert.equal((await call('DELETE', `/api/live/calls/${closed}/turns/u21`, { cookie: admin })).status, 200);
  assert.equal(warmed.filter((id) => id === closed).length, warmedClosed);

  // A call hanging up keeps its grace: the limit counts only open calls.
  const hanging = await open('device-g');
  assert.equal((await call('POST', `/api/live/calls/${hanging}/close`, { cookie: admin, body: { mode: 'hangup' } })).status, 200);
  const extra = [];
  for (const device of ['device-h', 'device-i', 'device-j', 'device-k']) extra.push(await open(device));
  assert.equal(((await call('GET', `/api/live/calls/${hanging}`, { cookie: admin })).json?.call as { status: string }).status, 'closing');
  assert.ok(ended.includes(more[0]!) && ended.includes(fifth), 'the oldest open calls went instead');

  // Erasing the thread ends the models of every call not closed yet, the one hanging up included.
  ended.length = 0;
  assert.equal((await call('DELETE', '/api/live/thread', { cookie: admin })).status, 204);
  for (const id of [...extra, hanging]) assert.ok(ended.includes(id), id);
});
