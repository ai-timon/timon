/**
 * The "timon-relay" protocol of the mobile app: what the relay sees, what an
 * attacker holding it could try, and the vectors shared with the phone apps
 * (`fixtures/mobile-app-protocol-vectors.json`, fictitious keys).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../../../plugins/mobile-app/src/protocol/index.js';
import { MAX_KEPT_BODY, MAX_KEPT_TOTAL, TIMES } from '../../../plugins/mobile-app/src/protocol/guard.js';
import { boxSeal, concat, hash, random, sign, tagged, text, utf8 } from '../../../plugins/mobile-app/src/protocol/bytes.js';

const RELAY = 'https://relay.example';
const TOKEN = 'tdev_test_test_test_test';
const code = (expected: string) => (error: unknown) => error instanceof P.ProtocolError && error.code === expected;

interface Vectors {
  keys: Record<'hostPrivate' | 'hostPublicKey' | 'hostId' | 'phonePrivate' | 'phoneId' | 'prekeyPrivate' | 'prekeyId', string>;
  prekey: P.PrekeyRecord;
  qr: Record<'relay' | 'secret' | 'text' | 'pairAccessHash', string>;
  login: { relay: string; challenge: string; message: P.Login };
  call: { key: string; envelope: P.Envelope };
  pairing: { accessHash: string; envelope: P.Envelope };
  response: { bytes: string; truncated: string; head: unknown; body: string };
}

/** One bit changed: what a relay altering a message does. */
const flip = (bytes: Uint8Array, at: number) => bytes.set([(bytes[at] ?? 0) ^ 1], at);
const headOf = (part: P.ResponsePart | undefined) => (part && 'head' in part ? part.head : assert.fail('no head'));
const dataOf = (part: P.ResponsePart) => ('data' in part ? part.data : assert.fail('no data'));
/** The request must be a new one: executes it. */
const run = (turn: P.Turn, outcome: P.Outcome) => (turn.action === 'run' ? turn.done(outcome) : assert.fail(turn.action));

function world() {
  const clock = { t: 0 };
  const host = P.newIdentity();
  const guard = new P.HostGuard(host, () => clock.t);
  const hostId = P.hostIdOf(host.publicKey);
  const phone = P.newIdentity();
  const id = P.b64(P.phoneIdOf(phone.publicKey));
  const phones = new Map([[id, { publicKey: phone.publicKey }]]);
  const prekey = () => P.openPrekey(guard.record(), hostId);
  const open = (envelope: unknown) => P.openCall(envelope, { hostId, phones, prekeys: guard.prekeys() });
  const call = (over: Partial<Parameters<typeof P.newCall>[0]> = {}) =>
    P.newCall({ method: 'POST', path: '/api/missions', token: TOKEN, type: 'application/json', body: utf8('{"a":1}'), ...over });
  const seal = (c: P.Call, pk = prekey(), who = phone) => P.sealCall(c, { phone: who, hostId, prekey: pk });
  return { clock, host, hostId, guard, phone, id, phones, prekey, open, call, seal };
}

test('request: full outbound trip', () => {
  const w = world();
  const c = w.open(w.seal(w.call()));
  assert.equal(c.method, 'POST');
  assert.equal(c.path, '/api/missions');
  assert.equal(c.token, TOKEN);
  assert.ok(c.body);
  assert.equal(text(c.body), '{"a":1}');
});

test('the relay sees no token, route or content', () => {
  const w = world();
  const seen = JSON.stringify(w.seal(w.call()));
  const raw = Buffer.from(JSON.parse(seen).box, 'base64url').toString('latin1');
  for (const secret of [TOKEN, '/api/missions', '{"a":1}']) assert.ok(!seen.includes(secret) && !raw.includes(secret));
});

test('attack: every modified field is refused', () => {
  const w = world();
  const good = w.seal(w.call());
  for (const field of ['phone', 'prekey', 'req', 'box', 'sig'] as const) {
    const bytes = P.unb64(good[field]);
    flip(bytes, bytes.length >> 1);
    assert.throws(() => w.open({ ...good, [field]: P.b64(bytes) }), P.ProtocolError, field);
  }
  assert.throws(() => w.open({ ...good, v: 2 }), code('version_unsupported'));
  assert.throws(() => w.open(null), P.ProtocolError);
});

