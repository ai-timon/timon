// "timon-relay" protocol v1: reference code. Specification: remote-phone/protocol/SPEC.md in the ai-timon/timon-mobile-app repository.
import { TAG, b64, boxOpen, boxSeal, concat, equal, fail, gcmOpen, gcmSeal, hash, hmac, newAgreementKey, newSigningKey, random, randomBelow, sign, streamKey, tagged, text, unb64, utf8, verify } from './bytes.mjs'

export { ProtocolError } from './bytes.mjs'
export { b64, unb64 } from './bytes.mjs'
export { HostGuard } from './guard.mjs'

export const VERSION = 1
export const LIMITS = Object.freeze({
  body: 8 * 1024 * 1024,
  box: 12 * 1024 * 1024,
  frame: 64 * 1024,
  path: 2048,
  name: 64,
  qr: 512,
})

const D = Object.freeze({
  hostId: 'timon-relay/v1/host-id',
  phoneId: 'timon-relay/v1/phone-id',
  prekey: 'timon-relay/v1/prekey',
  rpc: 'timon-relay/v1/request/rpc',
  pair: 'timon-relay/v1/request/pair',
  response: 'timon-relay/v1/response',
  login: 'timon-relay/v1/relay-login',
  pairAccess: 'timon-relay/v1/pair-access',
  pairMac: 'timon-relay/v1/pair-mac',
  accessHash: 'timon-relay/v1/access-hash',
})

// ---- Identities ------------------------------------------------------------

/** ECDSA P-256 signing pair: the machine's identity, or a phone's key. */
export const newIdentity = (scalar) => newSigningKey(scalar)
export const hostIdOf = (publicKey) => hash(tagged(D.hostId, publicKey))
export const phoneIdOf = (publicKey) => hash(tagged(D.phoneId, publicKey))
export const accessHashOf = (access) => hash(tagged(D.accessHash, access))

// ---- QR --------------------------------------------------------------------

function cleanRelay(value, allowLoopback) {
  let url
  try { url = new URL(value) } catch { return fail('qr_invalid') }
  const loopback = allowLoopback && url.protocol === 'http:' && url.hostname === '127.0.0.1'
  if ((url.protocol !== 'https:' && !loopback) || url.username || url.password) fail('qr_invalid')
  return url
}

/** The secret is after `#`: a browser never sends it to the server. */
export function encodeQr({ relay, hostId, secret }, { allowLoopback = false } = {}) {
  const url = cleanRelay(relay, allowLoopback)
  return `${url.origin}/connect#v=${VERSION}&h=${b64(hostId)}&s=${b64(secret)}`
}

export function decodeQr(value, { allowLoopback = false } = {}) {
  if (typeof value !== 'string' || value.length > LIMITS.qr) fail('qr_invalid')
  const url = cleanRelay(value, allowLoopback)
  if (url.pathname !== '/connect' || url.search) fail('qr_invalid')
  const m = /^#v=(\d{1,3})&h=([A-Za-z0-9_-]{43})&s=([A-Za-z0-9_-]{43})$/.exec(url.hash)
  if (!m) fail('qr_invalid')
  if (Number(m[1]) !== VERSION) fail('version_unsupported')
  return { relay: url.origin, hostId: unb64(m[2], 32, 'qr_invalid'), secret: unb64(m[3], 32, 'qr_invalid') }
}

/** Temporary relay access token, valid for the duration of pairing. Does not reveal the secret. */
export const pairAccessOf = (secret) => hash(tagged(D.pairAccess, secret))
const pairMacKeyOf = (secret) => hash(tagged(D.pairMac, secret))

// ---- Machine's ephemeral key -------------------------------------------------

const prekeyIdOf = (publicKey) => hash(publicKey).slice(0, 16)

/** @param boot 16 bytes drawn when the plugin starts. */
export function newPrekey(host, boot, scalar) {
  const pair = newAgreementKey(scalar)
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
      sig: b64(sign(tagged(D.prekey, hostIdOf(host.publicKey), boot, pair.publicKey), host.privateKey)),
    },
  }
}

