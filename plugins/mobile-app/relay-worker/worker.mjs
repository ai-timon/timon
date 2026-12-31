// "timon-relay" relay on Cloudflare. Specification: remote-phone/protocol/SPEC.md in the ai-timon/timon-mobile-app repository, section 8.
// It sees only encrypted envelopes, logs nothing and writes nothing to disk.
// french-ok-file: the page behind the QR code speaks both languages of the mobile app
import { DurableObject } from 'cloudflare:workers'
import { accessHashOf, b64, readLogin, unb64 } from './index.mjs'
import { random } from './bytes.mjs'

const LIMIT = {
  small: 16 * 1024,
  envelope: 17 * 1024 * 1024,
  chunk: 1024 * 1024,
  pending: 16,
  phones: 50,
  challenges: 1024,
}
const TIME = {
  challenge: 60_000,
  session: 60 * 60_000,
  poll: 25_000,
  grace: 3_000, // between two waits from the machine
  head: 30_000,
  idle: 60_000, // open stream with no word from the machine
  stream: 10 * 60_000,
}
const HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=31536000',
}
const ID = /^[A-Za-z0-9_-]{43}$/

const json = (status, value) => Response.json(value, { status, headers: HEADERS })
const error = (status, code) => json(status, { error: code })
// Unknown machine, offline or access refused: always the same response.
const unavailable = () => error(503, 'unavailable')

