/**
 * Bridge between the relay and the local Timon daemon. It knows nothing of
 * Timon: everything is handed to it (see `../index.ts`).
 *
 * The security model is the loopback call: whatever a phone asks is sent to
 * the daemon on 127.0.0.1 with the phone's OWN token. This package adds no
 * right of its own, it only refuses more (`ROUTES`, `writeAllowed`).
 *
 * The relay is not trusted. It cannot read or forge a request (see
 * `../protocol/`), and what it sends is bounded here: size of each answer,
 * number of requests at once, memory kept against replays.
 */
import http from 'node:http';
import type { IncomingMessage } from 'node:http';
import { fileRequest, validAgent, validPath } from './files.js';
import { mobileRead, mobileWrite } from './mobile.js';
import { PREFIX, terminals } from './terminal.js';
import {
  HostGuard, ProtocolError, accessHashOf, b64, digitsMatch, encodeQr, hostIdOf, newDigits, newIdentity, openCall,
  openPairing, pairAccessOf, responseWriter, signLogin, unb64,
} from '../protocol/index.js';
import type { Bytes, OpenedCall, OpenedPairing, Outcome, ResponseWriter, SigningKey, Turn } from '../protocol/index.js';
import { hash, newAgreementKey, random, utf8 } from '../protocol/bytes.js';
import { MAX_KEPT_BODY } from '../protocol/guard.js';

const MIN = 60_000;
export const TIME = {
  scan: 5 * MIN, confirm: 3 * MIN, firstUse: 2 * MIN, idle: 30 * 24 * 60 * MIN,
  keepAlive: 20_000, daemon: 120_000, renew: 5 * MIN, renewNow: MIN, relogin: 15_000,
  // The relay answers a poll within 25 s: beyond `poll`, the connection died without saying so (sleep, network change).
  request: 20_000, poll: 45_000, retry: 15_000,
  // Longer without serving the relay (switched off, computer shut down), and the phones were not the silent ones.
  away: 2 * 60 * MIN,
};
const MAX_RESPONSE = 32 * 1024 * 1024;
const MAX_PIECE = 512 * 1024;
const MAX_POST = 900 * 1024; // the relay refuses more than 1 MiB per call
const MAX_PHONES = 20;
/** Requests answered at once: the relay's own limit, held here too because the relay is not trusted. */
export const MAX_JOBS = 16;
/** The largest envelope the relay accepts from a phone. */
export const MAX_ENVELOPE = 17 * 1024 * 1024;
/** Everything else the relay says: a challenge, a session, an error code. */
const MAX_NOTE = 64 * 1024;

const ID = '[A-Za-z0-9._%:-]{1,200}';
const threadAction = /^\/api\/missions\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,199}\/(?:archive|unarchive|pin|unpin|purge)$/;
const RELAYED: ReadonlyArray<readonly [method: string, path: string]> = [
  // Reading
  ['GET', '/api/auth/me'],
  ['GET', '/api/agents'],
  ['GET', '/api/webui-access'],
  ['GET', '/api/ui-documents/[a-fA-F0-9-]{36}/document'],
  ['GET', '/api/agents/active'],
  ['GET', '/api/missions'],
  ['GET', '/api/missions/find'],
  ['GET', `/api/missions/${ID}`],
  ['GET', `/api/missions/${ID}/stream`],
  ['GET', `/api/missions/${ID}/permission-mode`],
  ['GET', `/api/missions/${ID}/media/${ID}`],
  ['GET', `/api/uploads/(avatars|projects|backends)/${ID}`],
  ['GET', '/api/permissions'],
  ['GET', '/api/terminal/web/proposals'],
  ['GET', '/api/layout/proposals'],
  ['GET', '/api/notifications'],
  ['GET', '/api/backends/catalog'],
  ['GET', '/api/usage'],
  ['GET', '/api/tasks'],
  ['GET', `/api/tasks/${ID}`],
  ['GET', '/api/project-todo'],
  ['GET', '/api/plugins/timon-remote-phone/kanban/status'],
  ['POST', '/api/project-todo'],
  ['GET', '/api/project-todo/[1-9][0-9]{0,15}/attachments'],
  ['POST', '/api/project-todo/[1-9][0-9]{0,15}/attachments'],
  ['PATCH', '/api/project-todo/[1-9][0-9]{0,15}'],
  ['POST', '/api/project-todo/[1-9][0-9]{0,15}/handoff'],
  ['POST', '/api/tasks/[A-Za-z0-9_-]{1,255}/retry'],
  ['GET', '/api/skills'],
  // Timon update: Timon checks the account's permissions and the signature of the version.
  ['GET', '/api/updates'],
  ['GET', '/api/updates/(remote|missions)'],
  ['POST', '/api/updates/check'],
  ['POST', '/api/updates/remote/(download|cancel|install|apply)'],
  ['GET', '/api/prefs/dismissed-notices'],
  ['POST', '/api/prefs/dismissed-notices'],
  // Name of this computer.
  ['GET', '/api/plugins/timon-remote-phone/machine'],
  // Dictation on this computer.
  ['GET', '/api/plugins/timon-remote-phone/voice/status'],
  ['POST', '/api/plugins/timon-remote-phone/voice/transcribe'],
  // Live calls held by Timon: status, open, follow, hang up.
  ['GET', '/api/plugins/timon-remote-phone/voice/calls/(status|[a-f0-9-]{36})'],
  ['POST', '/api/plugins/timon-remote-phone/voice/calls(/[a-f0-9-]{36}/end)?'],
  ['GET', '/api/plugins/timon-remote-phone/push/status'],
  ['POST', '/api/plugins/timon-remote-phone/push/(devices|devices/remove|test)'],
  // Conversation
  ['POST', '/api/missions'],
  ['POST', `/api/agents/${ID}/send`],
  ['POST', `/api/missions/${ID}/(steer|interrupt|model|reasoning-effort|permission-mode)`],
  // Answers to agents' requests
  ['POST', `/api/missions/${ID}/fence-grants/${ID}`],
  ['POST', `/api/permissions/${ID}/resolve`],
  ['POST', `/api/terminal/web/proposals/${ID}/(resolve|done)`],
  ['POST', `/api/layout/proposals/${ID}/resolve`],
  ['POST', `/api/secrets/requests/${ID}/(provide|refuse)`],
  ['POST', `/api/elicitations/${ID}/answer`],
  ['POST', '/api/ui-documents/[a-fA-F0-9-]{36}/reply'],
  ['POST', `/api/ui-documents/${ID}/dismiss`],
  ['POST', '/api/setup/main-agent/avatar'],
  // An agent's settings, as in the app
  ['PATCH', `/api/agents/${ID}/config`],
];
/** Routes a phone can reach. Everything else is refused: plugins, secrets, configuration, accounts, terminal, codes… */
export const ROUTES: ReadonlyArray<readonly [method: string, path: RegExp]> =
  RELAYED.map(([method, path]) => [method, new RegExp(`^${path}$`)] as const);

