/** "My Cloudflare" of the mobile app: the calls sent to the Cloudflare API, without network. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  TOKEN_URL, bundledWorker, createCloudflare, publicDns, uploadForm, uploadMetadata, workerName, type WorkerBundle,
} from '../../../plugins/mobile-app/src/host/cloudflare.js';

const TOKEN = 'a'.repeat(40);
const ACCOUNT = '0123456789abcdef0123456789abcdef';
const MACHINE = 'Ab3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6kM9nP2q';
const API = 'https://api.cloudflare.com/client/v4';
const ok = (result: unknown): Response => Response.json({ success: true, result });
const fail = (status: number, code: number): Response => Response.json({ success: false, errors: [{ code }] }, { status });

type Answer = Response | ((init: RequestInit) => Response);
type Call = { url: string; method: string; headers: Headers; body: string };

/** Fake Cloudflare: answers by "METHOD path" and keeps every call. */
function fake(routes: Record<string, Answer>) {
  const calls: Call[] = [];
  const fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const method = init.method ?? 'GET';
    calls.push({ url, method, headers: new Headers(init.headers), body: String(init.body ?? '') });
    const key = `${method} ${url.replace(API, '')}`;
    const answer = routes[key] ?? routes[url];
    if (!answer) throw new Error(`unexpected call: ${key}`);
    return typeof answer === 'function' ? answer(init) : answer.clone();
  };
  return { fetch, calls };
}

const worker = (): WorkerBundle => ({ settings: bundledWorker().settings, modules: [{ name: 'worker.mjs', content: 'export default {}' }] });
const name = workerName(MACHINE);
const origin = `https://${name}.atelier.workers.dev`;
const upload = `PUT /accounts/${ACCOUNT}/workers/scripts/${name}`;
const metadataOf = (body: string) => JSON.parse(body.split('\r\n\r\n')[1]!.split('\r\n--')[0]!);

test('the Cloudflare key page ticks only the Workers permissions and account read', () => {
  const url = new URL(TOKEN_URL);
  assert.equal(url.origin + url.pathname, 'https://dash.cloudflare.com/profile/api-tokens');
  assert.deepEqual(JSON.parse(url.searchParams.get('permissionGroupKeys') ?? ''), [{ key: 'workers_scripts', type: 'edit' }, { key: 'account_settings', type: 'read' }]);
});

test('the Worker keeps the name of the relays already published', () => {
  assert.equal(name, 'timon-relay-ab3de6gh9j');
  assert.equal(workerName('abcdefghi-' + 'x'.repeat(33)), 'timon-relay-abcdefghix');
});

test('a badly pasted key is refused without calling Cloudflare', async () => {
  const { fetch, calls } = fake({});
  const cloudflare = createCloudflare({ fetch, worker });
  for (const token of ['', 'short', 'a b'.repeat(20), null]) await assert.rejects(cloudflare.accounts(token), { code: 'cloudflare_token' });
  assert.equal(calls.length, 0);
});

test('the key lists the accounts; a refused key has its own message', async () => {
  const good = fake({ 'GET /accounts?per_page=50': ok([{ id: ACCOUNT, name: 'Atelier' }]) });
  assert.deepEqual(await createCloudflare({ fetch: good.fetch, worker }).accounts(` ${TOKEN} `), [{ id: ACCOUNT, name: 'Atelier' }]);
  assert.equal(good.calls[0]?.headers.get('authorization'), `Bearer ${TOKEN}`);

  const refused = fake({ 'GET /accounts?per_page=50': fail(403, 10000) });
  await assert.rejects(createCloudflare({ fetch: refused.fetch, worker }).accounts(TOKEN), { code: 'cloudflare_token' });
  const empty = fake({ 'GET /accounts?per_page=50': ok([]) });
  await assert.rejects(createCloudflare({ fetch: empty.fetch, worker }).accounts(TOKEN), { code: 'cloudflare_no_account' });
});

test('no network permission, no network and an unexpected answer each have their message, never the key', async () => {
  const code = async (fetch: () => Promise<Response>): Promise<unknown> => {
    const error: unknown = await createCloudflare({ fetch, worker }).accounts(TOKEN).then(() => null, (e: unknown) => e);
    assert.ok(error instanceof Error && !String(error.stack).includes(TOKEN));
    return error.message;
  };
  assert.equal(await code(async () => { throw Object.assign(new Error('refused'), { name: 'PluginPolicyError' }); }), 'cloudflare_denied');
  assert.equal(await code(async () => { throw new TypeError('fetch failed'); }), 'cloudflare_unreachable');
  assert.equal(await code(async () => new Response('<html>', { status: 502 })), 'cloudflare_failed');
});

