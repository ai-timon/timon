/**
 * The relay Worker the mobile app publishes on a person's Cloudflare account. It
 * travels as text in `src/relay-worker.ts`: that text must be the sources of
 * `relay-worker/`, and those sources must run. They run here in node, with a
 * stand-in for the one module only Cloudflare has.
 *
 * The last tests put the three sides together: this Worker, the bridge of this
 * computer, and a phone doing what the installed apps do.
 */
import { after, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { createBridge } from '../../../plugins/mobile-app/src/host/bridge.js';
import * as P from '../../../plugins/mobile-app/src/protocol/index.js';
import { hash, utf8 } from '../../../plugins/mobile-app/src/protocol/bytes.js';
import { RELAY_WORKER_CONFIG, RELAY_WORKER_MODULES } from '../../../plugins/mobile-app/src/relay-worker.js';

const PACKAGE = new URL('../../../plugins/mobile-app/', import.meta.url);
const { MODULES, checkImports, renderRelayWorker, workerSettings } = await import(new URL('scripts/build-relay-worker.mjs', PACKAGE).href) as {
  MODULES: string[];
  checkImports(name: string, source: string): void;
  renderRelayWorker(): string;
  workerSettings(jsonc: string): unknown;
};
const source = (path: string): string => readFileSync(new URL(path, PACKAGE), 'utf8');

// ---- The Worker itself ----

type Env = Record<'PER_IP' | 'PER_PHONE', { limit(options: { key: string }): Promise<{ success: boolean }> }> & {
  ALLOWED_HOSTS: string;
  MACHINE: { getByName(name: string): { fetch(request: Request): Promise<Response> } };
};
type WorkerModule = {
  default: { fetch(request: Request, env: Env): Promise<Response> };
  Machine: new (ctx: unknown, env: Env) => { fetch(request: Request): Promise<Response> };
};
type Identity = { publicKey: Uint8Array };
type Protocol = {
  newIdentity(): Identity;
  hostIdOf(publicKey: Uint8Array): Uint8Array;
  accessHashOf(access: Uint8Array): Uint8Array;
  signLogin(host: Identity, relay: string, challenge: Uint8Array): { hk: string; sig: string };
  b64(bytes: Uint8Array): string;
  unb64(value: string, length?: number): Uint8Array;
};

const dir = mkdtempSync(join(tmpdir(), 'timon-relay-worker-'));
writeFileSync(join(dir, 'cloudflare-workers.mjs'), 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env } }\n');
for (const [name, content] of Object.entries(RELAY_WORKER_MODULES)) {
  writeFileSync(join(dir, name), content.replace("'cloudflare:workers'", "'./cloudflare-workers.mjs'"));
}
const { default: relay, Machine } = await import(pathToFileURL(join(dir, 'worker.mjs')).href) as WorkerModule;
const protocol = await import(pathToFileURL(join(dir, 'index.mjs')).href) as Protocol;
// Every `await` of this file comes before its first test and this hook: tests declared
// earlier may end during an import, and the runner would then remove the folder under it.
after(() => rmSync(dir, { recursive: true, force: true }));

test('the embedded Worker is the one of relay-worker/', () => {
  const rebuild = 'run `node plugins/mobile-app/scripts/build-relay-worker.mjs`';
  assert.deepEqual(Object.keys(RELAY_WORKER_MODULES), MODULES);
  for (const name of MODULES) assert.ok(RELAY_WORKER_MODULES[name] === source(`relay-worker/${name}`), `${name} differs: ${rebuild}`);
  assert.deepEqual(RELAY_WORKER_CONFIG, workerSettings(source('relay-worker/wrangler.jsonc')));
  assert.ok(renderRelayWorker() === source('src/relay-worker.ts'), `src/relay-worker.ts is not what the generator writes: ${rebuild}`);
});