const DOCUMENT = /\.(pdf|png|jpe?g|gif|webp|heic|heif|avif|bmp|ico|tiff?|apng|jfif|svg|html?|txt|md|markdown|csv|tsv|json|jsonc|xml|ya?ml|css|docx?|xlsx?|pptx?|odt|ods|odp|rtf|epub|pages|numbers|key|zip|7z|tar|gz|rar|tgz|bz2|xz|jar|mp3|wav|m4a|ogg|flac|aac|opus|aiff|mp4|mov|webm|m4v|ogv|ics|vcf)$/i;

function agentDocument(url: string): boolean {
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

const bareOf = (path: string): string => path.split('?')[0] ?? '';

/** @param device the phone's own device in Timon, the only one it may revoke. */
export function isAllowed(method: string, path: string, device?: string): boolean {
  if (method === 'GET' && (agentDocument(path) || fileRequest(path))) return true;
  if (method === 'GET' && mobileRead(path)) return true;
  if (method === 'POST' && mobileWrite(path)) return true;
  if (method === 'POST' && threadAction.test(path)) return true;
  const bare = bareOf(path);
  if (method === 'DELETE') return device !== undefined && bare === `/api/devices/${device}`;
  return ROUTES.some(([m, re]) => m === method && re.test(bare));
}

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields => value !== null && typeof value === 'object' && !Array.isArray(value);
const onlyKeys = (value: unknown, keys: readonly string[]): value is Fields =>
  isObject(value) && Object.keys(value).every((k) => keys.includes(k));
const releaseVersion = (v: unknown): boolean =>
  typeof v === 'string' && v.length <= 32 && /^\d+\.\d+\.\d+(?:-rc\.\d+)?$/.test(v);
const empty = (value: unknown): boolean => onlyKeys(value, []);
const updateTarget = (value: unknown): boolean => onlyKeys(value, ['version', 'force']) && releaseVersion(value.version) &&
  (value.force === undefined || typeof value.force === 'boolean');
// Same shape as Timon's DISMISSED_NOTICE_KEY_RE (`<plugin>:<card>`).
const noticeKey = (value: unknown): boolean => onlyKeys(value, ['id']) && typeof value.id === 'string' &&
  /^[A-Za-z0-9@][A-Za-z0-9@/._:-]{0,199}$/.test(value.id);
/** Writes of the Timon update: an exact body, never a query in the address. */
const UPDATE_WRITES: ReadonlyMap<string, (body: unknown) => boolean> = new Map([
  ['/api/updates/check', empty],
  ['/api/updates/remote/download', empty],
  ['/api/updates/remote/cancel', empty],
  ['/api/updates/remote/install', updateTarget],
  ['/api/updates/remote/apply', updateTarget],
  ['/api/prefs/dismissed-notices', noticeKey],
]);

const parse = (bytes: Uint8Array): unknown => JSON.parse(Buffer.from(bytes).toString('utf8'));
function jsonBody(body: Uint8Array | null | undefined): unknown {
  try {
    return parse(body ?? new Uint8Array(0));
  } catch {
    return undefined;
  }
}

/** A phone cannot write extension fields, change the author, or reassign a task by retrying it. */
export function writeAllowed({ method, path, body }: { method: string; path: string; body?: Uint8Array | null }): boolean {
  // Thread actions require an empty object, including permanent deletion.
  if (method === 'POST' && threadAction.test(path)) {
    return /^\s*\{\s*\}\s*$/.test(Buffer.from(body ?? []).toString('utf8'));
  }
  if (method === 'GET') return true;
  const update = UPDATE_WRITES.get(bareOf(path));
  if (update) return method === 'POST' && !path.includes('?') && update(jsonBody(body));
  if (!/^\/api\/(tasks|project-todo)\b/.test(path)) return true;
  if (path.includes('?')) return false;
  const value = jsonBody(body);
  if (!isObject(value)) return false;
  const keys = Object.keys(value);
  if (path.endsWith('/attachments')) {
    return method === 'POST' && keys.length === 2 &&
      typeof value.name === 'string' && value.name.trim().length > 0 && value.name.length <= 255 &&
      typeof value.data === 'string' && value.data.length > 0;
  }
  if (path.endsWith('/retry') || path.endsWith('/handoff')) return keys.length === 0;
  return keys.every((k) => ['text', 'notes', 'project', 'urgency', 'progress'].includes(k)
    || (method === 'PATCH' && k === 'status' && (value.status === 'open' || value.status === 'done')));
}

/**
 * Never carries the network diagnostic (addresses, accounts, other Serve
 * services): the phone receives only the HTTPS origin of Timon's interface.
 */
export function webDestination(info: unknown): { webOrigin: string | null } {
  const top = isObject(info) ? info : {};
  const app = isObject(top.app) ? top.app : {};
  const ts = isObject(top.tailscale) ? top.tailscale : {};
  const daemonInfo = isObject(top.security) && isObject(top.security.daemon) ? top.security.daemon : {};
  if (ts.state === 'Running' && Array.isArray(ts.serve)) {
    const dns = String(ts.dnsName).toLowerCase().replace(/\.$/, '');
    const services: unknown[] = ts.serve;
    for (const service of services) {
      if (!isObject(service)) continue;
      const host = String(service.host);
      const match = /^([a-z0-9.-]+\.ts\.net)(?::([0-9]{1,5}))?$/i.exec(host);
      const proxy = /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):([0-9]+)\/?$/i.exec(String(service.target));
      if (match?.[1]?.toLowerCase() !== dns || !proxy) continue;
      const port = Number(proxy[1]);
      if (port === app.port || (app.servedByDaemon && port === daemonInfo.port)) return { webOrigin: 'https://' + host };
    }
  }
  const publicUrl = app.publicUrl;
  return { webOrigin: typeof publicUrl === 'string' && /^https:\/\/[a-z0-9.-]+(:[0-9]{1,5})?\/?$/i.test(publicUrl) ? publicUrl : null };
}

const jsonBytes = (value: unknown): Bytes => utf8(JSON.stringify(value));
const tokenHash = (token: string): string => b64(hash(utf8(token)));

// ---- What is kept -------------------------------------------------------------------

/** Small persistent values (`ctx.storage.kv`). */
export interface Store {
  get(key: string): unknown;
  set(key: string, value: unknown): unknown;
}

/** Values sealed by Timon's vault (`ctx.storage.secrets`). Reading throws when the vault cannot open one. */
export interface Secrets {
  get(name: string): Promise<string | undefined>;
  set(name: string, value: string): Promise<void>;
  delete(name: string): Promise<void>;
}

/** A connected phone, as the page shows it. */
export interface Phone {
  id: string;
  name: string;
  /** Its device in Timon, which holds its rights. */
  device: string;
  created: number;
  seen: number;
  confirmed: boolean;
  terminal: boolean;
  /** Account of the person who connected it. `null`: connected before this was recorded. */
  owner: string | null;
  /** Address of the relay it was paired through, the only one it knows. */
  relay: string | null;
}

interface PhoneRecord extends Phone {
  /** Time since `seen` when nothing served the relay: the phone could not have called. */
  away: number;
  pk: string;
  access: string;
  tokenHash: string;
  /** Held in memory only, until the first request proves the phone received it. */
  token?: string | null;
  timer?: NodeJS.Timeout | null;
  changing?: boolean;
}

