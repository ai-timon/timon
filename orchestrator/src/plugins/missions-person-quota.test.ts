/**
 * Who takes the `pluginPolicy.spawn` quota on `ctx.missions`: a person's own
 * request needs the approval only, and only until its response starts. The
 * refusals carry the weight: a job, an event handler, a mission's token, a
 * stream and whatever a request leaves running behind it still count.
 */
import { createTestAccount, grantTestPermissions } from '../../tests/helpers/accounts.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { Context } from '@deepseek-ai/cordis';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-plugin-person-quota-'));
await import('../../tests/helpers/paid-license.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createHttpPlugin } = await import('../kernel/http-service.js');
const { createDaemonAuthMiddleware } = await import('../plugins-bundled/http/auth.js');
const { hashSessionToken, issueSessionToken, SESSION_COOKIE } = await import('../users/session.js');
const { readManifest, PLUGIN_API_VERSION } = await import('./manifest.js');
const { createPluginContext, daemonHost, PLUGIN_ROUTE_PREFIX } = await import('./context.js');
const { runPluginRequest } = await import('./als.js');
const { deliverPluginGoogleEvent } = await import('./google-facade.js');
const { dbApi } = await import('../db.js');
const { bus } = await import('../bus.js');
const { upsertAgent } = await import('../agent.js');
const { TimonConfigSchema } = await import('../config/schema.js');
const { resetConfig, setConfig } = await import('../config/load.js');
const { assertSpawnAllowed, resetPluginPolicyState, setLivePluginSpawnLimit, spawnCardsSettled } = await import('./policy.js');
const { mountOfficialProviders } = await import('../../tests/helpers/official-providers.js');
await mountOfficialProviders();

const ID = 'acme-clicks';
const AGENT = 'acme.lead';
upsertAgent({
  name: AGENT, system_prompt: 'Test.',
  config: { backend: 'claude', cwd: mkdtempSync(join(tmpdir(), 'timon-person-quota-cwd-')), skills: [], mcp_servers: [], memory_scope: 'NONE' },
} as never);

const adaId = randomUUID();
const ada = createTestAccount(dbApi, { id: adaId, email: 'ada@example.test', name: 'Ada', passwordHash: 'unused' });
grantTestPermissions(dbApi, adaId, [`plugin:${ID}`, 'missions:spawn']);
dbApi.createMission('m-ada', AGENT, 'work', undefined, ada.id);
dbApi.createMission('m-job', AGENT, 'work', undefined, `plugin:${ID}`);
dbApi.upsertProject('acme', {});
const token = issueSessionToken();
dbApi.createSession({ tokenHash: hashSessionToken(token), userId: ada.id, expiresAt: Date.now() + 600_000 });

const identity = {
  viewer: { id: ada.id, isSuperadmin: false, permissions: dbApi.listPermissionsForUser(ada.id) },
  user: { id: ada.id, email: ada.email, name: ada.name, is_superadmin: false },
  ownerUserId: ada.id,
};
const asPerson = <T>(fn: () => Promise<T>) => runPluginRequest({ ...identity, person: true as const, caller: { kind: 'person' as const } }, fn);
const asMission = <T>(fn: () => Promise<T>) => runPluginRequest({ ...identity, caller: { kind: 'mission' as const }, callerMissionId: 'm-ada' }, fn);

const app = express();
app.use(createDaemonAuthMiddleware({ token: 'test-daemon', required: true }));
const root = new Context();
await root.plugin(createHttpPlugin(app));
let inner!: Context;
await root.plugin({ name: 'holder', apply(ctx: Context) { inner = ctx; } });
const manifest = readManifest({
  timon: { id: ID, apiVersion: PLUGIN_API_VERSION, permissions: ['missions:control', 'missions:read', 'missions:spawn', 'missions:transcript', 'events:subscribe', 'projects:read', 'accounts:act-for', 'google:use'], google: { scopes: ['gmail.readonly'] } },
});
if (!manifest.ok) throw new Error(manifest.message);
const base = daemonHost(root);
const plugin = createPluginContext(inner, { manifest: manifest.manifest, version: '1.0.0' }, {
  ...base, missions: { ...base.missions, spawn: async () => randomUUID() },
});
const router = plugin.router();
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const call = (path: string, init: RequestInit = {}) => fetch(
  `http://127.0.0.1:${(server.address() as AddressInfo).port}${PLUGIN_ROUTE_PREFIX}/${ID}${path}`,
  { method: 'POST', headers: { cookie: `${SESSION_COOKIE}=${token}` }, ...init },
);
after(async () => {
  server.close();
  server.closeAllConnections();
  await root.fiber.dispose();
  resetConfig();
  resetPluginPolicyState();
});

function policy(spawn: Record<string, unknown> = {}): void {
  setConfig(TimonConfigSchema.parse({ pluginPolicy: { spawn: { approved: [ID], ...spawn } } }));
  resetPluginPolicyState();
}
const spawn = () => plugin.missions.spawn({ agent: AGENT, mission: 'go' });
/** `ok`, `quota` or `policy` for the gate, else the code of a call that got past it. */
const outcome = (fn: () => Promise<unknown>): Promise<string> => fn().then(() => 'ok', (e: Error & { code?: string }) => {
  if (e.name === 'PluginPolicyError') return /quota reached/.test(e.message) ? 'quota' : 'policy';
  return e.code ?? e.message;
});
async function times(n: number, fn: () => Promise<unknown>): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(await outcome(fn));
  return out;
}
/** Places the window still has, taking them all. */
function slotsLeft(): number {
  for (let n = 0; ; n++) {
    try { assertSpawnAllowed(ID); } catch { return n; }
  }
}
const FIVE_THEN_REFUSED = ['ok', 'ok', 'ok', 'ok', 'ok', 'quota'];

