/** The Mobile app tab: its switch and its connection, and who may do what through its routes. */
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import express, { type Request } from 'express';
import { z } from 'zod';
import { createConnection, type ConnectionOptions } from '../../../plugins/mobile-app/src/connection.js';
import { relayOrigin } from '../../../plugins/mobile-app/src/host/bridge.js';
import { workerName } from '../../../plugins/mobile-app/src/host/cloudflare.js';
import { SHARED_RELAY } from '../../../plugins/mobile-app/src/shared-relay.js';
import { registerScreenRoutes } from '../../../plugins/mobile-app/src/screen-routes.js';
import { useTimon, type Context, type Timon } from '../../../plugins/mobile-app/src/timon.js';

const SHARED = 'https://relay.example.com';

type Caller = { user: { id: string; is_superadmin: boolean } | null; kind: string; session: boolean };
const ADMIN: Caller = { user: { id: 'admin', is_superadmin: true }, kind: 'person', session: true };
const MEMBER: Caller = { user: { id: 'member', is_superadmin: false }, kind: 'person', session: true };

/** A daemon's context without network: what is stored, and who calls. */
function daemon() {
  const kv = new Map<string, unknown>();
  const sealed = new Map<string, string>();
  const warnings: string[] = [];
  const state = { caller: ADMIN, vaultClosed: false, network: async (_url: string): Promise<Response> => { throw new Error('offline'); } };
  const urls: string[] = [];
  const opened = <T>(value: T): T => { if (state.vaultClosed) throw new Error('vault closed'); return value; };
  const ctx = {
    storage: {
      kv: { get: async (key: string) => kv.get(key), set: async (key: string, value: unknown) => { kv.set(key, value); } },
      secrets: {
        get: async (key: string) => opened(sealed).get(key),
        set: async (key: string, value: string) => { opened(sealed).set(key, value); },
        delete: async (key: string) => { sealed.delete(key); },
      },
    },
    fetch: async (url: string) => { urls.push(url); return state.network(url); },
    log: { info() {}, warn: (message: string) => { warnings.push(message); } },
    user: () => state.caller.user,
    caller: () => ({ kind: state.caller.kind }),
  } as unknown as Context;
  useTimon({ kit: { z }, identity: { isSessionAuth: () => state.caller.session } } as unknown as Timon);
  return { ctx, kv, warnings, urls, network: (answer: typeof state.network) => { state.network = answer; }, as: (caller: Caller) => { state.caller = caller; }, closeVault: (closed: boolean) => { state.vaultClosed = closed; } };
}

async function screen(t: TestContext, shared: string | null = null, prepare: (host: ReturnType<typeof daemon>) => void = () => {}, options: ConnectionOptions = {}) {
  const host = daemon();
  prepare(host);
  const silenced: string[] = [];
  const connection = await createConnection(host.ctx, 1, { shared, onForget: (owner, device) => { silenced.push(`${owner} ${device}`); }, ...options });
  const app = express();
  app.use(express.json());
  registerScreenRoutes(app, host.ctx, { connection, silence: async (owner, device) => { silenced.push(`${owner} ${device}`); }, directPhones: async (_req: Request) => [] });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { connection.close(); server.close(); server.closeAllConnections(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  };
  return { ...host, connection, call, silenced };
}

test('off at first: no relay is contacted, and the shared relay is offered only when this build has one', async (t) => {
  const without = await screen(t);
  assert.deepEqual(without.connection.view(), { on: false, via: 'tailscale', origin: null, sharedRelay: null, cloudflareReady: false, pending: null });
  assert.equal(without.connection.bridge.state().enabled, false);
  assert.deepEqual(await without.call('POST', '/connection', { on: true, via: 'shared' }), { status: 409, body: { error: 'relay_missing' } });
  const withRelay = await screen(t, SHARED);
  assert.equal(withRelay.connection.view().via, 'shared');
  assert.equal(withRelay.connection.view().on, false);
});

test('the switch opens and closes the relay, and the choice survives a restart', async (t) => {
  const { ctx, connection, call } = await screen(t, SHARED);
  assert.equal((await call('POST', '/connection', { on: true })).status, 200);
  assert.equal(connection.bridge.state().enabled, true);
  const restarted = await createConnection(ctx, 1, { shared: SHARED });
  t.after(() => restarted.close());
  assert.deepEqual([restarted.view().on, restarted.view().origin, restarted.bridge.state().enabled], [true, SHARED, true]);
  await call('POST', '/connection', { on: false });
  assert.equal(connection.bridge.state().enabled, false);
});

test('Tailscale leaves the relay', async (t) => {
  const { connection, call } = await screen(t, SHARED);
  await call('POST', '/connection', { on: true });
  await call('POST', '/connection', { via: 'tailscale' });
  assert.deepEqual([connection.view().origin, connection.bridge.state().enabled], [null, false]);
});

const NEXT = 'https://other.example.net';
const healthy = async (url: string): Promise<Response> => { if (url.endsWith('/health')) return Response.json({ ok: true }); throw new Error('offline'); };

test('the relay Timon runs has its host in the manifest, open or not', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../../plugins/mobile-app/package.json', import.meta.url), 'utf8')) as { timon: { http: { hosts: { host: string }[] } } };
  assert.equal(relayOrigin(SHARED_RELAY.origin), SHARED_RELAY.origin);
  assert.ok(manifest.timon.http.hosts.some(({ host }) => host === new URL(SHARED_RELAY.origin).hostname), 'shared-relay.json and package.json name the same host');
});