test('the generator refuses what would only fail once on Cloudflare', () => {
  assert.throws(() => checkImports('worker.mjs', "import x from '../elsewhere.mjs'"), /unsupported imports/);
  assert.throws(() => checkImports('worker.mjs', "import fs from 'node:fs'"), /unsupported imports/);
  assert.throws(() => workerSettings('{ "migrations": [] }'), /exactly one SQLite migration/);
});

const ORIGIN = 'https://timon-relay-test.example.workers.dev';
const host = protocol.newIdentity();
const machine = protocol.b64(protocol.hostIdOf(host.publicKey));

function published(allowed: string) {
  const objects = new Map<string, InstanceType<WorkerModule['Machine']>>();
  const limits = { ip: true, phone: true };
  const env: Env = {
    PER_IP: { limit: async () => ({ success: limits.ip }) },
    PER_PHONE: { limit: async () => ({ success: limits.phone }) },
    ALLOWED_HOSTS: allowed,
    MACHINE: {
      getByName(name) {
        const object = objects.get(name) ?? new Machine({}, env);
        objects.set(name, object);
        return object;
      },
    },
  };
  const call = (method: string, path: string, { token, body }: { token?: string; body?: BodyInit } = {}): Promise<Response> =>
    relay.fetch(new Request(ORIGIN + path, { method, body, headers: token ? { authorization: `Bearer ${token}` } : {} }), env);
  /** The same, for the bridge and the phone below. */
  const fetch = (url: string, init: RequestInit = {}): Promise<Response> => relay.fetch(new Request(url, init), env);
  return { call, fetch, limits };
}
const answer = async (response: Response) => ({ status: response.status, body: await response.json() as Record<string, unknown> });

test('the public pages answer, and an unknown address gives nothing', async () => {
  const { call } = published(machine);
  assert.deepEqual(await answer(await call('GET', '/health')), { status: 200, body: { ok: true } });
  const page = await call('GET', '/connect');
  assert.match(page.headers.get('content-security-policy') ?? '', /^default-src 'none'/);
  assert.match(await page.text(), /Open TimonApp/);
  assert.deepEqual(await answer(await call('GET', '/v1/host/short/next')), { status: 404, body: { error: 'not_found' } });
});

test('a machine that is not on the list is refused, a phone learns nothing', async () => {
  const { call, limits } = published('');
  assert.deepEqual(await answer(await call('POST', `/v1/host/${machine}/challenge`)), { status: 403, body: { error: 'host_not_allowed' } });
  assert.deepEqual(await answer(await call('GET', `/v1/phone/${machine}/prekey`)), { status: 503, body: { error: 'unavailable' } });
  limits.ip = false;
  assert.deepEqual(await answer(await call('GET', `/v1/phone/${machine}/prekey`)), { status: 429, body: { error: 'too_many_requests' } });
});

test('nobody keeps a machine out by asking for its challenges', async () => {
  const { call } = published(machine);
  const at = `/v1/host/${machine}`;
  for (let n = 0; n < 1100; n++) assert.equal((await call('POST', `${at}/challenge`)).status, 200);
  const challenge = String((await answer(await call('POST', `${at}/challenge`))).body.challenge);
  const login = JSON.stringify({ ...protocol.signLogin(host, ORIGIN, protocol.unb64(challenge, 32)), challenge });
  assert.equal((await call('POST', `${at}/session`, { body: login })).status, 200);
});