test('attack: unknown or revoked phone', () => {
  const w = world();
  const stranger = P.newIdentity();
  assert.throws(() => w.open(w.seal(w.call(), w.prekey(), stranger)), code('phone_unknown'));
  const e = w.seal(w.call());
  w.phones.clear();
  assert.throws(() => w.open(e), code('phone_unknown'));
});

test('attack: the relay substitutes its own ephemeral key', () => {
  const w = world();
  const relay = P.newIdentity();
  const forged = P.newPrekey(relay, random(16)).record;
  assert.throws(() => P.openPrekey(forged, w.hostId), code('host_changed'));
  const mixed = { ...w.guard.record(), epk: forged.epk };
  assert.throws(() => P.openPrekey(mixed, w.hostId), code('prekey_invalid'));
  const boot = { ...w.guard.record(), boot: P.b64(random(16)) };
  assert.throws(() => P.openPrekey(boot, w.hostId), code('prekey_invalid'));
});

test('attack: an authorised phone re-signs another phone’s box', () => {
  const w = world();
  const thief = P.newIdentity();
  const thiefId = P.b64(P.phoneIdOf(thief.publicKey));
  w.phones.set(thiefId, { publicKey: thief.publicKey });
  const victim = w.call();
  // The real theft: take the already sealed box and sign it yourself.
  const sealed = w.seal(victim);
  const mine = w.seal(w.call(), w.prekey(), thief);
  assert.throws(() => w.open({ ...mine, box: sealed.box }), code('signature_invalid'));
  const ctx = tagged('timon-relay/v1/request/rpc', w.hostId, P.unb64(thiefId), P.unb64(sealed.prekey), P.unb64(sealed.req));
  const sig = P.b64(sign(concat(ctx, hash(P.unb64(sealed.box))), thief.privateKey));
  assert.throws(() => w.open({ ...sealed, phone: thiefId, sig }), code('box_invalid'));
});

test('attack: a request for one machine is worthless on another', () => {
  const a = world(),
    b = world();
  b.phones.set(a.id, { publicKey: a.phone.publicKey });
  assert.throws(() => b.open(a.seal(a.call())), code('signature_invalid'));
});

test('attack: replay during the key’s lifetime', () => {
  const w = world();
  const e = w.seal(w.call());
  const first = w.guard.begin(w.open(e));
  assert.ok(first.action === 'run');
  assert.equal(w.guard.begin(w.open(e)).action, 'wait');
  first.done({ status: 201, body: utf8('done') });
  const again = w.guard.begin(w.open(e));
  assert.ok(again.action === 'again');
  assert.equal(again.outcome.status, 201);
  const read = w.seal(w.call({ method: 'GET', body: undefined }));
  run(w.guard.begin(w.open(read)), { status: 200 });
  assert.throws(() => w.guard.begin(w.open(read)), code('replayed'));
});

test('attack: message held back and delivered later', () => {
  const w = world();
  const e = w.seal(w.call());
  w.clock.t = TIMES.prekeyRenew + TIMES.prekeyGrace - 1;
  w.open(e);
  w.clock.t += 1;
  assert.throws(() => w.open(e), code('prekey_unknown'));
});

test('attack: replay after the machine restarts', () => {
  const w = world();
  const e = w.seal(w.call());
  const before = w.prekey().boot;
  w.guard = new P.HostGuard(w.host, () => w.clock.t);
  assert.throws(() => P.openCall(e, { hostId: w.hostId, phones: w.phones, prekeys: w.guard.prekeys() }), code('prekey_unknown'));
  assert.notDeepEqual(P.openPrekey(w.guard.record(), w.hostId).boot, before);
});

test('lost response: retry with a newer key, a single execution', () => {
  const w = world();
  const c = w.call();
  run(w.guard.begin(w.open(w.seal(c))), { status: 200 });
  w.clock.t = TIMES.retryFor;
  assert.equal(w.guard.begin(w.open(w.seal(c))).action, 'again');
  const other = { ...w.call(), req: c.req };
  assert.throws(() => w.guard.begin(w.open(w.seal(other))), code('request_id_reused'));
});

test('the request memory lasts longer than the keys and the retries', () => {
  assert.ok(TIMES.remember > TIMES.prekeyRenew + TIMES.prekeyGrace);
  assert.ok(TIMES.remember > TIMES.retryFor);
});