test('a person\'s spawns, messages, forks and summaries leave the whole quota to unattended work', async () => {
  policy();
  assert.deepEqual(await times(6, () => asPerson(spawn)), Array(6).fill('ok'));
  assert.deepEqual(await times(6, () => asPerson(() => plugin.missions.send('m-ada', 'hi'))), Array(6).fill('not_running'));
  assert.deepEqual(await times(6, () => asPerson(() => plugin.missions.fork('m-ada', { to: 'nobody.here' }))), Array(6).fill('failed'));
  // Ada's grant on the plugin does not make its summary succeed here: only the gate is judged.
  assert.equal((await times(6, () => asPerson(() => plugin.missions.summarize('m-ada')))).includes('quota'), false);
  assert.equal(slotsLeft(), 5);
});

test('a person goes on once unattended work has used the quota up', async () => {
  policy();
  assert.equal(slotsLeft(), 5);
  assert.equal(await outcome(() => asPerson(spawn)), 'ok');
  assert.equal(await outcome(spawn), 'quota', 'the job is still held');
});

test('a person still needs the operator\'s approval, and `max: 0` refuses them too', async () => {
  const calls = [
    spawn,
    () => plugin.missions.send('m-ada', 'hi'),
    () => plugin.missions.fork('m-ada', { to: AGENT }),
    () => plugin.missions.summarize('m-ada'),
  ];
  for (const [settings, expected] of [
    [{ approved: [] }, 'policy'], [{ denied: [ID] }, 'policy'], [{ max: 0 }, 'quota'],
  ] as const) {
    policy(settings);
    for (const fn of calls) assert.equal(await outcome(() => asPerson(fn)), expected, JSON.stringify(settings));
  }
});

test('a job and a mission\'s token are refused the sixth', async () => {
  policy();
  assert.deepEqual(await times(6, spawn), FIVE_THEN_REFUSED);
  policy();
  assert.deepEqual(await times(6, () => asMission(spawn)), FIVE_THEN_REFUSED);
});

/** One kind per delivery channel whose handlers run as the plugin, and how the daemon announces it. */
const PLUGIN_OWN_EVENTS = {
  // A mission of the plugin's own: no account to enter.
  turn_complete: () => bus.publish({ kind: 'turn_complete', missionId: 'm-job', outcome: 'success' }),
  project_updated: () => bus.publish({ kind: 'project_updated', slug: 'acme', changed: ['name'], origin: { kind: 'user', id: ada.id } }),
  account_link_accepted: () => bus.publish({
    kind: 'account_link', event: 'accepted', linkId: 'l-1', pluginId: ID, userId: ada.id, subject: 'peer', reasonCode: null,
  }),
  'google.account.changed': () => deliverPluginGoogleEvent([ID], { kind: 'google.account.changed', account: 'ada@example.test', change: 'connected' }),
  // Handed over inside the emission itself, not by a queue.
  task_done: () => bus.publish({ kind: 'task_done', taskId: 't-1' }),
} as const;