test('one command sets the address of the shared relay in the two files that name it', async () => {
  // @ts-expect-error a script, without types
  const { changed } = await import('../../../plugins/mobile-app/scripts/shared-relay.mjs') as { changed: (relay: string, manifest: string, args: string[]) => { next: unknown; relay: string; manifest: string } };
  const relay = JSON.stringify({ origin: SHARED, open: false });
  const manifest = '{ "host": "relay.example.com", "why": "x" }, { "host": "exp.host" }';
  const after = changed(relay, manifest, ['https://new.example.com/', 'open']);
  assert.deepEqual(JSON.parse(after.relay), { origin: 'https://new.example.com', open: true });
  assert.equal(after.manifest, '{ "host": "new.example.com", "why": "x" }, { "host": "exp.host" }');
  assert.deepEqual(changed(relay, manifest, ['open']).next, { origin: SHARED, open: true });
  for (const bad of ['http://new.example.com', 'https://new.example.com/path', 'new.example.com', 'on']) assert.throws(() => changed(relay, manifest, [bad]), /not an address/, bad);
});

test('a relay that Timon no longer opens is never called, whatever an earlier version saved', async (t) => {
  const { connection, urls, call } = await screen(t, null, ({ kv }) => { kv.set('connection', { on: true, via: 'shared', origin: SHARED }); });
  assert.deepEqual([connection.view().origin, connection.bridge.state().enabled], [null, false]);
  await call('POST', '/retry');
  assert.deepEqual(urls, []);
});

test('a new address of the shared relay is followed, and the phones of the former one say so', async (t) => {
  const { connection, call } = await screen(t, NEXT, ({ kv }) => {
    kv.set('connection', { on: true, via: 'shared', origin: SHARED });
    kv.set('phones', [{ ...row('old', 'admin'), relay: SHARED }, { ...row('new', 'admin'), relay: NEXT }, row('before', 'admin')]);
  });
  assert.deepEqual([connection.view().origin, connection.bridge.state().enabled], [NEXT, true]);
  const phones = (await call('GET', '/state')).body.phones as { id: string; elsewhere: boolean; relay?: unknown }[];
  assert.deepEqual(phones.map(({ id, elsewhere }) => [id, elsewhere]), [['old', true], ['new', false], ['before', false]]);
  assert.ok(phones.every((phone) => !('relay' in phone)));
});

test('access asked for while the vault was closed resumes at the next start', async (t) => {
  const { ctx, call, closeVault } = await screen(t, SHARED, (host) => host.closeVault(true));
  await call('POST', '/connection', { on: true });
  closeVault(false);
  const restarted = await createConnection(ctx, 1, { shared: SHARED });
  t.after(() => restarted.close());
  assert.equal(restarted.bridge.state().enabled, true);
});