test('identifier reused with other content; memory full: refusal, never forgetting', () => {
  const w = world();
  const base = { phone: w.id, req: 'x', method: 'POST' };
  w.guard.begin({ ...base, digest: 'a' });
  assert.throws(() => w.guard.begin({ ...base, digest: 'b' }), code('request_id_reused'));
  for (let i = 1; i < 5000; i++) w.guard.begin({ ...base, req: String(i), digest: 'a' });
  assert.throws(() => w.guard.begin({ ...base, req: 'extra', digest: 'a' }), code('too_many_requests'));
});

test('old private keys are wiped', () => {
  const w = world();
  const old = w.guard.prekeys()[0]?.privateKey ?? assert.fail('no key');
  w.clock.t = TIMES.prekeyRenew + TIMES.prekeyGrace;
  w.guard.prekeys();
  assert.ok(old.every((b) => b === 0));
});

test('ambiguous paths refused', () => {
  for (const ok of ['/api/agents', '/api/missions?limit=1&q=a%20b', '/api/agents/jeu-elise.main']) assert.equal(P.checkPath(ok), ok);
  for (const bad of [
    '/api/../x',
    '/api/a/../b',
    '/api/./a',
    '/api//a',
    '/api/%2e%2e/a',
    '/api/a%2Fb',
    '/api/a%5cb',
    '/api/a%252e',
    '/api/a\\b',
    '/api/a#b',
    '/api/a b',
    '/api/\u00e9',
    '/api/a\r\nX: y',
    '/other',
    'http://x/api/',
    '',
    null,
    `/api/${'a'.repeat(3000)}`,
  ]) {
    assert.throws(() => P.checkPath(bad), code('path_invalid'), String(bad));
  }
});

// ---- Response ----

type World = ReturnType<typeof world>;
function stream<T>(w: World, c: P.Call, build: (out: P.ResponseWriter) => T): T {
  const opened = w.open(w.seal(c));
  const out = P.responseWriter({ key: opened.key, hostId: w.hostId, phone: opened.phone, req: opened.req });
  return build(out);
}
const reader = (w: World, c: P.Call, over: Partial<Parameters<typeof P.responseReader>[0]> = {}) =>
  P.responseReader({ key: c.key, hostId: w.hostId, phone: P.phoneIdOf(w.phone.publicKey), req: c.req, ...over });

test('response: stream split arbitrarily, large content', () => {
  const w = world(),
    c = w.call();
  const body = random(200_000);
  const bytes = stream(w, c, (o) => concat(o.head({ status: 200, type: 'text/plain' }), o.data(body), o.end()));
  for (const step of [1009, 65_536, bytes.length]) {
    const r = reader(w, c);
    const got = [];
    for (let i = 0; i < bytes.length; i += step) got.push(...r.push(bytes.subarray(i, i + step)));
    r.finish();
    assert.deepEqual(headOf(got[0]), { status: 200, type: 'text/plain' });
    assert.deepEqual(concat(...got.slice(1).map(dataOf)), body);
  }
});

test('attack: response cut, modified, reordered, extended or misaddressed', () => {
  const w = world(),
    c = w.call();
  const parts = stream(w, c, (o) => [o.head({ status: 200 }), o.data(utf8('one')), o.data(utf8('two')), o.end()] as const);
  const [head, one, two, end] = parts;
  const cut = reader(w, c);
  cut.push(concat(...parts.slice(0, 3)));
  assert.throws(() => cut.finish(), code('response_truncated'));
  assert.throws(() => reader(w, c).push(concat(head, two, one, end)), code('response_invalid'));
  assert.throws(() => reader(w, c).push(concat(head, one, one)), code('response_invalid'));
  assert.throws(() => reader(w, c).push(concat(...parts, new Uint8Array([0]))), code('response_invalid'));
  const flipped = concat(...parts);
  flip(flipped, flipped.length - 3);
  assert.throws(() => reader(w, c).push(flipped), code('response_invalid'));
  for (const over of [{ key: random(32) }, { req: random(16) }, { phone: random(32) }, { hostId: random(32) }]) {
    assert.throws(() => reader(w, c, over).push(concat(...parts)), code('response_invalid'));
  }
  assert.throws(() => reader(w, c).push(concat(head.subarray(0, 32), new Uint8Array([255, 255, 255, 255]))), code('response_invalid'));
});

