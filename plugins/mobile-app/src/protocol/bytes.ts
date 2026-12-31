/**
 * Bytes, strict base64url and primitives of the "timon-relay" protocol. Only
 * `node:crypto`: P-256, SHA-256, HKDF, AES-256-GCM. The same algorithms are
 * built into Android (Keystore) and iOS (CryptoKit): no library to ship.
 */
import crypto from 'node:crypto';
import type { KeyObject } from 'node:crypto';

export class ProtocolError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = 'ProtocolError';
    this.code = code;
  }
}

export function fail(code: string): never {
  throw new ProtocolError(code);
}

export const VERSION = 1;

/** Prefix of everything hashed or signed: a value made for one use is worth nothing in another. */
export const DOMAINS = Object.freeze({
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
});

export type Bytes = Uint8Array<ArrayBuffer>;

/** An ECDSA P-256 signing pair: the machine's identity, or a phone's key. */
export interface SigningKey {
  publicKey: Bytes;
  privateKey: KeyObject;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
export const utf8 = (value: string): Bytes => encoder.encode(value);
export function text(bytes: Uint8Array): string {
  try {
    return decoder.decode(bytes);
  } catch {
    return fail('bad_utf8');
  }
}

export function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Constant-time comparison. */
export const equal = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && crypto.timingSafeEqual(a, b);

export const b64 = (bytes: Uint8Array): string =>
  Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString('base64url');

/** Base64url without padding, single form: two different texts never give the same bytes. */
export function unb64(value: unknown, length?: number, code = 'bad_encoding'): Bytes {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]*$/.test(value)) return fail(code);
  const bytes = new Uint8Array(Buffer.from(value, 'base64url'));
  if (b64(bytes) !== value) fail(code);
  if (length !== undefined && bytes.length !== length) fail(code);
  return bytes;
}

/** `domain || 0x00 || fields`. All fields have a fixed length: no splitting ambiguity. */
export const tagged = (domain: string, ...parts: Uint8Array[]): Bytes => concat(utf8(domain), new Uint8Array(1), ...parts);

export const hash = (bytes: Uint8Array): Bytes => new Uint8Array(crypto.createHash('sha256').update(bytes).digest());
export const random = (n: number): Bytes => new Uint8Array(crypto.randomBytes(n));
export const randomBelow = (n: number): number => crypto.randomInt(n);
export const hmac = (key: Uint8Array, bytes: Uint8Array): Bytes =>
  new Uint8Array(crypto.createHmac('sha256', key).update(bytes).digest());
export const streamKey = (secret: Uint8Array, salt: Uint8Array, info: Uint8Array): Bytes =>
  new Uint8Array(crypto.hkdfSync('sha256', secret, salt, info, 32));

// ---- P-256. Public key: 65 bytes, 0x04 || x || y. ----

function keyPair(scalar?: Uint8Array): { publicKey: Bytes; d: Bytes } {
  const ecdh = crypto.createECDH('prime256v1');
  if (scalar) ecdh.setPrivateKey(scalar);
  else ecdh.generateKeys();
  // Node drops the leading zeros of a scalar; the formats around it want 32 bytes.
  const raw = ecdh.getPrivateKey();
  const d = new Uint8Array(32);
  d.set(raw, 32 - raw.length);
  return { publicKey: new Uint8Array(ecdh.getPublicKey()), d };
}

export function newAgreementKey(scalar?: Uint8Array): { publicKey: Bytes; privateKey: Bytes } {
  const { publicKey, d } = keyPair(scalar);
  return { publicKey, privateKey: d };
}

const jwk = (publicKey: Uint8Array) => ({
  kty: 'EC', crv: 'P-256', x: b64(publicKey.slice(1, 33)), y: b64(publicKey.slice(33, 65)),
});

/** On Android, the private key stays in the Keystore; here, a Node key object. */
export function newSigningKey(scalar?: Uint8Array): SigningKey {
  const { publicKey, d } = keyPair(scalar);
  return { publicKey, privateKey: crypto.createPrivateKey({ key: { ...jwk(publicKey), d: b64(d) }, format: 'jwk' }) };
}

export const sign = (message: Uint8Array, privateKey: KeyObject): Bytes =>
  new Uint8Array(crypto.sign('sha256', message, { key: privateKey, dsaEncoding: 'ieee-p1363' }));

export function verify(signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array, code: string): void {
  let ok = false;
  try {
    if (publicKey.length === 65 && publicKey[0] === 4) {
      const key = crypto.createPublicKey({ key: jwk(publicKey), format: 'jwk' });
      ok = crypto.verify('sha256', message, { key, dsaEncoding: 'ieee-p1363' }, signature);
    }
  } catch {
    ok = false;
  }
  if (!ok) fail(code);
}

// ---- AES-256-GCM, 16-byte tag at the end. ----

export const TAG = 16;

export function gcmSeal(key: Uint8Array, nonce: Uint8Array, plain: Uint8Array, aad?: Uint8Array): Bytes {
  const c = crypto.createCipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG });
  if (aad) c.setAAD(aad);
  return concat(c.update(plain), c.final(), c.getAuthTag());
}

export function gcmOpen(key: Uint8Array, nonce: Uint8Array, sealed: Uint8Array, aad: Uint8Array | undefined, code: string): Bytes {
  if (sealed.length < TAG) fail(code);
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG });
    if (aad) d.setAAD(aad);
    d.setAuthTag(sealed.subarray(sealed.length - TAG));
    return concat(d.update(sealed.subarray(0, sealed.length - TAG)), d.final());
  } catch {
    return fail(code);
  }
}

// ---- Sealed box for a P-256 key: ephemeral(65) || iv(12) || ciphertext || tag. ----

function agree(privateKey: Uint8Array, publicKey: Uint8Array): Buffer {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(privateKey);
  return ecdh.computeSecret(publicKey); // refuses a point off the curve
}

export function boxSeal(plain: Uint8Array, recipient: Uint8Array, info: string, aad?: Uint8Array): Bytes {
  const once = newAgreementKey();
  const iv = random(12);
  const key = streamKey(agree(once.privateKey, recipient), once.publicKey, utf8(info));
  once.privateKey.fill(0);
  return concat(once.publicKey, iv, gcmSeal(key, iv, plain, aad));
}

export function boxOpen(box: Uint8Array, privateKey: Uint8Array, info: string, aad?: Uint8Array): Bytes {
  if (box.length < 65 + 12 + TAG || box[0] !== 4) fail('box_invalid');
  let key: Bytes;
  try {
    key = streamKey(agree(privateKey, box.subarray(0, 65)), box.subarray(0, 65), utf8(info));
  } catch {
    return fail('box_invalid');
  }
  return gcmOpen(key, box.subarray(65, 77), box.subarray(77), aad, 'box_invalid');
}
