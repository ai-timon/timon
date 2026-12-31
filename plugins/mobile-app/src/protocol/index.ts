/**
 * "timon-relay" protocol v1: what a phone and this computer say to each other
 * through a relay that can read none of it. The phone side is here too: the
 * tests play it, and the apps are checked against the same vectors.
 */
import {
  DOMAINS, TAG, VERSION, b64, boxOpen, boxSeal, concat, equal, fail, gcmOpen, gcmSeal, hash, hmac, newSigningKey,
  random, randomBelow, sign, streamKey, tagged, text, unb64, utf8, verify,
} from './bytes.js';
import type { Bytes, SigningKey } from './bytes.js';
import { hostIdOf, prekeyIdOf } from './guard.js';
import type { Prekey } from './guard.js';

export { ProtocolError, VERSION, b64, unb64 } from './bytes.js';
export type { Bytes, SigningKey } from './bytes.js';
export { HostGuard, hostIdOf, newPrekey } from './guard.js';
export type { Outcome, Prekey, PrekeyRecord, Turn } from './guard.js';

export const LIMITS = Object.freeze({
  body: 8 * 1024 * 1024,
  box: 12 * 1024 * 1024,
  frame: 64 * 1024,
  path: 2048,
  name: 64,
  qr: 512,
});

type Fields = Record<string, unknown>;
/** Everything read here comes from the network: a value that is no object has no fields. */
const fieldsOf = (value: unknown): Fields =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : {};

// ---- Identities ------------------------------------------------------------

/** ECDSA P-256 signing pair: the machine's identity, or a phone's key. */
export const newIdentity = (scalar?: Uint8Array): SigningKey => newSigningKey(scalar);
export const phoneIdOf = (publicKey: Uint8Array): Bytes => hash(tagged(DOMAINS.phoneId, publicKey));
export const accessHashOf = (access: Uint8Array): Bytes => hash(tagged(DOMAINS.accessHash, access));

// ---- QR --------------------------------------------------------------------

export interface QrOptions {
  /** Tests only: a relay on this computer, over plain HTTP. */
  allowLoopback?: boolean;
}

function cleanRelay(value: string, allowLoopback: boolean): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return fail('qr_invalid');
  }
  const loopback = allowLoopback && url.protocol === 'http:' && url.hostname === '127.0.0.1';
  if ((url.protocol !== 'https:' && !loopback) || url.username || url.password) fail('qr_invalid');
  return url;
}

/** The secret is after `#`: a browser never sends it to the server. */
export function encodeQr(
  { relay, hostId, secret }: { relay: string; hostId: Uint8Array; secret: Uint8Array },
  { allowLoopback = false }: QrOptions = {},
): string {
  const url = cleanRelay(relay, allowLoopback);
  return `${url.origin}/connect#v=${VERSION}&h=${b64(hostId)}&s=${b64(secret)}`;
}

export function decodeQr(value: unknown, { allowLoopback = false }: QrOptions = {}): { relay: string; hostId: Bytes; secret: Bytes } {
  if (typeof value !== 'string' || value.length > LIMITS.qr) return fail('qr_invalid');
  const url = cleanRelay(value, allowLoopback);
  if (url.pathname !== '/connect' || url.search) fail('qr_invalid');
  const m = /^#v=(\d{1,3})&h=([A-Za-z0-9_-]{43})&s=([A-Za-z0-9_-]{43})$/.exec(url.hash);
  if (!m) return fail('qr_invalid');
  if (Number(m[1]) !== VERSION) fail('version_unsupported');
  return { relay: url.origin, hostId: unb64(m[2], 32, 'qr_invalid'), secret: unb64(m[3], 32, 'qr_invalid') };
}

/** Temporary relay access token, valid for the duration of pairing. Does not reveal the secret. */
export const pairAccessOf = (secret: Uint8Array): Bytes => hash(tagged(DOMAINS.pairAccess, secret));
const pairMacKeyOf = (secret: Uint8Array): Bytes => hash(tagged(DOMAINS.pairMac, secret));

// ---- Machine's ephemeral key, phone side ---------------------------------------