// ---- QR and pairing ----

const qrOf = (w: World, secret: Uint8Array) => P.encodeQr({ relay: RELAY, hostId: w.hostId, secret });
function pair(w: World, { secret, name = 'Pixel 8', scanned = secret }: { secret: P.Bytes; name?: string; scanned?: P.Bytes }) {
  const p = P.newPairing({ phone: w.phone, hostId: w.hostId, secret: scanned, name });
  const envelope = P.sealPairing(p, { phone: w.phone, hostId: w.hostId, prekey: w.prekey() });
  return { p, envelope, open: () => P.openPairing(envelope, { hostId: w.hostId, secret, prekeys: w.guard.prekeys() }) };
}

test('a tampered phone does not bypass the machine’s checks', () => {
  const w = world();
  const send = (over: Record<string, unknown>) =>
    w.open(
      w.seal({
        ...w.call(),
        inner: utf8(JSON.stringify({ v: 1, key: P.b64(random(32)), method: 'GET', path: '/api/agents', token: TOKEN, ...over })),
      }),
    );
  assert.equal(send({}).path, '/api/agents');
  assert.throws(() => send({ path: '/api/agents/../secrets' }), code('path_invalid'));
  for (const over of [
    { method: 'CONNECT' },
    { token: 'other' },
    { token: `${TOKEN}\r\nX: y` },
    { type: 'a\nb' },
    { unknown: 1 },
    { key: 'AA' },
    { body: 5 },
  ]) {
    assert.throws(() => send(over), code('inner_invalid'), JSON.stringify(over));
  }
  assert.throws(() => send({ v: 2 }), code('version_unsupported'));
});

test('attack: point off the curve', () => {
  const w = world(),
    e = w.seal(w.call());
  const box = P.unb64(e.box);
  box.fill(1, 1, 65);
  const ctx = tagged('timon-relay/v1/request/rpc', w.hostId, P.unb64(w.id), P.unb64(e.prekey), P.unb64(e.req));
  const sig = P.b64(sign(concat(ctx, hash(box)), w.phone.privateKey));
  assert.throws(() => w.open({ ...e, box: P.b64(box), sig }), code('box_invalid'));
  const bad = new Uint8Array(65).fill(1);
  bad[0] = 4;
  w.phones.set(w.id, { publicKey: bad });
  assert.throws(() => w.open(e), code('signature_invalid'));
  assert.throws(() => boxSeal(utf8('x'), bad, 'i', undefined));
});

test('QR: round trip, secret never sent to the server, no Timon code', () => {
  const w = world(),
    secret = random(32);
  const qr = qrOf(w, secret);
  assert.deepEqual(P.decodeQr(qr), { relay: RELAY, hostId: w.hostId, secret });
  const sent = new URL(qr);
  assert.ok(!(sent.origin + sent.pathname + sent.search).includes(P.b64(secret)));
  assert.ok(qr.length < 200);
});

test('QR: invalid forms refused', () => {
  const w = world(),
    good = qrOf(w, random(32));
  for (const bad of [
    good.replace('https', 'http'),
    good.replace('https', 'timonchat'),
    good + '&x=1',
    good.replace('#', '?'),
    good.replace('/connect', '/other'),
    good.replace('https://', 'https://a:b@'),
    good.slice(0, -1),
    '',
    'x'.repeat(600),
    null,
  ]) {
    assert.throws(() => P.decodeQr(bad), code('qr_invalid'), String(bad));
  }
  assert.throws(() => P.decodeQr(good.replace('v=1', 'v=2')), code('version_unsupported'));
  assert.throws(() => P.encodeQr({ relay: 'http://127.0.0.1:8787', hostId: w.hostId, secret: random(32) }), code('qr_invalid'));
});

test('pairing: full outbound trip, the relay only receives fingerprints', () => {
  const w = world(),
    secret = random(32);
  const { p, envelope, open } = pair(w, { secret });
  const got = open();
  assert.equal(got.name, 'Pixel 8');
  assert.deepEqual(got.publicKey, w.phone.publicKey);
  assert.deepEqual(got.accessHash, P.accessHashOf(p.access));
  assert.ok(!JSON.stringify(envelope).includes('Pixel'));
  assert.notDeepEqual(P.pairAccessOf(secret), secret);
});

