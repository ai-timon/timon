// Bytes, strict base64url and primitives. Only `node:crypto`: P-256, SHA-256, HKDF, AES-256-GCM.
// The same algorithms are built into Android (Keystore) and iOS (CryptoKit): no library to ship.
import crypto from 'node:crypto'

export class ProtocolError extends Error {
  constructor(code) {
    super(code)
    this.name = 'ProtocolError'
    this.code = code
  }
}
export const fail = (code) => { throw new ProtocolError(code) }

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
export const utf8 = (text) => encoder.encode(text)
export const text = (bytes) => { try { return decoder.decode(bytes) } catch { return fail('bad_utf8') } }

export function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

/** Constant-time comparison. */
export const equal = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b)

export const b64 = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString('base64url')

/** Base64url without padding, single form: two different texts never give the same bytes. */
export function unb64(value, length, code = 'bad_encoding') {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]*$/.test(value)) fail(code)
  const bytes = new Uint8Array(Buffer.from(value, 'base64url'))
  if (b64(bytes) !== value) fail(code)
  if (length !== undefined && bytes.length !== length) fail(code)
  return bytes
}

/** `domain || 0x00 || fields`. All fields have a fixed length: no splitting ambiguity. */
export const tagged = (domain, ...parts) => concat(utf8(domain), new Uint8Array(1), ...parts)

export const hash = (bytes) => new Uint8Array(crypto.createHash('sha256').update(bytes).digest())
export const random = (n) => new Uint8Array(crypto.randomBytes(n))
export const randomBelow = (n) => crypto.randomInt(n)
export const hmac = (key, bytes) => new Uint8Array(crypto.createHmac('sha256', key).update(bytes).digest())
const hkdf = (secret, salt, info) => new Uint8Array(crypto.hkdfSync('sha256', secret, salt, info, 32))

// ---- P-256. Public key: 65 bytes, 0x04 || x || y. ----

function keyPair(scalar) {
  const ecdh = crypto.createECDH('prime256v1')
  if (scalar) ecdh.setPrivateKey(scalar)
  else ecdh.generateKeys()
  const d = Buffer.alloc(32)
  const raw = ecdh.getPrivateKey()
  raw.copy(d, 32 - raw.length)
  return { publicKey: new Uint8Array(ecdh.getPublicKey()), d }
}
export const newAgreementKey = (scalar) => {
  const { publicKey, d } = keyPair(scalar)
  return { publicKey, privateKey: new Uint8Array(d) }
}
const jwk = (publicKey) => ({ kty: 'EC', crv: 'P-256', x: b64(publicKey.slice(1, 33)), y: b64(publicKey.slice(33, 65)) })

/** On Android, the private key stays in the Keystore; here, a Node key object. */
export function newSigningKey(scalar) {
  const { publicKey, d } = keyPair(scalar)
  return { publicKey, privateKey: crypto.createPrivateKey({ key: { ...jwk(publicKey), d: b64(d) }, format: 'jwk' }) }
}

export const sign = (message, privateKey) =>
  new Uint8Array(crypto.sign('sha256', message, { key: privateKey, dsaEncoding: 'ieee-p1363' }))

export function verify(signature, message, publicKey, code) {
  let ok = false
  try {
    const key = publicKey.length === 65 && publicKey[0] === 4 && crypto.createPublicKey({ key: jwk(publicKey), format: 'jwk' })
    ok = key && crypto.verify('sha256', message, { key, dsaEncoding: 'ieee-p1363' }, signature)
  } catch { ok = false }
  if (!ok) fail(code)
}

// ---- AES-256-GCM, 16-byte tag at the end. ----

export const TAG = 16
export function gcmSeal(key, nonce, plain, aad) {
  const c = crypto.createCipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG })
  if (aad) c.setAAD(aad)
  return concat(c.update(plain), c.final(), c.getAuthTag())
}
export function gcmOpen(key, nonce, sealed, aad, code) {
  if (sealed.length < TAG) fail(code)
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG })
    if (aad) d.setAAD(aad)
    d.setAuthTag(sealed.subarray(sealed.length - TAG))
    return concat(d.update(sealed.subarray(0, sealed.length - TAG)), d.final())
  } catch { return fail(code) }
}

// ---- Sealed box for a P-256 key: ephemeral(65) || iv(12) || ciphertext || tag. ----

function agree(privateKey, publicKey) {
  const ecdh = crypto.createECDH('prime256v1')
  ecdh.setPrivateKey(privateKey)
  return ecdh.computeSecret(publicKey) // refuses a point off the curve
}

export function boxSeal(plain, recipient, info, aad) {
  const once = newAgreementKey()
  const iv = random(12)
  const key = hkdf(agree(once.privateKey, recipient), once.publicKey, utf8(info))
  once.privateKey.fill(0)
  return concat(once.publicKey, iv, gcmSeal(key, iv, plain, aad))
}

export function boxOpen(box, privateKey, info, aad) {
  if (box.length < 65 + 12 + TAG || box[0] !== 4) fail('box_invalid')
  let key
  try { key = hkdf(agree(privateKey, box.subarray(0, 65)), box.subarray(0, 65), utf8(info)) } catch { return fail('box_invalid') }
  return gcmOpen(key, box.subarray(65, 77), box.subarray(77), aad, 'box_invalid')
}

export const streamKey = hkdf
