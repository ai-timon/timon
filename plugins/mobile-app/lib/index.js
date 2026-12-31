// src/timon.ts
var timon;
function useTimon(api) {
  timon = api;
}

// src/alerts.ts
var SENDING_MAX = 20;
function isAwaited(kind, engaged, origin) {
  return kind === "question" || Number(engaged) === 1 || origin === "user" || origin === "routine";
}
function relayEvents(ctx, push, isOn) {
  let sending = 0;
  const notify = async ({ mission, agent, kind }) => {
    const owner = ctx.user()?.id;
    if (!isOn() || !owner || !mission || !agent) return;
    const row2 = await ctx.missions.get(mission).catch(() => void 0);
    if (!row2 || !isAwaited(kind, row2.user_engaged, timon.missions.originOf(mission))) return;
    if (sending >= SENDING_MAX) {
      ctx.log.warn("[push] notification dropped: too many under way");
      return;
    }
    sending += 1;
    void push.event(owner, { kind, mission, agent }).catch((error) => {
      ctx.log.warn(`[push] notification not sent: ${error instanceof Error ? error.message : "failed"}`);
    }).finally(() => {
      sending -= 1;
    });
  };
  const stops = [
    ctx.events.on("question_pending", (event) => notify({ kind: "question", mission: event.question.missionId, agent: event.question.agent })),
    ctx.events.on("turn_complete", (event) => event.outcome === "cancelled" ? void 0 : notify({ kind: "reply", mission: event.missionId, agent: event.agent }))
  ];
  return () => {
    for (const stop of stops) stop();
  };
}

// src/host/cloudflare.ts
import { Resolver } from "node:dns/promises";

// src/relay-worker.ts
var RELAY_WORKER_CONFIG = {
  "compatibility_date": "2026-06-01",
  "compatibility_flags": [
    "nodejs_compat"
  ],
  "durable_objects": [
    {
      "name": "MACHINE",
      "class_name": "Machine"
    }
  ],
  "migration": {
    "tag": "v1",
    "new_sqlite_classes": [
      "Machine"
    ]
  },
  "ratelimits": [
    {
      "name": "PER_IP",
      "namespace_id": "1001",
      "simple": {
        "limit": 600,
        "period": 60
      }
    },
    {
      "name": "PER_PHONE",
      "namespace_id": "1002",
      "simple": {
        "limit": 300,
        "period": 60
      }
    }
  ]
};
var RELAY_WORKER_MODULES = {
  "worker.mjs": [
    '// "timon-relay" relay on Cloudflare. Specification: remote-phone/protocol/SPEC.md in the ai-timon/timon-mobile-app repository, section 8.',
    "// It sees only encrypted envelopes, logs nothing and writes nothing to disk.",
    "// french-ok-file: the page behind the QR code speaks both languages of the mobile app",
    "import { DurableObject } from 'cloudflare:workers'",
    "import { accessHashOf, b64, readLogin, unb64 } from './index.mjs'",
    "import { random } from './bytes.mjs'",
    "",
    "const LIMIT = {",
    "  small: 16 * 1024,",
    "  envelope: 17 * 1024 * 1024,",
    "  chunk: 1024 * 1024,",
    "  pending: 16,",
    "  phones: 50,",
    "  challenges: 1024,",
    "}",
    "const TIME = {",
    "  challenge: 60_000,",
    "  session: 60 * 60_000,",
    "  poll: 25_000,",
    "  grace: 3_000, // between two waits from the machine",
    "  head: 30_000,",
    "  idle: 60_000, // open stream with no word from the machine",
    "  stream: 10 * 60_000,",
    "}",
    "const HEADERS = {",
    "  'cache-control': 'no-store',",
    "  'x-content-type-options': 'nosniff',",
    "  'referrer-policy': 'no-referrer',",
    "  'strict-transport-security': 'max-age=31536000',",
    "}",
    "const ID = /^[A-Za-z0-9_-]{43}$/",
    "",
    "const json = (status, value) => Response.json(value, { status, headers: HEADERS })",
    "const error = (status, code) => json(status, { error: code })",
    "// Unknown machine, offline or access refused: always the same response.",
    "const unavailable = () => error(503, 'unavailable')",
    "",
    'const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">',
    "<title>Connect to Timon</title><style>body{font:17px/1.5 system-ui;max-width:26em;margin:15vh auto;padding:0 1.5em}</style>",
    "<h1>Open TimonApp</h1><p>Scan this QR code from TimonApp, with “Scan the QR code”. This page cannot connect your phone.</p>",
    // i18n-exempt: page of the relay, in both languages of the mobile app
    '<p lang="fr">Ce QR code se scanne depuis TimonApp, avec « Scanner le QR code ». Cette page ne peut pas connecter votre téléphone.</p></html>`',
    "",
    "export default {",
    "  async fetch(request, env) {",
    "    const url = new URL(request.url)",
    "    const at = url.pathname.split('/')",
    "    if (request.method === 'GET' && url.pathname === '/health') return json(200, { ok: true })",
    "    if (request.method === 'GET' && url.pathname === '/connect') {",
    `      return new Response(PAGE, { headers: { ...HEADERS, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } })`,
    "    }",
    "    // /v1/host/<machine>/… and /v1/phone/<machine>/…",
    "    if (at[1] !== 'v1' || (at[2] !== 'host' && at[2] !== 'phone') || !ID.test(at[3] ?? '')) return error(404, 'not_found')",
    "    // A logged-in machine's exchanges are already protected by its session.",
    "    const authenticated = at[2] === 'host' && at[4] !== 'challenge' && at[4] !== 'session'",
    "    if (!authenticated && !(await env.PER_IP.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' })).success) return error(429, 'too_many_requests')",
    "    const allowed = (env.ALLOWED_HOSTS ?? '').split(',').map((x) => x.trim()).filter(Boolean)",
    "    if (!allowed.includes(at[3])) return at[2] === 'host' ? error(403, 'host_not_allowed') : unavailable()",
    "    return env.MACHINE.getByName(at[3]).fetch(request)",
    "  },",
    "}",
    "",
    "/** Reads a body, stopping as soon as it exceeds the limit, whatever `content-length` says. */",
    "async function read(request, max) {",
    "  if (Number(request.headers.get('content-length') ?? 0) > max) return null",
    "  if (!request.body) return new Uint8Array(0)",
    "  const parts = []",
    "  let size = 0",
    "  for await (const part of request.body) {",
    "    size += part.length",
    "    if (size > max) return null",
    "    parts.push(part)",
    "  }",
    "  const out = new Uint8Array(size)",
    "  let at = 0",
    "  for (const part of parts) { out.set(part, at); at += part.length }",
    "  return out",
    "}",
    "async function readJson(request, max) {",
    "  const bytes = await read(request, max)",
    "  if (!bytes) return null",
    "  try {",
    "    const value = JSON.parse(new TextDecoder().decode(bytes))",
    "    return value && typeof value === 'object' && !Array.isArray(value) ? value : null",
    "  } catch { return null }",
    "}",
    "const bearer = (request) => /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? null",
    "const digestOf = (token) => { try { return b64(accessHashOf(unb64(token, 32))) } catch { return null } }",
    "",
    "/** Returns the identifier proven by the signature. WebCrypto also refuses keys off the curve. */",
    "async function identify(body, origin) {",
    "  const login = readLogin(body, origin, unb64(body.challenge, 32))",
    "  const key = await crypto.subtle.importKey('raw', login.publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])",
    "  return (await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, login.signature, login.message)) ? login.id : null",
    "}",
    "",
    "/** One object per machine. Everything lives in memory: if it disappears, the machine reconnects and resends its state. */",
    "export class Machine extends DurableObject {",
    "  challenges = new Map()",
    "  session = null // { digest, until }",
    "  replaced = null",
    "  state = null // { prekey, phones:Set, pair }",
    "  jobs = new Map()",
    "  queue = []",
    "  poll = null",
    "  lastPoll = 0",
    "",
    "  async fetch(request) {",
    "    const url = new URL(request.url)",
    "    const [, , side, machine, action, id] = url.pathname.split('/')",
    "    const route = `${request.method} ${side}/${action}`",
    "    if (route === 'POST host/challenge') return this.challenge()",
    "    if (route === 'POST host/session') return this.login(request, machine, url.origin)",
    "    if (side === 'host') {",
    "      const digest = digestOf(bearer(request))",
    "      if (digest && digest === this.replaced) return error(409, 'host_replaced')",
    "      if (!digest || digest !== this.session?.digest || Date.now() > this.session.until) return error(401, 'session_required')",
    "      if (route === 'PUT host/state') return this.setState(request)",
    "      if (route === 'GET host/next') return this.next(request)",
    "      if (route === 'POST host/reply') return this.reply(request, id, url.searchParams)",
    "      return error(404, 'not_found')",
    "    }",
    "    const digest = digestOf(bearer(request))",
    "    const online = this.state && (this.poll || Date.now() - this.lastPoll < TIME.grace)",
    "    const phone = digest && this.state?.phones.has(digest)",
    "    const pair = digest && this.state?.pair === digest",
    "    if (!online || (!phone && !pair)) return unavailable()",
    "    if (!(await this.env.PER_PHONE.limit({ key: digest })).success) return error(429, 'too_many_requests')",
    "    if (route === 'GET phone/prekey') return json(200, this.state.prekey)",
    "    if (route === 'POST phone/rpc' && phone) return this.ask(request, 'rpc')",
    "    if (route === 'POST phone/pair' && pair) return this.ask(request, 'pair')",
    "    return unavailable()",
    "  }",
    "",
    "  // ---- Machine ----",
    "",
    "  challenge() {",
    "    const now = Date.now()",
    "    for (const [key, until] of this.challenges) if (until < now) this.challenges.delete(key)",
    "    // Anyone may ask for one: the oldest gives way, so that nobody can keep the machine from logging in.",
    "    if (this.challenges.size >= LIMIT.challenges) this.challenges.delete(this.challenges.keys().next().value)",
    "    const value = b64(random(32))",
    "    this.challenges.set(value, now + TIME.challenge)",
    "    return json(200, { challenge: value })",
    "  }",
    "",
    "  async login(request, machine, origin) {",
    "    const body = await readJson(request, LIMIT.small)",
    "    const until = this.challenges.get(body?.challenge)",
    "    this.challenges.delete(body?.challenge) // single use, even on failure",
    "    if (!until || until < Date.now()) return error(401, 'challenge_invalid')",
    "    if ((await identify(body, origin).catch(() => null)) !== machine) return error(403, 'login_invalid')",
    "    const token = b64(random(32))",
    "    this.replaced = this.session?.digest ?? null",
    "    this.session = { digest: digestOf(token), until: Date.now() + TIME.session }",
    "    this.state = null",
    "    this.poll?.(error(409, 'host_replaced'))",
    "    for (const job of [...this.jobs.values()]) job.close('unavailable')",
    "    return json(200, { session: token, seconds: TIME.session / 1000 })",
    "  }",
    "",
    "  async setState(request) {",
    "    const body = await readJson(request, LIMIT.small)",
    "    const ok = body && body.prekey && typeof body.prekey === 'object' && JSON.stringify(body.prekey).length < 1024 &&",
    "      Array.isArray(body.phones) && body.phones.length <= LIMIT.phones && body.phones.every((x) => ID.test(x)) &&",
    "      (body.pair === null || ID.test(body.pair))",
    "    if (!ok) return error(400, 'state_invalid')",
    "    this.state = { prekey: body.prekey, phones: new Set(body.phones), pair: body.pair }",
    "    this.lastPoll = Date.now() // it has just spoken: its wait follows",
    "    return json(200, { ok: true })",
    "  }",
    "",
    "  next(request) {",
    "    this.poll?.(error(409, 'poll_replaced'))",
    "    this.lastPoll = Date.now()",
    "    return new Promise((resolve) => {",
    "      const finish = (response) => {",
    "        if (this.poll !== finish) return",
    "        clearTimeout(timer)",
    "        this.poll = null",
    "        this.lastPoll = Date.now()",
    "        resolve(response)",
    "      }",
    "      const timer = setTimeout(() => finish(new Response(null, { status: 204, headers: HEADERS })), TIME.poll)",
    "      this.poll = finish",
    "      request.signal?.addEventListener('abort', () => finish(new Response(null, { status: 204 })))",
    "      this.hand()",
    "    })",
    "  }",
    "",
    "  hand() {",
    "    while (this.poll && this.queue.length) {",
    "      const job = this.queue.shift()",
    "      if (!this.jobs.has(job.id)) continue",
    "      this.poll(new Response(job.envelope, { headers: { ...HEADERS, 'content-type': 'application/json', 'x-job': job.id, 'x-kind': job.kind } }))",
    "      job.envelope = null",
    "    }",
    "  }",
    "",
    "  /** Numbered pieces: a repeated send is recognised, a gap is refused. */",
    "  async reply(request, id, params) {",
    "    const job = this.jobs.get(id)",
    "    if (!job) return error(410, 'job_gone')",
    "    const n = Number(params.get('n'))",
    "    if (!Number.isInteger(n) || n < 0 || n > job.next) return error(409, 'out_of_order')",
    "    const bytes = await read(request, LIMIT.chunk)",
    "    if (!bytes) { job.close(); return error(413, 'too_large') } // the phone sees it at once",
    "    if (n < job.next) return json(200, { ok: true })",
    "    if (n === 0 && params.get('reject') === '1') { job.close('rejected'); return json(200, { ok: true }) }",
    "    job.next = n + 1",
    "    job.start()",
    "    try { if (bytes.length) await job.writer.write(bytes) } catch { job.close(); return error(410, 'job_gone') }",
    "    if (params.get('end') === '1') job.close()",
    "    return json(200, { ok: true })",
    "  }",
    "",
    "  // ---- Phone ----",
    "",
    "  async ask(request, kind) {",
    "    if (this.jobs.size >= LIMIT.pending) return error(429, 'too_many_requests')",
    "    const id = b64(random(16))",
    "    const pipe = new TransformStream()",
    "    const job = { id, kind, envelope: null, next: 0, writer: pipe.writable.getWriter(), start() {}, close() {} }",
    "    this.jobs.set(id, job) // the slot is taken before reading the body",
    "    const envelope = await read(request, LIMIT.envelope).catch(() => null)",
    "    if (!envelope?.length) { this.jobs.delete(id); return error(413, 'too_large') }",
    "    return new Promise((resolve) => {",
    "      let started = false",
    "      let timer = setTimeout(() => job.close('timeout'), TIME.head)",
    "      const end = setTimeout(() => job.close('timeout'), TIME.stream)",
    "      job.start = () => {",
    "        clearTimeout(timer)",
    "        timer = setTimeout(() => job.close('timeout'), TIME.idle)",
    "        if (started) return",
    "        started = true",
    "        resolve(new Response(pipe.readable, { headers: { ...HEADERS, 'content-type': 'application/octet-stream', 'content-encoding': 'identity' } }))",
    "      }",
    "      // Cut or finished: the last encrypted piece tells the phone, not the relay.",
    "      job.close = (reason) => {",
    "        if (!this.jobs.delete(id)) return",
    "        clearTimeout(timer)",
    "        clearTimeout(end)",
    '        // "Unavailable" promises nothing was executed: only if the machine has not received the request.',
    "        if (!started) resolve(reason === 'rejected' ? error(409, 'rejected') : reason === 'timeout' || !job.envelope ? error(504, 'host_timeout') : unavailable())",
    "        job.writer.close().catch(() => {})",
    "      }",
    "      request.signal?.addEventListener('abort', () => job.close())",
    "      job.envelope = envelope",
    "      this.queue.push(job)",
    "      this.hand()",
    "    })",
    "  }",
    "}",
    ""
  ].join("\n"),
  "index.mjs": [
    '// "timon-relay" protocol v1: reference code. Specification: remote-phone/protocol/SPEC.md in the ai-timon/timon-mobile-app repository.',
    "import { TAG, b64, boxOpen, boxSeal, concat, equal, fail, gcmOpen, gcmSeal, hash, hmac, newAgreementKey, newSigningKey, random, randomBelow, sign, streamKey, tagged, text, unb64, utf8, verify } from './bytes.mjs'",
    "",
    "export { ProtocolError } from './bytes.mjs'",
    "export { b64, unb64 } from './bytes.mjs'",
    "export { HostGuard } from './guard.mjs'",
    "",
    "export const VERSION = 1",
    "export const LIMITS = Object.freeze({",
    "  body: 8 * 1024 * 1024,",
    "  box: 12 * 1024 * 1024,",
    "  frame: 64 * 1024,",
    "  path: 2048,",
    "  name: 64,",
    "  qr: 512,",
    "})",
    "",
    "const D = Object.freeze({",
    "  hostId: 'timon-relay/v1/host-id',",
    "  phoneId: 'timon-relay/v1/phone-id',",
    "  prekey: 'timon-relay/v1/prekey',",
    "  rpc: 'timon-relay/v1/request/rpc',",
    "  pair: 'timon-relay/v1/request/pair',",
    "  response: 'timon-relay/v1/response',",
    "  login: 'timon-relay/v1/relay-login',",
    "  pairAccess: 'timon-relay/v1/pair-access',",
    "  pairMac: 'timon-relay/v1/pair-mac',",
    "  accessHash: 'timon-relay/v1/access-hash',",
    "})",
    "",
    "// ---- Identities ------------------------------------------------------------",
    "",
    "/** ECDSA P-256 signing pair: the machine's identity, or a phone's key. */",
    "export const newIdentity = (scalar) => newSigningKey(scalar)",
    "export const hostIdOf = (publicKey) => hash(tagged(D.hostId, publicKey))",
    "export const phoneIdOf = (publicKey) => hash(tagged(D.phoneId, publicKey))",
    "export const accessHashOf = (access) => hash(tagged(D.accessHash, access))",
    "",
    "// ---- QR --------------------------------------------------------------------",
    "",
    "function cleanRelay(value, allowLoopback) {",
    "  let url",
    "  try { url = new URL(value) } catch { return fail('qr_invalid') }",
    "  const loopback = allowLoopback && url.protocol === 'http:' && url.hostname === '127.0.0.1'",
    "  if ((url.protocol !== 'https:' && !loopback) || url.username || url.password) fail('qr_invalid')",
    "  return url",
    "}",
    "",
    "/** The secret is after `#`: a browser never sends it to the server. */",
    "export function encodeQr({ relay, hostId, secret }, { allowLoopback = false } = {}) {",
    "  const url = cleanRelay(relay, allowLoopback)",
    "  return `${url.origin}/connect#v=${VERSION}&h=${b64(hostId)}&s=${b64(secret)}`",
    "}",
    "",
    "export function decodeQr(value, { allowLoopback = false } = {}) {",
    "  if (typeof value !== 'string' || value.length > LIMITS.qr) fail('qr_invalid')",
    "  const url = cleanRelay(value, allowLoopback)",
    "  if (url.pathname !== '/connect' || url.search) fail('qr_invalid')",
    "  const m = /^#v=(\\d{1,3})&h=([A-Za-z0-9_-]{43})&s=([A-Za-z0-9_-]{43})$/.exec(url.hash)",
    "  if (!m) fail('qr_invalid')",
    "  if (Number(m[1]) !== VERSION) fail('version_unsupported')",
    "  return { relay: url.origin, hostId: unb64(m[2], 32, 'qr_invalid'), secret: unb64(m[3], 32, 'qr_invalid') }",
    "}",
    "",
    "/** Temporary relay access token, valid for the duration of pairing. Does not reveal the secret. */",
    "export const pairAccessOf = (secret) => hash(tagged(D.pairAccess, secret))",
    "const pairMacKeyOf = (secret) => hash(tagged(D.pairMac, secret))",
    "",
    "// ---- Machine's ephemeral key -------------------------------------------------",
    "",
    "const prekeyIdOf = (publicKey) => hash(publicKey).slice(0, 16)",
    "",
    "/** @param boot 16 bytes drawn when the plugin starts. */",
    "export function newPrekey(host, boot, scalar) {",
    "  const pair = newAgreementKey(scalar)",
    "  return {",
    "    id: prekeyIdOf(pair.publicKey),",
    "    boot,",
    "    publicKey: pair.publicKey,",
    "    privateKey: pair.privateKey,",
    "    record: {",
    "      v: VERSION,",
    "      hk: b64(host.publicKey),",
    "      epk: b64(pair.publicKey),",
    "      boot: b64(boot),",
    "      sig: b64(sign(tagged(D.prekey, hostIdOf(host.publicKey), boot, pair.publicKey), host.privateKey)),",
    "    },",
    "  }",
    "}",
    "",
    "/** Phone side. `hostId` is the fingerprint read from the QR and then kept: the announced key must match it. */",
    "export function openPrekey(record, hostId) {",
    "  if (record?.v !== VERSION) fail('version_unsupported')",
    "  const hostPublicKey = unb64(record.hk, 65, 'prekey_invalid')",
    "  if (!equal(hostIdOf(hostPublicKey), hostId)) fail('host_changed')",
    "  const publicKey = unb64(record.epk, 65, 'prekey_invalid')",
    "  const boot = unb64(record.boot, 16, 'prekey_invalid')",
    "  verify(unb64(record.sig, 64, 'prekey_invalid'), tagged(D.prekey, hostId, boot, publicKey), hostPublicKey, 'prekey_invalid')",
    "  return { id: prekeyIdOf(publicKey), boot, publicKey }",
    "}",
    "",
    "// ---- Request envelope ---------------------------------------------------------",
    "",
    "/** Same context in the signature and in the box: it only opens for this sender and this request. */",
    "const context = (domain, hostId, phoneId, prekeyId, req) => tagged(domain, hostId, phoneId, prekeyId, req)",
    "",
    "function seal(domain, { inner, req, phone, hostId, prekey }) {",
    "  const phoneId = phoneIdOf(phone.publicKey)",
    "  const ctx = context(domain, hostId, phoneId, prekey.id, req)",
    "  const box = boxSeal(inner, prekey.publicKey, domain, ctx)",
    "  return {",
    "    v: VERSION,",
    "    phone: b64(phoneId),",
    "    prekey: b64(prekey.id),",
    "    req: b64(req),",
    "    box: b64(box),",
    "    sig: b64(sign(concat(ctx, hash(box)), phone.privateKey)),",
    "  }",
    "}",
    "",
    "function readEnvelope(envelope) {",
    "  if (envelope?.v !== VERSION) fail('version_unsupported')",
    "  if (typeof envelope.box !== 'string' || envelope.box.length > Math.ceil(LIMITS.box / 3) * 4) fail('too_large')",
    "  return {",
    "    phoneId: unb64(envelope.phone, 32, 'envelope_invalid'),",
    "    prekeyId: unb64(envelope.prekey, 16, 'envelope_invalid'),",
    "    req: unb64(envelope.req, 16, 'envelope_invalid'),",
    "    box: unb64(envelope.box, undefined, 'envelope_invalid'),",
    "    sig: unb64(envelope.sig, 64, 'envelope_invalid'),",
    "  }",
    "}",
    "",
    "function readInner(bytes, keys) {",
    "  let value",
    "  try { value = JSON.parse(text(bytes)) } catch { return fail('inner_invalid') }",
    "  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail('inner_invalid')",
    "  if (value.v !== VERSION) fail('version_unsupported')",
    "  for (const key of Object.keys(value)) if (!keys.includes(key)) fail('inner_invalid')",
    "  return value",
    "}",
    "",
    "// ---- Ordinary request -----------------------------------------------------------",
    "",
    "const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']",
    "const TOKEN = /^tdev_[A-Za-z0-9_-]{16,256}$/",
    "const MEDIA = /^[\\x20-\\x7e]{1,200}$/",
    "",
    "/** A path that two programs would read differently is refused before the route list. */",
    "export function checkPath(path) {",
    "  if (typeof path !== 'string' || path.length > LIMITS.path || !/^\\/api\\/[\\x21-\\x7e]*$/.test(path)) fail('path_invalid')",
    "  const bare = path.split('?')[0]",
    "  if (/[\\\\#]/.test(path) || bare.includes('//') || /%(2e|2f|5c|00|25)/i.test(bare)) fail('path_invalid')",
    "  if (bare.split('/').some((part) => part === '.' || part === '..')) fail('path_invalid')",
    "  return path",
    "}",
    "",
    "function checkCall({ method, path, token, type, accept, known }) {",
    "  if (!METHODS.includes(method)) fail('inner_invalid')",
    "  checkPath(path)",
    "  if (typeof token !== 'string' || !TOKEN.test(token)) fail('inner_invalid')",
    "  for (const value of [type, accept]) if (value !== undefined && (typeof value !== 'string' || !MEDIA.test(value))) fail('inner_invalid')",
    "  if (known !== undefined && !(method === 'GET' && /^[A-Za-z0-9_-]{43}$/.test(known))) fail('inner_invalid')",
    "}",
    "",
    "/**",
    " * Prepares a request. Keep the result: a retry reuses `inner` and `req`",
    " * byte for byte, which lets the machine avoid executing twice.",
    " */",
    "/** `known`: SHA-256 of the last content received; if it has not changed, the machine answers 304 without resending it. */",
    "export function newCall({ method, path, token, type, accept, known, body }) {",
    "  checkCall({ method, path, token, type, accept, known })",
    "  if (body && body.length > LIMITS.body) fail('too_large')",
    "  const req = random(16)",
    "  const key = random(32)",
    "  const value = { v: VERSION, key: b64(key), method, path, token }",
    "  if (type !== undefined) value.type = type",
    "  if (accept !== undefined) value.accept = accept",
    "  if (known !== undefined) value.known = known",
    "  if (body) value.body = b64(body)",
    "  return { req, key, inner: utf8(JSON.stringify(value)) }",
    "}",
    "",
    "export const sealCall = (call, { phone, hostId, prekey }) =>",
    "  seal(D.rpc, { inner: call.inner, req: call.req, phone, hostId, prekey })",
    "",
    "/**",
    " * Machine side. `phones`: Map base64url identifier → { publicKey } of authorised phones.",
    " * `prekeys`: ephemeral keys still accepted. The signature is verified BEFORE any decryption.",
    " */",
    "export function openCall(envelope, { hostId, phones, prekeys }) {",
    "  const e = readEnvelope(envelope)",
    "  const phone = phones.get(envelope.phone) ?? fail('phone_unknown')",
    "  const ctx = context(D.rpc, hostId, e.phoneId, e.prekeyId, e.req)",
    "  verify(e.sig, concat(ctx, hash(e.box)), phone.publicKey, 'signature_invalid')",
    "  const prekey = prekeys.find((p) => equal(p.id, e.prekeyId)) ?? fail('prekey_unknown')",
    "  const bytes = boxOpen(e.box, prekey.privateKey, D.rpc, ctx)",
    "  const value = readInner(bytes, ['v', 'key', 'method', 'path', 'token', 'type', 'accept', 'known', 'body'])",
    "  checkCall(value)",
    "  const body = value.body === undefined ? null : unb64(value.body, undefined, 'inner_invalid')",
    "  if (body && body.length > LIMITS.body) fail('too_large')",
    "  return {",
    "    phone: envelope.phone, req: envelope.req, key: unb64(value.key, 32, 'inner_invalid'), digest: b64(hash(bytes)),",
    "    method: value.method, path: value.path, token: value.token, type: value.type, accept: value.accept, known: value.known, body,",
    "  }",
    "}",
    "",
    "// ---- Pairing ---------------------------------------------------------------------",
    "",
    "function checkName(name) {",
    "  if (typeof name !== 'string' || name.trim() !== name || name.length < 1 || name.length > LIMITS.name) fail('name_invalid')",
    "  // No control character, and no character that is invisible or reverses the text direction.",
    "  if (/[\\p{C}\\p{Zl}\\p{Zp}]/u.test(name)) fail('name_invalid')",
    "  return name",
    "}",
    "",
    "const pairMac = (secret, hostId, req, phonePk, access, key, name) =>",
    "  hmac(pairMacKeyOf(secret), tagged(D.pairMac, hostId, req, phonePk, access, key, hash(utf8(name))))",
    "",
    "export function newPairing({ phone, hostId, secret, name }) {",
    "  checkName(name)",
    "  const req = random(16)",
    "  const key = random(32)",
    "  const access = random(32)",
    "  const inner = utf8(JSON.stringify({",
    "    v: VERSION, key: b64(key), pk: b64(phone.publicKey), access: b64(access), name,",
    "    mac: b64(pairMac(secret, hostId, req, phone.publicKey, access, key, name)),",
    "  }))",
    "  return { req, key, access, inner }",
    "}",
    "",
    "export const sealPairing = (pairing, { phone, hostId, prekey }) =>",
    "  seal(D.pair, { inner: pairing.inner, req: pairing.req, phone, hostId, prekey })",
    "",
    "export function openPairing(envelope, { hostId, secret, prekeys }) {",
    "  const e = readEnvelope(envelope)",
    "  const ctx = context(D.pair, hostId, e.phoneId, e.prekeyId, e.req)",
    "  const prekey = prekeys.find((p) => equal(p.id, e.prekeyId)) ?? fail('prekey_unknown')",
    "  const bytes = boxOpen(e.box, prekey.privateKey, D.pair, ctx)",
    "  const value = readInner(bytes, ['v', 'key', 'pk', 'access', 'name', 'mac'])",
    "  const publicKey = unb64(value.pk, 65, 'inner_invalid')",
    "  if (!equal(phoneIdOf(publicKey), e.phoneId)) fail('inner_mismatch')",
    "  verify(e.sig, concat(ctx, hash(e.box)), publicKey, 'signature_invalid')",
    "  const name = checkName(value.name)",
    "  const key = unb64(value.key, 32, 'inner_invalid')",
    "  const access = unb64(value.access, 32, 'inner_invalid')",
    "  const mac = unb64(value.mac, 32, 'inner_invalid')",
    "  if (!equal(mac, pairMac(secret, hostId, e.req, publicKey, access, key, name))) fail('pair_secret_invalid')",
    "  return { phone: envelope.phone, req: envelope.req, publicKey, key, name, accessHash: accessHashOf(access), digest: b64(hash(bytes)) }",
    "}",
    "",
    "/** Six digits drawn by the machine, sent encrypted to the phone, never shown on the page. */",
    "export const newDigits = () => String(randomBelow(1_000_000)).padStart(6, '0')",
    "export const digitsMatch = (expected, given) =>",
    "  typeof given === 'string' && /^\\d{6}$/.test(given) && equal(utf8(expected), utf8(given))",
    "",
    "// ---- Streamed response ------------------------------------------------------------",
    "",
    "const SALT = 32",
    "const u32 = (n) => new Uint8Array([n >>> 24, n >>> 16, n >>> 8, n])",
    "",
    "/** A fresh key for each response, even if the request is replayed: the salt changes. */",
    "const responseKey = (key, salt, hostId, phoneId, req) => streamKey(key, salt, tagged(D.response, hostId, phoneId, req))",
    "",
    "/** 11-byte counter, then 1 for the last piece: no swapping, cutting or appending possible. */",
    "function frameNonce(index, last) {",
    "  const nonce = new Uint8Array(12)",
    "  new DataView(nonce.buffer).setUint32(7, index)",
    "  nonce[11] = last ? 1 : 0",
    "  return nonce",
    "}",
    "",
    "/** Each call returns bytes to send. `end` is mandatory: without it, the response counts as cut off. */",
    "export function responseWriter({ key, hostId, phone, req }) {",
    "  const salt = random(SALT)",
    "  const secret = responseKey(key, salt, hostId, unb64(phone, 32), unb64(req, 16))",
    "  let index = 0",
    "  let ended = false",
    "  const push = (bytes, last) => {",
    "    if (ended) fail('response_ended')",
    "    if (index >= 0xffffffff) fail('response_too_long')",
    "    const sealed = gcmSeal(secret, frameNonce(index, last), bytes)",
    "    return index++ ? concat(u32(sealed.length), sealed) : concat(salt, u32(sealed.length), sealed)",
    "  }",
    "  return {",
    "    head: (value) => index ? fail('response_started') : push(utf8(JSON.stringify(value)), false),",
    "    data(bytes) {",
    "      if (!index) fail('response_not_started')",
    "      const parts = []",
    "      for (let at = 0; at < bytes.length; at += LIMITS.frame) parts.push(push(bytes.subarray(at, at + LIMITS.frame), false))",
    "      return concat(...parts)",
    "    },",
    "    end() {",
    "      if (!index) fail('response_not_started')",
    "      const out = push(new Uint8Array(0), true)",
    "      ended = true",
    "      return out",
    "    },",
    "  }",
    "}",
    "",
    "/** Reads as data arrives, however the network splits it. `finish` throws if the end was not received. */",
    "export function responseReader({ key, hostId, phone, req }) {",
    "  let pending = new Uint8Array(0)",
    "  let secret = null",
    "  let index = 0",
    "  let ended = false",
    "  return {",
    "    push(chunk) {",
    "      const out = []",
    "      pending = concat(pending, chunk)",
    "      for (;;) {",
    "        if (ended) { if (pending.length) fail('response_invalid'); break }",
    "        if (!secret) {",
    "          if (pending.length < SALT) break",
    "          secret = responseKey(key, pending.subarray(0, SALT), hostId, phone, req)",
    "          pending = pending.slice(SALT)",
    "        }",
    "        if (pending.length < 4) break",
    "        const size = new DataView(pending.buffer, pending.byteOffset).getUint32(0)",
    "        if (size < TAG || size > LIMITS.frame + TAG) fail('response_invalid')",
    "        if (pending.length < 4 + size) break",
    "        // Only the last piece is empty: its size is enough to know which nonce to expect.",
    "        const last = size === TAG",
    "        const plain = gcmOpen(secret, frameNonce(index, last), pending.subarray(4, 4 + size), undefined, 'response_invalid')",
    "        pending = pending.slice(4 + size)",
    "        if (last) {",
    "          if (!index) fail('response_invalid')",
    "          ended = true",
    "        } else if (!index) {",
    "          let head",
    "          try { head = JSON.parse(text(plain)) } catch { fail('response_invalid') }",
    "          out.push({ head })",
    "        } else out.push({ data: plain })",
    "        index++",
    "      }",
    "      return out",
    "    },",
    "    finish() { if (!ended) fail('response_truncated') },",
    "  }",
    "}",
    "",
    "// ---- Machine login to the relay ------------------------------------------------------",
    "",
    "const originHash = (origin) => hash(utf8(new URL(origin).origin))",
    "",
    "/** The relay address is signed: a relay cannot reuse the answer elsewhere. */",
    "export const signLogin = (host, relay, challenge) => ({",
    "  hk: b64(host.publicKey),",
    "  sig: b64(sign(tagged(D.login, hostIdOf(host.publicKey), originHash(relay), challenge), host.privateKey)),",
    "})",
    "",
    "/** What to verify to accept a machine. Separate for relays that have their own ECDSA (WebCrypto). */",
    "export function readLogin({ hk, sig }, relay, challenge) {",
    "  const publicKey = unb64(hk, 65, 'login_invalid')",
    "  const id = hostIdOf(publicKey)",
    "  return { id: b64(id), publicKey, signature: unb64(sig, 64, 'login_invalid'), message: tagged(D.login, id, originHash(relay), challenge) }",
    "}",
    "",
    "/** Relay side. Returns the machine's identifier, derived from its key and never declared by it. */",
    "export function openLogin(login, relay, challenge) {",
    "  const { id, publicKey, signature, message } = readLogin(login, relay, challenge)",
    "  verify(signature, message, publicKey, 'login_invalid')",
    "  return id",
    "}",
    ""
  ].join("\n"),
  "bytes.mjs": [
    "// Bytes, strict base64url and primitives. Only `node:crypto`: P-256, SHA-256, HKDF, AES-256-GCM.",
    "// The same algorithms are built into Android (Keystore) and iOS (CryptoKit): no library to ship.",
    "import crypto from 'node:crypto'",
    "",
    "export class ProtocolError extends Error {",
    "  constructor(code) {",
    "    super(code)",
    "    this.name = 'ProtocolError'",
    "    this.code = code",
    "  }",
    "}",
    "export const fail = (code) => { throw new ProtocolError(code) }",
    "",
    "const encoder = new TextEncoder()",
    "const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })",
    "export const utf8 = (text) => encoder.encode(text)",
    "export const text = (bytes) => { try { return decoder.decode(bytes) } catch { return fail('bad_utf8') } }",
    "",
    "export function concat(...parts) {",
    "  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))",
    "  let at = 0",
    "  for (const p of parts) { out.set(p, at); at += p.length }",
    "  return out",
    "}",
    "",
    "/** Constant-time comparison. */",
    "export const equal = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b)",
    "",
    "export const b64 = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString('base64url')",
    "",
    "/** Base64url without padding, single form: two different texts never give the same bytes. */",
    "export function unb64(value, length, code = 'bad_encoding') {",
    "  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]*$/.test(value)) fail(code)",
    "  const bytes = new Uint8Array(Buffer.from(value, 'base64url'))",
    "  if (b64(bytes) !== value) fail(code)",
    "  if (length !== undefined && bytes.length !== length) fail(code)",
    "  return bytes",
    "}",
    "",
    "/** `domain || 0x00 || fields`. All fields have a fixed length: no splitting ambiguity. */",
    "export const tagged = (domain, ...parts) => concat(utf8(domain), new Uint8Array(1), ...parts)",
    "",
    "export const hash = (bytes) => new Uint8Array(crypto.createHash('sha256').update(bytes).digest())",
    "export const random = (n) => new Uint8Array(crypto.randomBytes(n))",
    "export const randomBelow = (n) => crypto.randomInt(n)",
    "export const hmac = (key, bytes) => new Uint8Array(crypto.createHmac('sha256', key).update(bytes).digest())",
    "const hkdf = (secret, salt, info) => new Uint8Array(crypto.hkdfSync('sha256', secret, salt, info, 32))",
    "",
    "// ---- P-256. Public key: 65 bytes, 0x04 || x || y. ----",
    "",
    "function keyPair(scalar) {",
    "  const ecdh = crypto.createECDH('prime256v1')",
    "  if (scalar) ecdh.setPrivateKey(scalar)",
    "  else ecdh.generateKeys()",
    "  const d = Buffer.alloc(32)",
    "  const raw = ecdh.getPrivateKey()",
    "  raw.copy(d, 32 - raw.length)",
    "  return { publicKey: new Uint8Array(ecdh.getPublicKey()), d }",
    "}",
    "export const newAgreementKey = (scalar) => {",
    "  const { publicKey, d } = keyPair(scalar)",
    "  return { publicKey, privateKey: new Uint8Array(d) }",
    "}",
    "const jwk = (publicKey) => ({ kty: 'EC', crv: 'P-256', x: b64(publicKey.slice(1, 33)), y: b64(publicKey.slice(33, 65)) })",
    "",
    "/** On Android, the private key stays in the Keystore; here, a Node key object. */",
    "export function newSigningKey(scalar) {",
    "  const { publicKey, d } = keyPair(scalar)",
    "  return { publicKey, privateKey: crypto.createPrivateKey({ key: { ...jwk(publicKey), d: b64(d) }, format: 'jwk' }) }",
    "}",
    "",
    "export const sign = (message, privateKey) =>",
    "  new Uint8Array(crypto.sign('sha256', message, { key: privateKey, dsaEncoding: 'ieee-p1363' }))",
    "",
    "export function verify(signature, message, publicKey, code) {",
    "  let ok = false",
    "  try {",
    "    const key = publicKey.length === 65 && publicKey[0] === 4 && crypto.createPublicKey({ key: jwk(publicKey), format: 'jwk' })",
    "    ok = key && crypto.verify('sha256', message, { key, dsaEncoding: 'ieee-p1363' }, signature)",
    "  } catch { ok = false }",
    "  if (!ok) fail(code)",
    "}",
    "",
    "// ---- AES-256-GCM, 16-byte tag at the end. ----",
    "",
    "export const TAG = 16",
    "export function gcmSeal(key, nonce, plain, aad) {",
    "  const c = crypto.createCipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG })",
    "  if (aad) c.setAAD(aad)",
    "  return concat(c.update(plain), c.final(), c.getAuthTag())",
    "}",
    "export function gcmOpen(key, nonce, sealed, aad, code) {",
    "  if (sealed.length < TAG) fail(code)",
    "  try {",
    "    const d = crypto.createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG })",
    "    if (aad) d.setAAD(aad)",
    "    d.setAuthTag(sealed.subarray(sealed.length - TAG))",
    "    return concat(d.update(sealed.subarray(0, sealed.length - TAG)), d.final())",
    "  } catch { return fail(code) }",
    "}",
    "",
    "// ---- Sealed box for a P-256 key: ephemeral(65) || iv(12) || ciphertext || tag. ----",
    "",
    "function agree(privateKey, publicKey) {",
    "  const ecdh = crypto.createECDH('prime256v1')",
    "  ecdh.setPrivateKey(privateKey)",
    "  return ecdh.computeSecret(publicKey) // refuses a point off the curve",
    "}",
    "",
    "export function boxSeal(plain, recipient, info, aad) {",
    "  const once = newAgreementKey()",
    "  const iv = random(12)",
    "  const key = hkdf(agree(once.privateKey, recipient), once.publicKey, utf8(info))",
    "  once.privateKey.fill(0)",
    "  return concat(once.publicKey, iv, gcmSeal(key, iv, plain, aad))",
    "}",
    "",
    "export function boxOpen(box, privateKey, info, aad) {",
    "  if (box.length < 65 + 12 + TAG || box[0] !== 4) fail('box_invalid')",
    "  let key",
    "  try { key = hkdf(agree(privateKey, box.subarray(0, 65)), box.subarray(0, 65), utf8(info)) } catch { return fail('box_invalid') }",
    "  return gcmOpen(key, box.subarray(65, 77), box.subarray(77), aad, 'box_invalid')",
    "}",
    "",
    "export const streamKey = hkdf",
    ""
  ].join("\n"),
  "guard.mjs": [
    "// The machine's memory: ephemeral keys and requests already seen. Nothing is written to disk.",
    "import { fail, random } from './bytes.mjs'",
    "import { newPrekey } from './index.mjs'",
    "",
    "export const TIMES = Object.freeze({",
    "  prekeyRenew: 5 * 60_000,",
    "  prekeyGrace: 60_000,",
    "  remember: 15 * 60_000,",
    "  retryFor: 10 * 60_000, // phone side",
    "})",
    "const MAX_SEEN_PER_PHONE = 5000",
    "const MAX_KEPT_BODY = 64 * 1024",
    "const SAFE = new Set(['GET'])",
    "",
    "export class HostGuard {",
    "  /** `now`: monotonic clock (`performance.now`), unaffected by a change of the system time. */",
    "  constructor(host, now = () => performance.now()) {",
    "    this.host = host",
    "    this.now = now",
    "    this.boot = random(16)",
    "    this.keys = []",
    "    this.seen = new Map()",
    "  }",
    "",
    "  /** Keys accepted now, newest first. Wipes the old ones. */",
    "  prekeys() {",
    "    const now = this.now()",
    "    if (!this.keys.length || now - this.keys[0].born >= TIMES.prekeyRenew) {",
    "      this.keys.unshift({ ...newPrekey(this.host, this.boot), born: now })",
    "    }",
    "    this.keys = this.keys.filter((k) => {",
    "      const live = now - k.born < TIMES.prekeyRenew + TIMES.prekeyGrace",
    "      if (!live) k.privateKey.fill(0)",
    "      return live",
    "    })",
    "    return this.keys",
    "  }",
    "",
    "  record() { return this.prekeys()[0].record }",
    "",
    "  /**",
    "   * Call only once per opened request, before acting.",
    "   *  - `run`: first time, execute then call `done(outcome)`;",
    "   *  - `wait`: the same one is in progress;",
    "   *  - `again`: already executed, return the known result without redoing anything.",
    "   */",
    "  begin(call) {",
    "    const now = this.now()",
    "    let mine = this.seen.get(call.phone)",
    "    if (!mine) this.seen.set(call.phone, mine = new Map())",
    "    for (const [id, entry] of mine) {",
    "      if (now - entry.born < TIMES.remember) break // arrival order: the rest is more recent",
    "      if (entry.state !== 'running') mine.delete(id)",
    "    }",
    "    const known = mine.get(call.req)",
    "    if (known) {",
    "      if (known.digest !== call.digest) fail('request_id_reused')",
    "      if (SAFE.has(call.method)) fail('replayed')",
    "      return known.state === 'running' ? { action: 'wait' } : { action: 'again', outcome: known.outcome }",
    "    }",
    "    // Refuse rather than forget: forgetting would reopen the door to replay.",
    "    if (mine.size >= MAX_SEEN_PER_PHONE) fail('too_many_requests')",
    "    const entry = { digest: call.digest, born: now, state: 'running', outcome: null }",
    "    mine.set(call.req, entry)",
    "    return {",
    "      action: 'run',",
    "      done(outcome) {",
    "        entry.state = 'done'",
    "        const body = outcome?.body",
    "        entry.outcome = body && body.length > MAX_KEPT_BODY ? { ...outcome, body: null, bodyDropped: true } : outcome",
    "      },",
    "    }",
    "  }",
    "",
    "  forget(phone) { this.seen.delete(phone) }",
    "}",
    ""
  ].join("\n")
};