test('access turned off while the vault is closed stays off', async (t) => {
  const { ctx, kv, connection, call, closeVault } = await screen(t, SHARED);
  await call('POST', '/connection', { on: true });
  assert.equal(kv.get('enabledOrigin'), SHARED);
  closeVault(true);
  const closed = await createConnection(ctx, 1, { shared: SHARED });
  t.after(() => closed.close());
  assert.equal(closed.bridge.state().problem, 'identity_unreadable');
  await closed.change({ on: false });
  closeVault(false);
  await closed.retry();
  assert.deepEqual([closed.view().on, closed.bridge.state().enabled], [false, false], 'read again by the page');
  const restarted = await createConnection(ctx, 1, { shared: SHARED });
  t.after(() => restarted.close());
  assert.deepEqual([restarted.view().on, restarted.bridge.state().enabled], [false, false], 'after a restart');
  assert.equal(connection.bridge.state().relay, SHARED);
});

test('a vault that opens later gives the access back with the page closed', async (t) => {
  const { ctx, call, closeVault } = await screen(t, SHARED);
  await call('POST', '/connection', { on: true });
  closeVault(true);
  const later = await createConnection(ctx, 1, { shared: SHARED, vaultMs: 5 });
  t.after(() => later.close());
  assert.deepEqual([later.bridge.state().problem, later.bridge.state().enabled], ['identity_unreadable', false]);
  closeVault(false);
  await until('access back', () => later.bridge.state().enabled);
  assert.notEqual(later.bridge.state().problem, 'identity_unreadable');
});

test('turned on while the vault is closed, access comes by itself once it opens', async (t) => {
  const { connection, call, closeVault } = await screen(t, SHARED, (host) => host.closeVault(true), { vaultMs: 5 });
  assert.deepEqual(await call('POST', '/connection', { on: true }), { status: 409, body: { error: 'setup_required' } });
  closeVault(false);
  await until('access on', () => connection.bridge.state().enabled);
});

test('a package stopped during a change of connection leaves no bridge running', async (t) => {
  const { ctx, kv, urls } = await screen(t, SHARED, ({ kv: kept }) => { kept.set('connection', { on: false, via: 'tailscale', origin: null }); });
  const connection = await createConnection(ctx, 1, { shared: SHARED });
  const change = connection.change({ on: true, via: 'shared' });
  connection.close();
  await change;
  assert.equal(kv.get('enabledOrigin'), SHARED, 'the choice is kept for the next start');
  await new Promise((resolve) => { setTimeout(resolve, 50); });
  assert.deepEqual(urls, [], 'nothing calls the relay');
});

test('only an administrator, signed in at this computer, changes the access', async (t) => {
  const { connection, call, as } = await screen(t, SHARED);
  const machineWide = [['/connection', { on: true }], ['/repair', {}], ['/cloudflare/accounts', { token: 'x' }], ['/cloudflare/install', { token: 'x', account: 'y' }]] as const;
  for (const [label, caller] of [['member', MEMBER], ['administrator through a paired device', { ...ADMIN, session: false }]] as const) {
    as(caller);
    for (const [path, body] of machineWide) {
      assert.deepEqual(await call('POST', path, body), { status: 403, body: { error: 'administrator_required' } }, `${label} ${path}`);
    }
    assert.equal((await call('GET', '/state')).body.administers, false, label);
  }
  assert.equal(connection.view().on, false);
});

test('an agent reads and changes nothing here', async (t) => {
  const { call, as } = await screen(t, SHARED);
  for (const caller of [{ ...ADMIN, kind: 'mission' }, { ...ADMIN, user: null }]) {
    as(caller);
    for (const [method, path] of [['GET', '/state'], ['POST', '/connection'], ['POST', '/pairing'], ['POST', '/pairing/digits'], ['DELETE', '/phones/x'], ['POST', '/phones/x/terminal']] as const) {
      assert.deepEqual(await call(method, path, method === 'GET' ? undefined : {}), { status: 403, body: { error: 'person_required' } }, `${method} ${path}`);
    }
  }
});

test('a body that says more than expected is refused, and no error leaks its cause', async (t) => {
  const { call, warnings } = await screen(t, SHARED);
  for (const [path, body] of [['/connection', { on: 'yes' }], ['/connection', { on: true, owner: 'x' }], ['/connection', { via: 'cloudflare', origin: SHARED }], ['/connection', { via: 'other' }], ['/cloudflare/install', { token: 'secret-token' }]] as const) {
    assert.deepEqual(await call('POST', path, body), { status: 400, body: { error: 'request_invalid' } }, JSON.stringify(body));
  }
  assert.deepEqual(await call('DELETE', '/phones/unknown'), { status: 409, body: { error: 'phone_not_found' } });
  assert.ok(!warnings.join('\n').includes('secret-token'));
});