/** The ephemeral key as a phone knows it. */
export type PublicPrekey = Pick<Prekey, 'id' | 'boot' | 'publicKey'>;
/** What opens a request: an ephemeral key still accepted. */
export type PrivatePrekey = Pick<Prekey, 'id' | 'privateKey'>;

/** Phone side. `hostId` is the fingerprint read from the QR and then kept: the announced key must match it. */
export function openPrekey(record: unknown, hostId: Uint8Array): PublicPrekey {
  const r = fieldsOf(record);
  if (r.v !== VERSION) fail('version_unsupported');
  const hostPublicKey = unb64(r.hk, 65, 'prekey_invalid');
  if (!equal(hostIdOf(hostPublicKey), hostId)) fail('host_changed');
  const publicKey = unb64(r.epk, 65, 'prekey_invalid');
  const boot = unb64(r.boot, 16, 'prekey_invalid');
  verify(unb64(r.sig, 64, 'prekey_invalid'), tagged(DOMAINS.prekey, hostId, boot, publicKey), hostPublicKey, 'prekey_invalid');
  return { id: prekeyIdOf(publicKey), boot, publicKey };
}

// ---- Request envelope ---------------------------------------------------------

/** The only thing a relay sees of a request. */
export interface Envelope {
  v: number;
  phone: string;
  prekey: string;
  req: string;
  box: string;
  sig: string;
}

/** Who sends, to which machine, under which ephemeral key. */
export interface Route {
  phone: SigningKey;
  hostId: Uint8Array;
  prekey: PublicPrekey;
}

/** Same context in the signature and in the box: it only opens for this sender and this request. */
const context = (domain: string, hostId: Uint8Array, phoneId: Uint8Array, prekeyId: Uint8Array, req: Uint8Array): Bytes =>
  tagged(domain, hostId, phoneId, prekeyId, req);

function seal(domain: string, { inner, req }: { inner: Uint8Array; req: Uint8Array }, { phone, hostId, prekey }: Route): Envelope {
  const phoneId = phoneIdOf(phone.publicKey);
  const ctx = context(domain, hostId, phoneId, prekey.id, req);
  const box = boxSeal(inner, prekey.publicKey, domain, ctx);
  return {
    v: VERSION,
    phone: b64(phoneId),
    prekey: b64(prekey.id),
    req: b64(req),
    box: b64(box),
    sig: b64(sign(concat(ctx, hash(box)), phone.privateKey)),
  };
}

function readEnvelope(envelope: unknown) {
  const e = fieldsOf(envelope);
  if (e.v !== VERSION) fail('version_unsupported');
  if (typeof e.box !== 'string' || e.box.length > Math.ceil(LIMITS.box / 3) * 4) fail('too_large');
  const phoneId = unb64(e.phone, 32, 'envelope_invalid');
  const req = unb64(e.req, 16, 'envelope_invalid');
  return {
    // Base64url has a single accepted spelling: these texts are the ones received.
    phone: b64(phoneId),
    phoneId,
    prekeyId: unb64(e.prekey, 16, 'envelope_invalid'),
    reqId: b64(req),
    req,
    box: unb64(e.box, undefined, 'envelope_invalid'),
    sig: unb64(e.sig, 64, 'envelope_invalid'),
  };
}