test('a machine proves its key, then a request of its phone comes and goes', async () => {
  const { call } = published(machine);
  const at = `/v1/host/${machine}`;
  assert.equal((await call('GET', `${at}/next`)).status, 401);

  const challenge = String((await answer(await call('POST', `${at}/challenge`))).body.challenge);
  const login = JSON.stringify({ ...protocol.signLogin(host, ORIGIN, protocol.unb64(challenge, 32)), challenge });
  const opened = await answer(await call('POST', `${at}/session`, { body: login }));
  assert.equal(opened.status, 200);
  const token = String(opened.body.session);
  assert.deepEqual(await answer(await call('POST', `${at}/session`, { body: login })), { status: 401, body: { error: 'challenge_invalid' } });

  const access = new Uint8Array(32).fill(7);
  const state = { prekey: { v: 1 }, phones: [protocol.b64(protocol.accessHashOf(access))], pair: null };
  assert.equal((await call('PUT', `${at}/state`, { token, body: JSON.stringify(state) })).status, 200);

  const phone = protocol.b64(access);
  assert.equal((await call('POST', `/v1/phone/${machine}/rpc`, { body: 'x' })).status, 503, 'a phone without access');
  assert.deepEqual(await answer(await call('GET', `/v1/phone/${machine}/prekey`, { token: phone })), { status: 200, body: { v: 1 } });

  const waiting = call('GET', `${at}/next`, { token });
  const asked = call('POST', `/v1/phone/${machine}/rpc`, { token: phone, body: 'sealed request' });
  const job = await waiting;
  assert.equal(job.headers.get('x-kind'), 'rpc');
  assert.equal(await job.text(), 'sealed request');
  const reply = call('POST', `${at}/reply/${job.headers.get('x-job')}?n=0&end=1`, { token, body: 'sealed reply' });
  assert.equal(await (await asked).text(), 'sealed reply');
  assert.equal((await reply).status, 200);
});

// ---- The bridge, the Worker and a phone together ----

const TOKEN = 'tdev_made_up_token_for_the_tests_01';
const quiet = { info() {}, warn() {} };
type Fetch = ReturnType<typeof published>['fetch'];
type Reply = { status: number; again?: boolean; text: string };