const row = (id: string, owner: string | null) => ({ id, owner, name: `Phone ${id}`, device: `device-${id}`, pk: 'pk', access: 'access', tokenHash: 'hash', confirmed: true, created: Date.now(), seen: Date.now() });

test('each account sees and removes its own phones; an administrator also those of the others', async (t) => {
  const { call, as } = await screen(t, SHARED, ({ kv }) => { kv.set('phones', [row('a', 'admin'), row('m', 'member'), row('old', null)]); });
  const seen = async () => ((await call('GET', '/state')).body.phones as { id: string; mine: boolean }[]).map(({ id, mine }) => [id, mine]);
  assert.deepEqual(await seen(), [['a', true], ['m', false], ['old', false]]);
  as(MEMBER);
  assert.deepEqual(await seen(), [['m', true]]);
  assert.deepEqual(await call('DELETE', '/phones/a'), { status: 409, body: { error: 'phone_not_found' } });
  assert.equal((await call('DELETE', '/phones/m')).status, 200);
  assert.deepEqual(await seen(), []);
});

test('only a session of this computer grants a terminal to a phone', async (t) => {
  const { call, as } = await screen(t, SHARED, ({ kv }) => { kv.set('phones', [row('a', 'admin')]); });
  const cookie = 'timon_session=abc';
  const refused = { status: 403, body: { error: 'terminal_refused' } };
  const ask = (headers: Record<string, string>) => call('POST', '/phones/a/terminal', { on: true }, headers);
  assert.deepEqual(await ask({}), refused, 'no session');
  assert.deepEqual(await ask({ cookie, authorization: 'Bearer tdev_x' }), refused, 'a device token beside a session');
  assert.deepEqual(await ask({ cookie, 'sec-fetch-site': 'cross-site' }), refused, 'another site');
  as({ ...ADMIN, session: false });
  assert.deepEqual(await ask({ cookie }), refused, 'a paired device');
});

test('a vault that was closed when the access was turned on is read again by a retry', async (t) => {
  const { connection, call, closeVault } = await screen(t, SHARED, (host) => host.closeVault(true));
  assert.equal(connection.bridge.state().problem, 'setup_required');
  assert.deepEqual(await call('POST', '/connection', { on: true }), { status: 409, body: { error: 'setup_required' } });
  closeVault(false);
  assert.equal((await call('POST', '/retry')).status, 200);
  assert.deepEqual([connection.view().on, connection.bridge.state().enabled], [true, true]);
  assert.notEqual(connection.bridge.state().problem, 'setup_required');
});

const OWN = 'https://timon-relay-abc.atelier.workers.dev';
const refusedByPolicy = async (): Promise<Response> => { throw Object.assign(new Error('refused'), { name: 'PluginPolicyError' }); };
/** A relay just published on Cloudflare, whose address does not answer yet. */
const published = (host: ReturnType<typeof daemon>) => {
  host.kv.set('connection', { on: true, via: 'cloudflare', origin: OWN });
  host.kv.set('cloudflarePending', { origin: OWN, since: 1 });
};
const WAIT: ConnectionOptions = { dns: async () => true, pollMs: 5 };

async function until(what: string, reached: () => boolean): Promise<void> {
  for (let turn = 0; turn < 400; turn++) {
    if (reached()) return;
    await new Promise((resolve) => { setTimeout(resolve, 5); });
  }
  assert.fail(`never reached: ${what}`);
}

test('the wait for an own relay outlives a closed vault, and ends once it is read again', async (t) => {
  const { connection, call, closeVault, network, warnings } = await screen(t, null, (host) => { published(host); host.closeVault(true); host.network(healthy); }, WAIT);
  network(healthy);
  await until('the refusal of the vault', () => warnings.some((line) => line.includes('waiting for the relay')));
  assert.ok(connection.view().pending);
  assert.equal(warnings.filter((line) => line.includes('waiting for the relay')).length, 1, 'told once, not at each turn');
  closeVault(false);
  assert.equal((await call('POST', '/retry')).status, 200);
  await until('access on', () => connection.view().pending === null);
  assert.equal(connection.bridge.state().enabled, true);
});