/** Phone side. `hostId` is the fingerprint read from the QR and then kept: the announced key must match it. */
export function openPrekey(record, hostId) {
  if (record?.v !== VERSION) fail('version_unsupported')
  const hostPublicKey = unb64(record.hk, 65, 'prekey_invalid')
  if (!equal(hostIdOf(hostPublicKey), hostId)) fail('host_changed')
  const publicKey = unb64(record.epk, 65, 'prekey_invalid')
  const boot = unb64(record.boot, 16, 'prekey_invalid')
  verify(unb64(record.sig, 64, 'prekey_invalid'), tagged(D.prekey, hostId, boot, publicKey), hostPublicKey, 'prekey_invalid')
  return { id: prekeyIdOf(publicKey), boot, publicKey }
}

// ---- Request envelope ---------------------------------------------------------

/** Same context in the signature and in the box: it only opens for this sender and this request. */
const context = (domain, hostId, phoneId, prekeyId, req) => tagged(domain, hostId, phoneId, prekeyId, req)

function seal(domain, { inner, req, phone, hostId, prekey }) {
  const phoneId = phoneIdOf(phone.publicKey)
  const ctx = context(domain, hostId, phoneId, prekey.id, req)
  const box = boxSeal(inner, prekey.publicKey, domain, ctx)
  return {
    v: VERSION,
    phone: b64(phoneId),
    prekey: b64(prekey.id),
    req: b64(req),
    box: b64(box),
    sig: b64(sign(concat(ctx, hash(box)), phone.privateKey)),
  }
}

function readEnvelope(envelope) {
  if (envelope?.v !== VERSION) fail('version_unsupported')
  if (typeof envelope.box !== 'string' || envelope.box.length > Math.ceil(LIMITS.box / 3) * 4) fail('too_large')
  return {
    phoneId: unb64(envelope.phone, 32, 'envelope_invalid'),
    prekeyId: unb64(envelope.prekey, 16, 'envelope_invalid'),
    req: unb64(envelope.req, 16, 'envelope_invalid'),
    box: unb64(envelope.box, undefined, 'envelope_invalid'),
    sig: unb64(envelope.sig, 64, 'envelope_invalid'),
  }
}

function readInner(bytes, keys) {
  let value
  try { value = JSON.parse(text(bytes)) } catch { return fail('inner_invalid') }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail('inner_invalid')
  if (value.v !== VERSION) fail('version_unsupported')
  for (const key of Object.keys(value)) if (!keys.includes(key)) fail('inner_invalid')
  return value
}

// ---- Ordinary request -----------------------------------------------------------

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
const TOKEN = /^tdev_[A-Za-z0-9_-]{16,256}$/
const MEDIA = /^[\x20-\x7e]{1,200}$/