// src/host/cloudflare.ts
var API = "https://api.cloudflare.com/client/v4";
var TOKEN = /^[A-Za-z0-9_-]{30,200}$/;
var MACHINE = /^[A-Za-z0-9_-]{43}$/;
var ACCOUNT = /^[0-9a-f]{32}$/;
var TOKEN_URL = "https://dash.cloudflare.com/profile/api-tokens?" + new URLSearchParams({
  permissionGroupKeys: JSON.stringify([{ key: "workers_scripts", type: "edit" }, { key: "account_settings", type: "read" }]),
  accountId: "*",
  zoneId: "all",
  name: "Timon relay"
}).toString();
var CloudflareError = class extends Error {
  /** `codes`: what Cloudflare answered, for the callers that know how to go on. */
  constructor(code, codes = []) {
    super(code);
    this.code = code;
    this.codes = codes;
  }
  code;
  codes;
};
var workerName = (machine) => ("timon-relay-" + machine.slice(0, 10).toLowerCase().replaceAll("_", "x")).replace(/-$/, "x");
function bundledWorker() {
  return {
    settings: RELAY_WORKER_CONFIG,
    modules: Object.entries(RELAY_WORKER_MODULES).map(([name, content]) => ({ name, content }))
  };
}
function uploadForm(metadata, modules) {
  const boundary = "timon-" + crypto.randomUUID();
  const part = (name, type, content) => `--${boundary}\r
Content-Disposition: form-data; name="${name}"; filename="${name}"\r
Content-Type: ${type}\r
\r
${content}\r
`;
  const body2 = part("metadata", "application/json", JSON.stringify(metadata)) + modules.map((module) => part(module.name, "application/javascript+module", module.content)).join("") + `--${boundary}--\r
`;
  return { body: body2, type: `multipart/form-data; boundary=${boundary}` };
}
function uploadMetadata(settings, machines, migrated) {
  const { tag, ...step } = settings.migration;
  return {
    main_module: "worker.mjs",
    compatibility_date: settings.compatibility_date,
    compatibility_flags: settings.compatibility_flags,
    bindings: [
      ...settings.durable_objects.map((object2) => ({ type: "durable_object_namespace", name: object2.name, class_name: object2.class_name })),
      { type: "plain_text", name: "ALLOWED_HOSTS", text: machines.join(",") },
      ...settings.ratelimits.map((limit) => ({ type: "ratelimit", name: limit.name, namespace_id: limit.namespace_id, simple: limit.simple }))
    ],
    ...migrated ? {} : { migrations: { new_tag: tag, steps: [step] } },
    // No logs: the relay keeps no trace of anything.
    observability: { enabled: false }
  };
}
var nameservers;
async function publicDns(host, { make = () => new Resolver({ timeout: 3e3, tries: 1 }) } = {}) {
  try {
    if (!nameservers) {
      const system = make();
      const names = await system.resolveNs("workers.dev");
      const ips = (await Promise.all(names.map((name) => system.resolve4(name).catch(() => [])))).flat();
      if (!ips.length) return false;
      nameservers = ips;
    }
    const resolver = make();
    resolver.setServers(nameservers);
    return (await resolver.resolve4(host)).length > 0;
  } catch (error) {
    return field(error, "code") === "ENODATA";
  }
}
function relayHost(origin) {
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.origin !== origin || !/^timon-relay-[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(url.hostname)) return null;
    return url.hostname;
  } catch {
    return null;
  }
}
function field(value, key) {
  return typeof value === "object" && value !== null ? value[key] : void 0;
}
function errorCodes(data) {
  const errors = field(data, "errors");
  return Array.isArray(errors) ? errors.map((error) => field(error, "code")).filter((code) => typeof code === "number") : [];
}
function subdomainOf(result) {
  const name = field(result, "subdomain");
  return typeof name === "string" && name ? name : null;
}
function createCloudflare({
  fetch,
  worker = bundledWorker,
  random: random2 = () => crypto.randomUUID(),
  wait = (ms) => new Promise((done) => setTimeout(done, ms)),
  dns = publicDns
}) {
  const call = async (token, path, { method = "GET", body: body2, type = "application/json", missing: missing2, headers } = {}) => {
    let response;
    try {
      response = await fetch(API + path, {
        method,
        signal: AbortSignal.timeout(3e4),
        headers: { authorization: `Bearer ${token}`, ...body2 === void 0 ? {} : { "content-type": type }, ...headers },
        ...body2 === void 0 ? {} : { body: typeof body2 === "string" ? body2 : JSON.stringify(body2) }
      });
    } catch (error) {
      throw new CloudflareError(field(error, "name") === "PluginPolicyError" ? "cloudflare_denied" : "cloudflare_unreachable");
    }
    const data = await response.json().catch(() => null);
    if (response.ok && field(data, "success") !== false) return field(data, "result");
    const codes = errorCodes(data);
    if (missing2 && (response.status === 404 || codes.some((code) => missing2.includes(code)))) return void 0;
    if (response.status === 401 || response.status === 403 || codes.some((code) => [1e3, 6003, 9109, 1e4].includes(code))) {
      throw new CloudflareError("cloudflare_token");
    }
    throw new CloudflareError("cloudflare_failed", codes);
  };
  const usable = (token) => {
    if (typeof token !== "string" || !TOKEN.test(token.trim())) throw new CloudflareError("cloudflare_token");
    return token.trim();
  };
  async function accounts(raw) {
    const list = await call(usable(raw), "/accounts?per_page=50");
    if (!Array.isArray(list) || !list.length) throw new CloudflareError("cloudflare_no_account");
    return list.map((account) => {
      const id = String(field(account, "id"));
      return { id, name: String(field(account, "name") ?? id) };
    });
  }
  async function subdomain(token, account) {
    const current = subdomainOf(await call(token, `/accounts/${account}/workers/subdomain`, { missing: [10007] }));
    if (current) return current;
    for (let attempt = 0; attempt < 3; attempt++) {
      const name = "timon-" + random2().replace(/[^a-z0-9]/g, "").slice(0, 8);
      try {
        const made = subdomainOf(await call(token, `/accounts/${account}/workers/subdomain`, { method: "PUT", body: { subdomain: name } }));
        if (made) return made;
      } catch (error) {
        if (error instanceof CloudflareError && error.codes.includes(10031)) continue;
        throw error instanceof CloudflareError && error.code === "cloudflare_failed" ? new CloudflareError("cloudflare_subdomain") : error;
      }
    }
    throw new CloudflareError("cloudflare_subdomain");
  }
  async function install(raw, account, machine, check3 = () => {
  }) {
    const token = usable(raw);
    if (typeof account !== "string" || !ACCOUNT.test(account)) throw new CloudflareError("cloudflare_no_account");
    if (!machine || !MACHINE.test(machine)) throw new CloudflareError("identity_unreadable");
    const { settings, modules } = worker();
    const name = workerName(machine);
    const origin = `https://${name}.${await subdomain(token, account)}.workers.dev`;
    check3(origin);
    const service = await call(token, `/accounts/${account}/workers/services/${name}`, { missing: [10090, 10007] });
    const migrated = field(field(field(service, "default_environment"), "script"), "migration_tag") === settings.migration.tag;
    const form = uploadForm(uploadMetadata(settings, [machine], migrated), modules);
    await call(token, `/accounts/${account}/workers/scripts/${name}`, { method: "PUT", body: form.body, type: form.type });
    await call(token, `/accounts/${account}/workers/scripts/${name}/subdomain`, {
      method: "POST",
      body: { enabled: true, previews_enabled: false },
      headers: { "Cloudflare-Workers-Script-Api-Date": "2025-08-01" }
    });
    let ready = false;
    for (let attempt = 0; attempt < 4 && !ready; attempt++) {
      if (attempt) await wait(3e3);
      ready = await online(origin);
    }
    return { origin, ready };
  }
  async function online(origin, anyway = false) {
    const host = relayHost(origin);
    if (!host || !(anyway || await dns(host))) return false;
    try {
      const health = await fetch(origin + "/health", { signal: AbortSignal.timeout(5e3) });
      return health.ok && field(await health.json().catch(() => null), "ok") === true;
    } catch {
      return false;
    }
  }
  return { accounts, install, online };
}

// src/host/bridge.ts
import http2 from "node:http";

// src/host/files.ts
import { constants, realpath as realpathCallback } from "node:fs";
import { open, stat } from "node:fs/promises";
import { isAbsolute, join, normalize } from "node:path";
import { promisify } from "node:util";

// src/host/presence.ts
import { createHash, randomUUID as randomUUID2 } from "node:crypto";