for (const [kind, announce] of Object.entries(PLUGIN_OWN_EVENTS)) {
  test(`a \`${kind}\` handler counts, even for an event a person's request caused`, async () => {
    policy();
    const seen: string[] = [];
    const done = Promise.withResolvers<void>();
    const off = plugin.events.on(kind as keyof typeof PLUGIN_OWN_EVENTS, async () => {
      seen.push(await outcome(spawn));
      if (seen.length === 6) done.resolve();
    });
    await asPerson(async () => {
      for (let i = 0; i < 6; i++) announce();
      await done.promise;
    });
    off();
    assert.deepEqual(seen.sort(), FIVE_THEN_REFUSED);
  });
}

async function cardOpen(): Promise<boolean> {
  await spawnCardsSettled();
  return dbApi.listActiveNotifications('action_required').some((n) => n.anchor === `plugin-spawn:${ID}`);
}

test('a person\'s call leaves the quota card open while the quota of unattended work is full', async () => {
  policy();
  assert.deepEqual(await times(6, spawn), FIVE_THEN_REFUSED);
  assert.equal(await cardOpen(), true);
  assert.equal(await outcome(() => asPerson(spawn)), 'ok');
  assert.equal(await cardOpen(), true, 'the job is still refused');
  // With room in the window again, the same call answers the card.
  policy();
  assert.equal(await outcome(() => asPerson(spawn)), 'ok');
  assert.equal(await cardOpen(), false);
});

test('a limit of the plugin\'s own holds for a person as the shared one does', async () => {
  policy({ byPlugin: { [ID]: 0 } });
  assert.equal(await outcome(() => asPerson(spawn)), 'quota', 'its own 0 refuses a person too');
  policy({ max: 0, byPlugin: { [ID]: 2 } });
  assert.equal(await outcome(() => asPerson(spawn)), 'quota', 'the shared 0 wins over its own limit');

  policy({ byPlugin: { [ID]: 2 } });
  assert.deepEqual(await times(3, spawn), ['ok', 'ok', 'quota']);
  assert.equal(await outcome(() => asPerson(spawn)), 'ok');
  assert.equal(await cardOpen(), true, 'its own limit is still full');
});

test('without a limit, a person\'s call is not counted and closes the card', async () => {
  policy();
  assert.deepEqual(await times(6, spawn), FIVE_THEN_REFUSED);
  assert.equal(await cardOpen(), true);
  // The window stays full: only the limit changes, as from the plugin's page.
  setLivePluginSpawnLimit(ID, null);
  assert.equal(await outcome(() => asPerson(spawn)), 'ok');
  assert.equal(await cardOpen(), false);

  policy({ byPlugin: { [ID]: null } });
  assert.deepEqual(await times(6, () => asPerson(spawn)), Array(6).fill('ok'));
  setLivePluginSpawnLimit(ID, 'shared');
  assert.equal(slotsLeft(), 5, 'nothing was counted');
});

test('over HTTP, a call counts again once the response has started or the connection has closed', async () => {
  router.post('/open', async (_req, res) => { res.json(await times(6, spawn)); });
  // A stream the person's page keeps open: its first chunk ends the exemption.
  router.get('/stream', async (_req, res) => {
    res.write(' ');
    res.end(JSON.stringify(await times(6, spawn)));
  });
  const late = Promise.withResolvers<string[]>();
  router.post('/answered', (_req, res) => {
    res.json({ ok: true });
    void times(6, spawn).then(late.resolve, late.reject);
  });
  const entered = Promise.withResolvers<void>();
  const gone = Promise.withResolvers<string[]>();
  router.post('/abandoned', (_req, res) => {
    // Never answered: the browser leaves first.
    res.once('close', () => { void times(6, spawn).then(gone.resolve, gone.reject); });
    entered.resolve();
  });

  policy();
  assert.deepEqual(await (await call('/open')).json(), Array(6).fill('ok'));
  assert.equal(slotsLeft(), 5);

  policy();
  assert.deepEqual(await (await call('/stream', { method: 'GET' })).json(), FIVE_THEN_REFUSED);

  policy();
  assert.equal((await call('/answered')).status, 200);
  assert.deepEqual(await late.promise, FIVE_THEN_REFUSED);

  policy();
  const abort = new AbortController();
  const left = assert.rejects(call('/abandoned', { signal: abort.signal }));
  await entered.promise;
  abort.abort();
  await left;
  assert.deepEqual(await gone.promise, FIVE_THEN_REFUSED);
});