/** A saved phone, or `null` when the row could not work: every request of such a phone would fail. */
function readPhone(row: unknown): PhoneRecord | null {
  if (!isObject(row) || row.confirmed !== true) return null;
  const { id, name, device, pk, access, tokenHash: fingerprint, created, seen, away, terminal, owner, relay } = row;
  if (typeof id !== 'string' || typeof name !== 'string' || typeof device !== 'string' || typeof pk !== 'string' ||
      typeof access !== 'string' || typeof fingerprint !== 'string') return null;
  return {
    id, pk, access, name, device, tokenHash: fingerprint,
    created: typeof created === 'number' ? created : 0,
    seen: typeof seen === 'number' ? seen : 0,
    away: typeof away === 'number' ? away : 0,
    confirmed: true,
    terminal: terminal === true,
    owner: typeof owner === 'string' ? owner : null,
    relay: typeof relay === 'string' ? relay : null,
  };
}

// ---- Machine identity, sealed by the vault ------------------------------------------

/** One name per identity: an identity set aside keeps its own sealed key, and a new one never overwrites it. */
const identitySecret = (pk: string): string => `identity.${b64(hostIdOf(unb64(pk, 65)))}`;
const publicKeyIn = (saved: unknown): string | null => (isObject(saved) && typeof saved.pk === 'string' ? saved.pk : null);
const refusal = (code: string, cause: unknown): ProtocolError => Object.assign(new ProtocolError(code), { cause });

/** Sets the unreadable identity and its phones aside, for a new one to be created. Only on the person's request. */
export async function setIdentityAside(store: Store, secrets: Secrets): Promise<void> {
  const saved = await store.get('identity');
  if (saved) {
    // One identity is kept aside, the latest: the key of the one it replaces would stay in the vault for ever.
    const older = publicKeyIn(await store.get('identityAside'));
    if (older && older !== publicKeyIn(saved)) {
      try {
        await secrets.delete(identitySecret(older));
      } catch { /* A key left behind opens nothing any more: no reason to refuse a new start. */ }
    }
    await store.set('identityAside', saved);
  }
  await store.set('enabledOrigin', '');
  await store.set('phones', []);
  await store.set('identity', null);
}

/**
 * Creates the identity on first launch: private key in the vault, public key in the store.
 * `identity_unreadable`: it exists but the vault does not open it. An error, never a silent replacement:
 * the phones already connected trust that identity only.
 * `setup_required`: there is none yet and the vault cannot keep one.
 */
export async function loadIdentity(store: Store, secrets: Secrets): Promise<SigningKey> {
  const saved = await store.get('identity');
  if (saved) {
    try {
      const pk = publicKeyIn(saved);
      if (!pk) throw new Error('no public key');
      const scalar = await secrets.get(identitySecret(pk));
      if (scalar === undefined) throw new Error('no private key in the vault');
      const identity = newIdentity(unb64(scalar, 32));
      if (b64(identity.publicKey) !== pk) throw new Error('the two keys do not match');
      return identity;
    } catch (e) {
      throw refusal('identity_unreadable', e);
    }
  }
  const { publicKey, privateKey } = newAgreementKey();
  const pk = b64(publicKey);
  try {
    // The vault first: a public key whose private key was never kept would be an identity nobody can read.
    await secrets.set(identitySecret(pk), b64(privateKey));
    await store.set('identity', { v: 2, pk });
  } catch (e) {
    throw refusal('setup_required', e);
  }
  return newIdentity(privateKey);
}

// ---- Relay answers ---------------------------------------------------------------------

/** What is worth knowing of a failure, whoever threw it. */
function faultOf(e: unknown): { message: string; name: string; code?: string; status?: number; cause?: string } {
  const f = e !== null && typeof e === 'object' ? (e as { message?: unknown; name?: unknown; code?: unknown; status?: unknown; cause?: unknown }) : {};
  const cause = isObject(f.cause) ? f.cause.code : undefined;
  return {
    message: typeof f.message === 'string' ? f.message : String(e),
    name: typeof f.name === 'string' ? f.name : '',
    code: typeof f.code === 'string' ? f.code : undefined,
    status: typeof f.status === 'number' ? f.status : undefined,
    cause: typeof cause === 'string' ? cause : undefined,
  };
}
const reasonOf = (e: unknown): string => faultOf(e).code ?? faultOf(e).message;

/** Why Timon's network guard turned an address down. Its errors carry words only. */
function guardProblem(error: unknown): 'unknown' | 'private' | null {
  if (!(error instanceof Error) || error.name !== 'DestinationRefusedError') return null;
  return error.message.endsWith('does not resolve') ? 'unknown' : 'private';
}

/** Reads an answer of the relay, stopping as soon as it passes the limit, whatever `content-length` says. */
/** `onPart`: each time something arrives, so that a slow download is not taken for a dead one. */
async function readCapped(response: Response, max: number, onPart?: () => void): Promise<Buffer> {
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts);
    if ((size += value.length) > max) {
      reader.cancel().catch(() => {});
      throw new ProtocolError('relay_answer_too_large');
    }
    parts.push(value);
    onPart?.();
  }
}
const readNote = async (response: Response): Promise<Fields> => {
  const value = parse(await readCapped(response, MAX_NOTE));
  return isObject(value) ? value : {};
};
/** An answer whose content does not matter: read anyway, so that its connection serves again. */
const drain = (response: Response): void => {
  readCapped(response, MAX_NOTE).catch(() => {});
};

// ---- Terminal --------------------------------------------------------------------------

/** Only the session of the request is sent to Timon's local loopback. `web`: `token` is a browser's cookie. */
export function terminalAdapter(port: number, web = false) {
  return terminals(port, async (method: string, path: string, token: string, content?: unknown): Promise<unknown> => {
    const json = content ? { type: 'application/json', body: jsonBytes(content) } : {};
    const reply = await daemon(port, { method, path, token: web ? undefined : token, ...json }, 8000, web ? token : undefined);
    const data = await whole(reply);
    const status = reply.statusCode ?? 502;
    if (status < 200 || status >= 300) throw Object.assign(new Error('terminal_refused'), { status });
    return parse(data);
  }, web ? (cookie: string) => ({ cookie }) : undefined);
}

// ---- Bridge ----------------------------------------------------------------------------

/** The address of a relay, or `null` when it cannot be one. `loopback`: tests only. */
export function relayOrigin(value: unknown, loopback = false): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim().replace(/\/$/, '');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:' && url.hostname === '127.0.0.1')) return null;
  // Same syntax as the phone and enough room for both 43-character strings in QR version 10.
  if (!/^[a-z0-9.-]+$/.test(url.hostname) || raw.toLowerCase() !== url.origin ||
      url.origin.length + '/connect#v=1&h=&s='.length + 86 > 213) return null;
  return url.origin;
}

export interface BridgeOptions {
  /** Outgoing calls, to the relay only. */
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  store: Store;
  secrets: Secrets;
  /** Address of the relay, as written in the settings. */
  relay: unknown;
  /** Port of the local daemon. */
  port: number;
  log?: { info(message: string): void; warn(message: string): void };
  /** Tests only: accepts a relay on this computer, over plain HTTP. */
  loopback?: boolean;
  time?: typeof TIME;
  /** A phone of `owner` lost its access: disconnected here or in Timon's devices, or unused for too long. */
  onForget?: (owner: string, device: string) => void;
}

