/**
 * The bridge of the mobile app, against a relay held in memory and a fake
 * daemon: how it keeps its session, connects a phone, and what it refuses from
 * a relay that does not play fair.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomBytes } from 'node:crypto';
import { MAX_ENVELOPE, MAX_JOBS, TIME, createBridge } from '../../../plugins/mobile-app/src/host/bridge.js';
import type { Bridge, BridgeOptions } from '../../../plugins/mobile-app/src/host/bridge.js';
import * as P from '../../../plugins/mobile-app/src/protocol/index.js';
import { utf8 } from '../../../plugins/mobile-app/src/protocol/bytes.js';

const RELAY = 'https://relay.example';
const quiet = { info() {}, warn() {} };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const json = (status: number, value: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json', ...headers } });
const aborted = () => Object.assign(new Error('aborted'), { name: 'AbortError' });
const at = <T>(list: readonly T[], i: number): T => list[i] ?? assert.fail(`nothing at ${i}`);
/** A socket that stays open and never says anything. */
const silence = (init: RequestInit) =>
  new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true }));
const until = async (check: () => boolean, ms = 2000) => {
  const end = Date.now() + ms;
  while (!check() && Date.now() < end) await sleep(5);
  return check();
};

type Fetch = BridgeOptions['fetch'];
interface FakeRelay {
  logins: { at: number; token: string }[];
  refused: string[];
  replies: { token: string | null; url: string }[];
  polls: { token: string | null; aborted: boolean }[];
  token: string | null;
  until: number;
  fetch: Fetch;
}

/** Each poll returns the next job or a 204 after the configured delay. */
function fakeRelay({
  seconds = 3600,
  poll = 30,
  jobs = [],
  reply = () => json(200, { ok: true }),
}: {
  seconds?: number;
  poll?: number;
  jobs?: string[];
  reply?: () => Response;
} = {}): FakeRelay {
  const relay: FakeRelay = { logins: [], refused: [], replies: [], polls: [], token: null, until: 0, fetch: answer };
  async function answer(url: string, init: RequestInit): Promise<Response> {
    const path = new URL(url).pathname.split('/').slice(4).join('/');
    const token = new Headers(init.headers).get('authorization')?.slice('Bearer '.length) ?? null;
    if (path === 'challenge') return json(200, { challenge: randomBytes(32).toString('base64url') });
    if (path === 'session') {
      const fresh = 's' + (relay.logins.length + 1);
      relay.token = fresh;
      relay.until = Date.now() + seconds * 1000;
      relay.logins.push({ at: Date.now(), token: fresh });
      return json(200, { session: fresh, seconds });
    }
    if (token !== relay.token || Date.now() >= relay.until) {
      relay.refused.push(path);
      return json(401, { error: 'session_required' });
    }
    if (path === 'state') return json(200, { ok: true });
    if (path === 'next') {
      const entry = { token, aborted: false };
      relay.polls.push(entry);
      const job = jobs.shift();
      if (job) return json(200, {}, { 'x-job': job, 'x-kind': 'rpc' });
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(new Response(null, { status: 204 })), poll);
        init.signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            entry.aborted = true;
            reject(aborted());
          },
          { once: true },
        );
      });
    }
    if (path.startsWith('reply/')) {
      relay.replies.push({ token, url });
      return reply();
    }
    return json(404, { error: 'not_found' });
  }
  return relay;
}

/** The vault and the store of the package, in memory. */
function memory() {
  const values = new Map<string, unknown>([['enabledOrigin', RELAY]]);
  const sealed = new Map<string, string>();
  return {
    values,
    sealed,
    store: { get: (k: string) => values.get(k), set: (k: string, v: unknown) => values.set(k, v) },
    secrets: {
      get: async (k: string) => sealed.get(k),
      set: async (k: string, v: string) => {
        sealed.set(k, v);
      },
      delete: async (k: string) => {
        sealed.delete(k);
      },
    },
  };
}

async function open(
  relay: { fetch: Fetch },
  time = TIME,
  more: { port?: number; memory?: ReturnType<typeof memory> } = {},
): Promise<Bridge> {
  const { store, secrets } = more.memory ?? memory();
  const bridge = createBridge({
    relay: RELAY,
    port: more.port ?? 1,
    store,
    secrets,
    fetch: (url, init) => relay.fetch(url, init),
    log: quiet,
    time,
  });
  await bridge.init();
  return bridge;
}