// src/host/terminal.ts
import { randomUUID } from "node:crypto";
import { WebSocket } from "node:http";
var PREFIX = "/api/phone-terminal/";
var STATUS = "/api/terminal/web";
var SESSIONS = "/api/terminal/web/sessions";
var UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
var HANDSHAKE_MS = 6e3;
var IDLE_MS = 3e4;
var LONG_READ_MS = 3500;
var MAX_REQUEST = 32768;
var MAX_WAITING = 512e3;
var MAX_READ = 48e3;
var MAX_UNSENT = 65536;
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function exact(value, ...keys) {
  return isRecord(value) && Object.keys(value).length === keys.length && keys.every((k) => Object.hasOwn(value, k));
}
function statusOf(error) {
  return isRecord(error) && typeof error.status === "number" ? error.status : void 0;
}
function fail(status) {
  throw Object.assign(new Error("terminal_unavailable"), { status });
}
function check(ok) {
  if (!ok) fail(400);
}
function validScope(scope) {
  if (scope === null) return true;
  if (exact(scope, "kind", "slug")) {
    return scope.kind === "project" && typeof scope.slug === "string" && /^[a-z0-9_-][a-z0-9._-]{0,63}$/i.test(scope.slug) && !scope.slug.includes("..");
  }
  return exact(scope, "kind", "name") && scope.kind === "agent" && typeof scope.name === "string" && /^[^\x00-\x1f]{1,128}$/.test(scope.name);
}
var validSize = (n) => typeof n === "number" && Number.isInteger(n) && n >= 2 && n <= 500;
function terminals(port, local, headers = (token) => ({ authorization: `Bearer ${token}` })) {
  const links = /* @__PURE__ */ new Map();
  function drop(phone) {
    const link = links.get(phone);
    if (!link) return;
    links.delete(phone);
    clearTimeout(link.timer);
    link.done = true;
    link.wake?.();
    link.ws.close();
  }
  function renew(phone, link) {
    clearTimeout(link.timer);
    link.timer = setTimeout(() => drop(phone), IDLE_MS);
    link.timer.unref();
  }
  function receive(phone, link, raw) {
    if (links.get(phone) !== link) return;
    let message;
    try {
      message = typeof raw === "string" ? JSON.parse(raw) : null;
    } catch {
      message = null;
    }
    if (!isRecord(message)) {
      drop(phone);
      return;
    }
    if (message.type === "output" && typeof message.data === "string") {
      link.data += message.data;
      if (link.data.length > MAX_WAITING) drop(phone);
    }
    if (message.type === "exit") {
      link.done = true;
      link.exit = message.code;
    }
    link.wake?.();
  }
  async function attach(phone, id, token) {
    drop(phone);
    const ws = new WebSocket(`ws://127.0.0.1:${port}${SESSIONS}/${id}/ws`, {
      headers: { ...headers(token), origin: `http://127.0.0.1:${port}` }
    });
    const link = {
      id,
      ws,
      handle: randomUUID(),
      offset: 0,
      data: "",
      done: false,
      exit: null,
      timer: void 0,
      wake: null
    };
    links.set(phone, link);
    renew(phone, link);
    const ended = () => {
      link.done = true;
      link.wake?.();
    };
    ws.addEventListener("error", ended);
    ws.addEventListener("close", ended);
    ws.addEventListener("message", (event) => receive(phone, link, event.data));
    await new Promise((resolve, reject) => {
      const refuse = () => {
        clearTimeout(late);
        reject(new Error("terminal_closed"));
      };
      const late = setTimeout(() => {
        refuse();
        ws.close();
      }, HANDSHAKE_MS);
      ws.addEventListener("open", () => {
        clearTimeout(late);
        resolve();
      });
      ws.addEventListener("close", refuse);
      ws.addEventListener("error", refuse);
    });
    if (links.get(phone) !== link) fail(409);
    return { handle: link.handle };
  }
  async function run(phone, request, allowed) {
    const { method, token, path } = request;
    const action = path.slice(PREFIX.length);
    const assertLive = () => {
      if (!allowed()) fail(403);
    };
    const call = async (verb, target, content) => {
      const answer = await local(verb, target, token, content);
      return isRecord(answer) ? answer : fail(502);
    };
    const status = action === "status" && method === "GET";
    if (status && !allowed()) return { enabled: false };
    assertLive();
    const info = await call("GET", STATUS);
    assertLive();
    if (info.enabled !== true) {
      drop(phone);
      if (status) return { enabled: false };
      fail(403);
    }
    if (status) return { enabled: true };
    if (method === "GET" && action === "list") return { sessions: info.sessions };
    check(method === "POST" && !!request.body && request.body.length <= MAX_REQUEST);
    let body2;
    try {
      body2 = JSON.parse(Buffer.from(request.body).toString());
    } catch {
      fail(400);
    }
    if (action === "create") {
      check(exact(body2, "scope"));
      const { scope } = body2;
      check(validScope(scope));
      return call("POST", SESSIONS, scope ? { scope } : {});
    }
    if (action === "close" || action === "attach") {
      check(exact(body2, "id"));
      const { id } = body2;
      check(typeof id === "string" && UUID.test(id));
      if (!Array.isArray(info.sessions)) fail(502);
      if (!info.sessions.some((session) => isRecord(session) && session.id === id)) fail(404);
      if (action === "attach") return attach(phone, id, token);
      if (links.get(phone)?.id === id) drop(phone);
      return call("DELETE", `${SESSIONS}/${id}`);
    }
    const link = links.get(phone);
    if (!link || !isRecord(body2) || link.handle !== body2.handle) fail(409);
    renew(phone, link);
    if (action === "detach" && exact(body2, "handle")) {
      drop(phone);
      return { ok: true };
    }
    if (action === "poll") {
      check(exact(body2, "handle", "offset"));
      const { offset } = body2;
      check(typeof offset === "number" && Number.isSafeInteger(offset));
      const count = offset - link.offset;
      if (link.wake || count < 0 || count > link.data.length) fail(409);
      link.data = link.data.slice(count);
      link.offset = offset;
      if (!link.data && !link.done) {
        await new Promise((resolve) => {
          const timer = setTimeout(() => link.wake?.(), LONG_READ_MS);
          link.wake = () => {
            clearTimeout(timer);
            link.wake = null;
            resolve();
          };
        });
      }
      assertLive();
      if (links.get(phone) !== link) fail(409);
      const data = link.data.slice(0, MAX_READ).replace(/[\uD800-\uDBFF]$/, "");
      return { data, done: link.done && data.length === link.data.length, exit: link.exit };
    }
    if (link.done || link.ws.readyState !== WebSocket.OPEN) fail(409);
    if (action === "input") {
      check(exact(body2, "handle", "data"));
      const { data } = body2;
      check(typeof data === "string" && data.length > 0 && data.length <= 8192);
      if (link.ws.bufferedAmount > MAX_UNSENT) fail(429);
      link.ws.send(JSON.stringify({ type: "input", data }));
    } else if (action === "resize") {
      check(exact(body2, "handle", "cols", "rows"));
      const { cols, rows } = body2;
      check(validSize(cols) && validSize(rows));
      link.ws.send(JSON.stringify({ type: "resize", cols, rows }));
    } else fail(400);
    return { ok: true };
  }
  return {
    run,
    drop,
    stop() {
      for (const phone of [...links.keys()]) drop(phone);
    }
  };
}

// src/host/presence.ts
var TTL = 12e4;
var MAX_PER_ACCOUNT = 20;
function sessionKey(owner, cookie) {
  return createHash("sha256").update(JSON.stringify([owner, cookie])).digest("hex");
}
function sessionCookie(header) {
  return header?.split(";").map((c) => c.trim()).find((c) => /^timon_session=[^;\s]+$/.test(c));
}
function registerPresence(router, ctx) {
  const sessions = /* @__PURE__ */ new Map();
  function prune() {
    const cutoff = Date.now() - TTL;
    for (const [key, phone] of sessions) if (phone.seen <= cutoff) sessions.delete(key);
  }
  router.post("/presence", (req, res) => {
    res.setHeader("cache-control", "no-store");
    const owner = ctx.user()?.id;
    const cookie = sessionCookie(req.headers.cookie);
    if (!owner || ctx.caller()?.kind !== "person" || !cookie || req.headers.authorization) {
      res.status(403).json({ error: "session_required" });
      return;
    }
    const key = sessionKey(owner, cookie);
    prune();
    const body2 = req.body;
    const { remove, name } = isRecord(body2) ? body2 : {};
    if (remove === true) {
      sessions.delete(key);
    } else {
      if (typeof name !== "string" || !name.trim() || name.length > 64 || /[\p{Cc}\p{Cf}]/u.test(name)) {
        res.status(400).json({ error: "name_invalid" });
        return;
      }
      const last = sessions.get(key);
      if (!last && [...sessions.values()].filter((p) => p.owner === owner).length >= MAX_PER_ACCOUNT) {
        res.status(429).json({ error: "too_many_phones" });
        return;
      }
      sessions.set(key, { owner, id: last?.id ?? randomUUID2(), name: name.trim(), seen: Date.now() });
    }
    res.json({ ok: true });
  });
  return (represented = /* @__PURE__ */ new Set()) => {
    prune();
    const owner = ctx.user()?.id;
    return [...sessions].filter(([key, p]) => p.owner === owner && !represented.has(key)).map(([, { id, name, seen }]) => ({ id, name, seen }));
  };
}

// src/host/files.ts
var PREFIX2 = "/api/plugins/timon-remote-phone/files/";
var ACTIONS = ["scope", "browse", "zip"];
var MAX_BYTES = 16 * 1024 * 1024;
var realpath = promisify(realpathCallback);
var validAgent = (agent) => typeof agent === "string" && /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,199}$/.test(agent) && !agent.includes("..");
var validPath = (path) => typeof path === "string" && path.length <= 512 && !path.includes("..") && /^[\p{L}\p{M}\p{N} _.,()/+'@[\]-]+$/u.test(path) && path.split("/").every((s) => s !== "" && s === s.trim() && !s.startsWith(".") && s.length <= 200);
var failure = (status) => Object.assign(new Error("files_unavailable"), { status });
function fileRequest(url) {
  if (!url.startsWith(PREFIX2)) return void 0;
  const m = /^(scope|browse|zip)\?agent=([^&]+)(?:&path=([^&]+))?$/.exec(url.slice(PREFIX2.length));
  const action = ACTIONS.find((a) => a === m?.[1]);
  const agent = m?.[2];
  const value = m?.[3];
  if (!action || !validAgent(agent)) return void 0;
  try {
    const path = value ? decodeURIComponent(value) : "";
    if (value && (!validPath(path) || encodeURIComponent(path) !== value)) return void 0;
    if (action === "scope" && path || action === "zip" && !/\.zip$/i.test(path)) return void 0;
    return { action, agent, path };
  } catch {
    return void 0;
  }
}
function visibleFile(result, path) {
  if (!isRecord(result) || result.path !== path) throw failure(403);
  if (result.kind === "dir" && Array.isArray(result.entries)) {
    const entries = [];
    for (const e of result.entries) {
      if (!isRecord(e) || e.kind !== "dir" && e.kind !== "file" || typeof e.name !== "string" || e.name.includes("/")) continue;
      if (!validPath(path ? [path, e.name].join("/") : e.name)) continue;
      entries.push({ name: e.name, kind: e.kind, size: Number(e.size) || 0 });
    }
    return { kind: "dir", path, entries };
  }
  if (path && result.kind === "file" && typeof result.content === "string") {
    return {
      kind: "file",
      path,
      size: Number(result.size) || 0,
      binary: !!result.binary,
      truncated: !!result.truncated,
      content: result.binary ? "" : result.content
    };
  }
  throw failure(502);
}
function folderKey(cwd) {
  const key = normalize(cwd).replace(/[\\/]$/, "");
  return process.platform === "win32" ? key.toLowerCase() : key;
}
async function fileScope(agent, get) {
  const answer = await get("/api/agents");
  const agents = (isRecord(answer) && Array.isArray(answer.agents) ? answer.agents : []).filter(isRecord);
  const current = agents.find((a) => a.name === agent);
  if (!current) throw failure(403);
  const fallback = { agent, project: false };
  const project = current.project;
  if (!validAgent(project)) return fallback;
  const found = await get(`/api/projects/${project}/meta`).catch((error) => {
    if (statusOf(error) === 400 || statusOf(error) === 404) return {};
    throw error;
  });
  const cwd = isRecord(found) && isRecord(found.meta) ? found.meta.cwd : void 0;
  if (typeof cwd !== "string" || !isAbsolute(cwd)) return fallback;
  const matches = (a) => validAgent(a.name) && a.project === project && typeof a.cwd === "string" && folderKey(a.cwd) === folderKey(cwd);
  const root = matches(current) ? current : agents.find(matches);
  return root && validAgent(root.name) ? { agent: root.name, project: true } : fallback;
}
async function readArchive(path, browse) {
  if (!validPath(path) || !/\.zip$/i.test(path)) throw failure(400);
  const parts = path.split("/");
  const name = parts.pop() ?? "";
  const parent = parts.join("/");
  const root = await browse("");
  const dir = parent ? await browse(parent) : root;
  if (!isRecord(root) || root.kind !== "dir" || root.path !== "" || typeof root.abs !== "string" || !isAbsolute(root.abs) || !isRecord(dir) || dir.kind !== "dir" || dir.path !== parent || dir.abs !== join(root.abs, ...parts) || !Array.isArray(dir.entries)) throw failure(403);
  const target = join(root.abs, ...parts, name);
  const entry2 = dir.entries.filter(isRecord).find((e) => e.kind === "file" && e.name === name);
  if (!entry2 || entry2.abs !== target || await realpath(target) !== target) throw failure(403);
  const file = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = await file.stat({ bigint: true });
    if (!opened.isFile() || opened.nlink !== 1n || Number(opened.size) !== entry2.size || await realpath(target) !== target) {
      throw failure(403);
    }
    const current = await stat(target, { bigint: true });
    if (opened.dev !== current.dev || opened.ino !== current.ino) throw failure(403);
    if (opened.size > MAX_BYTES) throw failure(413);
    const data = Buffer.alloc(Number(opened.size));
    let offset = 0;
    while (offset < data.length) {
      const { bytesRead } = await file.read(data, offset, data.length - offset, offset);
      if (!bytesRead) throw failure(409);
      offset += bytesRead;
    }
    if (data.length < 22 || ![67324752, 101010256].includes(data.readUInt32LE(0))) throw failure(422);
    return data;
  } finally {
    await file.close();
  }
}
function registerFiles(router, ctx, port, daemon2) {
  for (const action of ACTIONS) {
    router.get(`/files/${action}`, async (req, res) => {
      res.setHeader("cache-control", "no-store");
      const request = fileRequest(PREFIX2 + action + req.url.slice(req.url.indexOf("?")));
      if (!request || request.action !== action) {
        res.status(400).json({ error: "bad_path" });
        return;
      }
      const { agent, path } = request;
      const auth = req.headers.authorization;
      const token = auth?.match(/^Bearer (tdev_[^\s]+)$/i)?.[1];
      const cookie = sessionCookie(req.headers.cookie);
      if (ctx.caller()?.kind !== "person" || !ctx.user()?.id || !(auth ? token : cookie)) {
        res.status(403).json({ error: "person_required" });
        return;
      }
      const get = async (target) => {
        const response = await daemon2(port, { method: "GET", path: target, token }, 15e3, token ? void 0 : cookie);
        const { statusCode = 502 } = response;
        if (statusCode !== 200 || !response.headers["content-type"]?.startsWith("application/json")) {
          response.resume();
          throw failure([400, 401, 403, 404, 413].includes(statusCode) ? statusCode : 502);
        }
        const chunks = [];
        let length = 0;
        for await (const chunk of response) {
          if ((length += chunk.length) > MAX_BYTES) throw failure(413);
          chunks.push(chunk);
        }
        return JSON.parse(Buffer.concat(chunks).toString());
      };
      const browse = (rel) => get(`/api/agents/${agent}/files${rel ? `?path=${encodeURIComponent(rel)}` : ""}`);
      try {
        if (action === "scope") {
          res.json(await fileScope(agent, get));
        } else if (action === "browse") {
          res.json(visibleFile(await browse(path), path));
        } else {
          const bytes = await readArchive(path, browse);
          res.setHeader("content-type", "application/zip");
          res.setHeader("content-disposition", "attachment");
          res.end(bytes);
        }
      } catch (error) {
        res.status(statusOf(error) ?? 502).json({ error: "files_unavailable" });
      }
    });
  }
}

// src/host/mobile.ts
import { randomUUID as randomUUID3 } from "node:crypto";
import http from "node:http";

// src/protocol/view.ts
var maxViewBytes = 64 * 1024;
var mobileMarker = "timonapp.mobile.v1";
var pluginId = (id) => typeof id === "string" && /^[a-z0-9-]{3,40}$/.test(id) && id !== "hooks" && id !== "timon-remote-phone";
var ViewFault = class extends Error {
  path;
  rule;
  constructor(path, rule) {
    super(path + " / " + rule);
    this.path = path;
    this.rule = rule;
  }
};
function ensure(condition, path, rule) {
  if (!condition) throw new ViewFault(path, rule);
}
var string = (max) => (raw, path) => {
  ensure(
    typeof raw === "string" && raw.trim() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e]/.test(raw) && [...raw].length <= max,
    path,
    "text[1.." + max + "]"
  );
  return raw;
};
var number = (raw, path) => {
  ensure(typeof raw === "number" && Number.isFinite(raw) && Math.abs(raw) <= Number.MAX_SAFE_INTEGER, path, "number");
  return raw;
};
var flag = (raw, path) => {
  ensure(typeof raw === "boolean", path, "boolean");
  return raw;
};
function choice(...values) {
  return (raw, path) => {
    ensure(values.includes(raw), path, values.join("|"));
    return raw;
  };
}
function array(read2, max, min = 1) {
  return (raw, path) => {
    ensure(Array.isArray(raw) && raw.length >= min && raw.length <= max, path, "array[" + min + ".." + max + "]");
    return Array.from(raw, (item, i) => read2(item, path + "[" + i + "]"));
  };
}
function object(shape) {
  return (raw, path) => {
    ensure(raw && typeof raw === "object" && !Array.isArray(raw), path, "object");
    for (const k of Object.keys(raw)) ensure(Object.hasOwn(shape, k), path + "." + k, "extra");
    const result = {};
    for (const k in shape) {
      ensure(Object.hasOwn(raw, k), path + "." + k, "missing");
      result[k] = shape[k](raw[k], path + "." + k);
    }
    return result;
  };
}
var label = string(120);
var short = string(240);
var body = string(1e3);
var tone = choice("info", "success", "warning", "danger");
var point = object({ label: string(48), value: number });
var row = object({ label, value: short });
var forms = {
  hero: object({
    type: choice("hero"),
    label,
    value: short,
    icon: choice("game", "code", "mail", "calendar", "music", "project", "pulse", "star")
  }),
  section: object({ type: choice("section"), label }),
  progress: object({ type: choice("progress"), label, value: number, total: number }),
  metric: object({ type: choice("metric"), label, value: number }),
  text: object({ type: choice("text"), label, value: body }),
  item: object({ type: choice("item"), label, value: short }),
  empty: object({ type: choice("empty"), value: short }),
  notice: object({ type: choice("notice"), tone, label, value: short }),
  status: object({ type: choice("status"), tone, label, value: string(80) }),
  tags: object({ type: choice("tags"), label, items: array(string(48), 16) }),
  details: object({ type: choice("details"), label, value: body }),
  table: object({ type: choice("table"), label, rows: array(row, 20) }),
  checklist: object({
    type: choice("checklist"),
    label,
    items: array(object({ label, done: flag }), 20)
  }),
  timeline: object({ type: choice("timeline"), label, items: array(row, 16) }),
  chart: object({
    type: choice("chart"),
    label,
    kind: choice("line", "bar"),
    points: array(point, 32, 2)
  }),
  donut: object({ type: choice("donut"), label, parts: array(point, 8, 2) }),
  tree: object({
    type: choice("tree"),
    label,
    branches: array(object({ label, items: array(label, 10) }), 8)
  }),
  flow: object({
    type: choice("flow"),
    label,
    steps: array(object({ label, state: choice("done", "active", "waiting", "blocked") }), 12, 2)
  })
};
var blockTypes = Object.keys(forms);
var block = (raw, path) => {
  const kind = raw?.type;
  ensure(typeof kind === "string" && Object.hasOwn(forms, kind), path + ".type", blockTypes.join("|"));
  const result = forms[kind](raw, path);
  if (result.type === "progress")
    ensure(result.total > 0 && result.value >= 0 && result.value <= result.total, path, "0<=value<=total,total>0");
  if (result.type === "donut")
    ensure(
      result.parts.every((p) => p.value >= 0) && result.parts.some((p) => p.value > 0),
      path + ".parts",
      "nonnegative,sum>0"
    );
  return result;
};
var view = object({ schema: choice(1), title: label, blocks: array(block, 40) });
function checkView(raw) {
  const result = view(raw, "$");
  ensure(result.blocks.length === 1 || !result.blocks.some((b) => b.type === "empty"), "$.blocks", "empty_alone");
  ensure(new TextEncoder().encode(JSON.stringify(result)).length <= maxViewBytes, "$", "64KiB");
  return result;
}
function parseView(json) {
  ensure(json.length <= maxViewBytes && new TextEncoder().encode(json).length <= maxViewBytes, "$", "64KiB");
  let value;
  try {
    value = JSON.parse(json);
  } catch {
    throw new ViewFault("$", "JSON");
  }
  return checkView(value);
}
var entry = object({ id: string(40), label, schema: choice(1) });
var catalog = object({ plugins: array(entry, 100, 0) });
var currentCatalog = object({
  plugins: array(object({ id: string(40), label, schema: choice(1, 2) }), 100, 0)
});
function checkCatalog(raw, version = 1) {
  const { plugins } = (version === 2 ? currentCatalog : catalog)(raw, "$");
  ensure(
    plugins.every((p) => pluginId(p.id)) && new Set(plugins.map((p) => p.id)).size === plugins.length,
    "$.plugins",
    "ids"
  );
  return plugins;
}
var pageMarker = "timonapp.mobile.v2";
var maxPageBytes = 2 * 1024 * 1024;
var maxIconBytes = 24 * 1024;
var maxActionBytes = 16 * 1024;
function bounded(value, max) {
  const json = JSON.stringify(value);
  ensure(json && json.length <= max && new TextEncoder().encode(json).length <= max, "$", "size");
}
var documentHtml = (raw, path) => {
  ensure(typeof raw === "string" && raw.length <= maxPageBytes && raw.trim() && !raw.includes("\0"), path, "html");
  return raw;
};
var actionId = (raw, path) => {
  ensure(typeof raw === "string" && /^[a-z][a-z0-9-]{0,47}$/.test(raw), path, "action");
  return raw;
};
var pageShape = object({
  schema: choice(2),
  title: label,
  html: documentHtml,
  actions: array(object({ id: actionId, label }), 24, 0)
});
function checkPage(raw) {
  const page = pageShape(raw, "$");
  ensure(new Set(page.actions.map((a) => a.id)).size === page.actions.length, "$.actions", "duplicate");
  bounded(page, maxPageBytes);
  return page;
}
var uuid = (raw, path) => {
  ensure(
    typeof raw === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(raw),
    path,
    "uuid"
  );
  return raw;
};
var argumentsObject = (raw, path) => {
  function verify2(value, depth) {
    ensure(depth <= 12, path, "depth");
    if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        ensure(!["__proto__", "constructor", "prototype"].includes(key), path, "key");
        verify2(child, depth + 1);
      }
    } else
      ensure(
        value === null || typeof value === "string" || typeof value === "boolean" || Number.isFinite(value),
        path,
        "json"
      );
  }
  ensure(raw && typeof raw === "object" && !Array.isArray(raw), path, "object");
  verify2(raw, 0);
  return raw;
};
function checkAction(raw) {
  const value = object({ ticket: uuid, requestId: uuid, action: actionId, params: argumentsObject })(raw, "$");
  bounded(value, maxActionBytes);
  return value;
}
function checkResult(raw) {
  const value = object({ result: argumentsObject })(raw, "$");
  bounded(value, maxViewBytes);
  return value;
}
function checkIcon(raw) {
  const { png } = object({ png: string(maxIconBytes) })(raw, "$");
  ensure(
    png.length >= 44 && png.length % 4 === 0 && /^iVBORw0KGgoAAAANSUhEUg[A-Za-z0-9+/]+={0,2}$/.test(png),
    "$.png",
    "PNG"
  );
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let bits = 0, value = 0;
  const bytes = [];
  for (const char of png.slice(0, 32)) {
    value = value << 6 | alphabet.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push(value >> bits & 255);
    }
  }
  for (const i of [16, 20]) {
    const [high, middle, low, size = 0] = bytes.slice(i, i + 4);
    ensure(high === 0 && middle === 0 && low === 0 && size > 0 && size <= 192, "$.png", "dimensions");
  }
  bounded(raw, maxIconBytes);
  return { png };
}