/** A path that two programs would read differently is refused before the route list. */
export function checkPath(path) {
  if (typeof path !== 'string' || path.length > LIMITS.path || !/^\/api\/[\x21-\x7e]*$/.test(path)) fail('path_invalid')
  const bare = path.split('?')[0]
  if (/[\\#]/.test(path) || bare.includes('//') || /%(2e|2f|5c|00|25)/i.test(bare)) fail('path_invalid')
  if (bare.split('/').some((part) => part === '.' || part === '..')) fail('path_invalid')
  return path
}

function checkCall({ method, path, token, type, accept, known }) {
  if (!METHODS.includes(method)) fail('inner_invalid')
  checkPath(path)
  if (typeof token !== 'string' || !TOKEN.test(token)) fail('inner_invalid')
  for (const value of [type, accept]) if (value !== undefined && (typeof value !== 'string' || !MEDIA.test(value))) fail('inner_invalid')
  if (known !== undefined && !(method === 'GET' && /^[A-Za-z0-9_-]{43}$/.test(known))) fail('inner_invalid')
}

/**
 * Prepares a request. Keep the result: a retry reuses `inner` and `req`
 * byte for byte, which lets the machine avoid executing twice.
 */
/** `known`: SHA-256 of the last content received; if it has not changed, the machine answers 304 without resending it. */
export function newCall({ method, path, token, type, accept, known, body }) {
  checkCall({ method, path, token, type, accept, known })
  if (body && body.length > LIMITS.body) fail('too_large')
  const req = random(16)
  const key = random(32)
  const value = { v: VERSION, key: b64(key), method, path, token }
  if (type !== undefined) value.type = type
  if (accept !== undefined) value.accept = accept
  if (known !== undefined) value.known = known
  if (body) value.body = b64(body)
  return { req, key, inner: utf8(JSON.stringify(value)) }
}

export const sealCall = (call, { phone, hostId, prekey }) =>
  seal(D.rpc, { inner: call.inner, req: call.req, phone, hostId, prekey })

/**
 * Machine side. `phones`: Map base64url identifier → { publicKey } of authorised phones.
 * `prekeys`: ephemeral keys still accepted. The signature is verified BEFORE any decryption.
 */
export function openCall(envelope, { hostId, phones, prekeys }) {
  const e = readEnvelope(envelope)
  const phone = phones.get(envelope.phone) ?? fail('phone_unknown')
  const ctx = context(D.rpc, hostId, e.phoneId, e.prekeyId, e.req)
  verify(e.sig, concat(ctx, hash(e.box)), phone.publicKey, 'signature_invalid')
  const prekey = prekeys.find((p) => equal(p.id, e.prekeyId)) ?? fail('prekey_unknown')
  const bytes = boxOpen(e.box, prekey.privateKey, D.rpc, ctx)
  const value = readInner(bytes, ['v', 'key', 'method', 'path', 'token', 'type', 'accept', 'known', 'body'])
  checkCall(value)
  const body = value.body === undefined ? null : unb64(value.body, undefined, 'inner_invalid')
  if (body && body.length > LIMITS.body) fail('too_large')
  return {
    phone: envelope.phone, req: envelope.req, key: unb64(value.key, 32, 'inner_invalid'), digest: b64(hash(bytes)),
    method: value.method, path: value.path, token: value.token, type: value.type, accept: value.accept, known: value.known, body,
  }
}

// ---- Pairing ---------------------------------------------------------------------

function checkName(name) {
  if (typeof name !== 'string' || name.trim() !== name || name.length < 1 || name.length > LIMITS.name) fail('name_invalid')
  // No control character, and no character that is invisible or reverses the text direction.
  if (/[\p{C}\p{Zl}\p{Zp}]/u.test(name)) fail('name_invalid')
  return name
}

const pairMac = (secret, hostId, req, phonePk, access, key, name) =>
  hmac(pairMacKeyOf(secret), tagged(D.pairMac, hostId, req, phonePk, access, key, hash(utf8(name))))

export function newPairing({ phone, hostId, secret, name }) {
  checkName(name)
  const req = random(16)
  const key = random(32)
  const access = random(32)
  const inner = utf8(JSON.stringify({
    v: VERSION, key: b64(key), pk: b64(phone.publicKey), access: b64(access), name,
    mac: b64(pairMac(secret, hostId, req, phone.publicKey, access, key, name)),
  }))
  return { req, key, access, inner }
}

export const sealPairing = (pairing, { phone, hostId, prekey }) =>
  seal(D.pair, { inner: pairing.inner, req: pairing.req, phone, hostId, prekey })

export function openPairing(envelope, { hostId, secret, prekeys }) {
  const e = readEnvelope(envelope)
  const ctx = context(D.pair, hostId, e.phoneId, e.prekeyId, e.req)
  const prekey = prekeys.find((p) => equal(p.id, e.prekeyId)) ?? fail('prekey_unknown')
  const bytes = boxOpen(e.box, prekey.privateKey, D.pair, ctx)
  const value = readInner(bytes, ['v', 'key', 'pk', 'access', 'name', 'mac'])
  const publicKey = unb64(value.pk, 65, 'inner_invalid')
  if (!equal(phoneIdOf(publicKey), e.phoneId)) fail('inner_mismatch')
  verify(e.sig, concat(ctx, hash(e.box)), publicKey, 'signature_invalid')
  const name = checkName(value.name)
  const key = unb64(value.key, 32, 'inner_invalid')
  const access = unb64(value.access, 32, 'inner_invalid')
  const mac = unb64(value.mac, 32, 'inner_invalid')
  if (!equal(mac, pairMac(secret, hostId, e.req, publicKey, access, key, name))) fail('pair_secret_invalid')
  return { phone: envelope.phone, req: envelope.req, publicKey, key, name, accessHash: accessHashOf(access), digest: b64(hash(bytes)) }
}

/** Six digits drawn by the machine, sent encrypted to the phone, never shown on the page. */
export const newDigits = () => String(randomBelow(1_000_000)).padStart(6, '0')
export const digitsMatch = (expected, given) =>
  typeof given === 'string' && /^\d{6}$/.test(given) && equal(utf8(expected), utf8(given))

// ---- Streamed response ------------------------------------------------------------

const SALT = 32
const u32 = (n) => new Uint8Array([n >>> 24, n >>> 16, n >>> 8, n])

/** A fresh key for each response, even if the request is replayed: the salt changes. */
const responseKey = (key, salt, hostId, phoneId, req) => streamKey(key, salt, tagged(D.response, hostId, phoneId, req))

/** 11-byte counter, then 1 for the last piece: no swapping, cutting or appending possible. */
function frameNonce(index, last) {
  const nonce = new Uint8Array(12)
  new DataView(nonce.buffer).setUint32(7, index)
  nonce[11] = last ? 1 : 0
  return nonce
}

/** Each call returns bytes to send. `end` is mandatory: without it, the response counts as cut off. */
export function responseWriter({ key, hostId, phone, req }) {
  const salt = random(SALT)
  const secret = responseKey(key, salt, hostId, unb64(phone, 32), unb64(req, 16))
  let index = 0
  let ended = false
  const push = (bytes, last) => {
    if (ended) fail('response_ended')
    if (index >= 0xffffffff) fail('response_too_long')
    const sealed = gcmSeal(secret, frameNonce(index, last), bytes)
    return index++ ? concat(u32(sealed.length), sealed) : concat(salt, u32(sealed.length), sealed)
  }
  return {
    head: (value) => index ? fail('response_started') : push(utf8(JSON.stringify(value)), false),
    data(bytes) {
      if (!index) fail('response_not_started')
      const parts = []
      for (let at = 0; at < bytes.length; at += LIMITS.frame) parts.push(push(bytes.subarray(at, at + LIMITS.frame), false))
      return concat(...parts)
    },
    end() {
      if (!index) fail('response_not_started')
      const out = push(new Uint8Array(0), true)
      ended = true
      return out
    },
  }
}

/** Reads as data arrives, however the network splits it. `finish` throws if the end was not received. */
export function responseReader({ key, hostId, phone, req }) {
  let pending = new Uint8Array(0)
  let secret = null
  let index = 0
  let ended = false
  return {
    push(chunk) {
      const out = []
      pending = concat(pending, chunk)
      for (;;) {
        if (ended) { if (pending.length) fail('response_invalid'); break }
        if (!secret) {
          if (pending.length < SALT) break
          secret = responseKey(key, pending.subarray(0, SALT), hostId, phone, req)
          pending = pending.slice(SALT)
        }
        if (pending.length < 4) break
        const size = new DataView(pending.buffer, pending.byteOffset).getUint32(0)
        if (size < TAG || size > LIMITS.frame + TAG) fail('response_invalid')
        if (pending.length < 4 + size) break
        // Only the last piece is empty: its size is enough to know which nonce to expect.
        const last = size === TAG
        const plain = gcmOpen(secret, frameNonce(index, last), pending.subarray(4, 4 + size), undefined, 'response_invalid')
        pending = pending.slice(4 + size)
        if (last) {
          if (!index) fail('response_invalid')
          ended = true
        } else if (!index) {
          let head
          try { head = JSON.parse(text(plain)) } catch { fail('response_invalid') }
          out.push({ head })
        } else out.push({ data: plain })
        index++
      }
      return out
    },
    finish() { if (!ended) fail('response_truncated') },
  }
}

// ---- Machine login to the relay ------------------------------------------------------

const originHash = (origin) => hash(utf8(new URL(origin).origin))

/** The relay address is signed: a relay cannot reuse the answer elsewhere. */
export const signLogin = (host, relay, challenge) => ({
  hk: b64(host.publicKey),
  sig: b64(sign(tagged(D.login, hostIdOf(host.publicKey), originHash(relay), challenge), host.privateKey)),
})

/** What to verify to accept a machine. Separate for relays that have their own ECDSA (WebCrypto). */
export function readLogin({ hk, sig }, relay, challenge) {
  const publicKey = unb64(hk, 65, 'login_invalid')
  const id = hostIdOf(publicKey)
  return { id: b64(id), publicKey, signature: unb64(sig, 64, 'login_invalid'), message: tagged(D.login, id, originHash(relay), challenge) }
}

/** Relay side. Returns the machine's identifier, derived from its key and never declared by it. */
export function openLogin(login, relay, challenge) {
  const { id, publicKey, signature, message } = readLogin(login, relay, challenge)
  verify(signature, message, publicKey, 'login_invalid')
  return id
}