export interface PairingState {
  step: string;
  /** Account of the person at the computer who opened it. */
  owner: string | null;
  name?: string | null;
  until?: number;
  /** Attempts left at the six digits. */
  left?: number;
}

export interface BridgeState {
  enabled: boolean;
  /** The identity of this computer is there and readable. */
  ready: boolean;
  relay: string | null;
  machine: string | null;
  connected: boolean;
  problem: string | null;
  /** Last time the relay answered. */
  since: number | null;
  /** Address access was turned on for, when it is no longer this one. */
  previous: string | null;
  phones: Phone[];
  pairing: PairingState;
}

export interface Bridge {
  /** Never throws because of the vault: see `problem`. */
  init(): Promise<void>;
  close(): void;
  state(): BridgeState;
  setEnabled(on: boolean): Promise<void>;
  /** Tries again at once, also after a stop caused by another machine. */
  retry(): void;
  /** `owner`: account of the person connecting a phone. One pairing at a time on this computer: a new one ends the other. */
  startPairing(owner: string): Promise<{ qr: string; until: number }>;
  checkDigits(digits: unknown): { ok: true } | { ok: false; left: number };
  /** `code`: native code created with the person's session. Redeeming it proves they are present. */
  finishPairing(code: unknown): Promise<{ ok: true }>;
  cancelPairing(): void;
  setTerminal(id: string, on: unknown, user: string | undefined, cookie: string | undefined): Promise<{ ok: true }>;
  forget(id: string): Promise<boolean>;
}

/** The first valid phone to answer the QR code. */
interface Claim {
  phone: string;
  digest: string;
  name: string;
  pk: Bytes;
  access: string;
  digits: string;
}

interface Attempt {
  secret: Bytes;
  owner: string;
  step: 'scan' | 'digits' | 'checked' | 'redeeming' | 'done';
  until: number;
  errors: number;
  claim: Claim | null;
  grant: { token: string; device: string } | null;
  listeners: Set<() => void>;
}

interface Job {
  id: string | null;
  kind: string | null;
}

/** Sends an answer to the relay. */
interface Replier {
  /** `gone`: the phone is no longer listening. */
  readonly state: { gone: boolean };
  send(bytes: Uint8Array, extra?: string): Promise<void>;
  /** Asks the relay whether the phone is still there, when nothing else is being sent. */
  probe(): void;
  /** Runs once, when the phone leaves. */
  whenGone(run: () => void): void;
  stop(): void;
}