// src/host/mobile.ts
var TICKETS_MAX = 256;
var TICKET_LIFE = 15 * 6e4;
var TICKET_USES = 64;
var visibleOnPhone = (choice2, pkg) => choice2 === void 0 || choice2 === pkg;
var v2 = "/api/plugins/timon-remote-phone/mobile/v2/";
var prefix = "/api/plugins/timon-remote-phone/mobile/v1/";
var query = /^views\/([a-z0-9-]+)\/home\?lang=(fr|en)&theme=(light|dark)$/;
var icon = /^views\/([a-z0-9-]+)\/icon$/;
function mobileWrite(path) {
  return path.startsWith(v2) && pluginId(/^views\/([a-z0-9-]+)\/action$/.exec(path.slice(v2.length))?.[1]);
}
function mobileRead(path) {
  if (path.startsWith(v2)) {
    const rest2 = path.slice(v2.length);
    return rest2 === "catalog" || pluginId((query.exec(rest2) ?? icon.exec(rest2))?.[1]);
  }
  if (!path.startsWith(prefix)) return false;
  const rest = path.slice(prefix.length);
  if (rest === "catalog") return true;
  return pluginId(/^views\/([a-z0-9-]+)\/home\?lang=(fr|en)$/.exec(rest)?.[1]);
}
var Refusal = class extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
  status;
};
function credentials(req, web) {
  if (web && (req.auth?.kind !== "session" || req.headers["sec-fetch-site"] === "cross-site"))
    throw new Refusal(403, "session_required");
  const bearer = req.headers.authorization;
  if (bearer !== void 0) {
    if (!web && /^Bearer tdev_[a-zA-Z0-9_-]{20,128}$/.test(bearer)) return { authorization: bearer };
    throw new Refusal(403, "session_required");
  }
  const [cookie, ...others] = (req.headers.cookie ?? "").split(";").map((s) => s.trim()).filter((s) => /^timon_session=[^;\s]+$/.test(s));
  if (!cookie || others.length) throw new Refusal(403, "session_required");
  return { cookie };
}
async function localRequest(port, headers, path, limit, signal, body2) {
  const response = await new Promise((resolve, reject) => {
    http.request(
      {
        host: "127.0.0.1",
        port,
        path,
        signal,
        method: body2 === void 0 ? "GET" : "POST",
        headers: {
          ...headers,
          ...body2 !== void 0 && {
            "content-type": "application/json",
            "content-length": Buffer.byteLength(body2)
          }
        }
      },
      resolve
    ).on("error", reject).end(body2);
  });
  const status = response.statusCode;
  if (status !== 200 || !/^application\/json(?:\s*;|$)/i.test(response.headers["content-type"] ?? "")) {
    response.destroy();
    if (status === 403 || status === 404) throw new Refusal(status, "view_unavailable");
    throw new Refusal(502, "view_failed");
  }
  const data = [];
  let length = 0;
  for await (const chunk of response) {
    length += chunk.length;
    if (length > limit) throw new Refusal(502, "view_size");
    data.push(chunk);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(data));
}
function catalogEntry(id, label2) {
  const entry2 = { id, label: typeof label2 === "string" && label2 ? label2 : id, schema: 1 };
  try {
    checkCatalog({ plugins: [entry2] });
    return entry2;
  } catch {
    return { ...entry2, label: id };
  }
}
function registerMobile(router, ctx, port) {
  const store = ctx.storage.kv;
  const tickets = /* @__PURE__ */ new Map();
  function issue(owner, current, page, lang, theme) {
    const ticket = randomUUID3();
    if (page.actions.length) {
      for (const oldest of tickets.keys()) {
        if (tickets.size < TICKETS_MAX) break;
        tickets.delete(oldest);
      }
      tickets.set(ticket, {
        owner,
        id: current.entry.id,
        version: current.version,
        actions: page.actions.map((a) => a.id),
        lang,
        theme,
        expires: Date.now() + TICKET_LIFE,
        used: /* @__PURE__ */ new Set()
      });
    }
    return ticket;
  }
  function scope(req, owner, headers) {
    const signal = AbortSignal.timeout(12e3);
    const get = (path, limit) => localRequest(port, headers, path, limit, signal);
    const key = (id) => "mobile.v1." + encodeURIComponent(owner) + "." + id;
    async function list() {
      const visible = new Set((await ctx.plugins.list()).filter((p) => p.state === "active").map((p) => p.id));
      const { plugins } = JSON.parse(await get("/api/plugins", 4 * 1024 * 1024));
      const items = [];
      for (const { id, label: label2, source, state, modifies, pkg, version, rev } of plugins) {
        if (!pluginId(id) || !visible.has(id) || source !== "third-party" || state !== "active") continue;
        if (!Array.isArray(modifies) || !pkg || typeof pkg !== "string") continue;
        const blocks = modifies.includes(mobileMarker);
        const page = modifies.includes(pageMarker);
        if (!blocks && !page) continue;
        items.push({
          entry: catalogEntry(id, label2),
          blocks,
          page,
          version: JSON.stringify([pkg, version, rev]),
          pkg,
          enabled: visibleOnPhone(await store.get(key(id)), pkg)
        });
      }
      return items;
    }
    const target = async (id) => {
      if (!pluginId(id)) throw new Refusal(400, "view_invalid");
      const match = (await list()).find((p) => p.entry.id === id);
      if (!match) throw new Refusal(404, "view_unavailable");
      return match;
    };
    return {
      req,
      owner,
      get,
      post: (path, body2) => localRequest(port, headers, path, maxViewBytes, signal, JSON.stringify(body2)),
      list,
      target,
      async activePage(id, version) {
        const item = await target(id);
        if (!item.enabled || !item.page || version && item.version !== version)
          throw new Refusal(404, "view_unavailable");
        return item;
      },
      key
    };
  }
  function route(method, path, web, run) {
    router[method](path, async (req, res) => {
      res.setHeader("cache-control", "no-store");
      try {
        const owner = ctx.user()?.id;
        if (!owner || ctx.caller()?.kind !== "person") throw new Refusal(403, "person_required");
        res.json(await run(scope(req, owner, credentials(req, web))));
      } catch (e) {
        if (e instanceof Refusal) return res.status(e.status).json({ error: e.message });
        res.status(502).json({ error: e instanceof ViewFault ? "view_invalid" : "view_failed" });
      }
    });
  }
  route("get", "/mobile/v1/catalog", false, async ({ req, list }) => {
    if (req.url.includes("?")) throw new Refusal(400, "view_invalid");
    const plugins = (await list()).filter((p) => p.enabled && p.blocks).map((p) => p.entry);
    if (plugins.length > 100) throw new Refusal(502, "view_size");
    return { plugins };
  });
  route("get", "/mobile/v1/views/:id/home", false, async ({ req, target, get }) => {
    const id = req.params.id;
    if (!mobileRead("/api/plugins/timon-remote-phone" + req.url)) throw new Refusal(400, "view_invalid");
    const { enabled, pkg, blocks } = await target(id);
    if (!enabled || !blocks) throw new Refusal(404, "view_unavailable");
    const lang = req.url.endsWith("=en") ? "en" : "fr";
    const raw = await get("/api/plugins/" + id + "/mobile/v1/home?lang=" + lang, maxViewBytes);
    const current = await target(id);
    if (!current.enabled || !current.blocks || current.pkg !== pkg) throw new Refusal(404, "view_unavailable");
    return parseView(raw);
  });
  route("get", "/mobile/v2/catalog", false, async ({ req, list }) => {
    if (req.url !== "/mobile/v2/catalog") throw new Refusal(400, "view_invalid");
    const plugins = (await list()).filter((p) => p.enabled).map((p) => ({ ...p.entry, schema: p.page ? 2 : 1 }));
    return { plugins: checkCatalog({ plugins }, 2) };
  });
  route("get", "/mobile/v2/views/:id/icon", false, async ({ req, activePage, get }) => {
    const id = req.params.id;
    if (req.url !== "/mobile/v2/views/" + id + "/icon") throw new Refusal(400, "view_invalid");
    const current = await activePage(id);
    const raw = await get("/api/plugins/" + id + "/mobile/v2/icon", maxIconBytes);
    await activePage(id, current.version);
    return checkIcon(JSON.parse(raw));
  });
  route("get", "/mobile/v2/views/:id/home", false, async ({ req, activePage, get, owner }) => {
    const id = req.params.id;
    const match = req.url.startsWith("/mobile/v2/") && query.exec(req.url.slice("/mobile/v2/".length));
    if (!match || match[1] !== id) throw new Refusal(400, "view_invalid");
    const [, , lang = "", theme = ""] = match;
    const current = await activePage(id);
    const raw = await get("/api/plugins/" + id + "/mobile/v2/home?lang=" + lang + "&theme=" + theme, maxPageBytes);
    const page = checkPage(JSON.parse(raw));
    await activePage(id, current.version);
    return { page, ticket: issue(owner, current, page, lang, theme) };
  });
  route("post", "/mobile/v2/views/:id/action", false, async ({ req, activePage, owner, post }) => {
    const id = req.params.id;
    if (!mobileWrite("/api/plugins/timon-remote-phone" + req.url) || req.url !== "/mobile/v2/views/" + id + "/action" || req.headers["sec-fetch-site"] === "cross-site")
      throw new Refusal(403, "action_denied");
    const { ticket, action, params, requestId } = checkAction(req.body);
    const grant = tickets.get(ticket);
    if (!grant || grant.owner !== owner || grant.id !== id || !grant.actions.includes(action))
      throw new Refusal(403, "action_denied");
    await activePage(id, grant.version);
    if (tickets.get(ticket) !== grant || grant.expires <= Date.now() || grant.used.size >= TICKET_USES || grant.used.has(requestId))
      throw new Refusal(409, "action_expired");
    grant.used.add(requestId);
    const { lang, theme } = grant;
    const raw = await post("/api/plugins/" + id + "/mobile/v2/action", { action, params, requestId, lang, theme });
    await activePage(id, grant.version);
    return checkResult(JSON.parse(raw));
  });
  route("get", "/mobile/settings", true, async ({ list }) => ({
    plugins: (await list()).map(({ entry: entry2, enabled }) => ({ ...entry2, enabled }))
  }));
  route("put", "/mobile/settings/:id", true, async ({ req, target, key, owner }) => {
    const { enabled } = req.body ?? {};
    if (typeof enabled !== "boolean" || Object.keys(req.body).length !== 1) throw new Refusal(400, "view_invalid");
    const { pkg, entry: entry2 } = await target(req.params.id);
    await store.set(key(entry2.id), enabled ? pkg : null);
    if (!enabled) {
      for (const [k, v] of tickets) if (v.owner === owner && v.id === entry2.id) tickets.delete(k);
    }
    return { enabled };
  });
}

// src/protocol/bytes.ts
import crypto2 from "node:crypto";
var ProtocolError = class extends Error {
  code;
  constructor(code) {
    super(code);
    this.name = "ProtocolError";
    this.code = code;
  }
};
function fail2(code) {
  throw new ProtocolError(code);
}
var VERSION = 1;
var DOMAINS = Object.freeze({
  hostId: "timon-relay/v1/host-id",
  phoneId: "timon-relay/v1/phone-id",
  prekey: "timon-relay/v1/prekey",
  rpc: "timon-relay/v1/request/rpc",
  pair: "timon-relay/v1/request/pair",
  response: "timon-relay/v1/response",
  login: "timon-relay/v1/relay-login",
  pairAccess: "timon-relay/v1/pair-access",
  pairMac: "timon-relay/v1/pair-mac",
  accessHash: "timon-relay/v1/access-hash"
});
var encoder = new TextEncoder();
var decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
var utf8 = (value) => encoder.encode(value);
function text(bytes) {
  try {
    return decoder.decode(bytes);
  } catch {
    return fail2("bad_utf8");
  }
}
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
var equal = (a, b) => a.length === b.length && crypto2.timingSafeEqual(a, b);
var b64 = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString("base64url");
function unb64(value, length, code = "bad_encoding") {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]*$/.test(value)) return fail2(code);
  const bytes = new Uint8Array(Buffer.from(value, "base64url"));
  if (b64(bytes) !== value) fail2(code);
  if (length !== void 0 && bytes.length !== length) fail2(code);
  return bytes;
}
var tagged = (domain, ...parts) => concat(utf8(domain), new Uint8Array(1), ...parts);
var hash = (bytes) => new Uint8Array(crypto2.createHash("sha256").update(bytes).digest());
var random = (n) => new Uint8Array(crypto2.randomBytes(n));
var randomBelow = (n) => crypto2.randomInt(n);
var hmac = (key, bytes) => new Uint8Array(crypto2.createHmac("sha256", key).update(bytes).digest());
var streamKey = (secret, salt, info) => new Uint8Array(crypto2.hkdfSync("sha256", secret, salt, info, 32));
function keyPair(scalar) {
  const ecdh = crypto2.createECDH("prime256v1");
  if (scalar) ecdh.setPrivateKey(scalar);
  else ecdh.generateKeys();
  const raw = ecdh.getPrivateKey();
  const d = new Uint8Array(32);
  d.set(raw, 32 - raw.length);
  return { publicKey: new Uint8Array(ecdh.getPublicKey()), d };
}
function newAgreementKey(scalar) {
  const { publicKey, d } = keyPair(scalar);
  return { publicKey, privateKey: d };
}
var jwk = (publicKey) => ({
  kty: "EC",
  crv: "P-256",
  x: b64(publicKey.slice(1, 33)),
  y: b64(publicKey.slice(33, 65))
});
function newSigningKey(scalar) {
  const { publicKey, d } = keyPair(scalar);
  return { publicKey, privateKey: crypto2.createPrivateKey({ key: { ...jwk(publicKey), d: b64(d) }, format: "jwk" }) };
}
var sign = (message, privateKey) => new Uint8Array(crypto2.sign("sha256", message, { key: privateKey, dsaEncoding: "ieee-p1363" }));
function verify(signature, message, publicKey, code) {
  let ok = false;
  try {
    if (publicKey.length === 65 && publicKey[0] === 4) {
      const key = crypto2.createPublicKey({ key: jwk(publicKey), format: "jwk" });
      ok = crypto2.verify("sha256", message, { key, dsaEncoding: "ieee-p1363" }, signature);
    }
  } catch {
    ok = false;
  }
  if (!ok) fail2(code);
}
var TAG = 16;
function gcmSeal(key, nonce, plain, aad) {
  const c = crypto2.createCipheriv("aes-256-gcm", key, nonce, { authTagLength: TAG });
  if (aad) c.setAAD(aad);
  return concat(c.update(plain), c.final(), c.getAuthTag());
}
function gcmOpen(key, nonce, sealed, aad, code) {
  if (sealed.length < TAG) fail2(code);
  try {
    const d = crypto2.createDecipheriv("aes-256-gcm", key, nonce, { authTagLength: TAG });
    if (aad) d.setAAD(aad);
    d.setAuthTag(sealed.subarray(sealed.length - TAG));
    return concat(d.update(sealed.subarray(0, sealed.length - TAG)), d.final());
  } catch {
    return fail2(code);
  }
}
function agree(privateKey, publicKey) {
  const ecdh = crypto2.createECDH("prime256v1");
  ecdh.setPrivateKey(privateKey);
  return ecdh.computeSecret(publicKey);
}
function boxOpen(box, privateKey, info, aad) {
  if (box.length < 65 + 12 + TAG || box[0] !== 4) fail2("box_invalid");
  let key;
  try {
    key = streamKey(agree(privateKey, box.subarray(0, 65)), box.subarray(0, 65), utf8(info));
  } catch {
    return fail2("box_invalid");
  }
  return gcmOpen(key, box.subarray(65, 77), box.subarray(77), aad, "box_invalid");
}

// src/protocol/guard.ts
var TIMES = Object.freeze({
  prekeyRenew: 5 * 6e4,
  prekeyGrace: 6e4,
  remember: 15 * 6e4,
  retryFor: 10 * 6e4
  // phone side
});
var MAX_SEEN_PER_PHONE = 5e3;
var MAX_KEPT_BODY = 64 * 1024;
var MAX_KEPT_TOTAL = 16 * 1024 * 1024;
var hostIdOf = (publicKey) => hash(tagged(DOMAINS.hostId, publicKey));
var prekeyIdOf = (publicKey) => hash(publicKey).slice(0, 16);
function newPrekey(host, boot, scalar) {
  const pair = newAgreementKey(scalar);
  return {
    id: prekeyIdOf(pair.publicKey),
    boot,
    publicKey: pair.publicKey,
    privateKey: pair.privateKey,
    record: {
      v: VERSION,
      hk: b64(host.publicKey),
      epk: b64(pair.publicKey),
      boot: b64(boot),
      sig: b64(sign(tagged(DOMAINS.prekey, hostIdOf(host.publicKey), boot, pair.publicKey), host.privateKey))
    }
  };
}
var HostGuard = class {
  /** `now`: monotonic clock (`performance.now`), unaffected by a change of the system time. */
  constructor(host, now = () => performance.now()) {
    this.host = host;
    this.now = now;
  }
  host;
  now;
  boot = random(16);
  keys = [];
  seen = /* @__PURE__ */ new Map();
  /** Entries whose answer is held, oldest first, and the bytes they hold together. */
  holding = /* @__PURE__ */ new Set();
  held = 0;
  /** Keys accepted now, newest first. Wipes the old ones. */
  prekeys() {
    const now = this.now();
    const newest = this.keys[0];
    if (!newest || now - newest.born >= TIMES.prekeyRenew) {
      this.keys.unshift({ ...newPrekey(this.host, this.boot), born: now });
    }
    this.keys = this.keys.filter((k) => {
      const live = now - k.born < TIMES.prekeyRenew + TIMES.prekeyGrace;
      if (!live) k.privateKey.fill(0);
      return live;
    });
    return this.keys;
  }
  record() {
    const [newest] = this.prekeys();
    return newest ? newest.record : fail2("prekey_unknown");
  }
  /**
   * Call only once per opened request, before acting.
   *  - `run`: first time, execute then call `done(outcome)`;
   *  - `wait`: the same one is in progress;
   *  - `again`: already executed, return the known result without redoing anything.
   */
  begin(call) {
    const now = this.now();
    let mine = this.seen.get(call.phone);
    if (!mine) this.seen.set(call.phone, mine = /* @__PURE__ */ new Map());
    for (const [id, entry3] of mine) {
      if (now - entry3.born < TIMES.remember) break;
      if (entry3.outcome) {
        this.release(entry3);
        mine.delete(id);
      }
    }
    const known2 = mine.get(call.req);
    if (known2) {
      if (known2.digest !== call.digest) fail2("request_id_reused");
      if (call.method === "GET") fail2("replayed");
      return known2.outcome ? { action: "again", outcome: known2.outcome } : { action: "wait" };
    }
    if (mine.size >= MAX_SEEN_PER_PHONE) fail2("too_many_requests");
    const entry2 = { digest: call.digest, born: now, outcome: null };
    mine.set(call.req, entry2);
    const list = mine;
    return {
      action: "run",
      done: (outcome) => {
        entry2.outcome = outcome;
        const size = outcome.body?.length ?? 0;
        if (size > MAX_KEPT_BODY) this.drop(entry2);
        else if (size && this.seen.get(call.phone) === list) this.hold(entry2, size);
      }
    };
  }
  forget(phone) {
    for (const entry2 of this.seen.get(phone)?.values() ?? []) this.release(entry2);
    this.seen.delete(phone);
  }
  /** Over the limit, the oldest answers go. Their requests stay known, so they are never executed twice. */
  hold(entry2, size) {
    this.holding.add(entry2);
    this.held += size;
    for (const oldest of this.holding) {
      if (this.held <= MAX_KEPT_TOTAL) break;
      this.release(oldest);
      this.drop(oldest);
    }
  }
  release(entry2) {
    if (this.holding.delete(entry2)) this.held -= entry2.outcome?.body?.length ?? 0;
  }
  drop(entry2) {
    if (entry2.outcome) entry2.outcome = { ...entry2.outcome, body: null, bodyDropped: true };
  }
};