test('a relay address that Timon refuses is told during the wait, which ends by itself once it is allowed', async (t) => {
  const { connection, call, network } = await screen(t, null, (host) => { published(host); host.network(refusedByPolicy); }, WAIT);
  const problem = async () => ((await call('GET', '/state')).body.relay as { problem: unknown }).problem;
  await until('the refusal', () => connection.waitProblem() === 'relay_denied');
  assert.equal(await problem(), 'relay_denied');
  network(healthy);
  await until('access on', () => connection.view().pending === null);
  assert.equal(connection.waitProblem(), null);
});

test('off and on again, an own relay still waits for its address before anything calls it', async (t) => {
  let known = false;
  const since = Date.now() - 60_000;
  const { connection, call, urls, network } = await screen(t, null, (host) => { published(host); host.kv.set('cloudflarePending', { origin: OWN, since }); }, { dns: async () => known, pollMs: 5 });
  await call('POST', '/connection', { on: false });
  assert.ok(connection.view().pending);
  await call('POST', '/connection', { on: true });
  assert.deepEqual([connection.bridge.state().enabled, urls], [false, []]);
  assert.ok((connection.view().pending?.since ?? 0) > since, 'the wait is counted from now');
  network(healthy);
  known = true;
  await until('access on', () => connection.view().pending === null);
  assert.equal(connection.bridge.state().enabled, true);
});

test('a relay set up on Cloudflare comes back without setting it up again', async (t) => {
  const { connection, call, network } = await screen(t, SHARED, published, WAIT);
  network(healthy);
  await until('access on', () => connection.view().pending === null);
  assert.equal(connection.view().cloudflareReady, true);
  await call('POST', '/connection', { via: 'shared' });
  assert.equal(connection.view().origin, SHARED);
  await call('POST', '/connection', { via: 'cloudflare' });
  assert.deepEqual([connection.view().origin, connection.view().pending, connection.bridge.state().enabled], [OWN, null, true]);
});

test('left before it ever answered, a relay on Cloudflare is waited for again on the way back', async (t) => {
  let known = false;
  const since = Date.now() - 60_000;
  const { connection, call, urls, network } = await screen(t, SHARED, (host) => { published(host); host.kv.set('cloudflarePending', { origin: OWN, since }); }, { dns: async () => known, pollMs: 5 });
  await call('POST', '/connection', { on: false });
  await call('POST', '/connection', { on: true, via: 'tailscale' });
  assert.deepEqual([connection.view().pending, connection.view().cloudflareReady], [null, true]);
  await call('POST', '/connection', { via: 'cloudflare' });
  const { pending } = connection.view();
  assert.equal(pending?.origin, OWN);
  assert.ok((pending?.since ?? 0) > since, 'counted from now');
  assert.deepEqual(urls.filter((url) => url.startsWith(OWN)), [], 'asked too early, it would be unknown for long');
  network(healthy);
  known = true;
  await until('access on', () => connection.view().pending === null);
  await call('POST', '/connection', { via: 'shared' });
  await call('POST', '/connection', { via: 'cloudflare' });
  assert.equal(connection.view().pending, null, 'seen once, it is not waited for any more');
});

const KEY = 'k'.repeat(40);
const ACCOUNT = 'a'.repeat(32);
/** Cloudflare's own answers for an account whose workers.dev name is `name`; the relay itself is healthy. */
const cloudflare = (name: string, calls: string[]) => async (url: string): Promise<Response> => {
  if (!url.startsWith('https://api.cloudflare.com/')) return healthy(url);
  calls.push(url.split('/workers/')[1] ?? url);
  return Response.json({ success: true, result: url.endsWith('/workers/subdomain') ? { subdomain: name } : {} });
};