export function createBridge({ fetch, store, secrets, relay, port, log = console, loopback = false, time = TIME, onForget }: BridgeOptions): Bridge {
  const origin = relayOrigin(relay, loopback);
  /** `null` until the vault has opened the identity: nothing connects without it. */
  let self: { identity: SigningKey; hostId: Bytes; machine: string; guard: HostGuard } | null = null;
  let enabled = false;
  let phones: PhoneRecord[] = [];
  let pairing: Attempt | null = null;
  let session: string | null = null;
  let until = 0;
  const live = new Set<Replier>(); // Requests being answered.
  let refusing = 0;
  let polling: AbortController | null = null;
  const waiting = new Set<() => void>(); // Replies waiting for a fresh session.
  let sent = '';
  let served = 0; // When the relay was last served, also before a restart.
  let keptServed = 0;
  let closed = false;
  let running: AbortController | null = null;
  const status: Pick<BridgeState, 'connected' | 'problem' | 'since' | 'previous'> =
    { connected: false, problem: null, since: null, previous: null };
  let nudge: (() => void) | null = null; // Ends the pause before the next attempt.

  function me() {
    if (!self) throw new ProtocolError(status.problem ?? 'setup_required');
    return self;
  }

  let pendingSave: Promise<unknown> = Promise.resolve();
  function save(): Promise<void> {
    const rows = phones.map(({ token, timer, changing, ...rest }) => rest);
    const saving = pendingSave.then(async () => { await store.set('phones', rows); });
    pendingSave = saving.catch(() => {});
    return saving;
  }

  const permissions = new WeakMap<PhoneRecord, symbol>();
  const terminal = terminalAdapter(port);
  // Only the desktop page, after checking the session and the owner.
  async function setTerminal(id: string, on: unknown, user: string | undefined, cookie: string | undefined): Promise<{ ok: true }> {
    const phone = phones.find((p) => p.id === id && p.confirmed);
    if (!phone || !user || !cookie || typeof on !== 'boolean') throw new ProtocolError('terminal_refused');
    const reply = await daemon(port, { method: 'GET', path: '/api/devices' }, 8000, cookie);
    const body = await whole(reply);
    const answer = reply.statusCode === 200 ? parse(body) : null;
    const devices: unknown[] = isObject(answer) && Array.isArray(answer.devices) ? answer.devices : [];
    const device = devices.filter(isObject).find((d) => d.id === phone.device);
    if (!device || device.user_id !== user || device.status !== 'active' || !phones.includes(phone)) {
      throw new ProtocolError('terminal_refused');
    }
    if (phone.changing) throw new ProtocolError('terminal_refused');
    // A reactivation cannot bring back a request from the previous permission.
    permissions.set(phone, Symbol('permission'));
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

  async function call(path: string, init: RequestInit = {}, signal?: AbortSignal): Promise<Response> {
    const headers = new Headers(init.headers);
    if (session) headers.set('authorization', `Bearer ${session}`);
    return fetch(`${origin}/v1/host/${me().machine}/${path}`, {
      ...init, redirect: 'error', signal, headers: Object.fromEntries(headers),
    });
  }
  async function must(response: Response, code: string): Promise<Response> {
    if (response.ok) return response;
    const { error } = await readNote(response).catch((): Fields => ({}));
    // The relay's own words reach the log: a short code, or nothing of it.
    const reason = typeof error === 'string' && /^[a-z0-9_]{1,64}$/.test(error) ? error : `${code}_${response.status}`;
    throw Object.assign(new Error(reason), { status: response.status });
  }
  const post = (value: unknown): RequestInit =>
    ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });

  // ---- Relay connection ----

  async function login(stop: AbortSignal): Promise<void> {
    const signal = AbortSignal.any([stop, AbortSignal.timeout(time.request)]);
    const former = session;
    session = null;
    sent = '';
    let challenge: unknown;
    try {
      ({ challenge } = await readNote(await must(await call('challenge', { method: 'POST' }, signal), 'challenge')));
    } catch (e) {
      // A busy relay refuses a renewal, not the session in use: it serves until it ends.
      if (former && Date.now() < until && faultOf(e).status === 429) { session = former; wake(); }
      throw e;
    }
    const answer = signLogin(me().identity, origin ?? '', unb64(challenge, 32));
    const opened = await readNote(await must(await call('session', post({ ...answer, challenge }), signal), 'login'));
    if (typeof opened.session !== 'string') throw new Error('session_missing');
    const seconds = typeof opened.seconds === 'number' && Number.isFinite(opened.seconds) && opened.seconds > 0 ? opened.seconds : 3600;
    until = Date.now() + seconds * 1000;
    session = opened.session;
    wake();
  }
  function wake(): void {
    for (const done of [...waiting]) done();
  }

  // The relay closes pending requests at login. Renew between requests when possible,
  // leaving at least one full long poll before expiry even while busy.
  const renewDue = (): boolean => Date.now() >= until - (live.size ? time.renewNow : time.renew);

  // Interrupt a pending poll on a 401 and wait for the loop to log in again.
  function renewed(used: string | null): Promise<void> {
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

  /**
   * Gives the relay the ephemeral key and the accepted fingerprints, only if they have changed.
   * One send at a time: over the Internet, two simultaneous sends can arrive out of order.
   */
  let syncing: Promise<unknown> = Promise.resolve();
  function sync(signal?: AbortSignal): Promise<void> {
    const mine = syncing.then(() => push(signal));
    syncing = mine.catch(() => {});
    return mine;
  }
  async function push(signal?: AbortSignal): Promise<void> {
    if (!session) return;
    const state = JSON.stringify({
      prekey: me().guard.record(),
      phones: phones.map((p) => p.access),
      pair: pairing ? b64(accessHashOf(pairAccessOf(pairing.secret))) : null,
    });
    if (state === sent) return;
    const at = session;
    drain(await must(await call('state', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: state }, signal), 'state'));
    if (session === at) sent = state;
  }

  async function loop(signal: AbortSignal): Promise<void> {
    let wait = 1000;
    while (!signal.aborted) {
      let mine: AbortController | null = null;
      try {
        if (!session || renewDue()) await login(signal).catch((e: unknown) => { if (!session) throw e; });
        await serve();
        await expire();
        await sync(AbortSignal.any([signal, AbortSignal.timeout(time.request)]));
        // The relay has recognised us: no need to wait for the first request to report it.
        status.connected = true;
        status.problem = null;
        status.since = Date.now();
        if (!session) continue; // A reply just invalidated the session.
        mine = polling = new AbortController();
        const silent = new AbortController();
        const giveUp = (): void => silent.abort(new Error('poll_silent'));
        let timer = setTimeout(giveUp, time.poll);
        try {
          const answer = await call('next', {}, AbortSignal.any([signal, mine.signal, silent.signal]));
          polling = null; // A delivered job must finish reading its body.
          const response = await must(answer, 'next');
          wait = 1000;
          if (response.status === 204) continue;
          const job: Job = { id: response.headers.get('x-job'), kind: response.headers.get('x-kind') };
          if (live.size >= MAX_JOBS) {
            turnAway(job, response, signal);
            continue;
          }
          // The connection may also die in the middle of the envelope, without saying so.
          const envelope = await readCapped(response, MAX_ENVELOPE, () => { clearTimeout(timer); timer = setTimeout(giveUp, time.poll); });
          handle(job, envelope, signal)
            .catch((e: unknown) => log.warn(`[relay] request dropped: ${reasonOf(e)}`));
        } finally {
          clearTimeout(timer);
        }
      } catch (e) {
        if (signal.aborted) return;
        const fault = faultOf(e);
        if (fault.message === 'poll_replaced' || mine?.signal.aborted) continue;
        status.connected = false;
        status.problem = ['host_replaced', 'host_not_allowed', 'login_invalid'].includes(fault.message)
          ? fault.message : fault.name === 'PluginPolicyError' ? 'relay_denied'
          // Address unknown to this computer: a brand-new workers.dev subdomain, while DNS catches up.
          : fault.code === 'ENOTFOUND' || fault.cause === 'ENOTFOUND' || guardProblem(e) === 'unknown' ? 'relay_dns'
            : guardProblem(e) === 'private' ? 'relay_private' : 'relay_unreachable';
        // Another machine uses the same identity: retrying would make them cut each other off.
        if (fault.message === 'host_replaced') return log.warn('[relay] another machine uses this identity: stopping');
        if (fault.status === 401) session = null; // session expired or relay restarted: reconnect
        if (wait === 1000 && fault.message !== 'session_required') log.warn(`[relay] connection lost: ${fault.message}`);
        await new Promise<void>((resolve) => {
          const finish = () => {
            clearTimeout(timer);
            signal.removeEventListener('abort', finish);
            nudge = null;
            resolve();
          };
          const timer = setTimeout(finish, wait * (0.5 + Math.random() / 2));
          signal.addEventListener('abort', finish, { once: true });
          nudge = finish;
        });
        // An outage ends without notice: come back soon. A refusal does not change by insisting.
        wait = Math.min(wait * 2, ['host_not_allowed', 'login_invalid'].includes(status.problem) ? MIN : time.retry);
      } finally {
        if (polling === mine) polling = null;
      }
    }
  }

  function start(): void {
    if (closed || running || !enabled || !self) return;
    const mine = running = new AbortController();
    session = null;
    void loop(mine.signal).finally(() => {
      if (running !== mine) return;
      running = null;
      status.connected = false;
    });
  }
  function stop(): void {
    terminal.stop();
    running?.abort();
    running = null;
    session = null;
    status.connected = false;
    wake();
  }

  // ---- Requests ----

  /**
   * Sends in order, one call at a time. What piles up goes together: a short response
   * costs only one relay call.
   */
  function replier(job: Job, signal: AbortSignal): Replier {
    const state = { gone: false };
    let left: (() => void) | null = null;
    let n = 0;
    let queue: Uint8Array[] = [];
    let size = 0;
    let query = '';
    let pumping: Promise<void> | null = null;
    const leave = (): void => {
      state.gone = true;
      queue = [];
      left?.();
      left = null;
    };
    const deliver = async (body: Buffer<ArrayBuffer>, extra: string): Promise<void> => {
      const mine = n++;
      let relogged = false;
      for (let attempt = 0; ;) {
        const used = session;
        const r = await call(`reply/${job.id}?n=${mine}${extra}`, { method: 'POST', body }, signal).catch(() => null);
        if (r) drain(r);
        if (r?.ok) return;
        // Retry this chunk once after expiry or replacement by our own new session.
        if (!relogged && r && (r.status === 401 || (r.status === 409 && used !== session))) {
          relogged = true;
          await renewed(used);
          if (signal.aborted) return leave();
          continue;
        }
        if (++attempt === 3 || (r && r.status < 500)) return leave();
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    };
    const pump = async (): Promise<void> => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      while ((queue.length || query) && !state.gone) {
        const parts: Uint8Array[] = [];
        let taken = 0;
        for (let next = queue[0]; next && (!parts.length || taken + next.length <= MAX_POST); next = queue[0]) {
          taken += next.length;
          parts.push(next);
          queue.shift();
        }
        size -= taken;
        const extra = queue.length ? '' : query;
        if (extra) query = '';
        await deliver(Buffer.concat(parts), extra);
      }
      pumping = null;
    };
    const send = (bytes: Uint8Array, extra = ''): Promise<void> => {
      if (state.gone) return Promise.resolve();
      let at = 0;
      do {
        queue.push(bytes.subarray(at, at + MAX_POST));
        at += MAX_POST;
      } while (at < bytes.length);
      size += bytes.length;
      query ||= extra;
      pumping ??= pump();
      // Wait only at the end, or when the phone reads slower than Timon writes.
      return extra || size > MAX_PIECE ? pumping : Promise.resolve();
    };
    const probe = (): void => {
      if (!pumping && n) void send(new Uint8Array(0));
    };
    const beat = setInterval(probe, time.keepAlive);
    return {
      state, send, probe,
      whenGone(run) {
        if (state.gone) run();
        else left = run;
      },
      stop: () => clearInterval(beat),
    };
  }

  /**
   * Every place is taken. `reject` promises the phone that nothing was done: it asks again once, by itself.
   * Meanwhile the relay says which phones have left, so that the answers nobody reads give their place back.
   */
  function turnAway(job: Job, response: Response, signal: AbortSignal): void {
    for (const other of live) other.probe();
    response.body?.cancel().catch(() => {});
    if (refusing >= MAX_JOBS) return; // The relay ignores its own limit: it gets no answer either.
    refusing++;
    const out = replier(job, signal);
    void out.send(new Uint8Array(0), '&end=1&reject=1').finally(() => {
      refusing--;
      out.stop();
    });
  }

  async function handle(job: Job, bytes: Uint8Array, signal: AbortSignal): Promise<void> {
    const out = replier(job, signal);
    live.add(out);
    try {
      const { hostId, guard } = me();
      let opened: OpenedPairing | OpenedCall;
      let answer: (writer: ResponseWriter) => Promise<void>;
      try {
        const envelope = jsonBody(bytes);
        if (envelope === undefined) throw new ProtocolError('envelope_invalid');
        const keys = { hostId, prekeys: guard.prekeys() };
        if (job.kind === 'pair') {
          const asked = opened = openPairing(envelope, { ...keys, secret: pairing?.secret ?? random(32) });
          answer = (writer) => answerPairing(asked, writer, out);
        } else {
          const asked = opened = openCall(envelope, { ...keys, phones: new Map(phones.map((p) => [p.id, { publicKey: unb64(p.pk) }])) });
          answer = (writer) => answerCall(asked, writer, out);
        }
      } catch (e) {
        // Nothing to encrypt for an unknown sender: the phone will only learn it was refused.
        await out.send(new Uint8Array(0), '&end=1&reject=1');
        throw e;
      }
      const writer = responseWriter({ key: opened.key, hostId, phone: opened.phone, req: opened.req });
      try {
        await answer(writer);
      } catch (e) {
        // Close without the last encrypted piece: the phone sees a cut-off response at once.
        await out.send(new Uint8Array(0), '&end=1');
        throw e;
      }
      await out.send(writer.end(), '&end=1');
    } finally {
      live.delete(out);
      out.stop();
    }
  }

  async function answerCall(request: OpenedCall, writer: ResponseWriter, out: Replier): Promise<void> {
    const phone = phones.find((p) => p.id === request.phone);
    const refuse = async (code: number, error: string): Promise<void> => {
      await out.send(writer.head({ status: code, type: 'application/json' }));
      await out.send(writer.data(jsonBytes({ error })));
    };
    let turn: Turn;
    try {
      turn = me().guard.begin(request);
    } catch (e) {
      return refuse(409, reasonOf(e));
    }
    if (turn.action === 'wait') return refuse(409, 'in_progress');
    const terminalCall = request.path.startsWith(PREFIX);
    if (turn.action === 'again') {
      if (terminalCall) return refuse(409, 'already_processed');
      const { status: code, type, body, bodyDropped } = turn.outcome;
      await out.send(writer.head({ status: code, type, again: true, ...(bodyDropped ? { bodyDropped } : {}) }));
      if (body?.length) await out.send(writer.data(body));
      return;
    }
    if (!phone || (terminalCall && tokenHash(request.token) !== phone.tokenHash)) {
      turn.done({ status: 403, type: 'application/json', body: null });
      return refuse(403, 'device_mismatch');
    }
    touch(phone, request.token);
    if (terminalCall) return answerTerminal(phone, request, turn.done, writer, out);
    if (!isAllowed(request.method, request.path, phone.device) || !writeAllowed(request)) {
      turn.done({ status: 403, type: 'application/json', body: jsonBytes({ error: 'route_not_relayed' }) });
      return refuse(403, 'route_not_relayed');
    }
    const read = request.method === 'GET';
    const kept: Uint8Array[] = [];
    let keptSize = 0;
    let outcome: Outcome = { status: 502, type: 'application/json', body: jsonBytes({ error: 'daemon_unreachable' }) };
    try {
      const response = await daemon(port, request, time.daemon);
      const code = response.statusCode ?? 502;
      const type = String(response.headers['content-type'] ?? '');
      outcome = { status: code, type, body: null };
      if (bareOf(request.path) === '/api/webui-access') {
        const raw = await whole(response);
        const { webOrigin } = webDestination(code === 200 ? jsonBody(raw) : null);
        await out.send(writer.head({ status: code, type: 'application/json' }));
        await out.send(writer.data(jsonBytes({ webOrigin })));
        return;
      }
      if (read && code === 200 && type.startsWith('application/json')) {
        const body = await whole(response);
        const same = request.known !== undefined && b64(hash(body)) === request.known;
        await out.send(writer.head({ status: same ? 304 : 200, type }));
        if (!same) await out.send(writer.data(body));
        outcome.body = new Uint8Array(0);
        return;
      }
      await out.send(writer.head({ status: code, type }));
      // No one is listening any more: no need to keep reading, even a stream that says nothing for now.
      if (read) out.whenGone(() => response.destroy());
      let total = 0;
      for await (const piece of grouped(response)) {
        total += piece.length;
        if (total > MAX_RESPONSE) {
          response.destroy();
          throw new ProtocolError('response_too_large');
        }
        if (!read && (keptSize += piece.length) <= MAX_KEPT_BODY) kept.push(piece);
        // A write, though, always runs to the end.
        if (!out.state.gone) await out.send(writer.data(piece));
      }
      outcome.body = keptSize > MAX_KEPT_BODY ? null : Buffer.concat(kept);
      if (code === 401 && tokenHash(request.token) === phone.tokenHash) await forget(phone.id);
      if (request.method === 'DELETE' && bareOf(request.path) === `/api/devices/${phone.device}` && code === 200) await forget(phone.id);
    } catch (e) {
      if (read && out.state.gone) return; // the reading was stopped on purpose
      if (!outcome.body) throw e; // already started: the phone will see it cut off
      await out.send(writer.head({ status: outcome.status, type: outcome.type }));
      await out.send(writer.data(outcome.body));
    } finally {
      turn.done(outcome.body ? outcome : { ...outcome, body: null, bodyDropped: true });
    }
  }

  async function answerTerminal(
    phone: PhoneRecord, request: OpenedCall, done: (outcome: Outcome) => void, writer: ResponseWriter, out: Replier,
  ): Promise<void> {
    const permission = permissions.get(phone);
    const connection = running;
    const allowed = (): boolean =>
      enabled &&
      !!connection &&
      running === connection &&
      permission === permissions.get(phone) &&
      phones.includes(phone) &&
      phone.confirmed &&
      phone.terminal === true &&
      !phone.changing;
    let code = 200;
    let data: unknown;
    try {
      data = await terminal.run(phone, request, allowed);
      if (!allowed()) {
        if (request.path !== PREFIX + 'status') code = 403;
        data = { enabled: false };
      }
    } catch (e) {
      const refused = faultOf(e).status;
      code = refused !== undefined && [400, 401, 403, 404, 409, 429].includes(refused) ? refused : 502;
      if ((code === 401 || code === 403) && allowed()) terminal.drop(phone);
      data = { error: 'terminal_unavailable' };
    } finally {
      // Never store the console's content in the deduplication cache.
      done({ status: code, type: 'application/json', body: null, bodyDropped: true });
    }
    await out.send(writer.head({ status: code, type: 'application/json' }));
    await out.send(writer.data(jsonBytes(data)));
  }

  // ---- Phones ----

  function touch(phone: PhoneRecord, token: string): void {
    const now = Date.now();
    if (phone.timer && tokenHash(token) === phone.tokenHash) {
      clearTimeout(phone.timer);
      phone.timer = null;
      phone.token = null;
      phone.confirmed = true;
      phone.seen = 0;
      if (pairing?.claim?.phone === phone.id) pairing = null;
      sync().catch(() => {});
    }
    if (now - phone.seen > 10 * MIN) {
      phone.seen = now;
      phone.away = 0;
      save().catch((e: unknown) => log.warn(`[relay] phones not saved: ${reasonOf(e)}`));
    }
  }
  async function forget(id: string): Promise<boolean> {
    const phone = phones.find((p) => p.id === id);
    if (!phone) return false;
    if (phone.owner && phone.device) onForget?.(phone.owner, phone.device);
    clearTimeout(phone.timer ?? undefined);
    terminal.drop(phone);
    phones = phones.filter((p) => p !== phone);
    self?.guard.forget(id);
    await save();
    await sync().catch(() => {});
    return true;
  }
  /** Notes that the relay is served now, and what was not served before. The store hears of it once in a while. */
  async function serve(): Promise<void> {
    const now = Date.now();
    const gap = served ? now - served : 0;
    served = now;
    if (gap > time.away) {
      for (const p of phones) p.away += Math.max(0, Math.min(gap, now - p.seen - p.away));
      await save();
    } else if (now - keptServed <= time.away / 2) return;
    keptServed = now;
    await store.set('served', now);
  }
  async function expire(): Promise<void> {
    for (const p of phones) {
      if (Date.now() - p.seen - p.away <= time.idle) continue;
      log.info('[relay] phone unused for 30 days: removed');
      await forget(p.id);
    }
    if (pairing && Date.now() > pairing.until && pairing.step !== 'done') endPairing('expired');
  }

  // ---- Pairing ----

  let last: PairingState = { step: 'idle', owner: null };
  const wakeListeners = (attempt: Attempt): void => {
    for (const listener of attempt.listeners) listener();
  };
  function endPairing(reason: string): void {
    if (!pairing) return;
    const ended = pairing;
    last = { step: reason, owner: ended.owner };
    pairing = null;
    wakeListeners(ended);
    sync().catch(() => {});
  }
  /** Ends `attempt` when its time is over, even if the relay says nothing. */
  function expireAfter(attempt: Attempt, delay: number): void {
    setTimeout(() => {
      if (pairing === attempt && attempt.step !== 'done') expire().catch(() => {});
    }, delay + 50).unref();
  }

  async function startPairing(owner: string): Promise<{ qr: string; until: number }> {
    if (!enabled || !session || !origin) throw new ProtocolError('not_connected');
    if (phones.length >= MAX_PHONES) throw new ProtocolError('too_many_phones');
    endPairing('cancelled');
    const mine: Attempt = {
      secret: random(32), owner, step: 'scan', until: Date.now() + time.scan, errors: 0, claim: null, grant: null, listeners: new Set(),
    };
    pairing = mine;
    expireAfter(mine, time.scan);
    await sync();
    return { qr: encodeQr({ relay: origin, hostId: me().hostId, secret: mine.secret }, { allowLoopback: loopback }), until: mine.until };
  }

  async function answerPairing(opened: OpenedPairing, writer: ResponseWriter, out: Replier): Promise<void> {
    const mine = pairing;
    const line = (value: unknown) => out.send(writer.data(utf8(`${JSON.stringify(value)}\n`)));
    const head = (code: number) => out.send(writer.head({ status: code, type: 'application/x-ndjson' }));
    const refuse = async (code: number, error: string): Promise<void> => {
      await head(code);
      await line({ error });
    };
    if (!mine || Date.now() > mine.until) return refuse(410, 'pairing_expired');
    // The first valid phone takes the slot. The same one can resume after a disconnection.
    if (mine.claim && (mine.claim.phone !== opened.phone || mine.claim.digest !== opened.digest)) return refuse(409, 'qr_used');
    if (!mine.claim) {
      if (phones.some((p) => p.id === opened.phone)) return refuse(409, 'already_paired');
      mine.claim = {
        phone: opened.phone, digest: opened.digest, name: opened.name, pk: opened.publicKey,
        access: b64(opened.accessHash), digits: newDigits(),
      };
      mine.step = 'digits';
      mine.until = Date.now() + time.confirm;
      expireAfter(mine, time.confirm);
    }
    await head(200);
    await line({ digits: mine.claim.digits });
    const finished = (): boolean => mine.step === 'done';
    while (pairing === mine && !finished() && !out.state.gone) {
      await new Promise<void>((resolve) => {
        const wakeUp = () => {
          clearTimeout(timer);
          mine.listeners.delete(wakeUp);
          resolve();
        };
        const timer = setTimeout(wakeUp, 1000);
        mine.listeners.add(wakeUp);
      });
    }
    if (finished() && mine.grant) return line(mine.grant);
    return line({ error: finished() ? 'already_paired' : 'pairing_cancelled' });
  }

  function checkDigits(digits: unknown): { ok: true } | { ok: false; left: number } {
    if (!pairing?.claim || (pairing.step !== 'digits' && pairing.step !== 'checked')) throw new ProtocolError('pairing_expired');
    if (digitsMatch(pairing.claim.digits, digits)) {
      pairing.step = 'checked';
      return { ok: true };
    }
    const left = 3 - ++pairing.errors;
    if (left <= 0) endPairing('too_many_errors');
    return { ok: false, left };
  }

  /** Takes a device back with its own token, before its phone ever used it. */
  const revoke = (device: string, token: string): Promise<void> =>
    daemon(port, { method: 'DELETE', path: `/api/devices/${encodeURIComponent(device)}`, token }, 15_000)
      .then((r) => { r.resume(); })
      .catch(() => log.warn(`[relay] unconfirmed device ${device}: revoke it in Settings, Devices`));

  async function finishPairing(code: unknown): Promise<{ ok: true }> {
    const mine = pairing;
    const claim = mine?.claim;
    if (!mine || !claim) throw new ProtocolError('pairing_expired');
    if (mine.step !== 'checked') throw new ProtocolError('digits_required');
    if (typeof code !== 'string' || code.length > 64) throw new ProtocolError('code_invalid');
    mine.step = 'redeeming';
    const response = await daemon(port, {
      method: 'POST', path: '/api/devices/redeem', type: 'application/json', body: jsonBytes({ code, name: claim.name }),
    }, 15_000);
    const answer = await whole(response);
    const result = response.statusCode === 200 ? parse(answer) : null;
    const token = isObject(result) ? result.token : undefined;
    const device = isObject(result) && isObject(result.device) && result.device.id ? String(result.device.id) : null;
    if (typeof token !== 'string' || !device) {
      endPairing('refused');
      throw new ProtocolError('code_refused');
    }
    const phone: PhoneRecord = {
      id: claim.phone, pk: b64(claim.pk), access: claim.access, name: claim.name, device,
      tokenHash: tokenHash(token), created: Date.now(), seen: Date.now(), away: 0, confirmed: false, terminal: false, owner: mine.owner, relay: origin, token,
    };
    const undo = async (): Promise<void> => {
      await revoke(device, token);
      if (pairing === mine) endPairing('not_confirmed');
      await forget(phone.id);
    };
    if (pairing !== mine) {
      await undo();
      throw new ProtocolError('pairing_expired');
    }
    phone.timer = setTimeout(() => {
      undo().catch((e: unknown) => log.warn(`[relay] unconfirmed phone not removed: ${reasonOf(e)}`));
    }, time.firstUse);
    phone.timer.unref();
    phones.push(phone);
    await save();
    await sync(); // the relay knows the access before the phone uses it
    mine.grant = { token, device };
    mine.step = 'done';
    last = { step: 'done', owner: mine.owner, name: claim.name };
    wakeListeners(mine);
    return { ok: true };
  }

  return {
    async init() {
      const rows = await store.get('phones');
      const kept: unknown[] = Array.isArray(rows) ? rows : [];
      phones = kept.map(readPhone).filter((p) => p !== null);
      for (const row of kept) {
        // Its token was in memory only: after a stop in the middle of a pairing, nothing here can take it back.
        if (isObject(row) && row.confirmed === false && typeof row.device === 'string') {
          log.warn(`[relay] pairing left unfinished, device ${row.device}: if it is still in Settings, Devices, revoke it there`);
        }
      }
      const before = await store.get('served');
      served = typeof before === 'number' ? before : 0;
      let identity: SigningKey;
      try {
        identity = await loadIdentity(store, secrets);
      } catch (e) {
        const code = faultOf(e).code;
        status.problem = code === 'setup_required' ? code : 'identity_unreadable';
        const cause = e instanceof Error && e.cause !== undefined ? ` (${reasonOf(e.cause)})` : '';
        log.warn(`[relay] no identity to connect with: ${reasonOf(e)}${cause}`);
        return;
      }
      const hostId = hostIdOf(identity.publicKey);
      self = { identity, hostId, machine: b64(hostId), guard: new HostGuard(identity) };
      const saved = await store.get('enabledOrigin');
      const wanted = typeof saved === 'string' && saved ? saved : null;
      enabled = !!origin && wanted === origin;
      // Consent belongs to one address: another one waits for the person, but says so.
      status.previous = enabled ? null : wanted;
      status.problem = status.previous ? 'relay_changed' : null;
      start();
    },
    retry() {
      if (nudge) nudge();
      else start();
    },
    async setEnabled(on) {
      if (on && !origin) throw new ProtocolError('relay_invalid');
      if (on) me();
      enabled = on === true;
      await store.set('enabledOrigin', enabled ? origin : '');
      status.previous = null;
      if (self) status.problem = null;
      if (enabled) start();
      else {
        endPairing('cancelled');
        stop();
      }
    },
    state: () => ({
      enabled, ready: !!self, relay: origin, machine: self?.machine ?? null, ...status,
      phones: phones.map(({ id, name, device, created, seen, confirmed, terminal: shell, owner, relay: through }) =>
        ({ id, name, device, created, seen, confirmed, terminal: shell, owner, relay: through })),
      pairing: pairing
        ? { step: pairing.step, owner: pairing.owner, name: pairing.claim?.name ?? null, until: pairing.until, left: 3 - pairing.errors }
        : last,
    }),
    startPairing, checkDigits, finishPairing, forget, setTerminal,
    cancelPairing: () => endPairing('cancelled'),
    close() {
      closed = true;
      endPairing('cancelled');
      stop();
      for (const p of phones) {
        if (!p.timer) continue;
        clearTimeout(p.timer);
        p.timer = null;
        // The next bridge starts without this phone: its device goes too. Its row is not saved again, that list is no longer ours.
        if (p.token) void revoke(p.device, p.token);
        p.token = null;
      }
    },
  };
}