test('first installation: subdomain created, Durable Object migrated, workers.dev enabled', async () => {
  const { fetch, calls } = fake({
    [`GET /accounts/${ACCOUNT}/workers/subdomain`]: fail(404, 10007),
    [`PUT /accounts/${ACCOUNT}/workers/subdomain`]: (init) => ok({ subdomain: JSON.parse(String(init.body)).subdomain }),
    [`GET /accounts/${ACCOUNT}/workers/services/${name}`]: fail(404, 10090),
    [upload]: ok({ id: name }),
    [`POST /accounts/${ACCOUNT}/workers/scripts/${name}/subdomain`]: ok({ enabled: true }),
    [`https://${name}.timon-abc123de.workers.dev/health`]: Response.json({ ok: true }),
  });
  const cloudflare = createCloudflare({ fetch, worker, random: () => 'abc123de-0000', wait: async () => {}, dns: async () => true });
  assert.deepEqual(await cloudflare.install(TOKEN, ACCOUNT, MACHINE), { origin: `https://${name}.timon-abc123de.workers.dev`, ready: true });

  const form = calls.find((call) => call.method === 'PUT' && call.url.endsWith(`/scripts/${name}`));
  assert.match(form?.headers.get('content-type') ?? '', /^multipart\/form-data; boundary=timon-/);
  const metadata = metadataOf(form?.body ?? '');
  assert.deepEqual(metadata.migrations, { new_tag: 'v1', steps: [{ new_sqlite_classes: ['Machine'] }] });
  assert.deepEqual(metadata.bindings.find((binding: { name: string }) => binding.name === 'ALLOWED_HOSTS'), { type: 'plain_text', name: 'ALLOWED_HOSTS', text: MACHINE });
  assert.deepEqual(metadata.observability, { enabled: false });
  const enable = calls.find((call) => call.url.endsWith('/subdomain') && call.method === 'POST');
  assert.deepEqual(JSON.parse(enable?.body ?? ''), { enabled: true, previews_enabled: false });
  // The key goes only to the Cloudflare API, never to the relay.
  assert.equal(calls.filter((call) => !call.url.startsWith(API)).length, 1);
  for (const call of calls) if (!call.url.startsWith(API)) assert.equal(call.headers.get('authorization'), null);
});

test('a subdomain already taken is drawn again, any other refusal stops', async () => {
  const names: string[] = [];
  const install = (refusal: number) => {
    const { fetch } = fake({
      [`GET /accounts/${ACCOUNT}/workers/subdomain`]: fail(404, 10007),
      [`PUT /accounts/${ACCOUNT}/workers/subdomain`]: (init) => { names.push(JSON.parse(String(init.body)).subdomain); return fail(409, refusal); },
    });
    return createCloudflare({ fetch, worker, wait: async () => {}, dns: async () => true }).install(TOKEN, ACCOUNT, MACHINE);
  };
  await assert.rejects(install(10031), { code: 'cloudflare_subdomain' });
  assert.equal(new Set(names).size, 3);
  names.length = 0;
  await assert.rejects(install(10032), { code: 'cloudflare_subdomain' });
  assert.equal(names.length, 1);
});

test('update: subdomain kept, no migration sent again, relay not reachable yet', async () => {
  const { fetch, calls } = fake({
    [`GET /accounts/${ACCOUNT}/workers/subdomain`]: ok({ subdomain: 'atelier' }),
    [`GET /accounts/${ACCOUNT}/workers/services/${name}`]: ok({ default_environment: { script: { migration_tag: 'v1' } } }),
    [upload]: ok({}),
    [`POST /accounts/${ACCOUNT}/workers/scripts/${name}/subdomain`]: ok({ enabled: true }),
    [`${origin}/health`]: () => { throw new TypeError('relay not ready yet'); },
  });
  const cloudflare = createCloudflare({ fetch, worker, wait: async () => {}, dns: async () => true });
  assert.deepEqual(await cloudflare.install(TOKEN, ACCOUNT, MACHINE), { origin, ready: false });
  const form = calls.find((call) => call.method === 'PUT');
  assert.equal(metadataOf(form?.body ?? '').migrations, undefined);
});