test('the host renews its session before expiry', async () => {
  // Renew in the last 400 ms of a one-second session.
  const relay = fakeRelay({ seconds: 1, poll: 40 });
  const bridge = await open(relay, { ...TIME, renew: 400, renewNow: 100 });
  try {
    await sleep(1500);
    assert.ok(relay.logins.length >= 2, `${relay.logins.length} logins`);
    for (const [i, next] of relay.logins.slice(1).entries()) assert.ok(next.at < at(relay.logins, i).at + 1000);
    assert.deepEqual(relay.refused, []);
    assert.equal(bridge.state().connected, true);
  } finally {
    bridge.close();
  }
});

test('a 401 interrupts the poll and resends the same chunk with a fresh session', async () => {
  // The relay loses its session during the first reply.
  let first = true;
  const relay = fakeRelay({
    poll: 60_000, // simulate a long poll
    jobs: ['job1'],
    reply: () => {
      if (!first) return json(200, { ok: true });
      first = false;
      relay.until = 0;
      return json(401, { error: 'session_required' });
    },
  });
  const bridge = await open(relay);
  try {
    const end = Date.now() + 2000;
    while (relay.replies.length < 2 && Date.now() < end) await sleep(10);
    assert.equal(relay.replies.length, 2);
    const [refused, again] = [at(relay.replies, 0), at(relay.replies, 1)];
    assert.equal(refused.token, 's1');
    assert.equal(again.token, 's2');
    assert.equal(new URL(again.url).search, new URL(refused.url).search);
    assert.equal(at(relay.polls, 1).aborted, true);
    assert.ok(at(relay.logins, 1).at - at(relay.logins, 0).at < 1000);
  } finally {
    bridge.close();
  }
});

test('a 409 on an in-flight reply retries with the replacement session', async () => {
  // Hold a reply until the relay replaces its session.
  const relay = fakeRelay({ seconds: 1, poll: 20, jobs: ['job1'] });
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  let first = true;
  const inner = relay.fetch;
  relay.fetch = async (url, init) => {
    if (!first || !new URL(url).pathname.includes('/reply/')) return inner(url, init);
    first = false;
    await held;
    relay.replies.push({ token: 's1', url });
    return json(409, { error: 'host_replaced' });
  };
  const bridge = await open(relay, { ...TIME, renew: 950, renewNow: 900 });
  try {
    const deadline = Date.now() + 2000;
    while (relay.logins.length < 2 && Date.now() < deadline) await sleep(5);
    assert.ok(relay.logins.length >= 2);
    // While busy, wait for the shorter threshold before renewing.
    assert.ok(at(relay.logins, 1).at - at(relay.logins, 0).at >= 90);
    release();
    const end = Date.now() + 2000;
    while (relay.replies.length < 2 && Date.now() < end) await sleep(5);
    const [replaced, again] = [at(relay.replies, 0), at(relay.replies, 1)];
    assert.equal(replaced.token, 's1');
    assert.notEqual(again.token, 's1');
    assert.equal(new URL(again.url).search, new URL(replaced.url).search);
    assert.deepEqual(relay.refused, []);
  } finally {
    bridge.close();
  }
});

test('a poll the relay never answers is given up, and the connection comes back by itself', async () => {
  // A sleeping computer or a new network: the socket stays open, nothing ever arrives.
  const relay = fakeRelay({ poll: 20 });
  const inner = relay.fetch;
  let mute = true;
  relay.fetch = (url, init) => {
    if (!mute || !new URL(url).pathname.endsWith('/next')) return inner(url, init);
    return silence(init);
  };
  const bridge = await open(relay, { ...TIME, poll: 60 });
  try {
    assert.ok(await until(() => bridge.state().problem === 'relay_unreachable'));
    assert.equal(bridge.state().connected, false);
    assert.ok((bridge.state().since ?? 0) > 0);
    mute = false;
    bridge.retry(); // no need to wait for the next attempt
    assert.ok(await until(() => bridge.state().connected, 300));
    assert.equal(bridge.state().problem, null);
  } finally {
    bridge.close();
  }
});