// src/protocol/index.ts
var LIMITS = Object.freeze({
  body: 8 * 1024 * 1024,
  box: 12 * 1024 * 1024,
  frame: 64 * 1024,
  path: 2048,
  name: 64,
  qr: 512
});
var fieldsOf = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
var newIdentity = (scalar) => newSigningKey(scalar);
var phoneIdOf = (publicKey) => hash(tagged(DOMAINS.phoneId, publicKey));
var accessHashOf = (access) => hash(tagged(DOMAINS.accessHash, access));
function cleanRelay(value, allowLoopback) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return fail2("qr_invalid");
  }
  const loopback = allowLoopback && url.protocol === "http:" && url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !loopback || url.username || url.password) fail2("qr_invalid");
  return url;
}
function encodeQr({ relay, hostId, secret }, { allowLoopback = false } = {}) {
  const url = cleanRelay(relay, allowLoopback);
  return `${url.origin}/connect#v=${VERSION}&h=${b64(hostId)}&s=${b64(secret)}`;
}
var pairAccessOf = (secret) => hash(tagged(DOMAINS.pairAccess, secret));
var pairMacKeyOf = (secret) => hash(tagged(DOMAINS.pairMac, secret));
var context = (domain, hostId, phoneId, prekeyId, req) => tagged(domain, hostId, phoneId, prekeyId, req);
function readEnvelope(envelope) {
  const e = fieldsOf(envelope);
  if (e.v !== VERSION) fail2("version_unsupported");
  if (typeof e.box !== "string" || e.box.length > Math.ceil(LIMITS.box / 3) * 4) fail2("too_large");
  const phoneId = unb64(e.phone, 32, "envelope_invalid");
  const req = unb64(e.req, 16, "envelope_invalid");
  return {
    // Base64url has a single accepted spelling: these texts are the ones received.
    phone: b64(phoneId),
    phoneId,
    prekeyId: unb64(e.prekey, 16, "envelope_invalid"),
    reqId: b64(req),
    req,
    box: unb64(e.box, void 0, "envelope_invalid"),
    sig: unb64(e.sig, 64, "envelope_invalid")
  };
}
function readInner(bytes, keys) {
  let value;
  try {
    value = JSON.parse(text(bytes));
  } catch {
    return fail2("inner_invalid");
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return fail2("inner_invalid");
  const fields2 = fieldsOf(value);
  if (fields2.v !== VERSION) fail2("version_unsupported");
  for (const key of Object.keys(fields2)) if (!keys.includes(key)) fail2("inner_invalid");
  return fields2;
}
var METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
var TOKEN2 = /^tdev_[A-Za-z0-9_-]{16,256}$/;
var MEDIA = /^[\x20-\x7e]{1,200}$/;
function checkPath(path) {
  if (typeof path !== "string" || path.length > LIMITS.path || !/^\/api\/[\x21-\x7e]*$/.test(path)) return fail2("path_invalid");
  const bare = path.split("?")[0] ?? "";
  if (/[\\#]/.test(path) || bare.includes("//") || /%(2e|2f|5c|00|25)/i.test(bare)) fail2("path_invalid");
  if (bare.split("/").some((part) => part === "." || part === "..")) fail2("path_invalid");
  return path;
}
function media(value) {
  if (value === void 0) return void 0;
  return typeof value === "string" && MEDIA.test(value) ? value : fail2("inner_invalid");
}
function checkCall(call) {
  const { method, token, known: known2 } = call;
  if (typeof method !== "string" || !METHODS.includes(method)) return fail2("inner_invalid");
  const path = checkPath(call.path);
  if (typeof token !== "string" || !TOKEN2.test(token)) return fail2("inner_invalid");
  const type = media(call.type);
  const accept = media(call.accept);
  if (known2 === void 0) return { method, path, token, type, accept };
  if (method !== "GET" || typeof known2 !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(known2)) return fail2("inner_invalid");
  return { method, path, token, type, accept, known: known2 };
}
function openCall(envelope, { hostId, phones, prekeys }) {
  const e = readEnvelope(envelope);
  const phone = phones.get(e.phone) ?? fail2("phone_unknown");
  const ctx = context(DOMAINS.rpc, hostId, e.phoneId, e.prekeyId, e.req);
  verify(e.sig, concat(ctx, hash(e.box)), phone.publicKey, "signature_invalid");
  const prekey = prekeys.find((p) => equal(p.id, e.prekeyId)) ?? fail2("prekey_unknown");
  const bytes = boxOpen(e.box, prekey.privateKey, DOMAINS.rpc, ctx);
  const value = readInner(bytes, ["v", "key", "method", "path", "token", "type", "accept", "known", "body"]);
  const head = checkCall(value);
  const body2 = value.body === void 0 ? null : unb64(value.body, void 0, "inner_invalid");
  if (body2 && body2.length > LIMITS.body) fail2("too_large");
  return { ...head, phone: e.phone, req: e.reqId, key: unb64(value.key, 32, "inner_invalid"), digest: b64(hash(bytes)), body: body2 };
}
function checkName(name) {
  if (typeof name !== "string" || name.trim() !== name || name.length < 1 || name.length > LIMITS.name) return fail2("name_invalid");
  if (/[\p{C}\p{Zl}\p{Zp}]/u.test(name)) fail2("name_invalid");
  return name;
}
var pairMac = (secret, hostId, req, phonePk, access, key, name) => hmac(pairMacKeyOf(secret), tagged(DOMAINS.pairMac, hostId, req, phonePk, access, key, hash(utf8(name))));
function openPairing(envelope, { hostId, secret, prekeys }) {
  const e = readEnvelope(envelope);
  const ctx = context(DOMAINS.pair, hostId, e.phoneId, e.prekeyId, e.req);
  const prekey = prekeys.find((p) => equal(p.id, e.prekeyId)) ?? fail2("prekey_unknown");
  const bytes = boxOpen(e.box, prekey.privateKey, DOMAINS.pair, ctx);
  const value = readInner(bytes, ["v", "key", "pk", "access", "name", "mac"]);
  const publicKey = unb64(value.pk, 65, "inner_invalid");
  if (!equal(phoneIdOf(publicKey), e.phoneId)) fail2("inner_mismatch");
  verify(e.sig, concat(ctx, hash(e.box)), publicKey, "signature_invalid");
  const name = checkName(value.name);
  const key = unb64(value.key, 32, "inner_invalid");
  const access = unb64(value.access, 32, "inner_invalid");
  const mac = unb64(value.mac, 32, "inner_invalid");
  if (!equal(mac, pairMac(secret, hostId, e.req, publicKey, access, key, name))) fail2("pair_secret_invalid");
  return { phone: e.phone, req: e.reqId, publicKey, key, name, accessHash: accessHashOf(access), digest: b64(hash(bytes)) };
}
var newDigits = () => String(randomBelow(1e6)).padStart(6, "0");
var digitsMatch = (expected, given) => typeof given === "string" && /^\d{6}$/.test(given) && equal(utf8(expected), utf8(given));
var SALT = 32;
var u32 = (n) => new Uint8Array([n >>> 24, n >>> 16, n >>> 8, n]);
var responseKey = (key, salt, hostId, phoneId, req) => streamKey(key, salt, tagged(DOMAINS.response, hostId, phoneId, req));
function frameNonce(index, last) {
  const nonce = new Uint8Array(12);
  new DataView(nonce.buffer).setUint32(7, index);
  nonce[11] = last ? 1 : 0;
  return nonce;
}
function responseWriter({ key, hostId, phone, req }) {
  const salt = random(SALT);
  const secret = responseKey(key, salt, hostId, unb64(phone, 32), unb64(req, 16));
  let index = 0;
  let ended = false;
  const push = (bytes, last) => {
    if (ended) fail2("response_ended");
    if (index >= 4294967295) fail2("response_too_long");
    const sealed = gcmSeal(secret, frameNonce(index, last), bytes);
    return index++ ? concat(u32(sealed.length), sealed) : concat(salt, u32(sealed.length), sealed);
  };
  return {
    head: (value) => index ? fail2("response_started") : push(utf8(JSON.stringify(value)), false),
    data(bytes) {
      if (!index) fail2("response_not_started");
      const parts = [];
      for (let at = 0; at < bytes.length; at += LIMITS.frame) parts.push(push(bytes.subarray(at, at + LIMITS.frame), false));
      return concat(...parts);
    },
    end() {
      if (!index) fail2("response_not_started");
      const out = push(new Uint8Array(0), true);
      ended = true;
      return out;
    }
  };
}
var originHash = (origin) => hash(utf8(new URL(origin).origin));
var signLogin = (host, relay, challenge) => ({
  hk: b64(host.publicKey),
  sig: b64(sign(tagged(DOMAINS.login, hostIdOf(host.publicKey), originHash(relay), challenge), host.privateKey))
});

// src/host/bridge.ts
var MIN = 6e4;
var TIME = {
  scan: 5 * MIN,
  confirm: 3 * MIN,
  firstUse: 2 * MIN,
  idle: 30 * 24 * 60 * MIN,
  keepAlive: 2e4,
  daemon: 12e4,
  renew: 5 * MIN,
  renewNow: MIN,
  relogin: 15e3,
  // The relay answers a poll within 25 s: beyond `poll`, the connection died without saying so (sleep, network change).
  request: 2e4,
  poll: 45e3,
  retry: 15e3,
  // Longer without serving the relay (switched off, computer shut down), and the phones were not the silent ones.
  away: 2 * 60 * MIN
};
var MAX_RESPONSE = 32 * 1024 * 1024;
var MAX_PIECE = 512 * 1024;
var MAX_POST = 900 * 1024;
var MAX_PHONES = 20;
var MAX_JOBS = 16;
var MAX_ENVELOPE = 17 * 1024 * 1024;
var MAX_NOTE = 64 * 1024;
var ID = "[A-Za-z0-9._%:-]{1,200}";
var threadAction = /^\/api\/missions\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,199}\/(?:archive|unarchive|pin|unpin|purge)$/;
var RELAYED = [
  // Reading
  ["GET", "/api/auth/me"],
  ["GET", "/api/agents"],
  ["GET", "/api/webui-access"],
  ["GET", "/api/ui-documents/[a-fA-F0-9-]{36}/document"],
  ["GET", "/api/agents/active"],
  ["GET", "/api/missions"],
  ["GET", "/api/missions/find"],
  ["GET", `/api/missions/${ID}`],
  ["GET", `/api/missions/${ID}/stream`],
  ["GET", `/api/missions/${ID}/permission-mode`],
  ["GET", `/api/missions/${ID}/media/${ID}`],
  ["GET", `/api/uploads/(avatars|projects|backends)/${ID}`],
  ["GET", "/api/permissions"],
  ["GET", "/api/terminal/web/proposals"],
  ["GET", "/api/layout/proposals"],
  ["GET", "/api/notifications"],
  ["GET", "/api/backends/catalog"],
  ["GET", "/api/usage"],
  ["GET", "/api/tasks"],
  ["GET", `/api/tasks/${ID}`],
  ["GET", "/api/project-todo"],
  ["GET", "/api/plugins/timon-remote-phone/kanban/status"],
  ["POST", "/api/project-todo"],
  ["GET", "/api/project-todo/[1-9][0-9]{0,15}/attachments"],
  ["POST", "/api/project-todo/[1-9][0-9]{0,15}/attachments"],
  ["PATCH", "/api/project-todo/[1-9][0-9]{0,15}"],
  ["POST", "/api/project-todo/[1-9][0-9]{0,15}/handoff"],
  ["POST", "/api/tasks/[A-Za-z0-9_-]{1,255}/retry"],
  ["GET", "/api/skills"],
  // Timon update: Timon checks the account's permissions and the signature of the version.
  ["GET", "/api/updates"],
  ["GET", "/api/updates/(remote|missions)"],
  ["POST", "/api/updates/check"],
  ["POST", "/api/updates/remote/(download|cancel|install|apply)"],
  ["GET", "/api/prefs/dismissed-notices"],
  ["POST", "/api/prefs/dismissed-notices"],
  // Name of this computer.
  ["GET", "/api/plugins/timon-remote-phone/machine"],
  // Dictation on this computer.
  ["GET", "/api/plugins/timon-remote-phone/voice/status"],
  ["POST", "/api/plugins/timon-remote-phone/voice/transcribe"],
  // Live calls held by Timon: status, open, follow, hang up.
  ["GET", "/api/plugins/timon-remote-phone/voice/calls/(status|[a-f0-9-]{36})"],
  ["POST", "/api/plugins/timon-remote-phone/voice/calls(/[a-f0-9-]{36}/end)?"],
  ["GET", "/api/plugins/timon-remote-phone/push/status"],
  ["POST", "/api/plugins/timon-remote-phone/push/(devices|devices/remove|test)"],
  // Conversation
  ["POST", "/api/missions"],
  ["POST", `/api/agents/${ID}/send`],
  ["POST", `/api/missions/${ID}/(steer|interrupt|model|reasoning-effort|permission-mode)`],
  // Answers to agents' requests
  ["POST", `/api/missions/${ID}/fence-grants/${ID}`],
  ["POST", `/api/permissions/${ID}/resolve`],
  ["POST", `/api/terminal/web/proposals/${ID}/(resolve|done)`],
  ["POST", `/api/layout/proposals/${ID}/resolve`],
  ["POST", `/api/secrets/requests/${ID}/(provide|refuse)`],
  ["POST", `/api/elicitations/${ID}/answer`],
  ["POST", "/api/ui-documents/[a-fA-F0-9-]{36}/reply"],
  ["POST", `/api/ui-documents/${ID}/dismiss`],
  ["POST", "/api/setup/main-agent/avatar"],
  // An agent's settings, as in the app
  ["PATCH", `/api/agents/${ID}/config`]
];
var ROUTES = RELAYED.map(([method, path]) => [method, new RegExp(`^${path}$`)]);
var DOCUMENT = /\.(pdf|png|jpe?g|gif|webp|heic|heif|avif|bmp|ico|tiff?|apng|jfif|svg|html?|txt|md|markdown|csv|tsv|json|jsonc|xml|ya?ml|css|docx?|xlsx?|pptx?|odt|ods|odp|rtf|epub|pages|numbers|key|zip|7z|tar|gz|rar|tgz|bz2|xz|jar|mp3|wav|m4a|ogg|flac|aac|opus|aiff|mp4|mov|webm|m4v|ogv|ics|vcf)$/i;
function agentDocument(url) {
  const match = /^\/api\/agents\/([a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,199})\/files\/raw\?path=([^&]+)$/.exec(url);
  const encoded = match?.[2];
  if (!match || !encoded || !validAgent(match[1])) return false;
  try {
    const path = decodeURIComponent(encoded);
    return validPath(path) && encodeURIComponent(path) === encoded && DOCUMENT.test(path);
  } catch {
    return false;
  }
}
var bareOf = (path) => path.split("?")[0] ?? "";
function isAllowed(method, path, device) {
  if (method === "GET" && (agentDocument(path) || fileRequest(path))) return true;
  if (method === "GET" && mobileRead(path)) return true;
  if (method === "POST" && mobileWrite(path)) return true;
  if (method === "POST" && threadAction.test(path)) return true;
  const bare = bareOf(path);
  if (method === "DELETE") return device !== void 0 && bare === `/api/devices/${device}`;
  return ROUTES.some(([m, re]) => m === method && re.test(bare));
}
var isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var onlyKeys = (value, keys) => isObject(value) && Object.keys(value).every((k) => keys.includes(k));
var releaseVersion = (v) => typeof v === "string" && v.length <= 32 && /^\d+\.\d+\.\d+(?:-rc\.\d+)?$/.test(v);
var empty = (value) => onlyKeys(value, []);
var updateTarget = (value) => onlyKeys(value, ["version", "force"]) && releaseVersion(value.version) && (value.force === void 0 || typeof value.force === "boolean");
var noticeKey = (value) => onlyKeys(value, ["id"]) && typeof value.id === "string" && /^[A-Za-z0-9@][A-Za-z0-9@/._:-]{0,199}$/.test(value.id);
var UPDATE_WRITES = /* @__PURE__ */ new Map([
  ["/api/updates/check", empty],
  ["/api/updates/remote/download", empty],
  ["/api/updates/remote/cancel", empty],
  ["/api/updates/remote/install", updateTarget],
  ["/api/updates/remote/apply", updateTarget],
  ["/api/prefs/dismissed-notices", noticeKey]
]);
var parse = (bytes) => JSON.parse(Buffer.from(bytes).toString("utf8"));
function jsonBody(body2) {
  try {
    return parse(body2 ?? new Uint8Array(0));
  } catch {
    return void 0;
  }
}
function writeAllowed({ method, path, body: body2 }) {
  if (method === "POST" && threadAction.test(path)) {
    return /^\s*\{\s*\}\s*$/.test(Buffer.from(body2 ?? []).toString("utf8"));
  }
  if (method === "GET") return true;
  const update = UPDATE_WRITES.get(bareOf(path));
  if (update) return method === "POST" && !path.includes("?") && update(jsonBody(body2));
  if (!/^\/api\/(tasks|project-todo)\b/.test(path)) return true;
  if (path.includes("?")) return false;
  const value = jsonBody(body2);
  if (!isObject(value)) return false;
  const keys = Object.keys(value);
  if (path.endsWith("/attachments")) {
    return method === "POST" && keys.length === 2 && typeof value.name === "string" && value.name.trim().length > 0 && value.name.length <= 255 && typeof value.data === "string" && value.data.length > 0;
  }
  if (path.endsWith("/retry") || path.endsWith("/handoff")) return keys.length === 0;
  return keys.every((k) => ["text", "notes", "project", "urgency", "progress"].includes(k) || method === "PATCH" && k === "status" && (value.status === "open" || value.status === "done"));
}
function webDestination(info) {
  const top = isObject(info) ? info : {};
  const app = isObject(top.app) ? top.app : {};
  const ts = isObject(top.tailscale) ? top.tailscale : {};
  const daemonInfo = isObject(top.security) && isObject(top.security.daemon) ? top.security.daemon : {};
  if (ts.state === "Running" && Array.isArray(ts.serve)) {
    const dns = String(ts.dnsName).toLowerCase().replace(/\.$/, "");
    const services = ts.serve;
    for (const service of services) {
      if (!isObject(service)) continue;
      const host = String(service.host);
      const match = /^([a-z0-9.-]+\.ts\.net)(?::([0-9]{1,5}))?$/i.exec(host);
      const proxy = /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):([0-9]+)\/?$/i.exec(String(service.target));
      if (match?.[1]?.toLowerCase() !== dns || !proxy) continue;
      const port = Number(proxy[1]);
      if (port === app.port || app.servedByDaemon && port === daemonInfo.port) return { webOrigin: "https://" + host };
    }
  }
  const publicUrl = app.publicUrl;
  return { webOrigin: typeof publicUrl === "string" && /^https:\/\/[a-z0-9.-]+(:[0-9]{1,5})?\/?$/i.test(publicUrl) ? publicUrl : null };
}
var jsonBytes = (value) => utf8(JSON.stringify(value));
var tokenHash = (token) => b64(hash(utf8(token)));
function readPhone(row2) {
  if (!isObject(row2) || row2.confirmed !== true) return null;
  const { id, name, device, pk, access, tokenHash: fingerprint, created, seen, away, terminal, owner, relay } = row2;
  if (typeof id !== "string" || typeof name !== "string" || typeof device !== "string" || typeof pk !== "string" || typeof access !== "string" || typeof fingerprint !== "string") return null;
  return {
    id,
    pk,
    access,
    name,
    device,
    tokenHash: fingerprint,
    created: typeof created === "number" ? created : 0,
    seen: typeof seen === "number" ? seen : 0,
    away: typeof away === "number" ? away : 0,
    confirmed: true,
    terminal: terminal === true,
    owner: typeof owner === "string" ? owner : null,
    relay: typeof relay === "string" ? relay : null
  };
}
var identitySecret = (pk) => `identity.${b64(hostIdOf(unb64(pk, 65)))}`;
var publicKeyIn = (saved) => isObject(saved) && typeof saved.pk === "string" ? saved.pk : null;
var refusal = (code, cause) => Object.assign(new ProtocolError(code), { cause });
async function setIdentityAside(store, secrets) {
  const saved = await store.get("identity");
  if (saved) {
    const older = publicKeyIn(await store.get("identityAside"));
    if (older && older !== publicKeyIn(saved)) {
      try {
        await secrets.delete(identitySecret(older));
      } catch {
      }
    }
    await store.set("identityAside", saved);
  }
  await store.set("enabledOrigin", "");
  await store.set("phones", []);
  await store.set("identity", null);
}
async function loadIdentity(store, secrets) {
  const saved = await store.get("identity");
  if (saved) {
    try {
      const pk2 = publicKeyIn(saved);
      if (!pk2) throw new Error("no public key");
      const scalar = await secrets.get(identitySecret(pk2));
      if (scalar === void 0) throw new Error("no private key in the vault");
      const identity = newIdentity(unb64(scalar, 32));
      if (b64(identity.publicKey) !== pk2) throw new Error("the two keys do not match");
      return identity;
    } catch (e) {
      throw refusal("identity_unreadable", e);
    }
  }
  const { publicKey, privateKey } = newAgreementKey();
  const pk = b64(publicKey);
  try {
    await secrets.set(identitySecret(pk), b64(privateKey));
    await store.set("identity", { v: 2, pk });
  } catch (e) {
    throw refusal("setup_required", e);
  }
  return newIdentity(privateKey);
}
function faultOf(e) {
  const f = e !== null && typeof e === "object" ? e : {};
  const cause = isObject(f.cause) ? f.cause.code : void 0;
  return {
    message: typeof f.message === "string" ? f.message : String(e),
    name: typeof f.name === "string" ? f.name : "",
    code: typeof f.code === "string" ? f.code : void 0,
    status: typeof f.status === "number" ? f.status : void 0,
    cause: typeof cause === "string" ? cause : void 0
  };
}
var reasonOf = (e) => faultOf(e).code ?? faultOf(e).message;
function guardProblem(error) {
  if (!(error instanceof Error) || error.name !== "DestinationRefusedError") return null;
  return error.message.endsWith("does not resolve") ? "unknown" : "private";
}
async function readCapped(response, max, onPart) {
  if (!response.body) return Buffer.alloc(0);
  const reader2 = response.body.getReader();
  const parts = [];
  let size = 0;
  for (; ; ) {
    const { done, value } = await reader2.read();
    if (done) return Buffer.concat(parts);
    if ((size += value.length) > max) {
      reader2.cancel().catch(() => {
      });
      throw new ProtocolError("relay_answer_too_large");
    }
    parts.push(value);
    onPart?.();
  }
}
var readNote = async (response) => {
  const value = parse(await readCapped(response, MAX_NOTE));
  return isObject(value) ? value : {};
};
var drain = (response) => {
  readCapped(response, MAX_NOTE).catch(() => {
  });
};
function terminalAdapter(port, web = false) {
  return terminals(port, async (method, path, token, content) => {
    const json = content ? { type: "application/json", body: jsonBytes(content) } : {};
    const reply = await daemon(port, { method, path, token: web ? void 0 : token, ...json }, 8e3, web ? token : void 0);
    const data = await whole(reply);
    const status = reply.statusCode ?? 502;
    if (status < 200 || status >= 300) throw Object.assign(new Error("terminal_refused"), { status });
    return parse(data);
  }, web ? (cookie) => ({ cookie }) : void 0);
}
function relayOrigin(value, loopback = false) {
  if (typeof value !== "string") return null;
  const raw = value.trim().replace(/\/$/, "");
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && !(loopback && url.protocol === "http:" && url.hostname === "127.0.0.1")) return null;
  if (!/^[a-z0-9.-]+$/.test(url.hostname) || raw.toLowerCase() !== url.origin || url.origin.length + "/connect#v=1&h=&s=".length + 86 > 213) return null;
  return url.origin;
}
function createBridge({ fetch, store, secrets, relay, port, log = console, loopback = false, time = TIME, onForget }) {
  const origin = relayOrigin(relay, loopback);
  let self = null;
  let enabled = false;
  let phones = [];
  let pairing = null;
  let session = null;
  let until = 0;
  const live = /* @__PURE__ */ new Set();
  let refusing = 0;
  let polling = null;
  const waiting = /* @__PURE__ */ new Set();
  let sent = "";
  let served = 0;
  let keptServed = 0;
  let closed = false;
  let running = null;
  const status = { connected: false, problem: null, since: null, previous: null };
  let nudge = null;
  function me() {
    if (!self) throw new ProtocolError(status.problem ?? "setup_required");
    return self;
  }
  let pendingSave = Promise.resolve();
  function save() {
    const rows = phones.map(({ token, timer, changing, ...rest }) => rest);
    const saving = pendingSave.then(async () => {
      await store.set("phones", rows);
    });
    pendingSave = saving.catch(() => {
    });
    return saving;
  }
  const permissions = /* @__PURE__ */ new WeakMap();
  const terminal = terminalAdapter(port);
  async function setTerminal(id, on, user, cookie) {
    const phone = phones.find((p) => p.id === id && p.confirmed);
    if (!phone || !user || !cookie || typeof on !== "boolean") throw new ProtocolError("terminal_refused");
    const reply = await daemon(port, { method: "GET", path: "/api/devices" }, 8e3, cookie);
    const body2 = await whole(reply);
    const answer = reply.statusCode === 200 ? parse(body2) : null;
    const devices = isObject(answer) && Array.isArray(answer.devices) ? answer.devices : [];
    const device = devices.filter(isObject).find((d) => d.id === phone.device);
    if (!device || device.user_id !== user || device.status !== "active" || !phones.includes(phone)) {
      throw new ProtocolError("terminal_refused");
    }
    if (phone.changing) throw new ProtocolError("terminal_refused");
    permissions.set(phone, /* @__PURE__ */ Symbol("permission"));
    phone.changing = true;
    phone.terminal = false;
    terminal.drop(phone);
    try {
      phone.terminal = on;
      await save();
    } catch (e) {
      phone.terminal = false;
      throw e;
    } finally {
      delete phone.changing;
    }
    return { ok: true };
  }
  async function call(path, init = {}, signal) {
    const headers = new Headers(init.headers);
    if (session) headers.set("authorization", `Bearer ${session}`);
    return fetch(`${origin}/v1/host/${me().machine}/${path}`, {
      ...init,
      redirect: "error",
      signal,
      headers: Object.fromEntries(headers)
    });
  }
  async function must(response, code) {
    if (response.ok) return response;
    const { error } = await readNote(response).catch(() => ({}));
    const reason = typeof error === "string" && /^[a-z0-9_]{1,64}$/.test(error) ? error : `${code}_${response.status}`;
    throw Object.assign(new Error(reason), { status: response.status });
  }
  const post = (value) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(value) });
  async function login(stop2) {
    const signal = AbortSignal.any([stop2, AbortSignal.timeout(time.request)]);
    const former = session;
    session = null;
    sent = "";
    let challenge;
    try {
      ({ challenge } = await readNote(await must(await call("challenge", { method: "POST" }, signal), "challenge")));
    } catch (e) {
      if (former && Date.now() < until && faultOf(e).status === 429) {
        session = former;
        wake();
      }
      throw e;
    }
    const answer = signLogin(me().identity, origin ?? "", unb64(challenge, 32));
    const opened = await readNote(await must(await call("session", post({ ...answer, challenge }), signal), "login"));
    if (typeof opened.session !== "string") throw new Error("session_missing");
    const seconds = typeof opened.seconds === "number" && Number.isFinite(opened.seconds) && opened.seconds > 0 ? opened.seconds : 3600;
    until = Date.now() + seconds * 1e3;
    session = opened.session;
    wake();
  }
  function wake() {
    for (const done of [...waiting]) done();
  }
  const renewDue = () => Date.now() >= until - (live.size ? time.renewNow : time.renew);
  function renewed(used) {
    if (session === used) {
      session = null;
      polling?.abort();
    }
    return new Promise((resolve) => {
      if (session && session !== used) return resolve();
      const done = () => {
        clearTimeout(timer);
        waiting.delete(done);
        resolve();
      };
      const timer = setTimeout(done, time.relogin);
      waiting.add(done);
    });
  }
  let syncing = Promise.resolve();
  function sync(signal) {
    const mine = syncing.then(() => push(signal));
    syncing = mine.catch(() => {
    });
    return mine;
  }
  async function push(signal) {
    if (!session) return;
    const state = JSON.stringify({
      prekey: me().guard.record(),
      phones: phones.map((p) => p.access),
      pair: pairing ? b64(accessHashOf(pairAccessOf(pairing.secret))) : null
    });
    if (state === sent) return;
    const at = session;
    drain(await must(await call("state", { method: "PUT", headers: { "content-type": "application/json" }, body: state }, signal), "state"));
    if (session === at) sent = state;
  }
  async function loop(signal) {
    let wait = 1e3;
    while (!signal.aborted) {
      let mine = null;
      try {
        if (!session || renewDue()) await login(signal).catch((e) => {
          if (!session) throw e;
        });
        await serve();
        await expire();
        await sync(AbortSignal.any([signal, AbortSignal.timeout(time.request)]));
        status.connected = true;
        status.problem = null;
        status.since = Date.now();
        if (!session) continue;
        mine = polling = new AbortController();
        const silent = new AbortController();
        const giveUp = () => silent.abort(new Error("poll_silent"));
        let timer = setTimeout(giveUp, time.poll);
        try {
          const answer = await call("next", {}, AbortSignal.any([signal, mine.signal, silent.signal]));
          polling = null;
          const response = await must(answer, "next");
          wait = 1e3;
          if (response.status === 204) continue;
          const job = { id: response.headers.get("x-job"), kind: response.headers.get("x-kind") };
          if (live.size >= MAX_JOBS) {
            turnAway(job, response, signal);
            continue;
          }
          const envelope = await readCapped(response, MAX_ENVELOPE, () => {
            clearTimeout(timer);
            timer = setTimeout(giveUp, time.poll);
          });
          handle(job, envelope, signal).catch((e) => log.warn(`[relay] request dropped: ${reasonOf(e)}`));
        } finally {
          clearTimeout(timer);
        }
      } catch (e) {
        if (signal.aborted) return;
        const fault = faultOf(e);
        if (fault.message === "poll_replaced" || mine?.signal.aborted) continue;
        status.connected = false;
        status.problem = ["host_replaced", "host_not_allowed", "login_invalid"].includes(fault.message) ? fault.message : fault.name === "PluginPolicyError" ? "relay_denied" : fault.code === "ENOTFOUND" || fault.cause === "ENOTFOUND" || guardProblem(e) === "unknown" ? "relay_dns" : guardProblem(e) === "private" ? "relay_private" : "relay_unreachable";
        if (fault.message === "host_replaced") return log.warn("[relay] another machine uses this identity: stopping");
        if (fault.status === 401) session = null;
        if (wait === 1e3 && fault.message !== "session_required") log.warn(`[relay] connection lost: ${fault.message}`);
        await new Promise((resolve) => {
          const finish = () => {
            clearTimeout(timer);
            signal.removeEventListener("abort", finish);
            nudge = null;
            resolve();
          };
          const timer = setTimeout(finish, wait * (0.5 + Math.random() / 2));
          signal.addEventListener("abort", finish, { once: true });
          nudge = finish;
        });
        wait = Math.min(wait * 2, ["host_not_allowed", "login_invalid"].includes(status.problem) ? MIN : time.retry);
      } finally {
        if (polling === mine) polling = null;
      }
    }
  }
  function start() {
    if (closed || running || !enabled || !self) return;
    const mine = running = new AbortController();
    session = null;
    void loop(mine.signal).finally(() => {
      if (running !== mine) return;
      running = null;
      status.connected = false;
    });
  }
  function stop() {
    terminal.stop();
    running?.abort();
    running = null;
    session = null;
    status.connected = false;
    wake();
  }
  function replier(job, signal) {
    const state = { gone: false };
    let left = null;
    let n = 0;
    let queue = [];
    let size = 0;
    let query2 = "";
    let pumping = null;
    const leave = () => {
      state.gone = true;
      queue = [];
      left?.();
      left = null;
    };
    const deliver = async (body2, extra) => {
      const mine = n++;
      let relogged = false;
      for (let attempt = 0; ; ) {
        const used = session;
        const r = await call(`reply/${job.id}?n=${mine}${extra}`, { method: "POST", body: body2 }, signal).catch(() => null);
        if (r) drain(r);
        if (r?.ok) return;
        if (!relogged && r && (r.status === 401 || r.status === 409 && used !== session)) {
          relogged = true;
          await renewed(used);
          if (signal.aborted) return leave();
          continue;
        }
        if (++attempt === 3 || r && r.status < 500) return leave();
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    };
    const pump = async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      while ((queue.length || query2) && !state.gone) {
        const parts = [];
        let taken = 0;
        for (let next = queue[0]; next && (!parts.length || taken + next.length <= MAX_POST); next = queue[0]) {
          taken += next.length;
          parts.push(next);
          queue.shift();
        }
        size -= taken;
        const extra = queue.length ? "" : query2;
        if (extra) query2 = "";
        await deliver(Buffer.concat(parts), extra);
      }
      pumping = null;
    };
    const send = (bytes, extra = "") => {
      if (state.gone) return Promise.resolve();
      let at = 0;
      do {
        queue.push(bytes.subarray(at, at + MAX_POST));
        at += MAX_POST;
      } while (at < bytes.length);
      size += bytes.length;
      query2 ||= extra;
      pumping ??= pump();
      return extra || size > MAX_PIECE ? pumping : Promise.resolve();
    };
    const probe = () => {
      if (!pumping && n) void send(new Uint8Array(0));
    };
    const beat = setInterval(probe, time.keepAlive);
    return {
      state,
      send,
      probe,
      whenGone(run) {
        if (state.gone) run();
        else left = run;
      },
      stop: () => clearInterval(beat)
    };
  }
  function turnAway(job, response, signal) {
    for (const other of live) other.probe();
    response.body?.cancel().catch(() => {
    });
    if (refusing >= MAX_JOBS) return;
    refusing++;
    const out = replier(job, signal);
    void out.send(new Uint8Array(0), "&end=1&reject=1").finally(() => {
      refusing--;
      out.stop();
    });
  }
  async function handle(job, bytes, signal) {
    const out = replier(job, signal);
    live.add(out);
    try {
      const { hostId, guard } = me();
      let opened;
      let answer;
      try {
        const envelope = jsonBody(bytes);
        if (envelope === void 0) throw new ProtocolError("envelope_invalid");
        const keys = { hostId, prekeys: guard.prekeys() };
        if (job.kind === "pair") {
          const asked = opened = openPairing(envelope, { ...keys, secret: pairing?.secret ?? random(32) });
          answer = (writer2) => answerPairing(asked, writer2, out);
        } else {
          const asked = opened = openCall(envelope, { ...keys, phones: new Map(phones.map((p) => [p.id, { publicKey: unb64(p.pk) }])) });
          answer = (writer2) => answerCall(asked, writer2, out);
        }
      } catch (e) {
        await out.send(new Uint8Array(0), "&end=1&reject=1");
        throw e;
      }
      const writer = responseWriter({ key: opened.key, hostId, phone: opened.phone, req: opened.req });
      try {
        await answer(writer);
      } catch (e) {
        await out.send(new Uint8Array(0), "&end=1");
        throw e;
      }
      await out.send(writer.end(), "&end=1");
    } finally {
      live.delete(out);
      out.stop();
    }
  }
  async function answerCall(request, writer, out) {
    const phone = phones.find((p) => p.id === request.phone);
    const refuse = async (code, error) => {
      await out.send(writer.head({ status: code, type: "application/json" }));
      await out.send(writer.data(jsonBytes({ error })));
    };
    let turn;
    try {
      turn = me().guard.begin(request);
    } catch (e) {
      return refuse(409, reasonOf(e));
    }
    if (turn.action === "wait") return refuse(409, "in_progress");
    const terminalCall = request.path.startsWith(PREFIX);
    if (turn.action === "again") {
      if (terminalCall) return refuse(409, "already_processed");
      const { status: code, type, body: body2, bodyDropped } = turn.outcome;
      await out.send(writer.head({ status: code, type, again: true, ...bodyDropped ? { bodyDropped } : {} }));
      if (body2?.length) await out.send(writer.data(body2));
      return;
    }
    if (!phone || terminalCall && tokenHash(request.token) !== phone.tokenHash) {
      turn.done({ status: 403, type: "application/json", body: null });
      return refuse(403, "device_mismatch");
    }
    touch(phone, request.token);
    if (terminalCall) return answerTerminal(phone, request, turn.done, writer, out);
    if (!isAllowed(request.method, request.path, phone.device) || !writeAllowed(request)) {
      turn.done({ status: 403, type: "application/json", body: jsonBytes({ error: "route_not_relayed" }) });
      return refuse(403, "route_not_relayed");
    }
    const read2 = request.method === "GET";
    const kept = [];
    let keptSize = 0;
    let outcome = { status: 502, type: "application/json", body: jsonBytes({ error: "daemon_unreachable" }) };
    try {
      const response = await daemon(port, request, time.daemon);
      const code = response.statusCode ?? 502;
      const type = String(response.headers["content-type"] ?? "");
      outcome = { status: code, type, body: null };
      if (bareOf(request.path) === "/api/webui-access") {
        const raw = await whole(response);
        const { webOrigin } = webDestination(code === 200 ? jsonBody(raw) : null);
        await out.send(writer.head({ status: code, type: "application/json" }));
        await out.send(writer.data(jsonBytes({ webOrigin })));
        return;
      }
      if (read2 && code === 200 && type.startsWith("application/json")) {
        const body2 = await whole(response);
        const same = request.known !== void 0 && b64(hash(body2)) === request.known;
        await out.send(writer.head({ status: same ? 304 : 200, type }));
        if (!same) await out.send(writer.data(body2));
        outcome.body = new Uint8Array(0);
        return;
      }
      await out.send(writer.head({ status: code, type }));
      if (read2) out.whenGone(() => response.destroy());
      let total = 0;
      for await (const piece of grouped(response)) {
        total += piece.length;
        if (total > MAX_RESPONSE) {
          response.destroy();
          throw new ProtocolError("response_too_large");
        }
        if (!read2 && (keptSize += piece.length) <= MAX_KEPT_BODY) kept.push(piece);
        if (!out.state.gone) await out.send(writer.data(piece));
      }
      outcome.body = keptSize > MAX_KEPT_BODY ? null : Buffer.concat(kept);
      if (code === 401 && tokenHash(request.token) === phone.tokenHash) await forget(phone.id);
      if (request.method === "DELETE" && bareOf(request.path) === `/api/devices/${phone.device}` && code === 200) await forget(phone.id);
    } catch (e) {
      if (read2 && out.state.gone) return;
      if (!outcome.body) throw e;
      await out.send(writer.head({ status: outcome.status, type: outcome.type }));
      await out.send(writer.data(outcome.body));
    } finally {
      turn.done(outcome.body ? outcome : { ...outcome, body: null, bodyDropped: true });
    }
  }
  async function answerTerminal(phone, request, done, writer, out) {
    const permission = permissions.get(phone);
    const connection = running;
    const allowed = () => enabled && !!connection && running === connection && permission === permissions.get(phone) && phones.includes(phone) && phone.confirmed && phone.terminal === true && !phone.changing;
    let code = 200;
    let data;
    try {
      data = await terminal.run(phone, request, allowed);
      if (!allowed()) {
        if (request.path !== PREFIX + "status") code = 403;
        data = { enabled: false };
      }
    } catch (e) {
      const refused = faultOf(e).status;
      code = refused !== void 0 && [400, 401, 403, 404, 409, 429].includes(refused) ? refused : 502;
      if ((code === 401 || code === 403) && allowed()) terminal.drop(phone);
      data = { error: "terminal_unavailable" };
    } finally {
      done({ status: code, type: "application/json", body: null, bodyDropped: true });
    }
    await out.send(writer.head({ status: code, type: "application/json" }));
    await out.send(writer.data(jsonBytes(data)));
  }
  function touch(phone, token) {
    const now = Date.now();
    if (phone.timer && tokenHash(token) === phone.tokenHash) {
      clearTimeout(phone.timer);
      phone.timer = null;
      phone.token = null;
      phone.confirmed = true;
      phone.seen = 0;
      if (pairing?.claim?.phone === phone.id) pairing = null;
      sync().catch(() => {
      });
    }
    if (now - phone.seen > 10 * MIN) {
      phone.seen = now;
      phone.away = 0;
      save().catch((e) => log.warn(`[relay] phones not saved: ${reasonOf(e)}`));
    }
  }
  async function forget(id) {
    const phone = phones.find((p) => p.id === id);
    if (!phone) return false;
    if (phone.owner && phone.device) onForget?.(phone.owner, phone.device);
    clearTimeout(phone.timer ?? void 0);
    terminal.drop(phone);
    phones = phones.filter((p) => p !== phone);
    self?.guard.forget(id);
    await save();
    await sync().catch(() => {
    });
    return true;
  }
  async function serve() {
    const now = Date.now();
    const gap = served ? now - served : 0;
    served = now;
    if (gap > time.away) {
      for (const p of phones) p.away += Math.max(0, Math.min(gap, now - p.seen - p.away));
      await save();
    } else if (now - keptServed <= time.away / 2) return;
    keptServed = now;
    await store.set("served", now);
  }
  async function expire() {
    for (const p of phones) {
      if (Date.now() - p.seen - p.away <= time.idle) continue;
      log.info("[relay] phone unused for 30 days: removed");
      await forget(p.id);
    }
    if (pairing && Date.now() > pairing.until && pairing.step !== "done") endPairing("expired");
  }
  let last = { step: "idle", owner: null };
  const wakeListeners = (attempt) => {
    for (const listener of attempt.listeners) listener();
  };
  function endPairing(reason) {
    if (!pairing) return;
    const ended = pairing;
    last = { step: reason, owner: ended.owner };
    pairing = null;
    wakeListeners(ended);
    sync().catch(() => {
    });
  }
  function expireAfter(attempt, delay) {
    setTimeout(() => {
      if (pairing === attempt && attempt.step !== "done") expire().catch(() => {
      });
    }, delay + 50).unref();
  }
  async function startPairing(owner) {
    if (!enabled || !session || !origin) throw new ProtocolError("not_connected");
    if (phones.length >= MAX_PHONES) throw new ProtocolError("too_many_phones");
    endPairing("cancelled");
    const mine = {
      secret: random(32),
      owner,
      step: "scan",
      until: Date.now() + time.scan,
      errors: 0,
      claim: null,
      grant: null,
      listeners: /* @__PURE__ */ new Set()
    };
    pairing = mine;
    expireAfter(mine, time.scan);
    await sync();
    return { qr: encodeQr({ relay: origin, hostId: me().hostId, secret: mine.secret }, { allowLoopback: loopback }), until: mine.until };
  }
  async function answerPairing(opened, writer, out) {
    const mine = pairing;
    const line = (value) => out.send(writer.data(utf8(`${JSON.stringify(value)}
`)));
    const head = (code) => out.send(writer.head({ status: code, type: "application/x-ndjson" }));
    const refuse = async (code, error) => {
      await head(code);
      await line({ error });
    };
    if (!mine || Date.now() > mine.until) return refuse(410, "pairing_expired");
    if (mine.claim && (mine.claim.phone !== opened.phone || mine.claim.digest !== opened.digest)) return refuse(409, "qr_used");
    if (!mine.claim) {
      if (phones.some((p) => p.id === opened.phone)) return refuse(409, "already_paired");
      mine.claim = {
        phone: opened.phone,
        digest: opened.digest,
        name: opened.name,
        pk: opened.publicKey,
        access: b64(opened.accessHash),
        digits: newDigits()
      };
      mine.step = "digits";
      mine.until = Date.now() + time.confirm;
      expireAfter(mine, time.confirm);
    }
    await head(200);
    await line({ digits: mine.claim.digits });
    const finished = () => mine.step === "done";
    while (pairing === mine && !finished() && !out.state.gone) {
      await new Promise((resolve) => {
        const wakeUp = () => {
          clearTimeout(timer);
          mine.listeners.delete(wakeUp);
          resolve();
        };
        const timer = setTimeout(wakeUp, 1e3);
        mine.listeners.add(wakeUp);
      });
    }
    if (finished() && mine.grant) return line(mine.grant);
    return line({ error: finished() ? "already_paired" : "pairing_cancelled" });
  }
  function checkDigits(digits) {
    if (!pairing?.claim || pairing.step !== "digits" && pairing.step !== "checked") throw new ProtocolError("pairing_expired");
    if (digitsMatch(pairing.claim.digits, digits)) {
      pairing.step = "checked";
      return { ok: true };
    }
    const left = 3 - ++pairing.errors;
    if (left <= 0) endPairing("too_many_errors");
    return { ok: false, left };
  }
  const revoke = (device, token) => daemon(port, { method: "DELETE", path: `/api/devices/${encodeURIComponent(device)}`, token }, 15e3).then((r) => {
    r.resume();
  }).catch(() => log.warn(`[relay] unconfirmed device ${device}: revoke it in Settings, Devices`));
  async function finishPairing(code) {
    const mine = pairing;
    const claim = mine?.claim;
    if (!mine || !claim) throw new ProtocolError("pairing_expired");
    if (mine.step !== "checked") throw new ProtocolError("digits_required");
    if (typeof code !== "string" || code.length > 64) throw new ProtocolError("code_invalid");
    mine.step = "redeeming";
    const response = await daemon(port, {
      method: "POST",
      path: "/api/devices/redeem",
      type: "application/json",
      body: jsonBytes({ code, name: claim.name })
    }, 15e3);
    const answer = await whole(response);
    const result = response.statusCode === 200 ? parse(answer) : null;
    const token = isObject(result) ? result.token : void 0;
    const device = isObject(result) && isObject(result.device) && result.device.id ? String(result.device.id) : null;
    if (typeof token !== "string" || !device) {
      endPairing("refused");
      throw new ProtocolError("code_refused");
    }
    const phone = {
      id: claim.phone,
      pk: b64(claim.pk),
      access: claim.access,
      name: claim.name,
      device,
      tokenHash: tokenHash(token),
      created: Date.now(),
      seen: Date.now(),
      away: 0,
      confirmed: false,
      terminal: false,
      owner: mine.owner,
      relay: origin,
      token
    };
    const undo = async () => {
      await revoke(device, token);
      if (pairing === mine) endPairing("not_confirmed");
      await forget(phone.id);
    };
    if (pairing !== mine) {
      await undo();
      throw new ProtocolError("pairing_expired");
    }
    phone.timer = setTimeout(() => {
      undo().catch((e) => log.warn(`[relay] unconfirmed phone not removed: ${reasonOf(e)}`));
    }, time.firstUse);
    phone.timer.unref();
    phones.push(phone);
    await save();
    await sync();
    mine.grant = { token, device };
    mine.step = "done";
    last = { step: "done", owner: mine.owner, name: claim.name };
    wakeListeners(mine);
    return { ok: true };
  }
  return {
    async init() {
      const rows = await store.get("phones");
      const kept = Array.isArray(rows) ? rows : [];
      phones = kept.map(readPhone).filter((p) => p !== null);
      for (const row2 of kept) {
        if (isObject(row2) && row2.confirmed === false && typeof row2.device === "string") {
          log.warn(`[relay] pairing left unfinished, device ${row2.device}: if it is still in Settings, Devices, revoke it there`);
        }
      }
      const before = await store.get("served");
      served = typeof before === "number" ? before : 0;
      let identity;
      try {
        identity = await loadIdentity(store, secrets);
      } catch (e) {
        const code = faultOf(e).code;
        status.problem = code === "setup_required" ? code : "identity_unreadable";
        const cause = e instanceof Error && e.cause !== void 0 ? ` (${reasonOf(e.cause)})` : "";
        log.warn(`[relay] no identity to connect with: ${reasonOf(e)}${cause}`);
        return;
      }
      const hostId = hostIdOf(identity.publicKey);
      self = { identity, hostId, machine: b64(hostId), guard: new HostGuard(identity) };
      const saved = await store.get("enabledOrigin");
      const wanted = typeof saved === "string" && saved ? saved : null;
      enabled = !!origin && wanted === origin;
      status.previous = enabled ? null : wanted;
      status.problem = status.previous ? "relay_changed" : null;
      start();
    },
    retry() {
      if (nudge) nudge();
      else start();
    },
    async setEnabled(on) {
      if (on && !origin) throw new ProtocolError("relay_invalid");
      if (on) me();
      enabled = on === true;
      await store.set("enabledOrigin", enabled ? origin : "");
      status.previous = null;
      if (self) status.problem = null;
      if (enabled) start();
      else {
        endPairing("cancelled");
        stop();
      }
    },
    state: () => ({
      enabled,
      ready: !!self,
      relay: origin,
      machine: self?.machine ?? null,
      ...status,
      phones: phones.map(({ id, name, device, created, seen, confirmed, terminal: shell, owner, relay: through }) => ({ id, name, device, created, seen, confirmed, terminal: shell, owner, relay: through })),
      pairing: pairing ? { step: pairing.step, owner: pairing.owner, name: pairing.claim?.name ?? null, until: pairing.until, left: 3 - pairing.errors } : last
    }),
    startPairing,
    checkDigits,
    finishPairing,
    forget,
    setTerminal,
    cancelPairing: () => endPairing("cancelled"),
    close() {
      closed = true;
      endPairing("cancelled");
      stop();
      for (const p of phones) {
        if (!p.timer) continue;
        clearTimeout(p.timer);
        p.timer = null;
        if (p.token) void revoke(p.device, p.token);
        p.token = null;
      }
    }
  };
}
async function whole(stream) {
  const parts = [];
  let size = 0;
  for await (const part of stream) {
    if ((size += part.length) > MAX_RESPONSE) throw new ProtocolError("response_too_large");
    parts.push(part);
  }
  return Buffer.concat(parts);
}
async function* grouped(stream) {
  let buffer = [];
  let size = 0;
  let ended = false;
  let failure3 = null;
  let wake = () => {
  };
  stream.on("data", (c) => {
    buffer.push(c);
    size += c.length;
    if (size >= MAX_PIECE) stream.pause();
    wake();
  });
  stream.on("end", () => {
    ended = true;
    wake();
  });
  stream.on("error", (e) => {
    failure3 = e;
    wake();
  });
  stream.on("close", () => {
    if (ended) return;
    failure3 ??= new Error("daemon_closed");
    wake();
  });
  const over = () => {
    if (failure3) throw failure3;
    return ended;
  };
  for (; ; ) {
    if (size) {
      const all = Buffer.concat(buffer);
      buffer = [];
      size = 0;
      stream.resume();
      for (let at = 0; at < all.length; at += MAX_PIECE) yield all.subarray(at, at + MAX_PIECE);
      continue;
    }
    if (over()) return;
    await new Promise((resolve) => {
      wake = resolve;
    });
  }
}
function daemon(port, { method, path, token, type, accept, body: body2 }, timeout, cookie) {
  return new Promise((resolve, reject) => {
    const headers = { "user-agent": "timon-relay" };
    if (cookie) headers.cookie = cookie;
    if (token) headers.authorization = `Bearer ${token}`;
    if (type) headers["content-type"] = type;
    if (accept) headers.accept = accept;
    if (body2) headers["content-length"] = String(body2.length);
    const request = http2.request({ host: "127.0.0.1", port, method, path, headers, timeout }, resolve);
    request.on("timeout", () => request.destroy(new Error("daemon_timeout")));
    request.on("error", reject);
    request.end(body2 ?? void 0);
  });
}