test('attack: pairing without the right secret, or phone key replaced', () => {
  const w = world(),
    secret = random(32);
  assert.throws(() => pair(w, { secret, scanned: random(32) }).open(), code('pair_secret_invalid'));
  const { p } = pair(w, { secret });
  const thief = P.newIdentity();
  const envelope = P.sealPairing(p, { phone: thief, hostId: w.hostId, prekey: w.prekey() });
  assert.throws(() => P.openPairing(envelope, { hostId: w.hostId, secret, prekeys: w.guard.prekeys() }), code('inner_mismatch'));
});

test('attack: a pairing envelope does not pass for a request, nor the reverse', () => {
  const w = world(),
    secret = random(32);
  assert.throws(() => w.open(pair(w, { secret }).envelope), code('signature_invalid'));
  assert.throws(() => P.openPairing(w.seal(w.call()), { hostId: w.hostId, secret, prekeys: w.guard.prekeys() }), P.ProtocolError);
});

test('misleading phone names refused', () => {
  const w = world(),
    secret = random(32);
  for (const name of ['', ' a', 'a\nb', 'a‮b', 'a​b', 'x'.repeat(65)])
    assert.throws(() => pair(w, { secret, name }), code('name_invalid'), JSON.stringify(name));
  const accented = 'Téléphone d’Élise 📱'; // french-ok: an accented phone name must pass
  assert.equal(pair(w, { secret, name: accented }).open().name, accented);
});

test('six digits', () => {
  for (let i = 0; i < 500; i++) assert.match(P.newDigits(), /^\d{6}$/);
  assert.ok(P.digitsMatch('012345', '012345'));
  for (const bad of ['12345', '012346', ' 012345', 12345, null, '٠١٢٣٤٥']) assert.ok(!P.digitsMatch('012345', bad));
});

// ---- Relay ----

test('relay login: identity derived from the key, answer unusable elsewhere', () => {
  const w = world(),
    challenge = random(32);
  const login = P.signLogin(w.host, RELAY, challenge);
  assert.equal(P.openLogin(login, RELAY, challenge), P.b64(P.hostIdOf(w.host.publicKey)));
  assert.throws(() => P.openLogin(login, 'https://pirate.example', challenge), code('login_invalid'));
  assert.throws(() => P.openLogin(login, RELAY, random(32)), code('login_invalid'));
  assert.throws(() => P.openLogin({ ...login, hk: P.b64(P.newIdentity().publicKey) }, RELAY, challenge), code('login_invalid'));
});

test('base64url: a single accepted spelling', () => {
  assert.throws(() => P.unb64('AB'), code('bad_encoding'));
  assert.throws(() => P.unb64('AA=='), code('bad_encoding'));
  assert.throws(() => P.unb64('A+/_'), code('bad_encoding'));
});

test('random bytes: always a protocol error, never a crash', () => {
  const w = world(),
    good = w.seal(w.call()),
    secret = random(32);
  const junk = [undefined, null, 0, '', [], {}, 'A'.repeat(43), true, Number.NaN];
  for (const field of Object.keys(good))
    for (const value of junk) {
      if (field === 'v' && value === true) continue;
      const bad = { ...good, [field]: value };
      assert.throws(() => w.open(bad), P.ProtocolError, `${field}=${String(value)}`);
      assert.throws(() => P.openPairing(bad, { hostId: w.hostId, secret, prekeys: w.guard.prekeys() }), P.ProtocolError);
    }
  for (let i = 0; i < 2000; i++) {
    const r = P.responseReader({ key: random(32), hostId: w.hostId, phone: random(32), req: random(16) });
    try {
      r.push(random(1 + (i % 300)));
    } catch (e) {
      assert.ok(e instanceof P.ProtocolError);
    }
    assert.throws(() => r.finish(), code('response_truncated'));
  }
});

// ---- Vectors ----

const V = JSON.parse(readFileSync(new URL('./fixtures/mobile-app-protocol-vectors.json', import.meta.url), 'utf8')) as Vectors;
const u = (s: string) => P.unb64(s);
const host = P.newIdentity(u(V.keys.hostPrivate));
const phone = P.newIdentity(u(V.keys.phonePrivate));
const hostId = P.hostIdOf(host.publicKey);