async function until(ready: () => unknown): Promise<void> {
  const end = Date.now() + 5_000;
  while (!ready()) {
    if (Date.now() > end) assert.fail(`never happened: ${ready}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** What an installed app does: any change here is one those apps would see. */
class Phone {
  private readonly key = P.newIdentity();
  private readonly id = P.phoneIdOf(this.key.publicKey);
  private relay = '';
  private hostId = new Uint8Array();
  private access = new Uint8Array();
  private prekey: P.PublicPrekey | null = null;
  constructor(private readonly fetch: Fetch) {}

  private async ask(path: string, access: Uint8Array, init: RequestInit = {}): Promise<Response> {
    const response = await this.fetch(`${this.relay}/v1/phone/${P.b64(this.hostId)}/${path}`, {
      ...init, headers: { authorization: `Bearer ${P.b64(access)}` },
    });
    if (!response.ok) throw new Error(String((await answer(response)).body.error));
    return response;
  }

  /** Refused unread, the same message goes once more, unless the computer restarted: it may have acted already. */
  private async *exchange(path: string, access: Uint8Array, call: P.Call, seal: (route: P.Route) => P.Envelope): AsyncGenerator<P.ResponsePart> {
    let response: Response | null = null;
    for (let attempt = 0; !response; attempt++) {
      const before = this.prekey;
      this.prekey ??= P.openPrekey(await (await this.ask('prekey', access)).json(), this.hostId);
      const body = JSON.stringify(seal({ phone: this.key, hostId: this.hostId, prekey: this.prekey }));
      try {
        response = await this.ask(path, access, { method: 'POST', body });
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'rejected' || attempt || !before) throw error;
        this.prekey = P.openPrekey(await (await this.ask('prekey', access)).json(), this.hostId);
        if (P.b64(this.prekey.boot) !== P.b64(before.boot)) throw new Error('host_restarted');
      }
    }
    const reader = P.responseReader({ key: call.key, hostId: this.hostId, phone: this.id, req: call.req });
    for await (const chunk of response.body ?? []) yield* reader.push(chunk);
    reader.finish();
  }

  async pair(qr: string, onDigits: (digits: string) => void): Promise<string> {
    const { relay: origin, hostId, secret } = P.decodeQr(qr);
    this.relay = origin;
    this.hostId = hostId;
    const pairing = P.newPairing({ phone: this.key, hostId, secret, name: 'Pixel 8' });
    for await (const part of this.exchange('pair', P.pairAccessOf(secret), pairing, (route) => P.sealPairing(pairing, route))) {
      if (!('data' in part)) continue;
      const line = JSON.parse(Buffer.from(part.data).toString()) as { digits?: string; token?: string; error?: string };
      if (line.error) throw new Error(line.error);
      if (line.digits) onDigits(line.digits);
      this.access = pairing.access;
      if (line.token) return line.token;
    }
    throw new Error('pairing_incomplete');
  }

  async send(call: P.Call, onData: (text: string) => void = () => {}): Promise<Reply> {
    let head = { status: 0 };
    const data: Uint8Array[] = [];
    for await (const part of this.exchange('rpc', this.access, call, (route) => P.sealCall(call, route))) {
      if ('head' in part) head = part.head as typeof head;
      else {
        data.push(part.data);
        onData(Buffer.from(part.data).toString());
      }
    }
    return { ...head, text: Buffer.concat(data).toString() };
  }
  request(method: string, path: string, body?: unknown): Promise<Reply> {
    return this.send(callOf(method, path, body));
  }
}
const callOf = (method: string, path: string, body?: unknown, known?: string): P.Call =>
  P.newCall({ method, path, token: TOKEN, known, body: body === undefined ? null : utf8(JSON.stringify(body)) });

const BIG = 'x'.repeat(3 * 1024 * 1024);
/** The daemon of the tests: the token of the phone opens it, and nothing else. */
async function daemon(t: TestContext) {
  const seen = { sent: 0, next: () => {}, held: Promise.resolve() };
  const server = http.createServer((req, res) => {
    const reply = (status: number, value: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    req.resume().on('end', async () => {
      if (req.url === '/api/devices/redeem') return reply(200, { token: TOKEN, device: { id: 'dev1' } });
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return reply(401, { error: 'unauthorized' });
      if (req.url === '/api/agents') return reply(200, { agents: ['demo'] });
      if (req.url === '/api/missions/long') return reply(200, BIG);
      if (req.url === '/api/missions/cut/stream') {
        res.writeHead(200);
        res.write('start');
        return void setTimeout(() => res.destroy(), 20);
      }
      if (req.url === '/api/missions/m1/stream') {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('data: 1\n\n');
        seen.next = () => res.end('data: 2\n\n');
        return undefined;
      }
      if (req.url === '/api/agents/demo/send') {
        const n = ++seen.sent;
        await seen.held;
        return reply(200, { n });
      }
      return reply(404, { error: 'not_found' });
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { seen, port: (server.address() as AddressInfo).port };
}

/** One computer: what it keeps survives a restart of its bridge. */
async function computer(t: TestContext) {
  const values = new Map<string, unknown>();
  const sealed = new Map<string, string>();
  const { seen, port } = await daemon(t);
  const kept = {
    store: { get: (key: string) => structuredClone(values.get(key)), set: (key: string, value: unknown) => values.set(key, structuredClone(value)) },
    secrets: {
      get: async (key: string) => sealed.get(key),
      set: async (key: string, value: string) => { sealed.set(key, value); },
      delete: async (key: string) => { sealed.delete(key); },
    },
  };
  let worker: ReturnType<typeof published> | null = null;
  const traffic: Buffer[] = [];
  const fetch: Fetch = (url, init) => {
    if (init?.body instanceof Uint8Array || typeof init?.body === 'string') traffic.push(Buffer.from(init.body));
    return worker ? worker.fetch(url, init) : Promise.reject(new Error('not published'));
  };
  const start = async () => {
    const bridge = createBridge({ ...kept, relay: ORIGIN, port, fetch, log: quiet });
    t.after(() => bridge.close());
    await bridge.init();
    worker ??= published(bridge.state().machine ?? '');
    if (!bridge.state().enabled) await bridge.setEnabled(true);
    await until(() => bridge.state().connected);
    return bridge;
  };
  return { seen, traffic, values, fetch, start };
}

async function paired(t: TestContext) {
  const { start, ...rest } = await computer(t);
  const bridge = await start();
  const phone = new Phone(rest.fetch);
  let digits = '';
  const { qr } = await bridge.startPairing('alice');
  const token = phone.pair(qr, (given) => { digits = given; });
  await until(() => digits);
  assert.deepEqual(bridge.checkDigits(digits), { ok: true });
  await bridge.finishPairing('CODE');
  assert.equal(await token, TOKEN);
  return { ...rest, start, bridge, phone };
}

test('a phone pairs through the Worker, reads, writes and follows a stream, and the Worker reads none of it', async (t) => {
  const { bridge, phone, seen, traffic, values } = await paired(t);
  const agents = await phone.request('GET', '/api/agents');
  assert.deepEqual(agents, { status: 200, type: 'application/json', text: '{"agents":["demo"]}' });
  assert.equal(bridge.state().phones[0]?.confirmed, true);
  // Unchanged content is not sent again.
  assert.deepEqual(await phone.send(callOf('GET', '/api/agents', undefined, P.b64(hash(utf8(agents.text))))),
    { status: 304, type: 'application/json', text: '' });
  assert.equal((await phone.request('GET', '/api/missions/long')).text.length, BIG.length + 2);

  let first = false;
  const stream = phone.send(callOf('GET', '/api/missions/m1/stream'), () => { first = true; });
  await until(() => first); // it arrives as it goes, before the end
  seen.next();
  assert.equal((await stream).text, 'data: 1\n\ndata: 2\n\n');
  assert.equal((await phone.request('POST', '/api/agents/demo/send', { text: 'private words' })).text, '{"n":1}');

  const outside = Buffer.concat(traffic).toString('latin1') + JSON.stringify([...values]);
  for (const secret of [TOKEN, 'private words', '/api/missions']) assert.ok(!outside.includes(secret), secret);
});

test('through the Worker: a refused route, an answer cut short, and a message sent twice', async (t) => {
  const { phone, seen } = await paired(t);
  assert.deepEqual(await phone.request('GET', '/api/secrets'), { status: 403, type: 'application/json', text: '{"error":"route_not_relayed"}' });
  await assert.rejects(phone.request('GET', '/api/missions/cut/stream'), /response_truncated/);

  let release = () => {};
  seen.held = new Promise((resolve) => { release = resolve; });
  const message = callOf('POST', '/api/agents/demo/send', { text: 'once' });
  const sending = phone.send(message);
  await until(() => seen.sent === 1);
  assert.deepEqual(await phone.send(message), { status: 409, type: 'application/json', text: '{"error":"in_progress"}' });
  release();
  assert.equal((await sending).text, '{"n":1}');
  assert.deepEqual(await phone.send(message), { status: 200, type: 'application/json', again: true, text: '{"n":1}' });
  assert.equal(seen.sent, 1);
});

test('after a restart the phone keeps its access, and a message in flight is not repeated by itself', async (t) => {
  const { bridge, phone, seen, start } = await paired(t);
  await phone.request('GET', '/api/agents');
  const { machine } = bridge.state();
  await until(() => bridge.state().phones[0]?.confirmed);
  bridge.close();
  const again = await start();
  assert.equal(again.state().machine, machine);
  await assert.rejects(phone.request('POST', '/api/agents/demo/send', { text: 'hello' }), /host_restarted/);
  assert.equal(seen.sent, 0);
  assert.equal((await phone.request('GET', '/api/agents')).status, 200);
  // Disconnected here, the phone learns nothing more than a stranger.
  assert.equal(await again.forget(again.state().phones[0]?.id ?? ''), true);
  await assert.rejects(phone.request('GET', '/api/agents'), /^Error: unavailable$/);
});