// src/shared-relay.json
var shared_relay_default = {
  origin: "https://relay.timon-ai.com",
  open: true
};

// src/shared-relay.ts
var SHARED_RELAY = shared_relay_default;

// src/connection.ts
var CHOICE = "connection";
var PENDING = "cloudflarePending";
var ONLINE_POLL_MS = 1e4;
var FORGOTTEN_MS = 31 * 6e4;
var VAULT_PROBLEMS = /* @__PURE__ */ new Set(["identity_unreadable", "setup_required"]);
var VAULT_POLL_MS = 6e4;
var Refusal2 = class extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
  code;
};
var isPolicyError = (error) => error instanceof Error && error.name === "PluginPolicyError";
async function createConnection(ctx, port, { onForget = () => {
}, shared = SHARED_RELAY.open ? SHARED_RELAY.origin : null, dns, pollMs = ONLINE_POLL_MS, vaultMs = VAULT_POLL_MS } = {}) {
  const { kv, secrets } = ctx.storage;
  const store = { get: (key) => kv.get(key), set: (key, value) => kv.set(key, value) };
  let denied = false;
  const cloudflare = createCloudflare({
    ...dns && { dns },
    fetch: async (url, init) => {
      const toRelay = new URL(url).hostname !== "api.cloudflare.com";
      try {
        const response = await ctx.fetch(url, init);
        if (toRelay) denied = false;
        return response;
      } catch (error) {
        if (toRelay) denied = isPolicyError(error);
        throw error;
      }
    }
  });
  let choice2 = await kv.get(CHOICE) ?? { on: false, via: shared ? "shared" : "tailscale", origin: null };
  if (choice2.via === "shared") choice2 = { ...choice2, origin: shared };
  let pending = await kv.get(PENDING) ?? null;
  let closed = false;
  const make = () => createBridge({
    fetch: (input, init) => ctx.fetch(input, init),
    store,
    secrets,
    port,
    relay: choice2.origin ?? "",
    onForget,
    log: { info: (message) => ctx.log.info(message), warn: (message) => ctx.log.warn(message) }
  });
  let bridge = make();
  await bridge.init();
  const resume = async () => {
    const { enabled, problem } = bridge.state();
    if (choice2.on && choice2.origin && !pending && !enabled && (!problem || problem === "relay_changed")) await bridge.setEnabled(true);
  };
  await resume().catch((error) => {
    ctx.log.warn(`[mobile-app] access not resumed: ${error instanceof Error ? error.message : "failed"}`);
  });
  let turn = Promise.resolve();
  const inTurn = (run) => {
    const next = turn.then(run);
    turn = next.catch(() => void 0);
    return next;
  };
  const save = async (next) => {
    await kv.set(CHOICE, next);
    choice2 = next;
  };
  const setPending = async (next) => {
    await kv.set(PENDING, next);
    pending = next;
  };
  const remake = async () => {
    bridge.close();
    bridge = make();
    if (closed) bridge.close();
    await bridge.init();
  };
  const originOf = (via, asked) => {
    if (via === "tailscale") return null;
    if (via === "shared") return shared;
    return asked ?? (choice2.via === via ? choice2.origin : choice2.cloudflare ?? null);
  };
  const apply2 = async (change) => {
    const via = change.via ?? choice2.via;
    const on = change.on ?? choice2.on;
    const origin = originOf(via, change.origin);
    if (via === "shared" && on && !origin) throw new Refusal2("relay_missing");
    const moved = origin !== bridge.state().relay;
    if (!on || moved) await bridge.setEnabled(false);
    const left = pending && via !== "cloudflare" ? pending.origin : null;
    const back = choice2.unseen === true && via === "cloudflare" && choice2.via !== "cloudflare" && !change.origin;
    if (back && origin) await setPending({ origin, since: Date.now() });
    else if (pending && (via !== "cloudflare" || pending.origin !== origin)) await setPending(null);
    else if (pending && on && !choice2.on) await setPending({ ...pending, since: Date.now() });
    await save({
      on,
      via,
      origin,
      cloudflare: left ?? (via === "cloudflare" && !pending ? origin : choice2.cloudflare ?? null),
      unseen: left !== null || choice2.unseen === true && !change.origin
    });
    if (moved) await remake();
    try {
      if (on && origin && !pending && !bridge.state().enabled) await bridge.setEnabled(true);
    } finally {
      void watch();
      void heal();
    }
  };
  let watching = false;
  async function watch() {
    if (watching) return;
    watching = true;
    let told = "";
    while (!closed && pending && choice2.on) {
      const { origin } = pending;
      try {
        if (await cloudflare.online(origin, Date.now() - pending.since > FORGOTTEN_MS)) {
          await inTurn(async () => {
            if (closed || pending?.origin !== origin || !choice2.on || choice2.origin !== origin) return;
            await bridge.setEnabled(true);
            bridge.retry();
            await setPending(null);
            await save({ ...choice2, cloudflare: origin, unseen: false });
            ctx.log.info("[mobile-app] own relay online, access on");
          });
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : "failed";
        if (reason !== told) ctx.log.warn(`[mobile-app] waiting for the relay: ${reason}`);
        told = reason;
      }
      if (pending) await new Promise((resolve) => {
        setTimeout(resolve, pollMs).unref();
      });
    }
    watching = false;
  }
  void watch();
  let healing = false;
  async function heal() {
    if (healing) return;
    healing = true;
    const locked = () => !closed && choice2.on && choice2.origin !== null && VAULT_PROBLEMS.has(bridge.state().problem);
    while (locked()) {
      await new Promise((resolve) => {
        setTimeout(resolve, vaultMs).unref();
      });
      try {
        await inTurn(async () => {
          if (!locked() || !await loadIdentity(store, secrets).then(() => true, () => false)) return;
          await remake();
          await resume();
          void watch();
          ctx.log.info("[mobile-app] the vault opened, access taken up again");
        });
      } catch (error) {
        ctx.log.warn(`[mobile-app] access not resumed: ${error instanceof Error ? error.message : "failed"}`);
      }
    }
    healing = false;
  }
  void heal();
  const leaves = (origin) => choice2.origin !== null && origin !== choice2.origin && bridge.state().phones.some(({ relay }) => relay === null || relay === choice2.origin);
  return {
    get bridge() {
      return bridge;
    },
    view: () => ({ on: choice2.on, via: choice2.via, origin: choice2.origin, sharedRelay: shared, cloudflareReady: !!choice2.cloudflare, pending }),
    /** What stops the wait for a new relay; null while there is nothing but time to wait for. */
    waitProblem: () => pending && denied ? "relay_denied" : null,
    change: (change) => inTurn(() => apply2(change)),
    /** The identity cannot be read any more: the person starts over with a new one, and pairs the phones again. */
    repair: () => inTurn(async () => {
      if (bridge.state().problem !== "identity_unreadable") throw new Refusal2("repair_not_needed");
      await setPending(null);
      await save({ ...choice2, cloudflare: null, unseen: false });
      await setIdentityAside(store, secrets);
      ctx.log.warn("[mobile-app] unreadable identity set aside at the person’s request");
      await remake();
      if (choice2.on && choice2.origin) await bridge.setEnabled(true);
    }),
    /** After a vault that did not answer, reads the identity again, without touching it. Then takes up what was asked. */
    retry: () => inTurn(async () => {
      if (VAULT_PROBLEMS.has(bridge.state().problem)) await remake();
      if (bridge.state().enabled) bridge.retry();
      else await resume();
      void watch();
      void heal();
    }),
    accounts: (token) => cloudflare.accounts(token),
    /** `move`: the person knows that the phones of the relay in use will not follow. */
    install: async (token, account, move) => {
      if (!bridge.state().machine) await inTurn(async () => {
        await remake();
        await resume();
      });
      const { machine, problem } = bridge.state();
      if (!machine) throw new Refusal2(problem ?? "identity_unreadable");
      const { origin } = await cloudflare.install(token, account, machine, (address) => {
        if (!move && leaves(address)) throw new Refusal2("relay_moves");
      });
      if (!relayHost(origin)) throw new Refusal2("relay_invalid");
      await inTurn(async () => {
        await setPending({ origin, since: Date.now() });
        await apply2({ on: true, via: "cloudflare", origin });
      });
    },
    close: () => {
      closed = true;
      bridge.close();
    }
  };
}

// src/host/calls.ts
import http3 from "node:http";
import { randomUUID as randomUUID4 } from "node:crypto";

// src/host/phone-texts.json
var phone_texts_default = {
  en: {
    name: "English",
    push: {
      question: "An agent is waiting for your answer",
      reply: "A reply is ready",
      test: "Timon test",
      body: "Open Timon to read it"
    },
    call: {
      nothing: "I did not catch the request. Could you say it again?",
      refused: "The request could not be sent to the agent.",
      silent: "The agent finished without writing an answer.",
      unread: "The agent got the request, but I may not be able to read you the answer. It will be in the conversation."
    }
  },
  fr: {
    name: "French",
    push: {
      question: "Un agent attend ta réponse",
      reply: "Une réponse est prête",
      test: "Essai Timon",
      body: "Ouvrir Timon pour consulter"
    },
    call: {
      nothing: "Je n’ai pas compris la demande. Peux-tu répéter ?",
      refused: "La demande n’a pas pu être envoyée à l’agent.",
      silent: "L’agent a terminé sans écrire de réponse.",
      unread: "L’agent a reçu la demande, mais je ne pourrai peut-être pas te lire sa réponse. Elle sera dans la conversation."
    }
  },
  de: {
    name: "German",
    push: {
      question: "Ein Agent wartet auf deine Antwort",
      reply: "Eine Antwort ist da",
      test: "Timon-Test",
      body: "Zum Lesen Timon öffnen"
    },
    call: {
      nothing: "Ich habe die Anfrage nicht verstanden. Kannst du sie wiederholen?",
      refused: "Die Anfrage konnte nicht an den Agenten gesendet werden.",
      silent: "Der Agent ist fertig, hat aber keine Antwort geschrieben.",
      unread: "Der Agent hat die Anfrage erhalten, aber vielleicht kann ich dir die Antwort nicht vorlesen. Du findest sie in der Unterhaltung."
    }
  },
  es: {
    name: "Spanish",
    push: {
      question: "Un agente espera tu respuesta",
      reply: "Hay una respuesta lista",
      test: "Prueba de Timon",
      body: "Abre Timon para leerla"
    },
    call: {
      nothing: "No he entendido la petición. ¿Puedes repetirla?",
      refused: "No se ha podido enviar la petición al agente.",
      silent: "El agente ha terminado sin escribir una respuesta.",
      unread: "El agente ha recibido la petición, pero quizá no pueda leerte la respuesta. Estará en la conversación."
    }
  },
  it: {
    name: "Italian",
    push: {
      question: "Un agente aspetta la tua risposta",
      reply: "Una risposta è pronta",
      test: "Prova di Timon",
      body: "Apri Timon per leggerla"
    },
    call: {
      nothing: "Non ho capito la richiesta. Puoi ripeterla?",
      refused: "Non è stato possibile inviare la richiesta all’agente.",
      silent: "L’agente ha finito senza scrivere una risposta.",
      unread: "L’agente ha ricevuto la richiesta, ma forse non potrò leggerti la risposta. La troverai nella conversazione."
    }
  },
  ja: {
    name: "Japanese",
    push: {
      question: "エージェントが返信を待っています",
      reply: "返信が届きました",
      test: "Timon のテスト",
      body: "Timon を開いて確認"
    },
    call: {
      nothing: "ご依頼を聞き取れませんでした。もう一度お話しください。",
      refused: "依頼をエージェントに送信できませんでした。",
      silent: "エージェントは返信を書かずに終了しました。",
      unread: "エージェントは依頼を受け取りましたが、返信を読み上げられない可能性があります。返信は会話に表示されます。"
    }
  },
  ko: {
    name: "Korean",
    push: {
      question: "에이전트가 답변을 기다리고 있습니다",
      reply: "답변이 준비되었습니다",
      test: "Timon 테스트",
      body: "Timon을 열어 확인"
    },
    call: {
      nothing: "요청을 알아듣지 못했습니다. 다시 말씀해 주세요.",
      refused: "요청을 에이전트에게 보내지 못했습니다.",
      silent: "에이전트가 답변을 작성하지 않고 작업을 마쳤습니다.",
      unread: "에이전트가 요청을 받았지만 답변을 읽어 드리지 못할 수 있습니다. 답변은 대화에서 확인할 수 있습니다."
    }
  },
  nl: {
    name: "Dutch",
    push: {
      question: "Een agent wacht op je antwoord",
      reply: "Er staat een antwoord klaar",
      test: "Timon-test",
      body: "Open Timon om het te lezen"
    },
    call: {
      nothing: "Ik heb het verzoek niet verstaan. Kun je het herhalen?",
      refused: "Het verzoek kon niet naar de agent worden gestuurd.",
      silent: "De agent is klaar, maar heeft geen antwoord geschreven.",
      unread: "De agent heeft het verzoek ontvangen, maar misschien kan ik je het antwoord niet voorlezen. Je vindt het in het gesprek."
    }
  },
  pl: {
    name: "Polish",
    push: {
      question: "Agent czeka na twoją odpowiedź",
      reply: "Odpowiedź jest gotowa",
      test: "Test Timon",
      body: "Otwórz Timon, aby przeczytać"
    },
    call: {
      nothing: "Nie udało mi się zrozumieć prośby. Czy możesz powtórzyć?",
      refused: "Nie udało się wysłać prośby do agenta.",
      silent: "Agent skończył, ale nie napisał odpowiedzi.",
      unread: "Agent otrzymał prośbę, ale być może nie uda się przeczytać ci odpowiedzi na głos. Znajdziesz ją w rozmowie."
    }
  },
  "pt-BR": {
    name: "Brazilian Portuguese",
    push: {
      question: "Um agente espera sua resposta",
      reply: "Uma resposta está pronta",
      test: "Teste do Timon",
      body: "Abra o Timon para ler"
    },
    call: {
      nothing: "Não entendi o pedido. Pode repetir?",
      refused: "Não foi possível enviar o pedido ao agente.",
      silent: "O agente terminou sem escrever uma resposta.",
      unread: "O agente recebeu o pedido, mas talvez eu não consiga ler a resposta para você. Ela estará na conversa."
    }
  },
  "zh-CN": {
    name: "Simplified Chinese",
    push: {
      question: "有智能体在等你回复",
      reply: "回复已准备好",
      test: "Timon 测试",
      body: "打开 Timon 查看"
    },
    call: {
      nothing: "我没听清你的请求，可以再说一遍吗？",
      refused: "无法将请求发送给智能体。",
      silent: "智能体已结束，但没有写下回复。",
      unread: "智能体已收到请求，但我可能无法为你朗读回复。你可以在对话中查看。"
    }
  }
};

// src/host/phone-texts.ts
var PHONE_TEXTS = phone_texts_default;
var primaryOf = (tag) => (tag.split(/[-_]/)[0] ?? "").toLowerCase();
var isPhoneLanguage = (value) => typeof value === "string" && Object.hasOwn(PHONE_TEXTS, value);
function phoneLanguage(value) {
  if (isPhoneLanguage(value)) return value;
  const primary = typeof value === "string" ? primaryOf(value) : "";
  return Object.keys(PHONE_TEXTS).filter(isPhoneLanguage).find((language) => primaryOf(language) === primary) ?? "fr";
}

// src/host/timon-calls.ts
var CallError = class extends Error {
  constructor(code, status = 409) {
    super(code);
    this.code = code;
    this.status = status;
  }
  code;
  status;
};
var fail3 = (code, status = 409) => new CallError(code, status);
var fields = (value) => value && typeof value === "object" ? value : {};
function codeOf(json, other = "call_failed") {
  return typeof json.code === "string" && /^gpt_live_[a-z_]{1,60}$/.test(json.code) ? json.code : other;
}
var known = (codes, key) => typeof key === "string" ? codes.get(key) : void 0;
var CODEX_STATES = /* @__PURE__ */ new Map([
  ["cli_missing", "gpt_live_codex_cli_missing"],
  ["cli_outdated", "gpt_live_codex_cli_outdated"],
  ["no_account", "gpt_live_codex_no_account"],
  ["signed_out", "gpt_live_codex_signed_out"]
]);
var missing = ({ status, json }) => status === 200 && json.state === "ready" ? null : known(CODEX_STATES, json.state) ?? codeOf(json);
function reader(ask, session) {
  let after = 0;
  return async () => {
    const reply = await ask("GET", `${session}/events?after=${after}`);
    const { status, json } = reply;
    if ([401, 403, 404].includes(status)) return { events: [], gone: reply };
    if (status !== 200) throw fail3("call_failed");
    const events = Array.isArray(json.events) ? json.events.map(fields) : [];
    for (const { seq } of events) if (typeof seq === "number") after = Math.max(after, seq);
    return { events, ended: json.ended ?? null };
  };
}
function requests(events) {
  return events.filter((e) => e.type === "delegation").map(({ id, request, cut }) => ({ id: String(id), text: request, cut: typeof cut === "string" ? cut : request }));
}
function sessionEnd({ gone, ended }, refusal3 = ({ json }) => codeOf(json)) {
  if (gone) return refusal3(gone);
  if (!ended) return void 0;
  const { error } = fields(ended);
  return error ? codeOf(fields(error)) : null;
}
function codexCalls(ask) {
  const codex = "/api/gpt-live/codex";
  return {
    // A new call silently ends the previous one.
    refusesSecond: false,
    facts: (name) => name ? ` The agent of this conversation is called ${name}.` : "",
    async status() {
      const { status, json } = await ask("GET", "/api/gpt-live/status");
      if (status === 404) return "timon_unsupported";
      if (status !== 200) return "call_failed";
      if (json.enabled !== true) return "gpt_live_disabled";
      return missing(await ask("GET", `${codex}/status`));
    },
    async open({ sdp, instructions, history }, hold) {
      const { status, json } = await ask("POST", `${codex}/calls`, { sdp, instructions, history });
      if (status !== 201 || typeof json.callId !== "string" || typeof json.sdp !== "string")
        throw fail3(status === 404 ? "timon_unsupported" : codeOf(json));
      const call = `${codex}/calls/${json.callId}`;
      const news = reader(ask, call);
      hold({
        // Timon holds the answer until something happens.
        pause: 0,
        async read() {
          const read2 = await news();
          return { requests: requests(read2.events), end: sessionEnd(read2) };
        },
        say: (text2, id) => ask("POST", `${call}/speech`, { text: text2, kind: "answer", ...id && { delegationId: id } }),
        expect: ({ id, mission, text: text2, fallback }) => ask("POST", `${call}/delegations`, { delegationId: id, missionId: mission, request: text2, fallback }),
        // A note only informs this voice: nothing is said aloud.
        ignore: () => ask("POST", `${call}/speech`, {
          text: "The last request is the one already being handled, passed on twice. Its answer will come once.",
          kind: "note"
        }),
        close: () => ask("DELETE", call)
      });
      return json.sdp;
    }
  };
}
var CALL_ENDS = /* @__PURE__ */ new Map([
  ["hung-up", null],
  ["replaced", "call_replaced"],
  ["expired", "gpt_live_codex_expired"],
  ["stopped", "gpt_live_codex_stopped"]
]);
var CALL_REFUSALS = /* @__PURE__ */ new Map([
  ["call_in_progress", "call_in_progress"],
  ["mission_not_found", "mission_not_found"],
  ["call_not_found", "gpt_live_codex_call_not_found"]
]);
function engineCalls(ask, time) {
  const engine = "/api/plugins/gpt-live";
  const unknown = (status) => status === 404 ? "voice_plugin_off" : "call_failed";
  const refusal3 = ({ status, json }) => known(CALL_REFUSALS, json.code) ?? unknown(status);
  const voiceRefusal = ({ status, json }) => codeOf(json, unknown(status));
  return {
    // The person agrees first (`replace`).
    refusesSecond: true,
    // The voice speaks as the agent here, and looks for its name on this line.
    facts: (name) => name ? `
Facts about this mission:
- Agent: ${name}
Your name is ${name}.
` : "",
    async status() {
      const reply = await ask("GET", `${engine}/status`);
      if (reply.status === 404) return "voice_plugin_off";
      if (reply.status === 200 && reply.json.enabled !== true) return "gpt_live_disabled";
      return missing(reply);
    },
    async open({ sdp, instructions, history, mission, replace }, hold) {
      const begun = await ask("POST", "/api/call", {
        engine: { pluginId: "gpt-live", engineId: "gpt-live" },
        ...mission && { missionId: mission },
        ...replace && { replace }
      });
      if (begun.status !== 201 || typeof begun.json.callId !== "string") throw fail3(refusal3(begun));
      const call = `/api/call/${begun.json.callId}`;
      const session = `${engine}/calls/${begun.json.callId}`;
      const callNews = reader(ask, call);
      const sessionNews = reader(ask, session);
      const unsaid = [];
      let saying = Promise.resolve();
      let open2 = false;
      let next = 0;
      const say = (text2, kind) => ask("POST", `${session}/say`, { text: text2.slice(0, 4e3), kind });
      async function callEnd() {
        const { events, gone, ended } = await callNews();
        next = Date.now() + time.beat;
        for (const { type, said, utterance } of events) {
          const { text: text2, kind } = fields(utterance);
          if (type === "utterance" && said === false && typeof text2 === "string" && text2) unsaid.push({ text: text2, kind });
        }
        if (gone) return refusal3(gone);
        if (!ended) return void 0;
        const why = CALL_ENDS.get(ended);
        return why === void 0 ? "call_failed" : why;
      }
      hold({
        // Timon's own page is told when to read. From here, asking often is what keeps the voice lively.
        pause: time.poll,
        async read() {
          const read2 = open2 ? await sessionNews() : { events: [] };
          const heard = requests(read2.events);
          let end = sessionEnd(read2, voiceRefusal);
          if (end !== void 0 || Date.now() >= next) {
            try {
              const why = await callEnd();
              if (why !== void 0 && !fields(read2.ended).error) end = why;
            } catch (e) {
              if (end === void 0 && !heard.length) throw e;
            }
          }
          if (open2 && end === void 0)
            for (const { text: text2, kind } of unsaid.splice(0)) saying = saying.then(() => say(text2, kind)).catch(() => {
            });
          return { requests: heard, end };
        },
        say: (text2) => say(text2, "notice"),
        expect: ({ id, mission: missionId, text: text2, fallback, sentAt }) => ask("POST", `${call}/requests`, {
          requestId: id,
          missionId,
          text: text2,
          fallback,
          askedMsAgo: Math.min(Math.max(Date.now() - sentAt, 0), 36e5)
        }),
        // Nothing waits for it: Timon only answers the requests it was given, and this voice says
        // aloud all it is told. Naming it too could have the same answer read twice.
        ignore: async () => {
        },
        close: () => ask("DELETE", call)
      });
      const opened = await ask("POST", session, { sdp, instructions, history });
      if (opened.status !== 201 || typeof opened.json.sdp !== "string") {
        const why = await callEnd().catch(() => void 0);
        throw fail3(why ?? voiceRefusal(opened));
      }
      open2 = true;
      return opened.json.sdp;
    }
  };
}
async function timonCalls(ask, time) {
  const { status, json } = await ask("GET", "/api/call/status");
  return status === 404 && json.code !== "module_unavailable" ? codexCalls(ask) : engineCalls(ask, time);
}

// src/host/calls.ts
var NAME = /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,199}$/;
var TIMES2 = {
  /** How long a phone's question is held when nothing happened. */
  hold: 5e3,
  /** A phone that stopped asking for this long has left: the call is hung up. */
  idle: 45e3,
  sweep: 5e3,
  /** Before asking Timon again after a failed read, and how many times in a row. */
  retry: 1e3,
  failures: 5,
  /** Where Timon does not hold a read: between two reads of what the voice heard. */
  poll: 500,
  /** The same for the call itself, which it ends after 45 s of silence. */
  beat: 2e3,
  /** Codex can pass on one spoken request twice, a few seconds apart. Past this, it was repeated. */
  twice: 1e4,
  /** How long an ended call still says why. */
  keep: 6e4
};
var wordsOf = (text2) => text2.normalize("NFKC").toLowerCase().replace(/[\s.,;:!?…。、«»"“”'‘’]+/g, " ").trim() || text2;
function localTimon(port, timeout = 12e4) {
  return (headers, method, path, body2) => new Promise((resolve, reject) => {
    const payload = body2 === void 0 ? void 0 : Buffer.from(JSON.stringify(body2));
    const request = http3.request(
      {
        host: "127.0.0.1",
        port,
        method,
        path,
        timeout,
        headers: {
          ...headers,
          ...payload && { "content-type": "application/json", "content-length": payload.length }
        }
      },
      async (response) => {
        const pieces = [];
        try {
          for await (const piece of response) pieces.push(piece);
        } catch (e) {
          return reject(e);
        }
        let json;
        try {
          json = JSON.parse(Buffer.concat(pieces).toString("utf8"));
        } catch {
        }
        resolve({
          status: response.statusCode ?? 0,
          json: json && typeof json === "object" ? json : {}
        });
      }
    );
    request.on("timeout", () => request.destroy(new Error("daemon_timeout")));
    request.on("error", reject);
    request.end(payload);
  });
}
var isText = (value, max) => typeof value === "string" && value.length > 0 && value.length <= max;
var isName = (value) => isText(value, 200) && NAME.test(value);
var isTurn = (value) => {
  const { role, text: text2 } = value ?? {};
  return (role === "user" || role === "assistant") && typeof text2 === "string";
};
function readStart(body2) {
  const { sdp, agent, name, mission, language, history, replace } = body2 ?? {};
  const turns = history ?? [];
  if (!isText(sdp, 64e3) || !isName(agent) || mission != null && !isName(mission) || !isPhoneLanguage(language) || replace != null && typeof replace !== "boolean" || !Array.isArray(turns) || !turns.every(isTurn))
    throw fail3("call_invalid", 400);
  return {
    sdp,
    agent,
    mission: mission ?? null,
    language,
    replace: replace === true,
    name: typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 80) : "",
    history: turns.slice(-20).map(({ role, text: text2 }) => ({ role, text: text2.trim().slice(0, 4e3) })).filter(({ text: text2 }) => text2)
  };
}
function opening({ language, name, history }, facts) {
  const items = [...history];
  if (items.at(-1)?.role === "user") items.push({ role: "assistant", text: "(Already handled in the chat.)" });
  return {
    history: items,
    instructions: `The user's interface language is ${PHONE_TEXTS[language].name}.` + facts(name) + " The messages you start with are past and already handled. Say nothing until the user speaks."
  };
}
function createCalls({
  timon: timon2,
  log = { info() {
  }, warn() {
  } },
  times = {}
}) {
  const time = { ...TIMES2, ...times };
  const calls = /* @__PURE__ */ new Map();
  const wait = (ms) => new Promise((resolve) => void setTimeout(resolve, ms).unref());
  const over = (call) => call.state === "ended";
  function change(call, values) {
    Object.assign(call, values);
    call.revision++;
    for (const wake of [...call.waiters]) wake();
  }
  function end(call, error = null) {
    if (over(call)) return;
    change(call, { state: "ended", error });
    if (call.line) hangUp(call, call.line);
    setTimeout(() => calls.delete(call.id), time.keep).unref();
  }
  function hangUp(call, line) {
    call.hungUp = line.close().catch(() => log.warn("[voice] Timon did not hear the hang-up; it ends an abandoned call by itself"));
  }
  const asker = (headers) => (method, path, body2) => timon2(headers, method, path, body2);
  async function open2(call, start) {
    const began = Date.now();
    try {
      const voice = await timonCalls(call.ask, time);
      const all = [...calls.values()];
      const before = all.slice(0, all.indexOf(call)).filter((one) => one.owner === call.owner);
      if (voice.refusesSecond && !start.replace)
        await Promise.all(before.map((one) => over(one) && (one.line ? one.hungUp : one.opening)));
      else for (const one of before) end(one, voice.refusesSecond ? "call_replaced" : null);
      if (over(call)) return;
      const { sdp: offer, mission, replace } = start;
      const sdp = await voice.open(
        { sdp: offer, mission, replace, ...opening(start, voice.facts) },
        (line) => hold(call, line)
      );
      if (over(call)) return;
      const openedMs = Date.now() - began;
      log.info(`[voice] call opened in ${openedMs} ms`);
      change(call, { state: "live", sdp, openedMs, sdpRevision: call.revision + 1 });
    } catch (e) {
      end(call, e instanceof CallError ? e.code : "call_failed");
    } finally {
      await call.hungUp;
    }
  }
  function hold(call, line) {
    call.line = line;
    if (over(call)) {
      hangUp(call, line);
      throw fail3("call_not_found");
    }
    void follow(call, line);
  }
  async function follow(call, line) {
    let failures = 0;
    while (!over(call)) {
      let read2;
      try {
        read2 = await line.read();
      } catch {
        if (++failures >= time.failures) return end(call, "call_failed");
        await wait(time.retry);
        continue;
      }
      if (over(call)) return;
      failures = 0;
      for (const request of read2.requests) {
        const at = Date.now();
        call.sending = call.sending.then(() => hand(call, line, request, at)).catch(() => {
        });
      }
      if (read2.end !== void 0) return end(call, read2.end);
      if (line.pause) await wait(line.pause);
    }
  }
  async function hand(call, line, { id, text: text2, cut }, at) {
    if (over(call)) return;
    const texts = PHONE_TEXTS[call.language].call;
    const asked = typeof text2 === "string" ? text2.trim() : "";
    if (!asked) return void await line.say(texts.nothing, id);
    const words = wordsOf(asked);
    if (await heardTwice(call, words, at)) {
      log.info("[voice] the voice passed on the same request twice; the second is left out");
      return void await line.ignore(id);
    }
    const body2 = { input: asked, voiceContext: "This request was spoken in a voice call." };
    const sentAt = Date.now();
    let sent;
    try {
      sent = call.mission ? (
        // Whatever the path says, Timon takes the id of the conversation here.
        await call.ask("POST", `/api/agents/${encodeURIComponent(call.mission)}/send`, body2)
      ) : await call.ask("POST", "/api/missions", {
        ...body2,
        agent: call.agent,
        resume_session_id: null,
        idempotency_key: randomUUID4()
      });
    } catch {
    }
    const mission = call.mission ?? sent?.json.mission_id;
    if (!(sent && sent.status >= 400 && sent.status < 500))
      call.given.push({ words, cut: typeof cut === "string" ? wordsOf(cut) : words, at, mission });
    if (!sent || sent.status < 200 || sent.status >= 300 || typeof mission !== "string") {
      log.warn(`[voice] a spoken request was refused (${sent?.status ?? "no reply"})`);
      return void await line.say(texts.refused, id);
    }
    change(call, { mission, asked, requests: call.requests + 1 });
    const request = { id, mission, text: asked.slice(0, 2e4), fallback: texts.silent, sentAt };
    if (!await expected(call, line, request)) await line.say(texts.unread);
  }
  async function expected(call, line, request) {
    for (let tries = 0; tries < 2 && !over(call); tries++) {
      if (tries) await wait(time.retry);
      try {
        const { status } = await line.expect(request);
        if (status < 500) return status < 300;
      } catch {
      }
    }
    return over(call);
  }
  async function heardTwice(call, words, at) {
    call.given = call.given.filter((one) => at - one.at < time.twice);
    const first = call.given.find((one) => one.words === words || one.cut === words);
    if (!first) return false;
    if (typeof first.mission !== "string") return true;
    try {
      const path = `/api/missions/${encodeURIComponent(first.mission)}?view=status`;
      const { status, json } = await call.ask("GET", path);
      if (status !== 200) return true;
      const working = json.turn_active || json.turn_preparing || !json.turn_complete;
      return (json.status === "running" || json.status === "queued") && !!working;
    } catch {
      return true;
    }
  }
  function owned(owner, id) {
    const call = calls.get(id);
    if (!call || call.owner !== owner) throw fail3("call_not_found", 404);
    return call;
  }
  const view2 = (call, after) => ({
    id: call.id,
    revision: call.revision,
    state: call.state,
    error: call.error,
    mission: call.mission,
    asked: call.asked,
    requests: call.requests,
    ...call.sdp && after < call.sdpRevision && { sdp: call.sdp, openedMs: call.openedMs }
  });
  const sweep = setInterval(() => {
    for (const call of calls.values())
      if (!over(call) && !call.waiters.size && Date.now() - call.seen > time.idle) end(call);
  }, time.sweep);
  sweep.unref();
  return {
    /** Whether a call can start, or the code of what is missing on the computer. */
    async status(headers) {
      const voice = await timonCalls(asker(headers), time);
      const reason = await voice.status();
      return { ready: reason === null, reason };
    },
    /** Answers at once: opening can take longer than the relay waits. The phone then reads. */
    start(owner, headers, body2) {
      const start = readStart(body2);
      const call = {
        id: randomUUID4(),
        owner,
        ask: asker(headers),
        agent: start.agent,
        mission: start.mission,
        language: start.language,
        state: "opening",
        revision: 0,
        waiters: /* @__PURE__ */ new Set(),
        seen: Date.now(),
        sending: Promise.resolve(),
        given: [],
        error: null,
        asked: null,
        requests: 0,
        sdpRevision: 0
      };
      calls.set(call.id, call);
      call.opening = open2(call, start);
      return view2(call, 0);
    },
    async read(owner, id, after) {
      const call = owned(owner, id);
      call.seen = Date.now();
      if (call.revision <= after && !over(call))
        await new Promise((resolve) => {
          const done = () => {
            clearTimeout(timer);
            call.waiters.delete(done);
            resolve();
          };
          const timer = setTimeout(done, time.hold);
          call.waiters.add(done);
        });
      call.seen = Date.now();
      return view2(call, after);
    },
    stop(owner, id) {
      end(owned(owner, id));
      return { ok: true };
    },
    close() {
      clearInterval(sweep);
      for (const call of calls.values()) end(call);
    }
  };
}
function registerCalls(router, ctx, port, log) {
  const calls = createCalls({ timon: localTimon(port), log });
  const route = (method, path, status, run) => router[method](path, async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const owner = ctx.user()?.id;
    if (!owner || ctx.caller()?.kind !== "person") return res.status(403).json({ error: "person_required" });
    try {
      const answer = await run(owner, req, credentials(req, false));
      res.status(status).json(answer);
    } catch (e) {
      const refused = e;
      res.status(refused.status || 502).json({ error: refused.code || refused.message || "call_failed" });
    }
  });
  route("get", "/voice/calls/status", 200, (_owner, _req, headers) => calls.status(headers));
  route("post", "/voice/calls", 202, (owner, req, headers) => calls.start(owner, headers, req.body));
  route("get", "/voice/calls/:id", 200, (owner, req) => {
    const after = Number(req.query.after ?? -1);
    return calls.read(owner, String(req.params.id), Number.isInteger(after) ? after : -1);
  });
  route("post", "/voice/calls/:id/end", 200, (owner, req) => calls.stop(owner, String(req.params.id)));
  return calls;
}