test('vectors: identities, QR and relay login', () => {
  assert.equal(P.b64(host.publicKey), V.keys.hostPublicKey);
  assert.equal(P.b64(P.hostIdOf(host.publicKey)), V.keys.hostId);
  assert.equal(P.b64(P.phoneIdOf(phone.publicKey)), V.keys.phoneId);
  assert.equal(P.encodeQr({ relay: V.qr.relay, hostId, secret: u(V.qr.secret) }), V.qr.text);
  assert.equal(P.b64(P.accessHashOf(P.pairAccessOf(u(V.qr.secret)))), V.qr.pairAccessHash);
  assert.equal(P.openLogin(V.login.message, V.login.relay, u(V.login.challenge)), V.keys.hostId);
});

test('vectors: ephemeral key, request and pairing', () => {
  const pub = P.openPrekey(V.prekey, hostId);
  assert.equal(P.b64(pub.id), V.keys.prekeyId);
  const prekeys = [{ ...pub, privateKey: u(V.keys.prekeyPrivate) }];
  const phones = new Map([[V.keys.phoneId, { publicKey: phone.publicKey }]]);
  const c = P.openCall(V.call.envelope, { hostId, phones, prekeys });
  assert.equal(c.path, '/api/missions?x=1');
  assert.ok(c.body);
  assert.equal(text(c.body), '{"texte":"Élise ✓"}'); // french-ok: accented text of the shared vectors
  assert.equal(P.b64(c.key), V.call.key);
  const p = P.openPairing(V.pairing.envelope, { hostId, secret: u(V.qr.secret), prekeys });
  assert.equal(p.name, 'Téléphone d’Élise'); // french-ok: accented name of the shared vectors
  assert.equal(P.b64(p.accessHash), V.pairing.accessHash);
});

test('vectors: complete response, then cut off', () => {
  const make = () => P.responseReader({ key: u(V.call.key), hostId, phone: P.phoneIdOf(phone.publicKey), req: u(V.call.envelope.req) });
  const r = make();
  const got = r.push(u(V.response.bytes));
  r.finish();
  assert.deepEqual(headOf(got[0]), V.response.head);
  assert.equal(P.b64(concat(...got.slice(1).map(dataOf))), V.response.body);
  const cut = make();
  cut.push(u(V.response.truncated));
  assert.throws(() => cut.finish(), { code: 'response_truncated' });
});

// ---- Memory ----

test('memory: an answer too long to keep is replayed without its content', () => {
  const w = world();
  const base = { phone: w.id, method: 'POST', digest: 'a' };
  run(w.guard.begin({ ...base, req: 'long' }), { status: 201, body: new Uint8Array(MAX_KEPT_BODY + 1) });
  assert.deepEqual(w.guard.begin({ ...base, req: 'long' }), { action: 'again', outcome: { status: 201, body: null, bodyDropped: true } });
});

test('memory: kept answers have a total limit, and the oldest go first without being forgotten', () => {
  const w = world();
  const count = MAX_KEPT_TOTAL / MAX_KEPT_BODY;
  const known = (req: number, phone: string) => {
    const turn = w.guard.begin({ phone, method: 'POST', digest: 'a', req: String(req) });
    return turn.action === 'again' ? (turn.outcome.body?.length ?? null) : assert.fail(turn.action);
  };
  const add = (req: number, phone: string) =>
    run(w.guard.begin({ phone, method: 'POST', digest: 'a', req: String(req) }), { status: 200, body: new Uint8Array(MAX_KEPT_BODY) });
  // Two phones: the limit is common to all of them.
  for (let i = 0; i < count; i++) add(i, i % 2 ? 'one' : 'two');
  assert.equal(known(0, 'two'), MAX_KEPT_BODY);
  add(count, 'one');
  assert.equal(known(0, 'two'), null); // still known: never executed twice
  assert.equal(known(1, 'one'), MAX_KEPT_BODY);
  // What a forgotten phone held serves the others again.
  w.guard.forget('one');
  for (let i = 0; i < count / 2; i++) add(count + 1 + i, 'two');
  assert.equal(known(2, 'two'), MAX_KEPT_BODY);
  // Same thing once its time is over.
  w.clock.t = TIMES.remember;
  for (let i = 0; i < count; i++) add(10 * count + i, 'two');
  assert.equal(known(10 * count, 'two'), MAX_KEPT_BODY);
});