test('installation refuses a doubtful account or identity before any call', async () => {
  const { fetch, calls } = fake({});
  const cloudflare = createCloudflare({ fetch, worker });
  await assert.rejects(cloudflare.install(TOKEN, '../other', MACHINE), { code: 'cloudflare_no_account' });
  await assert.rejects(cloudflare.install(TOKEN, ACCOUNT, null), { code: 'identity_unreadable' });
  assert.equal(calls.length, 0);
});

test('the form carries each module as a JavaScript module', () => {
  const { body, type } = uploadForm({ main_module: 'worker.mjs' }, [{ name: 'worker.mjs', content: 'A' }, { name: 'bytes.mjs', content: 'B' }]);
  const boundary = type.split('boundary=')[1];
  assert.equal(body.split(`--${boundary}`).length, 5);
  assert.match(body, /name="bytes.mjs"; filename="bytes.mjs"\r\nContent-Type: application\/javascript\+module\r\n\r\nB\r\n/);
  assert.ok(body.endsWith(`--${boundary}--\r\n`));
});

test('the embedded Worker is what gets uploaded, entry first, with its bindings', () => {
  const { settings, modules } = bundledWorker();
  assert.deepEqual(modules.map((module) => module.name), ['worker.mjs', 'index.mjs', 'bytes.mjs', 'guard.mjs']);
  const metadata = uploadMetadata(settings, [MACHINE], false);
  assert.deepEqual(metadata.bindings.map((binding) => `${binding.type}:${binding.name}`), ['durable_object_namespace:MACHINE', 'plain_text:ALLOWED_HOSTS', 'ratelimit:PER_IP', 'ratelimit:PER_PHONE']);
});

test('the manifest declares Cloudflare and the workers.dev addresses', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../../plugins/mobile-app/package.json', import.meta.url), 'utf8')) as { timon: { http: { hosts: { host: string }[] } } };
  const hosts = manifest.timon.http.hosts.map((entry) => entry.host);
  assert.ok(hosts.includes('api.cloudflare.com'));
  assert.ok(hosts.includes('*.workers.dev'));
});

test('while public DNS does not know the address, the computer never asks its own resolver', async () => {
  const { fetch, calls } = fake({
    [`GET /accounts/${ACCOUNT}/workers/subdomain`]: ok({ subdomain: 'atelier' }),
    [`GET /accounts/${ACCOUNT}/workers/services/${name}`]: fail(404, 10090),
    [upload]: ok({}),
    [`POST /accounts/${ACCOUNT}/workers/scripts/${name}/subdomain`]: ok({ enabled: true }),
  });
  const asked: string[] = [];
  const cloudflare = createCloudflare({ fetch, worker, wait: async () => {}, dns: async (host) => { asked.push(host); return false; } });
  assert.deepEqual(await cloudflare.install(TOKEN, ACCOUNT, MACHINE), { origin, ready: false });
  assert.equal(calls.filter((call) => call.url.includes('/health')).length, 0);
  assert.ok(asked.length > 0 && asked.every((host) => host === new URL(origin).host));
});

test('watching targets only the relay workers.dev addresses', async () => {
  const asked: string[] = [];
  const cloudflare = createCloudflare({ fetch: async () => Response.json({ ok: true }), worker, dns: async (host) => { asked.push(host); return true; } });
  for (const other of ['https://example.org', 'http://' + new URL(origin).host, origin + '/path', 'https://other.atelier.workers.dev']) assert.equal(await cloudflare.online(other), false);
  assert.equal(asked.length, 0);
  assert.equal(await cloudflare.online(origin), true);
});

test('publicDns asks the workers.dev name servers, never a caching resolver', async () => {
  const asked: { host: string; servers: readonly string[] }[] = [];
  const make = () => {
    let servers: readonly string[] | null = null;
    return {
      setServers(list: readonly string[]) { servers = list; },
      async resolveNs() { return ['clyde.ns.cloudflare.com']; },
      async resolve4(host: string): Promise<string[]> {
        if (!servers) return ['173.245.58.223'];
        asked.push({ host, servers });
        throw Object.assign(new Error('dns'), { code: host.includes('ready') ? 'ENODATA' : 'ENOTFOUND' });
      },
    };
  };
  assert.equal(await publicDns('timon-relay-a.ready.workers.dev', { make }), true);
  assert.equal(await publicDns('timon-relay-a.absent.workers.dev', { make }), false);
  assert.deepEqual(asked.map((ask) => ask.servers), [['173.245.58.223'], ['173.245.58.223']]);
});