// src/host/direct-terminal.ts
import { createHash as createHash2, randomInt, randomUUID as randomUUID5 } from "node:crypto";
var RECENT = 12e4;
var LIFETIME = 30 * 864e5;
var MAX_PHONES2 = 24;
var UUID4 = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
var PROOF = new RegExp(`^${UUID4}${UUID4}$`);
var OPERATIONS = /* @__PURE__ */ new Set(["status", "forget", "list", "create", "close", "attach", "detach", "input", "resize", "poll"]);
var hash2 = (...parts) => createHash2("sha256").update(JSON.stringify(parts)).digest("hex");
var refusal2 = (status, code) => Object.assign(new Error(code ?? "direct_terminal_refused"), { status, ...code ? { code } : {} });
function check2(condition, status = 403) {
  if (!condition) throw refusal2(status);
}
function registerDirect(router, ctx, terminal, now = Date.now) {
  const accounts = /* @__PURE__ */ new Map();
  let stopped = false;
  const storeKey = (owner) => `terminal.direct.v1.${encodeURIComponent(owner)}`;
  function identify(req) {
    const owner = ctx.user()?.id;
    const cookies = (req.headers.cookie ?? "").split(";").map((c) => c.trim()).filter((c) => /^timon_session=[^;\s]+$/.test(c));
    const site = req.headers["sec-fetch-site"];
    const cookie = cookies[0];
    check2(
      !stopped && owner && ctx.caller()?.kind === "person" && req.auth?.kind === "session" && !req.headers.authorization && cookies.length === 1 && cookie && (!site || site === "same-origin" || site === "none")
    );
    return { owner, cookie, session: sessionKey(owner, cookie) };
  }
  async function load(owner) {
    const saved = await ctx.storage.kv.get(storeKey(owner));
    const rows = (Array.isArray(saved) ? saved : []).filter((p) => p.expires > now() && p.terminal === true);
    return { phones: new Map(rows.map((p) => [p.id, { ...p, seen: 0, version: 0 }])), pending: Promise.resolve() };
  }
  async function account(owner) {
    let ready = accounts.get(owner);
    if (!ready) {
      ready = load(owner);
      accounts.set(owner, ready);
      ready.catch(() => accounts.delete(owner));
    }
    const a = await ready;
    check2(!stopped);
    for (const [id, p] of a.phones) {
      if (p.expires <= now() || !p.terminal && p.seen < now() - 5 * RECENT) {
        terminal.drop(p);
        a.phones.delete(id);
      }
    }
    return a;
  }
  function change(a, fn) {
    const work = a.pending.then(() => {
      check2(!stopped);
      return fn();
    });
    a.pending = work.catch(() => {
    });
    return work;
  }
  function save(owner, a) {
    const saved = [...a.phones.values()].filter((p) => p.terminal).map(({ seen: _seen, version: _version, ...row2 }) => row2);
    return ctx.storage.kv.set(storeKey(owner), saved);
  }
  const online = (p) => p.seen > 0 && now() - p.seen < RECENT;
  const view2 = (p) => ({
    id: p.id,
    model: p.model,
    code: p.code,
    seen: p.seen,
    terminal: p.terminal,
    online: online(p)
  });
  const isPhoneSession = (a, session) => [...a.phones.values()].some((p) => p.session === session);
  async function list(req, presence = () => []) {
    let identity;
    try {
      identity = identify(req);
    } catch {
      return presence();
    }
    const a = await account(identity.owner);
    const visible = [...a.phones.values()].filter((p) => p.terminal || online(p));
    const represented = new Set(visible.map((p) => p.session));
    return [...visible.map(view2), ...presence(represented)];
  }
  function route(path, run) {
    router.post(path, async (req, res) => {
      res.setHeader("cache-control", "no-store");
      try {
        const identity = identify(req);
        check2(/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] ?? ""));
        const a = await account(identity.owner);
        res.json(await run(req, a, identity));
      } catch (error) {
        const given = statusOf(error) ?? 502;
        const status = [400, 403, 404, 409, 429].includes(given) ? given : 502;
        const disabled = isRecord(error) && error.code === "terminal_disabled";
        res.status(status).json({
          error: disabled ? "terminal_disabled" : status === 403 ? "terminal_refused" : "terminal_unavailable"
        });
      }
    });
  }
  async function revoke(owner, a, p, forget) {
    p.version++;
    p.terminal = false;
    terminal.drop(p);
    if (forget) a.phones.delete(p.id);
    await save(owner, a);
  }
  const statusRequest = (cookie) => ({ method: "GET", path: `${PREFIX}status`, token: cookie });
  route("/direct-phones/:id/terminal", async (req, a, { owner, cookie, session }) => {
    const id = String(req.params.id);
    const body2 = req.body;
    check2(req.url === `/direct-phones/${id}/terminal` && exact(body2, "on") && typeof body2.on === "boolean", 400);
    check2(!isPhoneSession(a, session));
    const p = a.phones.get(id);
    check2(p);
    if (!body2.on) {
      return change(a, async () => {
        check2(a.phones.get(id) === p);
        await revoke(owner, a, p, false);
        return { enabled: false };
      });
    }
    const before = p.version;
    check2(online(p));
    const web = await terminal.run({}, statusRequest(cookie), () => !stopped).catch((error) => {
      if (statusOf(error) === 403) return { enabled: false };
      throw error;
    });
    if (web.enabled !== true) throw refusal2(403, "terminal_disabled");
    return change(a, async () => {
      check2(p.version === before && a.phones.get(id) === p && online(p) && !isPhoneSession(a, session));
      if (!p.terminal) {
        p.version++;
        p.terminal = true;
        try {
          await save(owner, a);
        } catch (error) {
          p.terminal = false;
          terminal.drop(p);
          throw error;
        }
      }
      return { enabled: true };
    });
  });
  route("/direct-terminal/:op", async (req, a, { owner, cookie, session }) => {
    const op = String(req.params.op);
    const status = op === "status";
    const body2 = req.body;
    check2(OPERATIONS.has(op) && req.url === `/direct-terminal/${op}` && exact(body2, "phone", status ? "model" : "params"), 400);
    const { phone: secret, model: announced, params } = body2;
    check2(typeof secret === "string" && PROOF.test(secret), 400);
    const fingerprint = hash2(session, secret);
    let model = "";
    if (status) {
      check2(typeof announced === "string" && announced.trim() && announced.length <= 64 && !/[\p{Cc}\p{Cf}]/u.test(announced), 400);
      model = announced.trim();
    }
    if (op === "list" || op === "forget") check2(exact(params), 400);
    const p = await change(a, async () => {
      let phone = [...a.phones.values()].find((x) => x.fingerprint === fingerprint);
      if (op === "forget") {
        if (phone) await revoke(owner, a, phone, true);
        return void 0;
      }
      if (!phone) {
        check2(status);
        check2(a.phones.size < MAX_PHONES2, 429);
        let code;
        do
          code = String(randomInt(1e5, 1e6));
        while ([...a.phones.values()].some((x) => x.code === code));
        phone = {
          id: randomUUID5(),
          model,
          session,
          fingerprint,
          code,
          seen: now(),
          terminal: false,
          expires: now() + LIFETIME,
          version: 0
        };
        a.phones.set(phone.id, phone);
      }
      if (status) phone.seen = now();
      return phone;
    });
    if (!p) return { ok: true };
    const { version } = p;
    const allowed = () => !stopped && a.phones.get(p.id) === p && p.version === version && p.terminal && p.expires > now();
    const result = (enabled) => ({ enabled, authorized: allowed(), code: p.code });
    if (status && !allowed()) return result(false);
    check2(allowed());
    try {
      const request = status ? statusRequest(cookie) : {
        method: op === "list" ? "GET" : "POST",
        path: PREFIX + op,
        token: cookie,
        body: Buffer.from(JSON.stringify(params))
      };
      const data = await terminal.run(p, request, allowed);
      check2(allowed());
      return status ? result(data.enabled === true) : data;
    } catch (error) {
      const code = statusOf(error);
      if (p.version === version && (status || code === 401 || code === 403)) terminal.drop(p);
      if (code === 401) check2(false);
      throw error;
    }
  });
  return {
    list,
    stop() {
      stopped = true;
      terminal.stop();
      accounts.clear();
    }
  };
}