test('set up again on another account, the relay moves only once the person knows the phones will not follow', async (t) => {
  const { connection, call, network } = await screen(t, SHARED, ({ kv }) => { kv.set('phones', [{ ...row('a', 'admin'), relay: SHARED }]); }, WAIT);
  await call('POST', '/connection', { on: true });
  const calls: string[] = [];
  network(cloudflare('first', calls));
  const install = (move?: boolean) => call('POST', '/cloudflare/install', { token: KEY, account: ACCOUNT, ...(move === undefined ? {} : { move }) });
  assert.deepEqual(await install(), { status: 409, body: { error: 'relay_moves' } });
  assert.deepEqual([calls, connection.view().via], [['subdomain'], 'shared'], 'nothing is published before the answer');
  assert.equal((await install(true)).status, 200);
  const first = `https://${workerName(connection.bridge.state().machine ?? '')}.first.workers.dev`;
  assert.deepEqual([connection.view().via, connection.view().origin], ['cloudflare', first]);
  assert.equal((await install()).status, 200, 'its only phone knows another relay: nobody loses this one');
});

test('the same relay set up again asks nothing', async (t) => {
  const calls: string[] = [];
  const { connection, call, network, kv } = await screen(t, null, () => {}, WAIT);
  network(cloudflare('first', calls));
  await call('POST', '/cloudflare/install', { token: KEY, account: ACCOUNT });
  const origin = connection.view().origin;
  kv.set('phones', [{ ...row('a', 'admin'), relay: origin }]);
  await connection.change({ via: 'tailscale' });
  await connection.change({ via: 'cloudflare' });
  assert.equal(connection.bridge.state().phones.length, 1);
  assert.equal((await call('POST', '/cloudflare/install', { token: KEY, account: ACCOUNT })).status, 200);
  network(cloudflare('second', calls));
  assert.deepEqual(await call('POST', '/cloudflare/install', { token: KEY, account: ACCOUNT }), { status: 409, body: { error: 'relay_moves' } });
  assert.equal(connection.view().origin, origin);
});

test('over Tailscale, setting up a relay reads this computer’s key again, and says so when it cannot', async (t) => {
  const { connection, call, network, closeVault } = await screen(t, null, (host) => host.closeVault(true), WAIT);
  network(cloudflare('first', []));
  assert.deepEqual(await call('POST', '/cloudflare/install', { token: KEY, account: ACCOUNT }), { status: 409, body: { error: 'setup_required' } });
  closeVault(false);
  assert.equal((await call('POST', '/cloudflare/install', { token: KEY, account: ACCOUNT })).status, 200);
  assert.equal(connection.view().via, 'cloudflare');
});

test('a setup that Cloudflare refuses still gives back the access the vault had held up', async (t) => {
  const { connection, call, network, closeVault } = await screen(t, SHARED, (host) => host.closeVault(true));
  await call('POST', '/connection', { on: true });
  closeVault(false);
  network(async () => Response.json({ success: false, errors: [{ code: 10000 }] }, { status: 403 }));
  assert.deepEqual(await call('POST', '/cloudflare/install', { token: KEY, account: ACCOUNT }), { status: 409, body: { error: 'cloudflare_token' } });
  assert.deepEqual([connection.view().via, connection.bridge.state().enabled], ['shared', true]);
});

test('a network that blocks public DNS does not hold the wait for ever: the relay itself is asked in the end', async (t) => {
  const { connection, network } = await screen(t, null, (host) => { published(host); host.network(healthy); }, { dns: async () => false, pollMs: 5 });
  network(healthy);
  await until('access on', () => connection.view().pending === null);
  assert.equal(connection.bridge.state().enabled, true);
});

test('a paired device cannot start a pairing, and the page knows it', async (t) => {
  const { call, as } = await screen(t, SHARED);
  assert.equal((await call('GET', '/state')).body.here, true);
  as({ ...ADMIN, session: false });
  assert.equal((await call('GET', '/state')).body.here, false);
  assert.deepEqual(await call('POST', '/pairing'), { status: 409, body: { error: 'here_required' } });
});

test('a disconnected phone is no longer notified, whichever way it came', async (t) => {
  const { call, as, silenced } = await screen(t, SHARED, ({ kv }) => { kv.set('phones', [row('a', 'admin'), row('m', 'member')]); });
  await call('DELETE', '/phones/m');
  assert.deepEqual(silenced, ['member device-m']);
  assert.equal((await call('POST', '/phones/silence', { device: 'tablet', account: 'member' })).status, 200);
  assert.deepEqual(silenced, ['member device-m', 'member tablet']);
  as(MEMBER);
  assert.deepEqual(await call('POST', '/phones/silence', { device: 'device-a', account: 'admin' }), { status: 409, body: { error: 'phone_not_found' } });
  assert.equal(silenced.length, 2);
});