// ---- Local daemon ------------------------------------------------------------------------

async function whole(stream: AsyncIterable<Buffer>): Promise<Buffer> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of stream) {
    if ((size += part.length) > MAX_RESPONSE) throw new ProtocolError('response_too_large');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/** Groups what arrives during a send: fewer round trips, without delaying the first piece. */
async function* grouped(stream: IncomingMessage): AsyncGenerator<Buffer> {
  let buffer: Buffer[] = [];
  let size = 0;
  let ended = false;
  let failure: Error | null = null;
  let wake = (): void => {};
  stream.on('data', (c: Buffer) => {
    buffer.push(c);
    size += c.length;
    if (size >= MAX_PIECE) stream.pause();
    wake();
  });
  stream.on('end', () => {
    ended = true;
    wake();
  });
  stream.on('error', (e) => {
    failure = e;
    wake();
  });
  stream.on('close', () => {
    if (ended) return;
    failure ??= new Error('daemon_closed');
    wake();
  });
  const over = (): boolean => {
    if (failure) throw failure;
    return ended;
  };
  for (;;) {
    if (size) {
      const all = Buffer.concat(buffer);
      buffer = [];
      size = 0;
      stream.resume();
      for (let at = 0; at < all.length; at += MAX_PIECE) yield all.subarray(at, at + MAX_PIECE);
      continue;
    }
    if (over()) return;
    await new Promise<void>((resolve) => {
      wake = resolve;
    });
  }
}

export interface DaemonRequest {
  method: string;
  path: string;
  token?: string;
  type?: string;
  accept?: string;
  body?: Uint8Array | null;
}

/** Request to the local daemon. The plugin has no rights of its own: only the phone's token counts. */
export function daemon(
  port: number, { method, path, token, type, accept, body }: DaemonRequest, timeout: number, cookie?: string,
): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = { 'user-agent': 'timon-relay' };
    if (cookie) headers.cookie = cookie;
    if (token) headers.authorization = `Bearer ${token}`;
    if (type) headers['content-type'] = type;
    if (accept) headers.accept = accept;
    if (body) headers['content-length'] = String(body.length);
    const request = http.request({ host: '127.0.0.1', port, method, path, headers, timeout }, resolve);
    request.on('timeout', () => request.destroy(new Error('daemon_timeout')));
    request.on('error', reject);
    request.end(body ?? undefined);
  });
}