const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Connect to Timon</title><style>body{font:17px/1.5 system-ui;max-width:26em;margin:15vh auto;padding:0 1.5em}</style>
<h1>Open TimonApp</h1><p>Scan this QR code from TimonApp, with “Scan the QR code”. This page cannot connect your phone.</p>
<p lang="fr">Ce QR code se scanne depuis TimonApp, avec « Scanner le QR code ». Cette page ne peut pas connecter votre téléphone.</p></html>`

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const at = url.pathname.split('/')
    if (request.method === 'GET' && url.pathname === '/health') return json(200, { ok: true })
    if (request.method === 'GET' && url.pathname === '/connect') {
      return new Response(PAGE, { headers: { ...HEADERS, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } })
    }
    // /v1/host/<machine>/… and /v1/phone/<machine>/…
    if (at[1] !== 'v1' || (at[2] !== 'host' && at[2] !== 'phone') || !ID.test(at[3] ?? '')) return error(404, 'not_found')
    // A logged-in machine's exchanges are already protected by its session.
    const authenticated = at[2] === 'host' && at[4] !== 'challenge' && at[4] !== 'session'
    if (!authenticated && !(await env.PER_IP.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' })).success) return error(429, 'too_many_requests')
    const allowed = (env.ALLOWED_HOSTS ?? '').split(',').map((x) => x.trim()).filter(Boolean)
    if (!allowed.includes(at[3])) return at[2] === 'host' ? error(403, 'host_not_allowed') : unavailable()
    return env.MACHINE.getByName(at[3]).fetch(request)
  },
}

/** Reads a body, stopping as soon as it exceeds the limit, whatever `content-length` says. */
async function read(request, max) {
  if (Number(request.headers.get('content-length') ?? 0) > max) return null
  if (!request.body) return new Uint8Array(0)
  const parts = []
  let size = 0
  for await (const part of request.body) {
    size += part.length
    if (size > max) return null
    parts.push(part)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const part of parts) { out.set(part, at); at += part.length }
  return out
}
async function readJson(request, max) {
  const bytes = await read(request, max)
  if (!bytes) return null
  try {
    const value = JSON.parse(new TextDecoder().decode(bytes))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch { return null }
}
const bearer = (request) => /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? null
const digestOf = (token) => { try { return b64(accessHashOf(unb64(token, 32))) } catch { return null } }

/** Returns the identifier proven by the signature. WebCrypto also refuses keys off the curve. */
async function identify(body, origin) {
  const login = readLogin(body, origin, unb64(body.challenge, 32))
  const key = await crypto.subtle.importKey('raw', login.publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  return (await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, login.signature, login.message)) ? login.id : null
}

/** One object per machine. Everything lives in memory: if it disappears, the machine reconnects and resends its state. */
export class Machine extends DurableObject {
  challenges = new Map()
  session = null // { digest, until }
  replaced = null
  state = null // { prekey, phones:Set, pair }
  jobs = new Map()
  queue = []
  poll = null
  lastPoll = 0

  async fetch(request) {
    const url = new URL(request.url)
    const [, , side, machine, action, id] = url.pathname.split('/')
    const route = `${request.method} ${side}/${action}`
    if (route === 'POST host/challenge') return this.challenge()
    if (route === 'POST host/session') return this.login(request, machine, url.origin)
    if (side === 'host') {
      const digest = digestOf(bearer(request))
      if (digest && digest === this.replaced) return error(409, 'host_replaced')
      if (!digest || digest !== this.session?.digest || Date.now() > this.session.until) return error(401, 'session_required')
      if (route === 'PUT host/state') return this.setState(request)
      if (route === 'GET host/next') return this.next(request)
      if (route === 'POST host/reply') return this.reply(request, id, url.searchParams)
      return error(404, 'not_found')
    }
    const digest = digestOf(bearer(request))
    const online = this.state && (this.poll || Date.now() - this.lastPoll < TIME.grace)
    const phone = digest && this.state?.phones.has(digest)
    const pair = digest && this.state?.pair === digest
    if (!online || (!phone && !pair)) return unavailable()
    if (!(await this.env.PER_PHONE.limit({ key: digest })).success) return error(429, 'too_many_requests')
    if (route === 'GET phone/prekey') return json(200, this.state.prekey)
    if (route === 'POST phone/rpc' && phone) return this.ask(request, 'rpc')
    if (route === 'POST phone/pair' && pair) return this.ask(request, 'pair')
    return unavailable()
  }

  // ---- Machine ----

  challenge() {
    const now = Date.now()
    for (const [key, until] of this.challenges) if (until < now) this.challenges.delete(key)
    // Anyone may ask for one: the oldest gives way, so that nobody can keep the machine from logging in.
    if (this.challenges.size >= LIMIT.challenges) this.challenges.delete(this.challenges.keys().next().value)
    const value = b64(random(32))
    this.challenges.set(value, now + TIME.challenge)
    return json(200, { challenge: value })
  }

  async login(request, machine, origin) {
    const body = await readJson(request, LIMIT.small)
    const until = this.challenges.get(body?.challenge)
    this.challenges.delete(body?.challenge) // single use, even on failure
    if (!until || until < Date.now()) return error(401, 'challenge_invalid')
    if ((await identify(body, origin).catch(() => null)) !== machine) return error(403, 'login_invalid')
    const token = b64(random(32))
    this.replaced = this.session?.digest ?? null
    this.session = { digest: digestOf(token), until: Date.now() + TIME.session }
    this.state = null
    this.poll?.(error(409, 'host_replaced'))
    for (const job of [...this.jobs.values()]) job.close('unavailable')
    return json(200, { session: token, seconds: TIME.session / 1000 })
  }

  async setState(request) {
    const body = await readJson(request, LIMIT.small)
    const ok = body && body.prekey && typeof body.prekey === 'object' && JSON.stringify(body.prekey).length < 1024 &&
      Array.isArray(body.phones) && body.phones.length <= LIMIT.phones && body.phones.every((x) => ID.test(x)) &&
      (body.pair === null || ID.test(body.pair))
    if (!ok) return error(400, 'state_invalid')
    this.state = { prekey: body.prekey, phones: new Set(body.phones), pair: body.pair }
    this.lastPoll = Date.now() // it has just spoken: its wait follows
    return json(200, { ok: true })
  }

  next(request) {
    this.poll?.(error(409, 'poll_replaced'))
    this.lastPoll = Date.now()
    return new Promise((resolve) => {
      const finish = (response) => {
        if (this.poll !== finish) return
        clearTimeout(timer)
        this.poll = null
        this.lastPoll = Date.now()
        resolve(response)
      }
      const timer = setTimeout(() => finish(new Response(null, { status: 204, headers: HEADERS })), TIME.poll)
      this.poll = finish
      request.signal?.addEventListener('abort', () => finish(new Response(null, { status: 204 })))
      this.hand()
    })
  }

  hand() {
    while (this.poll && this.queue.length) {
      const job = this.queue.shift()
      if (!this.jobs.has(job.id)) continue
      this.poll(new Response(job.envelope, { headers: { ...HEADERS, 'content-type': 'application/json', 'x-job': job.id, 'x-kind': job.kind } }))
      job.envelope = null
    }
  }

  /** Numbered pieces: a repeated send is recognised, a gap is refused. */
  async reply(request, id, params) {
    const job = this.jobs.get(id)
    if (!job) return error(410, 'job_gone')
    const n = Number(params.get('n'))
    if (!Number.isInteger(n) || n < 0 || n > job.next) return error(409, 'out_of_order')
    const bytes = await read(request, LIMIT.chunk)
    if (!bytes) { job.close(); return error(413, 'too_large') } // the phone sees it at once
    if (n < job.next) return json(200, { ok: true })
    if (n === 0 && params.get('reject') === '1') { job.close('rejected'); return json(200, { ok: true }) }
    job.next = n + 1
    job.start()
    try { if (bytes.length) await job.writer.write(bytes) } catch { job.close(); return error(410, 'job_gone') }
    if (params.get('end') === '1') job.close()
    return json(200, { ok: true })
  }

  // ---- Phone ----

  async ask(request, kind) {
    if (this.jobs.size >= LIMIT.pending) return error(429, 'too_many_requests')
    const id = b64(random(16))
    const pipe = new TransformStream()
    const job = { id, kind, envelope: null, next: 0, writer: pipe.writable.getWriter(), start() {}, close() {} }
    this.jobs.set(id, job) // the slot is taken before reading the body
    const envelope = await read(request, LIMIT.envelope).catch(() => null)
    if (!envelope?.length) { this.jobs.delete(id); return error(413, 'too_large') }
    return new Promise((resolve) => {
      let started = false
      let timer = setTimeout(() => job.close('timeout'), TIME.head)
      const end = setTimeout(() => job.close('timeout'), TIME.stream)
      job.start = () => {
        clearTimeout(timer)
        timer = setTimeout(() => job.close('timeout'), TIME.idle)
        if (started) return
        started = true
        resolve(new Response(pipe.readable, { headers: { ...HEADERS, 'content-type': 'application/octet-stream', 'content-encoding': 'identity' } }))
      }
      // Cut or finished: the last encrypted piece tells the phone, not the relay.
      job.close = (reason) => {
        if (!this.jobs.delete(id)) return
        clearTimeout(timer)
        clearTimeout(end)
        // "Unavailable" promises nothing was executed: only if the machine has not received the request.
        if (!started) resolve(reason === 'rejected' ? error(409, 'rejected') : reason === 'timeout' || !job.envelope ? error(504, 'host_timeout') : unavailable())
        job.writer.close().catch(() => {})
      }
      request.signal?.addEventListener('abort', () => job.close())
      job.envelope = envelope
      this.queue.push(job)
      this.hand()
    })
  }
}
