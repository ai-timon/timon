/**
 * The Live session in the browser: hanging up silences everything at once,
 * a call granted after the hang-up is released, a repeated proposal reaches
 * the server once and after its turn, and an announcement is asked for only
 * at a pause and confirmed only when its voice played to the end. A fake
 * server answers the session's requests; the simulated engine speaks.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLiveSession, type ChosenEngine, type LiveAnnouncement, type LiveFetch } from './session';
import { simulatedEngine, type DemoScript, type EngineEvents, type LiveEngine } from './engine';

const SCRIPT: DemoScript = {
  project: 'atlas', testsAgent: 'lea', docsAgent: 'paul', report: 'reports/latest.json', guide: 'guide.md',
  request: 'On Atlas, ask Lea to read the test report and Paul to review the docs.',
  followUp: 'Two headlines for Boreal, please.',
  ambiguousStop: 'Stop that one.',
  replies: { followUp: 'Here are two.', ambiguousStop: 'Which one: the test report or the docs?', unknown: '(simulation) I only follow the demo.' },
  actions: { tests: 'Read the latest test report.', docs: 'Review the documentation.' },
};

const chosen = (engine: LiveEngine): ChosenEngine => ({ engine, declaration: { id: engine.id }, label: engine.id, strictLocal: false, passedOver: [] });

type Sent = { path: string; method: string; body: unknown };

function fakeServer(overrides: Partial<Record<string, (body: unknown) => { ok?: boolean; status?: number; body: Record<string, unknown> } | Promise<{ ok?: boolean; status?: number; body: Record<string, unknown> }>>> = {}) {
  const sent: Sent[] = [];
  let announcement: LiveAnnouncement | null = null;
  let callStatus = 'open';
  let enabled = true;
  const fetch: LiveFetch = async (path, init) => {
    const method = init?.method ?? 'GET';
    sent.push({ path, method, body: init?.body });
    const key = `${method} ${path.replace(/lcall_[a-z0-9]+/, ':id').replace(/lann_[a-z0-9]+/, ':ann')}`;
    const custom = overrides[key];
    if (custom) {
      const r = await custom(init?.body);
      return { ok: r.ok ?? true, status: r.status ?? 200, body: r.body };
    }
    switch (key) {
      case 'POST /calls': return { ok: true, status: 201, body: { call: { id: 'lcall_a', status: 'open' } } };
      case 'GET /calls/:id': return { ok: true, status: 200, body: { enabled, call: { status: callStatus }, jobs: [] } };
      case 'POST /calls/:id/announcements/next': {
        const a = announcement; announcement = null;
        return { ok: true, status: 200, body: { announcement: a } };
      }
      case 'POST /calls/:id/proposals': return { ok: true, status: 201, body: { jobs: [{ id: 'j1', createdAt: 1 }, { id: 'j2', createdAt: 2 }] } };
      default: return { ok: true, status: 200, body: {} };
    }
  };
  return {
    fetch, sent,
    announce: (a: LiveAnnouncement) => { announcement = a; },
    close: () => { callStatus = 'closed'; },
    disable: () => { enabled = false; },
  };
}

function manualTimers() {
  const pending = new Map<number, () => void>();
  let id = 0;
  return {
    setTimeout: (fn: () => void) => { id += 1; pending.set(id, fn); return id; },
    clearTimeout: (h: unknown) => { pending.delete(h as number); },
    fireAll: () => { const fns = [...pending.values()]; pending.clear(); fns.forEach((f) => f()); },
  };
}

const settle = () => new Promise<void>((r) => { setTimeout(r, 0); });
async function flush(): Promise<void> { for (let i = 0; i < 10; i += 1) await settle(); }

function session(server = fakeServer(), engine?: LiveEngine) {
  const timers = manualTimers();
  let pollFn: (() => void) | null = null;
  const s = createLiveSession({
    fetch: server.fetch,
    engine: () => chosen(engine ?? simulatedEngine(SCRIPT, timers)),
    deviceId: () => 'device-1',
    phrase: (a) => `On ${a.project}, a test fails.`,
    notice: (key) => key,
    setInterval: (fn) => { pollFn = fn; return 1; },
    clearInterval: () => { pollFn = null; },
  });
  return { s, server, timers, poll: async () => { pollFn?.(); await flush(); }, polling: () => pollFn !== null };
}

const ANN: LiveAnnouncement = { id: 'lann_x', jobId: 'j1', project: 'atlas', agent: 'lea', verdict: 'failure', summary: {} };

test('hanging up stops capture and sound before any request, then closes and finishes the call', async () => {
  let stopped = 0;
  const base = simulatedEngine(SCRIPT, manualTimers());
  const engine: LiveEngine = { ...base, stop: () => { stopped += 1; base.stop(); } };
  const { s, server, polling } = session(fakeServer(), engine);
  await s.start();
  assert.equal(s.snapshot().phase, 'live');
  const before = server.sent.length;
  s.hangup();
  assert.equal(stopped, 1, 'engine stopped synchronously');
  assert.equal(s.snapshot().phase, 'idle');
  assert.equal(s.snapshot().speaking, false);
  assert.equal(polling(), false);
  await flush();
  assert.deepEqual(server.sent.slice(before).map((r) => `${r.method} ${r.path}`), ['POST /calls/lcall_a/close', 'POST /calls/lcall_a/finish']);
  assert.deepEqual(server.sent.find((r) => r.path.endsWith('/close'))!.body, { mode: 'hangup' });
});

test('a call granted after the hang-up is released at once and never goes live', async () => {
  let grant: (v: { body: Record<string, unknown> }) => void = () => {};
  const server = fakeServer({ 'POST /calls': () => new Promise((r) => { grant = r; }) });
  const { s } = session(server);
  const starting = s.start();
  await flush();
  assert.ok(server.sent.some((r) => r.method === 'POST' && r.path === '/calls'), 'the call is being granted');
  s.hangup();
  grant({ body: { call: { id: 'lcall_late' } } });
  await starting;
  await flush();
  assert.equal(s.snapshot().phase, 'idle');
  const close = server.sent.find((r) => r.path === '/calls/lcall_late/close');
  assert.deepEqual(close?.body, { mode: 'abandon' });
});

test('the request reaches the server after its turn, once, and "accepted" is said only after the server took it', async () => {
  let events: EngineEvents | null = null;
  const base = simulatedEngine(SCRIPT, manualTimers());
  const engine: LiveEngine = { ...base, start: async (e, c) => { events = e; await base.start(e, c); } };
  const { s, server } = session(fakeServer(), engine);
  await s.start();
  s.hear(SCRIPT.request);
  await flush();
  const paths = server.sent.map((r) => `${r.method} ${r.path}`);
  const turn = paths.indexOf('POST /calls/lcall_a/turns');
  const proposal = paths.indexOf('POST /calls/lcall_a/proposals');
  assert.ok(turn >= 0 && proposal > turn, 'turn first, then the proposal');
  const sentProposal = server.sent[proposal]!.body as { proposalKey: string; turnId: string };
  // The engine repeats its event: dropped before reaching the server.
  events!.proposal(sentProposal as never);
  await flush();
  assert.equal(server.sent.filter((r) => r.path.endsWith('/proposals')).length, 1);
  assert.ok(s.snapshot().bubbles.some((b) => b.text === 'accepted' && b.spoken));
  assert.equal(s.snapshot().jobs.length, 2);
});

test('a proposal arriving after the hang-up starts nothing', async () => {
  let events: EngineEvents | null = null;
  const base = simulatedEngine(SCRIPT, manualTimers());
  const engine: LiveEngine = { ...base, start: async (e, c) => { events = e; await base.start(e, c); } };
  const { s, server } = session(fakeServer(), engine);
  await s.start();
  const captured = events!;
  s.hangup();
  captured.proposal({ proposalKey: 'late', turnId: 'u1', project: 'atlas', jobs: [] });
  await flush();
  assert.equal(server.sent.filter((r) => r.path.endsWith('/proposals')).length, 0);
});

test('no announcement is asked for while the person speaks; at the pause it is said, then confirmed', async () => {
  const { s, server, timers, poll } = session();
  await s.start();
  server.announce(ANN);
  s.setUserSpeaking(true, 'For Boreal…');
  await poll();
  assert.equal(server.sent.filter((r) => r.path.endsWith('/announcements/next')).length, 0);
  s.setUserSpeaking(false);
  await poll();
  assert.equal(s.snapshot().speaking, true);
  assert.ok(s.snapshot().bubbles.some((b) => b.text === 'On atlas, a test fails.'));
  timers.fireAll();
  await flush();
  assert.equal(server.sent.filter((r) => r.path === '/calls/lcall_a/announcements/lann_x/confirm').length, 1);
});

test('on standby Timon announces nothing; called back, it says what waited', async () => {
  let events: EngineEvents | null = null;
  const base = simulatedEngine(SCRIPT, manualTimers());
  const engine: LiveEngine = { ...base, start: async (e, c) => { events = e; await base.start(e, c); } };
  const { s, server, poll } = session(fakeServer(), engine);
  await s.start();
  events!.standby?.(true);
  server.announce(ANN);
  await poll();
  assert.equal(server.sent.filter((r) => r.path.endsWith('/announcements/next')).length, 0, 'not even asked for');
  assert.equal(s.snapshot().speaking, false);
  events!.standby?.(false);
  await poll();
  assert.ok(s.snapshot().bubbles.some((b) => b.text === 'On atlas, a test fails.'));
});

test('an announcement cut by the person is not confirmed: it stays uncertain, never repeated', async () => {
  const { s, server, poll } = session();
  await s.start();
  server.announce(ANN);
  await poll();
  assert.equal(s.snapshot().speaking, true);
  s.hear('Wait.');
  await flush();
  assert.equal(s.snapshot().speaking, false);
  assert.equal(server.sent.filter((r) => r.path.endsWith('/confirm')).length, 0);
});

test('a call taken by another window ends here; Live switched off hangs up', async () => {
  const first = session();
  await first.s.start();
  first.server.close();
  await first.poll();
  assert.equal(first.s.snapshot().phase, 'idle');
  assert.ok(first.s.snapshot().bubbles.some((b) => b.text === 'closedElsewhere'));

  const second = session();
  await second.s.start();
  second.server.disable();
  await second.poll();
  assert.equal(second.s.snapshot().phase, 'idle');
  assert.ok(second.server.sent.some((r) => r.path.endsWith('/close') && (r.body as { mode: string }).mode === 'hangup'));
});

test('an account switch abandons the call and forgets what was on screen', async () => {
  const { s, server } = session();
  await s.start();
  s.hear(SCRIPT.followUp);
  await flush();
  s.abandon();
  await flush();
  assert.deepEqual(server.sent.find((r) => r.path.endsWith('/close'))?.body, { mode: 'abandon' });
  assert.deepEqual(s.snapshot().bubbles, []);
  assert.equal(s.snapshot().phase, 'idle');
});

test('an ambiguous "stop that one" gets a question back and stops nothing', async () => {
  const { s, server } = session();
  await s.start();
  s.hear(SCRIPT.ambiguousStop);
  await flush();
  assert.ok(s.snapshot().bubbles.some((b) => b.text === SCRIPT.replies.ambiguousStop));
  assert.equal(server.sent.filter((r) => r.path.endsWith('/jobs/stop') || r.path.endsWith('/proposals')).length, 0);
});