test('a request that stops arriving halfway is given up, one that arrives slowly is not', async () => {
  const relay = fakeRelay({ poll: 20 });
  const inner = relay.fetch;
  let slow = true;
  let served = 0;
  relay.fetch = async (url, init) => {
    if (!new URL(url).pathname.endsWith('/next') || served++) return inner(url, init);
    let parts = 0;
    return new Response(new ReadableStream({
      start(controller) { init.signal?.addEventListener('abort', () => controller.error(aborted()), { once: true }); },
      async pull(controller) {
        if (parts++ >= 6) { slow = false; return new Promise(() => {}); }
        await sleep(25);
        controller.enqueue(new Uint8Array([0x20]));
      },
    }), { status: 200, headers: { 'x-job': 'job1', 'x-kind': 'rpc' } });
  };
  const bridge = await open(relay, { ...TIME, poll: 100 });
  try {
    assert.ok(await until(() => !slow || bridge.state().problem !== null));
    assert.equal(bridge.state().problem, null, 'longer than one wait in all, never silent that long');
    assert.ok(await until(() => bridge.state().problem === 'relay_unreachable'));
    bridge.retry();
    assert.ok(await until(() => bridge.state().connected));
  } finally {
    bridge.close();
  }
});

test('a relay too busy to renew a session keeps the one in use', async () => {
  const relay = fakeRelay({ poll: 20 });
  const inner = relay.fetch;
  let asked = 0;
  relay.fetch = async (url, init) => {
    if (new URL(url).pathname.endsWith('/challenge') && asked++) return json(429, { error: 'too_many_requests' });
    return inner(url, init);
  };
  // Due for renewal as soon as it opens.
  const bridge = await open(relay, { ...TIME, renew: 3600_000 });
  try {
    assert.ok(await until(() => asked > 3 && relay.polls.length > 3));
    assert.deepEqual([bridge.state().connected, bridge.state().problem, relay.logins.length], [true, null, 1]);
  } finally {
    bridge.close();
  }
});

test('a login the relay never answers is given up too', async () => {
  let calls = 0;
  const bridge = await open(
    {
      fetch: (_, init) => {
        calls++;
        return silence(init);
      },
    },
    { ...TIME, request: 30 },
  );
  const awake = setInterval(() => {}, 50); // AbortSignal.timeout does not keep the process alive
  try {
    assert.ok(await until(() => bridge.state().problem === 'relay_unreachable'));
    bridge.retry();
    assert.ok(await until(() => calls >= 2, 300));
  } finally {
    clearInterval(awake);
    bridge.close();
  }
});

test('after an outage, attempts stay close together', async () => {
  const tries: number[] = [];
  const bridge = await open(
    {
      fetch: async () => {
        tries.push(Date.now());
        throw new Error('offline');
      },
    },
    { ...TIME, retry: 40 },
  );
  try {
    // The first pause lasts up to a second; the following ones never exceed the cap.
    assert.ok(await until(() => tries.length >= 5, 2500));
    for (const [i, next] of tries.slice(2).entries()) assert.ok(next - at(tries, i + 1) < 300, String(next - at(tries, i + 1)));
  } finally {
    bridge.close();
  }
});

test('stopped by another machine, the connection starts again on request without turning access off', async () => {
  const relay = fakeRelay({ poll: 20 });
  const inner = relay.fetch;
  let taken = true;
  relay.fetch = async (url, init) =>
    taken && new URL(url).pathname.endsWith('/next') ? json(409, { error: 'host_replaced' }) : inner(url, init);
  const bridge = await open(relay);
  try {
    assert.ok(await until(() => bridge.state().problem === 'host_replaced'));
    await sleep(30);
    assert.equal(relay.logins.length, 1); // no fight between the two machines
    taken = false;
    bridge.retry();
    assert.ok(await until(() => bridge.state().connected));
    assert.equal(bridge.state().enabled, true);
  } finally {
    bridge.close();
  }
});

// ---- A phone on the other side of the relay ----