// src/host/kanban.ts
import http4 from "node:http";
function registerKanban(router, ctx, port) {
  const person = () => ctx.caller()?.kind === "person" && !!ctx.user()?.id;
  router.get("/kanban/status", (_req, res) => {
    res.setHeader("cache-control", "no-store");
    if (!person()) {
      res.status(403).json({ error: "person_required" });
      return;
    }
    res.json({ ideas: true, retry: true, ideaFiles: true });
  });
  router.post("/kanban/retry", (req, res) => {
    res.setHeader("cache-control", "no-store");
    if (!person()) {
      res.status(403).json({ error: "person_required" });
      return;
    }
    const body2 = req.body;
    if (!exact(body2, "id") || typeof body2.id !== "string" || !/^[A-Za-z0-9_-]{1,255}$/.test(body2.id)) {
      res.status(400).json({ error: "task_invalid" });
      return;
    }
    const cookie = sessionCookie(req.headers.cookie);
    if (!cookie || req.headers.authorization) {
      res.status(403).json({ error: "session_required" });
      return;
    }
    const headers = { cookie, "content-type": "application/json" };
    for (const key of ["origin", "sec-fetch-site"]) if (req.headers[key]) headers[key] = req.headers[key];
    const job = http4.request({
      host: "127.0.0.1",
      port,
      path: `/api/tasks/${body2.id}/retry`,
      method: "POST",
      headers
    }, (reply) => {
      const code = reply.statusCode ?? 502;
      if (reply.headers["set-cookie"]) res.setHeader("set-cookie", reply.headers["set-cookie"]);
      if (code !== 200 || !reply.headers["content-type"]?.startsWith("application/json")) {
        reply.resume();
        res.status(code >= 400 && code < 500 ? code : 502).json({ error: "retry_failed" });
        return;
      }
      reply.on("error", () => res.destroy());
      res.setHeader("content-type", "application/json");
      reply.pipe(res);
    });
    job.on("error", () => {
      if (!res.headersSent) res.status(502).json({ error: "retry_unconfirmed" });
    });
    job.setTimeout(15e3, () => job.destroy());
    job.end("{}");
  });
}

// src/host/machine.ts
import { execFile } from "node:child_process";
import { hostname } from "node:os";
var NAME_MAX = 60;
var clean = (value) => [...(value ?? "").replace(/[\p{C}\s]+/gu, " ").trim()].slice(0, NAME_MAX).join("").trim();
var read = (file, args) => new Promise((resolve) => {
  execFile(
    file,
    args,
    { timeout: 2e3, maxBuffer: 4096, windowsHide: true },
    (error, out) => resolve(error ? "" : out)
  );
});
function networkName(host) {
  const label2 = clean(host).split(".")[0] ?? "";
  return !/\p{L}/u.test(label2) || /^(localhost|[0-9a-f]{12})$/i.test(label2) ? "" : label2;
}
function givenName(platform, run) {
  if (platform === "darwin") return run("/usr/sbin/scutil", ["--get", "ComputerName"]);
  if (platform === "linux") return run("hostnamectl", ["--pretty"]);
  return Promise.resolve("");
}
async function computerName({
  platform = process.platform,
  run = read,
  host = hostname
} = {}) {
  return clean(await givenName(platform, run)) || networkName(host());
}
function registerMachine(router, ctx, name = computerName) {
  router.get("/machine", async (_req, res) => {
    res.setHeader("cache-control", "no-store");
    if (ctx.caller()?.kind !== "person") return res.status(403).json({ error: "person_required" });
    try {
      res.json({ name: await name() });
    } catch {
      res.status(500).json({ error: "internal" });
    }
  });
}

// src/host/push.ts
import { createHash as createHash3 } from "node:crypto";
var PUSH_URL = "https://exp.host/--/api/v2/push/send";
var DEVICES_MAX = 10;
var RETRY = [2e3, 8e3];
var PushError = class extends Error {
  constructor(code, status = 409, again = false) {
    super(code);
    this.code = code;
    this.status = status;
    this.again = again;
  }
  code;
  status;
  again;
};
var unavailable = () => new PushError("push_provider_unavailable", 502, true);
var isIdentifier = (value) => typeof value === "string" && /^[A-Za-z0-9._:-]{1,200}$/.test(value);
var isToken = (value) => typeof value === "string" && /^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{10,200}\]$/.test(value);
function machineName(value) {
  if (typeof value !== "string") return "";
  return [...value.replace(/[\p{C}\s]+/gu, " ").trim()].slice(0, 24).join("").trim();
}
var digest = (owner) => createHash3("sha256").update(owner);
var vaultName = (owner) => `push.${digest(owner).digest("base64url")}`;
var resultsKey = (owner) => `push:${digest(owner).digest("hex")}:last`;
var goneKey = (owner) => `push:${digest(owner).digest("hex")}:gone`;
var GONE_MAX = 100;
function createPushBroker({
  store,
  secrets,
  fetch,
  now = Date.now,
  pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
}) {
  const serial = /* @__PURE__ */ new Map();
  const tests = /* @__PURE__ */ new Map();
  async function gone(owner) {
    const saved = await store.get(goneKey(owner));
    return Array.isArray(saved) ? saved.filter((access) => typeof access === "string") : [];
  }
  async function read2(owner) {
    const left = new Set(await gone(owner));
    try {
      const saved = await secrets.get(vaultName(owner));
      const devices = saved === void 0 ? [] : JSON.parse(saved);
      if (Array.isArray(devices)) return devices.filter(({ access }) => access === void 0 || !left.has(access));
    } catch {
    }
    throw new PushError("push_storage_unreadable");
  }
  async function save(owner, devices) {
    try {
      await secrets.set(vaultName(owner), JSON.stringify(devices));
    } catch {
      throw new PushError("push_storage_unreadable");
    }
  }
  function lock(owner, run) {
    const before = serial.get(owner) ?? Promise.resolve();
    const next = before.catch(() => {
    }).then(run);
    serial.set(owner, next);
    return next.finally(() => {
      if (serial.get(owner) === next) serial.delete(owner);
    });
  }
  const readable = (owner) => read2(owner).catch((e) => {
    if (e instanceof PushError && e.code === "push_storage_unreadable") return [];
    throw e;
  });
  async function results(owner) {
    const saved = await store.get(resultsKey(owner));
    return saved && typeof saved === "object" ? saved : {};
  }
  async function note(owner, attempts) {
    await lock(owner, async () => {
      const saved = await results(owner);
      const known2 = new Set((await readable(owner)).map((device) => device.id));
      const all = { ...saved.devices, ...Object.fromEntries(attempts.map(({ id, sent }) => [id, sent])) };
      const last = (attempts.find(({ sent }) => !sent.ok) ?? attempts.at(-1))?.sent;
      await store.set(resultsKey(owner), {
        last,
        devices: Object.fromEntries(Object.entries(all).filter(([id]) => known2.has(id)))
      });
    }).catch(() => {
    });
  }
  async function send(owner, device, data, test) {
    const text2 = PHONE_TEXTS[phoneLanguage(device.language)].push;
    const title = test ? text2.test : data.kind === "question" ? text2.question : text2.reply;
    let response;
    try {
      response = await fetch(PUSH_URL, {
        method: "POST",
        signal: AbortSignal.timeout(15e3),
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          to: device.token,
          title: device.name ? `${device.name} · ${title}` : title,
          body: text2.body,
          data,
          channelId: "timon-messages",
          priority: "high",
          ttl: 300,
          tag: test ? "timon-test" : `timon-${data.kind}-${data.mission}`
        })
      });
    } catch (e) {
      if (e instanceof Error && e.name === "PluginPolicyError") throw new PushError("push_not_allowed", 502);
      throw unavailable();
    }
    if (response.status === 429 || response.status >= 500) throw unavailable();
    if (!response.ok) throw new PushError("push_delivery_refused", 502);
    let result;
    try {
      result = (await response.json()).data;
    } catch {
      throw unavailable();
    }
    if (result?.status !== "ok") {
      const reason = result?.details?.error;
      if (reason === "MessageRateExceeded") throw unavailable();
      if (reason === "DeviceNotRegistered") {
        await lock(
          owner,
          async () => save(owner, (await read2(owner)).filter((d) => d.id !== device.id || d.token !== device.token))
        );
        throw new PushError("push_device_gone", 502);
      }
      throw new PushError("push_delivery_refused", 502);
    }
    return { ticket: result.id || "", accepted: true };
  }
  async function deliver(owner, device, data, test) {
    for (let n = 0; ; n++) {
      try {
        return await send(owner, device, data, test);
      } catch (e) {
        const wait = RETRY[n];
        if (test || wait === void 0 || !(e instanceof PushError && e.again)) throw e;
        await pause(wait);
      }
    }
  }
  async function attempt(owner, device, data, test = false) {
    const sent = { at: now(), kind: test ? "test" : data.kind };
    try {
      const ticket = await deliver(owner, device, data, test);
      return { id: device.id, sent: { ...sent, ok: true }, ticket };
    } catch (error) {
      const code = error instanceof PushError ? error.code : "push_unavailable";
      return { id: device.id, sent: { ...sent, ok: false, code }, error };
    }
  }
  return {
    async status(owner) {
      const devices = await read2(owner);
      const { last, devices: sent = {} } = await results(owner);
      return {
        version: 1,
        experiment: true,
        devices: devices.map((d) => ({
          id: d.id,
          registeredAt: d.at,
          language: phoneLanguage(d.language),
          ...d.access && { access: d.access },
          ...sent[d.id] && { last: sent[d.id] }
        })),
        last: last ?? null,
        // Always so since Timon's vault seals the registrations; older pages and apps read it.
        ready: true
      };
    },
    /**
     * `language`: the phone's app language, `name`: the machine's name on that phone, both kept sealed
     * with the device. The phone sends them again when they change, and the response confirms them.
     * `access`: the paired device the phone signs in as, so that its registration leaves with it.
     */
    async register(owner, id, token, language, name, access) {
      if (!isIdentifier(id) || !isToken(token)) throw new PushError("push_device_invalid", 400);
      const tag = phoneLanguage(language);
      const label2 = machineName(name);
      return lock(owner, async () => {
        const devices = (await readable(owner)).filter((d) => d.id !== id && d.token !== token);
        if (devices.length >= DEVICES_MAX) throw new PushError("push_device_limit");
        devices.push({ id, token, at: now(), language: tag, ...label2 && { name: label2 }, ...access && { access } });
        await save(owner, devices);
        return { ok: true, id, language: tag, name: label2 };
      });
    },
    async remove(owner, id) {
      if (!isIdentifier(id)) throw new PushError("push_device_invalid", 400);
      return lock(owner, async () => {
        await save(owner, (await readable(owner)).filter((d) => d.id !== id));
        return { ok: true };
      });
    },
    /** A phone lost its access: it is no longer told anything. */
    async forget(owner, access) {
      await lock(owner, async () => {
        try {
          const devices = await read2(owner);
          const kept = devices.filter((d) => d.access !== access);
          if (kept.length < devices.length) await save(owner, kept);
        } catch {
          await store.set(goneKey(owner), [...await gone(owner), access].slice(-GONE_MAX));
        }
      });
    },
    async test(owner, id) {
      if (!isIdentifier(id)) throw new PushError("push_device_invalid", 400);
      const device = (await read2(owner)).find((d) => d.id === id);
      if (!device) throw new PushError("push_device_missing", 404);
      if (now() - (tests.get(owner) ?? 0) < 1e4) throw new PushError("push_rate_limited", 429);
      tests.set(owner, now());
      const done = await attempt(owner, device, { kind: "test" }, true);
      await note(owner, [done]);
      if (done.sent.code === "push_not_allowed") tests.delete(owner);
      if (!done.ticket) throw done.error;
      return done.ticket;
    },
    async event(owner, event) {
      const { kind, agent, mission } = event;
      if (!owner || !isIdentifier(agent) || !isIdentifier(mission)) return;
      if (kind !== "question" && kind !== "reply") return;
      const devices = await read2(owner);
      if (!devices.length) return;
      const attempts = devices.map((device) => attempt(owner, device, { kind, agent, mission, device: device.id }));
      await note(owner, await Promise.all(attempts));
    }
  };
}

// src/host/voice.ts
var fail4 = (code, status) => Object.assign(new Error(code), { code, status });
function createDictation() {
  return {
    status: () => ({
      version: 3,
      dictation: { local: false },
      // Apps up to 2.3.1 refuse the whole answer without these two, dictation included.
      providers: { openai: { configured: false }, gemini: { configured: false } }
    }),
    /** `local_missing`: the app explains it and proposes the phone's own dictation. */
    async transcribe(_owner, _request) {
      throw fail4("local_missing", 422);
    }
  };
}

// src/phone-routes.ts
function failure2(error, fallback) {
  const known2 = error instanceof Error ? error : null;
  return {
    status: typeof known2?.status === "number" ? known2.status : 500,
    code: typeof known2?.code === "string" ? known2.code : fallback
  };
}
function registerPhoneRoutes(router, ctx, push) {
  const route = (method, path, fallback, run) => {
    router[method](path, async (req, res) => {
      res.setHeader("cache-control", "no-store");
      const owner = ctx.user()?.id;
      if (!owner || ctx.caller()?.kind !== "person") {
        res.status(403).json({ error: "person_required" });
        return;
      }
      try {
        res.json(await run(owner, req));
      } catch (error) {
        const { status, code } = failure2(error, fallback);
        res.status(status).json({ error: code });
      }
    });
  };
  route("get", "/push/status", "push_unavailable", (owner) => push.status(owner));
  route("post", "/push/devices", "push_unavailable", (owner, req) => push.register(owner, req.body?.id, req.body?.token, req.body?.language, req.body?.name, req.auth?.deviceId));
  route("post", "/push/devices/remove", "push_unavailable", (owner, req) => push.remove(owner, req.body?.id));
  route("post", "/push/test", "push_unavailable", (owner, req) => push.test(owner, req.body?.id));
  const dictation = createDictation();
  route("get", "/voice/status", "voice_unavailable", () => dictation.status());
  route("post", "/voice/transcribe", "voice_unavailable", (owner, req) => dictation.transcribe(owner, req.body));
}

// src/screen-routes.ts
var SESSION = /^timon_session=[^;\s]+$/;
function codeOf2(error) {
  return error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : null;
}
function registerScreenRoutes(router, ctx, { connection, silence, directPhones }) {
  const { z } = timon.kit;
  const changeBody = z.strictObject({
    on: z.boolean().optional(),
    via: z.enum(["shared", "tailscale", "cloudflare"]).optional()
  });
  const digitsBody = z.strictObject({ digits: z.string().regex(/^\d{6}$/) });
  const codeBody = z.strictObject({ code: z.string().min(1).max(64) });
  const terminalBody = z.strictObject({ on: z.boolean() });
  const silenceBody = z.strictObject({ device: z.string().min(1).max(128), account: z.string().min(1).max(128) });
  const tokenBody = z.strictObject({ token: z.string().min(1).max(400) });
  const installBody = z.strictObject({ token: z.string().min(1).max(400), account: z.string().min(1).max(64), move: z.boolean().optional() });
  const administers = (req) => ctx.user()?.is_superadmin === true && timon.identity.isSessionAuth(req.auth);
  const route = (method, path, access, run) => {
    router[method](path, async (req, res) => {
      res.setHeader("cache-control", "no-store");
      if (ctx.caller()?.kind !== "person" || !ctx.user()) {
        res.status(403).json({ error: "person_required" });
        return;
      }
      if (access === "administrator" && !administers(req)) {
        res.status(403).json({ error: "administrator_required" });
        return;
      }
      try {
        res.json(await run(req) ?? { ok: true });
      } catch (error) {
        const code = codeOf2(error);
        if (error instanceof z.ZodError) {
          res.status(400).json({ error: "request_invalid" });
          return;
        }
        if (!code) ctx.log.warn(`[mobile-app] ${error instanceof Error ? error.message : "request failed"}`);
        res.status(code === "terminal_refused" ? 403 : code ? 409 : 500).json({ error: code ?? "internal" });
      }
    });
  };
  const refuse = (code) => {
    throw Object.assign(new Error(code), { code });
  };
  const me = () => ctx.user()?.id ?? refuse("person_required");
  const mayTouch = (owner) => owner === me() || ctx.user()?.is_superadmin === true;
  const pairingIsMine = () => connection.bridge.state().pairing.owner === me();
  const ownPhone = (id) => {
    const phone = connection.bridge.state().phones.find((row2) => row2.id === id);
    if (!phone || !mayTouch(phone.owner)) refuse("phone_not_found");
  };
  route("get", "/state", "person", async (req) => {
    const { enabled, connected, problem, since, machine, phones, pairing } = connection.bridge.state();
    const active = ["scan", "digits", "checked", "redeeming"].includes(pairing.step);
    const { owner: pairingOwner, ...step } = pairing;
    return {
      ...connection.view(),
      administers: administers(req),
      /** Timon hands the code of a new device to a session of this computer only. */
      here: timon.identity.isSessionAuth(req.auth),
      cloudflareTokenUrl: TOKEN_URL,
      // `relay_changed`: the choice of the relay is explicit here, there is nothing to tell.
      relay: { enabled, connected, problem: connection.waitProblem() ?? (problem === "relay_changed" ? null : problem), since, machine },
      phones: phones.filter((phone) => mayTouch(phone.owner)).map(({ owner, relay, ...phone }) => ({ ...phone, mine: owner === me(), elsewhere: relay !== null && relay !== connection.view().origin })),
      directPhones: await directPhones(req),
      // Someone else's pairing: its name and its attempts are theirs.
      pairing: pairingOwner === me() ? step : { step: active ? "busy" : "idle" }
    };
  });
  route("post", "/connection", "administrator", (req) => connection.change(changeBody.parse(req.body)));
  route("post", "/retry", "person", () => connection.retry());
  route("post", "/repair", "administrator", () => connection.repair());
  route("post", "/cloudflare/accounts", "administrator", async (req) => ({ accounts: await connection.accounts(tokenBody.parse(req.body).token) }));
  route("post", "/cloudflare/install", "administrator", async (req) => {
    const { token, account, move } = installBody.parse(req.body);
    await connection.install(token, account, move === true);
  });
  route("post", "/pairing", "person", async (req) => {
    if (!timon.identity.isSessionAuth(req.auth)) refuse("here_required");
    const { step } = connection.bridge.state().pairing;
    if (["digits", "checked", "redeeming"].includes(step) && !pairingIsMine()) refuse("pairing_busy");
    return connection.bridge.startPairing(me());
  });
  route("post", "/pairing/digits", "person", async (req) => {
    if (!pairingIsMine()) refuse("pairing_expired");
    return connection.bridge.checkDigits(digitsBody.parse(req.body).digits);
  });
  route("post", "/pairing/finish", "person", async (req) => {
    if (!pairingIsMine()) refuse("pairing_expired");
    return connection.bridge.finishPairing(codeBody.parse(req.body).code);
  });
  route("delete", "/pairing", "person", async () => {
    if (pairingIsMine()) connection.bridge.cancelPairing();
  });
  route("post", "/phones/:id/terminal", "person", async (req) => {
    const id = String(req.params.id);
    ownPhone(id);
    const cookie = req.headers.cookie?.split(";").map((part) => part.trim()).find((part) => SESSION.test(part));
    if (!cookie || req.headers.authorization || !timon.identity.isSessionAuth(req.auth) || req.headers["sec-fetch-site"] === "cross-site") return refuse("terminal_refused");
    return connection.bridge.setTerminal(id, terminalBody.parse(req.body).on, me(), cookie);
  });
  route("delete", "/phones/:id", "person", async (req) => {
    const id = String(req.params.id);
    ownPhone(id);
    return { ok: await connection.bridge.forget(id) };
  });
  route("post", "/phones/silence", "person", (req) => {
    const { device, account } = silenceBody.parse(req.body);
    if (!mayTouch(account)) refuse("phone_not_found");
    return silence(account, device);
  });
}

// src/index.ts
async function apply(ctx) {
  useTimon(ctx.timon);
  const { port } = timon.workers.config().daemon.listen;
  const log = { info: (message) => ctx.log.info(message), warn: (message) => ctx.log.warn(message) };
  const { kv, secrets } = ctx.storage;
  const push = createPushBroker({
    store: { get: (key) => kv.get(key), set: (key, value) => kv.set(key, value) },
    secrets,
    fetch: (url, init) => ctx.fetch(url, init)
  });
  const silence = (owner, device) => push.forget(owner, device).catch((error) => {
    log.warn(`[push] registration not removed: ${error instanceof Error ? error.message : "failed"}`);
  });
  const connection = await createConnection(ctx, port, { onForget: (owner, device) => void silence(owner, device) });
  const router = ctx.router();
  registerKanban(router, ctx, port);
  registerFiles(router, ctx, port, daemon);
  const presence = registerPresence(router, ctx);
  registerMobile(router, ctx, port);
  registerMachine(router, ctx);
  const direct = registerDirect(router, ctx, terminalAdapter(port, true));
  registerScreenRoutes(router, ctx, { connection, silence, directPhones: (req) => direct.list(req, presence) });
  registerPhoneRoutes(router, ctx, push);
  const calls = registerCalls(router, ctx, port, log);
  const stopEvents = relayEvents(ctx, push, () => connection.view().on);
  ctx.effect(() => () => {
    stopEvents();
    calls.close();
    direct.stop();
    connection.close();
  });
}
export {
  apply
};