function readInner(bytes: Uint8Array, keys: readonly string[]): Fields {
  let value: unknown;
  try {
    value = JSON.parse(text(bytes));
  } catch {
    return fail('inner_invalid');
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return fail('inner_invalid');
  const fields = fieldsOf(value);
  if (fields.v !== VERSION) fail('version_unsupported');
  for (const key of Object.keys(fields)) if (!keys.includes(key)) fail('inner_invalid');
  return fields;
}

// ---- Ordinary request -----------------------------------------------------------

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const TOKEN = /^tdev_[A-Za-z0-9_-]{16,256}$/;
const MEDIA = /^[\x20-\x7e]{1,200}$/;

/** What a phone asks the daemon, with its own token. */
export interface CallHead {
  method: string;
  path: string;
  token: string;
  type?: string;
  accept?: string;
  /** SHA-256 of the last content received: unchanged, the machine answers 304 without sending it again. */
  known?: string;
}

export interface Call {
  req: Bytes;
  key: Bytes;
  inner: Bytes;
}

export interface OpenedCall extends CallHead {
  phone: string;
  req: string;
  key: Bytes;
  digest: string;
  body: Bytes | null;
}

/** A path that two programs would read differently is refused before the route list. */
export function checkPath(path: unknown): string {
  if (typeof path !== 'string' || path.length > LIMITS.path || !/^\/api\/[\x21-\x7e]*$/.test(path)) return fail('path_invalid');
  const bare = path.split('?')[0] ?? '';
  if (/[\\#]/.test(path) || bare.includes('//') || /%(2e|2f|5c|00|25)/i.test(bare)) fail('path_invalid');
  if (bare.split('/').some((part) => part === '.' || part === '..')) fail('path_invalid');
  return path;
}

function media(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === 'string' && MEDIA.test(value) ? value : fail('inner_invalid');
}

function checkCall(call: Fields): CallHead {
  const { method, token, known } = call;
  if (typeof method !== 'string' || !METHODS.includes(method)) return fail('inner_invalid');
  const path = checkPath(call.path);
  if (typeof token !== 'string' || !TOKEN.test(token)) return fail('inner_invalid');
  const type = media(call.type);
  const accept = media(call.accept);
  if (known === undefined) return { method, path, token, type, accept };
  if (method !== 'GET' || typeof known !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(known)) return fail('inner_invalid');
  return { method, path, token, type, accept, known };
}

/**
 * Prepares a request. Keep the result: a retry reuses `inner` and `req`
 * byte for byte, which lets the machine avoid executing twice.
 */
export function newCall({ body, ...head }: CallHead & { body?: Uint8Array | null }): Call {
  // An absent field and an undefined one give the same JSON.
  const checked = checkCall({ ...head });
  if (body && body.length > LIMITS.body) fail('too_large');
  const req = random(16);
  const key = random(32);
  const value = { v: VERSION, key: b64(key), ...checked, body: body ? b64(body) : undefined };
  return { req, key, inner: utf8(JSON.stringify(value)) };
}

export const sealCall = (call: Call, route: Route): Envelope => seal(DOMAINS.rpc, call, route);

/**
 * Machine side. `phones`: base64url identifier → public key of authorised phones.
 * `prekeys`: ephemeral keys still accepted. The signature is verified BEFORE any decryption.
 */
export function openCall(
  envelope: unknown,
  { hostId, phones, prekeys }: { hostId: Uint8Array; phones: ReadonlyMap<string, { publicKey: Uint8Array }>; prekeys: readonly PrivatePrekey[] },
): OpenedCall {
  const e = readEnvelope(envelope);
  const phone = phones.get(e.phone) ?? fail('phone_unknown');
  const ctx = context(DOMAINS.rpc, hostId, e.phoneId, e.prekeyId, e.req);
  verify(e.sig, concat(ctx, hash(e.box)), phone.publicKey, 'signature_invalid');
  const prekey = prekeys.find((p) => equal(p.id, e.prekeyId)) ?? fail('prekey_unknown');
  const bytes = boxOpen(e.box, prekey.privateKey, DOMAINS.rpc, ctx);
  const value = readInner(bytes, ['v', 'key', 'method', 'path', 'token', 'type', 'accept', 'known', 'body']);
  const head = checkCall(value);
  const body = value.body === undefined ? null : unb64(value.body, undefined, 'inner_invalid');
  if (body && body.length > LIMITS.body) fail('too_large');
  return { ...head, phone: e.phone, req: e.reqId, key: unb64(value.key, 32, 'inner_invalid'), digest: b64(hash(bytes)), body };
}

// ---- Pairing ---------------------------------------------------------------------

export interface Pairing extends Call {
  access: Bytes;
}

export interface OpenedPairing {
  phone: string;
  req: string;
  publicKey: Bytes;
  key: Bytes;
  name: string;
  accessHash: Bytes;
  digest: string;
}

function checkName(name: unknown): string {
  if (typeof name !== 'string' || name.trim() !== name || name.length < 1 || name.length > LIMITS.name) return fail('name_invalid');
  // No control character, and no character that is invisible or reverses the text direction.
  if (/[\p{C}\p{Zl}\p{Zp}]/u.test(name)) fail('name_invalid');
  return name;
}

const pairMac = (
  secret: Uint8Array, hostId: Uint8Array, req: Uint8Array, phonePk: Uint8Array, access: Uint8Array, key: Uint8Array, name: string,
): Bytes => hmac(pairMacKeyOf(secret), tagged(DOMAINS.pairMac, hostId, req, phonePk, access, key, hash(utf8(name))));

export function newPairing(
  { phone, hostId, secret, name }: { phone: SigningKey; hostId: Uint8Array; secret: Uint8Array; name: string },
): Pairing {
  checkName(name);
  const req = random(16);
  const key = random(32);
  const access = random(32);
  const inner = utf8(JSON.stringify({
    v: VERSION, key: b64(key), pk: b64(phone.publicKey), access: b64(access), name,
    mac: b64(pairMac(secret, hostId, req, phone.publicKey, access, key, name)),
  }));
  return { req, key, access, inner };
}

export const sealPairing = (pairing: Pairing, route: Route): Envelope => seal(DOMAINS.pair, pairing, route);

export function openPairing(
  envelope: unknown,
  { hostId, secret, prekeys }: { hostId: Uint8Array; secret: Uint8Array; prekeys: readonly PrivatePrekey[] },
): OpenedPairing {
  const e = readEnvelope(envelope);
  const ctx = context(DOMAINS.pair, hostId, e.phoneId, e.prekeyId, e.req);
  const prekey = prekeys.find((p) => equal(p.id, e.prekeyId)) ?? fail('prekey_unknown');
  const bytes = boxOpen(e.box, prekey.privateKey, DOMAINS.pair, ctx);
  const value = readInner(bytes, ['v', 'key', 'pk', 'access', 'name', 'mac']);
  const publicKey = unb64(value.pk, 65, 'inner_invalid');
  if (!equal(phoneIdOf(publicKey), e.phoneId)) fail('inner_mismatch');
  verify(e.sig, concat(ctx, hash(e.box)), publicKey, 'signature_invalid');
  const name = checkName(value.name);
  const key = unb64(value.key, 32, 'inner_invalid');
  const access = unb64(value.access, 32, 'inner_invalid');
  const mac = unb64(value.mac, 32, 'inner_invalid');
  if (!equal(mac, pairMac(secret, hostId, e.req, publicKey, access, key, name))) fail('pair_secret_invalid');
  return { phone: e.phone, req: e.reqId, publicKey, key, name, accessHash: accessHashOf(access), digest: b64(hash(bytes)) };
}

/** Six digits drawn by the machine, sent encrypted to the phone, never shown on the page. */
export const newDigits = (): string => String(randomBelow(1_000_000)).padStart(6, '0');
export const digitsMatch = (expected: string, given: unknown): boolean =>
  typeof given === 'string' && /^\d{6}$/.test(given) && equal(utf8(expected), utf8(given));

// ---- Streamed response ------------------------------------------------------------

const SALT = 32;
const u32 = (n: number): Bytes => new Uint8Array([n >>> 24, n >>> 16, n >>> 8, n]);

/** A fresh key for each response, even if the request is replayed: the salt changes. */
const responseKey = (key: Uint8Array, salt: Uint8Array, hostId: Uint8Array, phoneId: Uint8Array, req: Uint8Array): Bytes =>
  streamKey(key, salt, tagged(DOMAINS.response, hostId, phoneId, req));

/** 11-byte counter, then 1 for the last piece: no swapping, cutting or appending possible. */
function frameNonce(index: number, last: boolean): Bytes {
  const nonce = new Uint8Array(12);
  new DataView(nonce.buffer).setUint32(7, index);
  nonce[11] = last ? 1 : 0;
  return nonce;
}

export interface ResponseWriter {
  head(value: unknown): Bytes;
  data(bytes: Uint8Array): Bytes;
  end(): Bytes;
}

/** Each call returns bytes to send. `end` is mandatory: without it, the response counts as cut off. */
export function responseWriter(
  { key, hostId, phone, req }: { key: Uint8Array; hostId: Uint8Array; phone: string; req: string },
): ResponseWriter {
  const salt = random(SALT);
  const secret = responseKey(key, salt, hostId, unb64(phone, 32), unb64(req, 16));
  let index = 0;
  let ended = false;
  const push = (bytes: Uint8Array, last: boolean): Bytes => {
    if (ended) fail('response_ended');
    if (index >= 0xffffffff) fail('response_too_long');
    const sealed = gcmSeal(secret, frameNonce(index, last), bytes);
    return index++ ? concat(u32(sealed.length), sealed) : concat(salt, u32(sealed.length), sealed);
  };
  return {
    head: (value) => (index ? fail('response_started') : push(utf8(JSON.stringify(value)), false)),
    data(bytes) {
      if (!index) fail('response_not_started');
      const parts: Bytes[] = [];
      for (let at = 0; at < bytes.length; at += LIMITS.frame) parts.push(push(bytes.subarray(at, at + LIMITS.frame), false));
      return concat(...parts);
    },
    end() {
      if (!index) fail('response_not_started');
      const out = push(new Uint8Array(0), true);
      ended = true;
      return out;
    },
  };
}

export type ResponsePart = { head: unknown } | { data: Bytes };

export interface ResponseReader {
  push(chunk: Uint8Array): ResponsePart[];
  finish(): void;
}

/** Reads as data arrives, however the network splits it. `finish` throws if the end was not received. */
export function responseReader(
  { key, hostId, phone, req }: { key: Uint8Array; hostId: Uint8Array; phone: Uint8Array; req: Uint8Array },
): ResponseReader {
  let pending = new Uint8Array(0);
  let secret: Bytes | null = null;
  let index = 0;
  let ended = false;
  return {
    push(chunk) {
      const out: ResponsePart[] = [];
      pending = concat(pending, chunk);
      for (;;) {
        if (ended) {
          if (pending.length) fail('response_invalid');
          break;
        }
        if (!secret) {
          if (pending.length < SALT) break;
          secret = responseKey(key, pending.subarray(0, SALT), hostId, phone, req);
          pending = pending.slice(SALT);
        }
        if (pending.length < 4) break;
        const size = new DataView(pending.buffer, pending.byteOffset).getUint32(0);
        if (size < TAG || size > LIMITS.frame + TAG) fail('response_invalid');
        if (pending.length < 4 + size) break;
        // Only the last piece is empty: its size is enough to know which nonce to expect.
        const last = size === TAG;
        const plain = gcmOpen(secret, frameNonce(index, last), pending.subarray(4, 4 + size), undefined, 'response_invalid');
        pending = pending.slice(4 + size);
        if (last) {
          if (!index) fail('response_invalid');
          ended = true;
        } else if (!index) {
          let head: unknown;
          try {
            head = JSON.parse(text(plain));
          } catch {
            fail('response_invalid');
          }
          out.push({ head });
        } else out.push({ data: plain });
        index++;
      }
      return out;
    },
    finish() {
      if (!ended) fail('response_truncated');
    },
  };
}

// ---- Machine login to the relay ------------------------------------------------------

const originHash = (origin: string): Bytes => hash(utf8(new URL(origin).origin));

export interface Login {
  hk: string;
  sig: string;
}

/** The relay address is signed: a relay cannot reuse the answer elsewhere. */
export const signLogin = (host: SigningKey, relay: string, challenge: Uint8Array): Login => ({
  hk: b64(host.publicKey),
  sig: b64(sign(tagged(DOMAINS.login, hostIdOf(host.publicKey), originHash(relay), challenge), host.privateKey)),
});

/** What to verify to accept a machine. Separate for relays that have their own ECDSA (WebCrypto). */
export function readLogin(login: unknown, relay: string, challenge: Uint8Array) {
  const { hk, sig } = fieldsOf(login);
  const publicKey = unb64(hk, 65, 'login_invalid');
  const id = hostIdOf(publicKey);
  return {
    id: b64(id), publicKey, signature: unb64(sig, 64, 'login_invalid'),
    message: tagged(DOMAINS.login, id, originHash(relay), challenge),
  };
}

/** Relay side. Returns the machine's identifier, derived from its key and never declared by it. */
export function openLogin(login: unknown, relay: string, challenge: Uint8Array): string {
  const { id, publicKey, signature, message } = readLogin(login, relay, challenge);
  verify(signature, message, publicKey, 'login_invalid');
  return id;
}