const TOKEN = 'tdev_made_up_token_for_the_tests_01';
let server: http.Server;
let port = 0;
const daemon = { revoked: [] as string[], sent: 0, streams: new Set<http.ServerResponse>() };
before(async () => {
  server = http.createServer((req, res) => {
    const parts: Buffer[] = [];
    req.on('data', (c: Buffer) => parts.push(c));
    req.on('end', () => {
      const reply = (status: number, value: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(value));
      };
      const url = req.url ?? '';
      if (url === '/api/devices/redeem') {
        const { code } = JSON.parse(Buffer.concat(parts).toString()) as { code: string };
        return code === 'good' ? reply(200, { token: TOKEN, device: { id: 'dev1' } }) : reply(401, { error: 'invalid_code' });
      }
      if (url === '/api/devices' && req.headers.cookie === 'timon_session=local')
        return reply(200, { devices: [{ id: 'dev1', user_id: 'alice', status: 'active' }] });
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return reply(401, { error: 'unauthorized' });
      if (req.method === 'DELETE') {
        daemon.revoked.push(url);
        return reply(200, {});
      }
      if (url === '/api/agents') return reply(200, { agents: ['demo'] });
      if (url === '/api/agents/demo/send') return reply(200, { n: ++daemon.sent });
      if (url.endsWith('/stream')) {
        // A conversation where nothing happens: one line, then silence.
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('data: hello\n\n');
        daemon.streams.add(res);
        res.on('close', () => daemon.streams.delete(res));
        return;
      }
      reply(404, { error: 'not_found' });
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
});
after(() => {
  server.closeAllConnections();
  server.close();
});

interface Exchange {
  id: string;
  bytes: Uint8Array[];
  ended: boolean;
  rejected: boolean;
  /** The phone closed its side: the relay answers 410 from then on. */
  left: boolean;
}

/** A relay that carries envelopes, and a phone that writes and reads them. */
function world() {
  const relay = { ...fakeRelay({ poll: 20 }) };
  const base = relay.fetch;
  const phone = P.newIdentity();
  const queue: { exchange: Exchange; kind: string; envelope: P.Envelope }[] = [];
  const exchanges = new Map<string, Exchange>();
  const known = { state: null as { prekey: P.PrekeyRecord; phones: string[]; pair: string | null } | null };
  relay.fetch = async (url, init) => {
    const { pathname, searchParams } = new URL(url);
    const path = pathname.split('/').slice(4).join('/');
    if (path === 'state') known.state = JSON.parse(String(init.body)) as typeof known.state;
    const job = path === 'next' ? queue.shift() : undefined;
    if (job) return json(200, job.envelope, { 'x-job': job.exchange.id, 'x-kind': job.kind });
    const exchange = exchanges.get(path.replace('reply/', ''));
    if (!exchange) return base(url, init);
    if (exchange.left || exchange.ended) return json(410, { error: 'job_gone' });
    if (init.body instanceof Uint8Array && init.body.length) exchange.bytes.push(init.body);
    if (searchParams.get('end')) exchange.ended = true;
    if (searchParams.get('reject')) exchange.rejected = true;
    return json(200, { ok: true });
  };
  const deliver = (kind: string, envelope: P.Envelope): Exchange => {
    const exchange: Exchange = { id: `job${exchanges.size}`, bytes: [], ended: false, rejected: false, left: false };
    exchanges.set(exchange.id, exchange);
    queue.push({ exchange, kind, envelope });
    return exchange;
  };
  /** What the phone can read so far. */
  const read = (call: P.Call, exchange: Exchange, hostId: Uint8Array) => {
    const reader = P.responseReader({ key: call.key, hostId, phone: P.phoneIdOf(phone.publicKey), req: call.req });
    const parts = exchange.bytes.flatMap((b) => reader.push(b));
    const data = parts.flatMap((part) => ('data' in part ? [Buffer.from(part.data)] : []));
    const head = parts.flatMap((part) => ('head' in part ? [part.head as { status: number; again?: boolean }] : []))[0];
    return { head, text: Buffer.concat(data).toString() };
  };
  const prekey = (hostId: Uint8Array) => P.openPrekey(known.state?.prekey, hostId);
  return { relay, phone, known, deliver, read, prekey };
}

/** Connects the phone of `w` for `owner`, the way a person does. */
async function connect(w: ReturnType<typeof world>, bridge: Bridge, owner: string) {
  assert.ok(await until(() => bridge.state().connected));
  const { hostId, secret } = P.decodeQr((await bridge.startPairing(owner)).qr);
  const route = { phone: w.phone, hostId, prekey: w.prekey(hostId) };
  const pairing = P.newPairing({ phone: w.phone, hostId, secret, name: 'Pixel 8' });
  const exchange = w.deliver('pair', P.sealPairing(pairing, route));
  assert.ok(await until(() => exchange.bytes.length > 0));
  const { digits } = JSON.parse(w.read(pairing, exchange, hostId).text) as { digits: string };
  const ask = (over: { method?: string; path: string; body?: unknown }) => {
    const call = P.newCall({
      method: over.method ?? 'GET',
      path: over.path,
      token: TOKEN,
      body: over.body === undefined ? undefined : utf8(JSON.stringify(over.body)),
    });
    const send = () => w.deliver('rpc', P.sealCall(call, { ...route, prekey: w.prekey(hostId) }));
    return { call, send, exchange: send(), hostId };
  };
  return { hostId, digits, pairing, exchange, ask };
}
const answered = async (
  w: ReturnType<typeof world>,
  { call, exchange, hostId }: { call: P.Call; exchange: Exchange; hostId: Uint8Array },
) => {
  assert.ok(await until(() => exchange.ended));
  return w.read(call, exchange, hostId);
};

test('a phone connects with the six digits, belongs to the person who connected it, and acts with its own token', async () => {
  const w = world();
  const kept = memory();
  const bridge = await open(w.relay, TIME, { port, memory: kept });
  try {
    assert.deepEqual(bridge.state().pairing, { step: 'idle', owner: null });
    const link = await connect(w, bridge, 'alice');
    const waiting = bridge.state().pairing;
    assert.equal(waiting.step, 'digits');
    assert.equal(waiting.owner, 'alice');
    assert.equal(waiting.name, 'Pixel 8');
    // The page asks for the digits and never receives them.
    assert.ok(!JSON.stringify(bridge.state()).includes(link.digits));
    await assert.rejects(bridge.finishPairing('good'), { code: 'digits_required' });
    assert.deepEqual(bridge.checkDigits(link.digits === '000000' ? '000001' : '000000'), { ok: false, left: 2 });
    assert.deepEqual(bridge.checkDigits(link.digits), { ok: true });
    assert.deepEqual(await bridge.finishPairing('good'), { ok: true });
    assert.ok(await until(() => link.exchange.ended));
    assert.ok(w.read(link.pairing, link.exchange, link.hostId).text.includes(JSON.stringify({ token: TOKEN, device: 'dev1' })));

    const list = link.ask({ path: '/api/agents' });
    assert.deepEqual((await answered(w, list)).text, '{"agents":["demo"]}');
    const [phone] = bridge.state().phones;
    assert.equal(phone?.owner, 'alice');
    assert.equal(phone?.confirmed, true);
    assert.equal(phone?.terminal, false);
    // The token stays on the phone: only its fingerprint is saved here.
    await until(() => Array.isArray(kept.values.get('phones')));
    assert.ok(!JSON.stringify([...kept.values]).includes(TOKEN));
    assert.equal((kept.values.get('phones') as { owner: string }[])[0]?.owner, 'alice');

    // Outside the route list: refused here, the daemon hears nothing.
    const refused = await answered(w, link.ask({ path: '/api/secrets' }));
    assert.equal(refused.head?.status, 403);
    assert.equal(refused.text, '{"error":"route_not_relayed"}');

    // The same write delivered twice is done once.
    const write = link.ask({ method: 'POST', path: '/api/agents/demo/send', body: { text: 'hi' } });
    assert.equal((await answered(w, write)).text, '{"n":1}');
    const again = await answered(w, { ...write, exchange: write.send() });
    assert.equal(again.head?.again, true);
    assert.equal(again.text, '{"n":1}');
    assert.equal(daemon.sent, 1);

    // The terminal opens only for the account that owns the device.
    const id = phone?.id ?? '';
    await assert.rejects(bridge.setTerminal(id, true, 'bob', 'timon_session=local'), { code: 'terminal_refused' });
    await assert.rejects(bridge.setTerminal(id, true, 'alice', undefined), { code: 'terminal_refused' });
    assert.deepEqual(await bridge.setTerminal(id, true, 'alice', 'timon_session=local'), { ok: true });
    assert.equal(bridge.state().phones[0]?.terminal, true);

    assert.equal(await bridge.forget(id), true);
    assert.ok(await until(() => w.known.state?.phones.length === 0));
  } finally {
    bridge.close();
  }
  // The owner survives a restart.
  kept.values.set('phones', [
    {
      id: 'p',
      pk: 'k',
      access: 'a',
      name: 'Phone',
      device: 'd',
      tokenHash: 't',
      created: 1,
      seen: Date.now(),
      confirmed: true,
      owner: 'alice',
    },
    { id: 'q', pk: 'k', access: 'a', name: 'Old', device: 'e', tokenHash: 't', created: 1, seen: Date.now(), confirmed: true },
  ]);
  const later = await open(w.relay, TIME, { port, memory: kept });
  later.close();
  assert.deepEqual(
    later.state().phones.map((p) => p.owner),
    ['alice', null],
  );
});

test('a refused code connects nothing, and a cancelled pairing keeps its owner', async () => {
  const w = world();
  const bridge = await open(w.relay, TIME, { port });
  try {
    const link = await connect(w, bridge, 'bob');
    bridge.checkDigits(link.digits);
    await assert.rejects(bridge.finishPairing('bad'), { code: 'code_refused' });
    assert.deepEqual(bridge.state().pairing, { step: 'refused', owner: 'bob' });
    assert.deepEqual(bridge.state().phones, []);
    await assert.rejects(bridge.finishPairing('good'), { code: 'pairing_expired' });
  } finally {
    bridge.close();
  }
});

test('a phone that never used its access leaves no device behind when the bridge stops', async () => {
  const w = world();
  const kept = memory();
  const bridge = await open(w.relay, TIME, { port, memory: kept });
  const link = await connect(w, bridge, 'alice');
  bridge.checkDigits(link.digits);
  await bridge.finishPairing('good');
  daemon.revoked.length = 0;
  bridge.close();
  assert.ok(await until(() => daemon.revoked.length > 0));
  assert.deepEqual(daemon.revoked, ['/api/devices/dev1']);
  const next = await open(w.relay, TIME, { port, memory: kept });
  next.close();
  assert.deepEqual(next.state().phones, []);
  assert.equal(daemon.revoked.length, 1, 'once');
});

test('a silent phone leaves after a while, but not for the time this computer served nobody', async () => {
  const DAY = 24 * 60 * 60_000;
  const ago = (days: number) => Date.now() - days * DAY;
  const phone = (id: string, seen: number) => ({ id, name: id, device: id, pk: 'k', access: 'a', tokenHash: 't', created: 1, seen, confirmed: true });
  const left = async (served: number) => {
    const kept = memory();
    kept.values.set('phones', [phone('recent', ago(36)), phone('silent', ago(70))]);
    kept.values.set('served', served);
    const bridge = await open(fakeRelay(), TIME, { memory: kept });
    assert.ok(await until(() => bridge.state().connected));
    bridge.close();
    return bridge.state().phones.map(({ id }) => id);
  };
  assert.deepEqual(await left(ago(0)), [], 'served all along: both were silent for more than thirty days');
  assert.deepEqual(await left(ago(35)), ['recent'], 'off for thirty-five days: only one of them silent for that long before');
});

test('at most sixteen requests at once: the next one is refused unread, and a phone that left gives its place back', async () => {
  const w = world();
  const bridge = await open(w.relay, TIME, { port });
  try {
    const link = await connect(w, bridge, 'alice');
    bridge.checkDigits(link.digits);
    await bridge.finishPairing('good');
    assert.ok(await until(() => link.exchange.ended));
    const streams = Array.from({ length: MAX_JOBS }, () => link.ask({ path: '/api/missions/m1/stream' }));
    assert.ok(await until(() => daemon.streams.size === MAX_JOBS && streams.every((s) => s.exchange.bytes.length > 0)));
    await sleep(30); // the last pieces are acknowledged

    const extra = link.ask({ path: '/api/agents' });
    assert.ok(await until(() => extra.exchange.ended));
    assert.equal(extra.exchange.rejected, true);
    assert.equal(extra.exchange.bytes.length, 0);
    assert.equal(daemon.streams.size, MAX_JOBS);

    // Three phones closed their conversation. Nothing says so until the relay is asked.
    for (const s of streams.slice(0, 3)) s.exchange.left = true;
    const asking = link.ask({ path: '/api/agents' });
    assert.ok(await until(() => asking.exchange.ended && daemon.streams.size === MAX_JOBS - 3));
    assert.equal((await answered(w, link.ask({ path: '/api/agents' }))).text, '{"agents":["demo"]}');
  } finally {
    bridge.close();
  }
});

// ---- A relay that does not play fair ----

/** An answer without end, and what was really read of it. */
function endless(status = 200, headers: Record<string, string> = {}) {
  const read = { bytes: 0, cancelled: false };
  const piece = new Uint8Array(256 * 1024).fill(0x20);
  const response = () =>
    new Response(
      new ReadableStream({
        pull(controller) {
          read.bytes += piece.length;
          controller.enqueue(piece);
        },
        cancel() {
          read.cancelled = true;
        },
      }),
      { status, headers },
    );
  return { read, response };
}

for (const [path, limit] of [
  ['challenge', 64 * 1024],
  ['session', 64 * 1024],
  ['next', MAX_ENVELOPE],
] as const) {
  test(`an endless answer to "${path}" is given up at its limit`, async () => {
    const relay = fakeRelay({ poll: 20 });
    const inner = relay.fetch;
    const flood = endless(200, { 'x-job': 'job1', 'x-kind': 'rpc' });
    let floods = 0;
    relay.fetch = async (url, init) => {
      if (!new URL(url).pathname.endsWith('/' + path) || floods++) return inner(url, init);
      return flood.response();
    };
    const bridge = await open(relay);
    try {
      assert.ok(await until(() => flood.read.cancelled));
      assert.ok(flood.read.bytes <= limit + 1024 * 1024, String(flood.read.bytes));
      assert.ok(await until(() => bridge.state().problem === 'relay_unreachable'));
      bridge.retry();
      assert.ok(await until(() => bridge.state().connected));
    } finally {
      bridge.close();
    }
  });
}

test('a request that is not JSON is refused alone: the connection stays, and none of it reaches the log', async () => {
  const lines: string[] = [];
  const { store, secrets } = memory();
  const relay = fakeRelay({ poll: 20 });
  const inner = relay.fetch;
  let served = 0;
  relay.fetch = async (url, init) => (new URL(url).pathname.endsWith('/next') && !served++
    ? new Response('hello', { status: 200, headers: { 'x-job': 'job1', 'x-kind': 'rpc' } }) : inner(url, init));
  const bridge = createBridge({ relay: RELAY, port: 1, store, secrets, log: { info() {}, warn: (line) => lines.push(line) }, fetch: (url, init) => relay.fetch(String(url), init ?? {}) });
  await bridge.init();
  try {
    assert.ok(await until(() => lines.length > 0 && relay.polls.length > 1));
    assert.deepEqual(lines, ['[relay] request dropped: envelope_invalid']);
    assert.deepEqual([bridge.state().connected, bridge.state().problem], [true, null]);
    assert.equal(relay.replies.length, 1);
  } finally {
    bridge.close();
  }
});

test('the words of a relay reach the log only as a short code', async () => {
  const lines: string[] = [];
  const { store, secrets } = memory();
  const bridge = createBridge({
    relay: RELAY,
    port: 1,
    store,
    secrets,
    log: { info() {}, warn: (line) => lines.push(line) },
    fetch: async () => json(503, { error: 'line one\n[timon] forged line' }),
  });
  await bridge.init();
  try {
    assert.ok(await until(() => lines.length > 0));
    assert.deepEqual(lines, ['[relay] connection lost: challenge_503']);
  } finally {
    bridge.close();
  }
});
