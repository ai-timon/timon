/**
 * The blank widgets (`plugins/blank-widget`), mounted by the real loader over
 * the built package. The refusals matter most: anonymous, the daemon token,
 * another account, a mission where a person is expected and the reverse, and an
 * agent writing over another agent's page.
 */
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Context } from '@deepseek-ai/cordis';
import express from 'express';
import { createTestAccount, grantTestPermissions } from '../../tests/helpers/accounts.js';

const { createHttpPlugin } = await import('../kernel/http-service.js');
const { daemonHost } = await import('./context.js');
const { PluginLoader } = await import('./loader.js');
const { resolveBuiltins } = await import('./builtin.js');
const { bus } = await import('../bus.js');
const { db, dbApi } = await import('../db.js');
const { agentDir, PLUGINS_DIR } = await import('../paths.js');
const { setRedactionSource } = await import('../secrets/redact.js');
const { DOCUMENT_CSP, MAX_HTML_BYTES } = await import('../ui-documents/model.js');

/** Like any package, it is opened to an ordinary account by a grant. */
const account = (name: string, isSuperadmin = false, grants = ['plugin:blank-widget']) => {
  const { id } = createTestAccount(dbApi, { email: `${name}@example.com`, name, passwordHash: 'x', isSuperadmin });
  if (!isSuperadmin) grantTestPermissions(dbApi, id, grants);
  return id;
};
const ada = account('ada');
const ben = account('ben');
const admin = account('admin', true);
const ungranted = account('cleo', false, []);

/** The agents exist on disk: an author that does not is nobody's hold. */
for (const name of ['writer', 'other']) {
  mkdirSync(agentDir(name), { recursive: true });
  writeFileSync(join(agentDir(name), 'config.json'), '{}');
}
const mission = (agent: string, owner: string | null, cwd?: string): string => {
  const id = randomUUID();
  dbApi.createMission(id, agent, 'work', undefined, owner);
  if (cwd) db.prepare('UPDATE missions SET cwd_override = ? WHERE id = ?').run(cwd, id);
  return id;
};

type Fake = { kind: 'daemon-token' | 'session' | 'api-token'; userId?: string; missionId?: string | null };
const session = (userId: string): Fake => ({ kind: 'session', userId });
const agentOf = (missionId: string, userId = ada): Fake => ({ kind: 'api-token', userId, missionId });
const daemon: Fake = { kind: 'daemon-token' };

/** One daemon over the test home: started again, it reads the same database. */
async function start() {
  const root = new Context();
  const app = express();
  app.use(express.json({ limit: '25mb' }));
  app.use((req, _res, next) => {
    const raw = req.header('x-test-auth');
    if (raw) {
      const fake = JSON.parse(raw) as Fake;
      const user = fake.userId ? dbApi.getUserById(fake.userId) ?? null : null;
      req.auth = { kind: fake.kind, user, isSuperadmin: fake.kind === 'daemon-token' || !!user?.is_superadmin, missionId: fake.missionId ?? null };
    }
    next();
  });
  await root.plugin(createHttpPlugin(app));
  const loader = new PluginLoader(root, {
    dir: PLUGINS_DIR, host: daemonHost(root), publicKeys: [],
    builtins: () => resolveBuiltins({ release: null }).filter((b) => b.pkg === '@timon-ai/plugin-blank-widget'),
    plugins: () => ({}),
  });
  const [record] = await loader.update();
  assert.equal(record?.state, 'active', record?.reason ?? undefined);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    base: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/plugins/blank-widget/widgets`,
    async stop() {
      server.closeAllConnections();
      await new Promise((resolve) => { server.close(resolve); });
      await loader.dispose();
      await root.fiber.dispose();
    },
  };
}
let daemonUnderTest = await start();
test.after(() => daemonUnderTest.stop());

function send(method: string, path: string, auth: Fake | null, body?: unknown): Promise<Response> {
  return fetch(`${daemonUnderTest.base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(auth ? { 'x-test-auth': JSON.stringify(auth) } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
type View = { id: string; title: string; status: string; author: string | null; revision: number; updatedAt: number | null; writable?: boolean; html?: string };
async function widget(res: Response | Promise<Response>, status = 200): Promise<View> {
  const answer = await res;
  assert.equal(answer.status, status, await answer.clone().text());
  return ((await answer.json()) as { widget: View }).widget;
}
async function refused(res: Promise<Response>, status: number, error?: string): Promise<void> {
  const answer = await res;
  const text = await answer.text();
  assert.equal(answer.status, status, text);
  if (error) assert.equal((JSON.parse(text) as { error: string }).error, error);
}
const add = (title = 'Blank widget', owner = ada) => widget(send('POST', '', session(owner), { title }), 201);
const list = async (auth: Fake): Promise<View[]> => ((await (await send('GET', '', auth)).json()) as { widgets: View[] }).widgets;
const PAGE = '<!doctype html><p>Sales</p>';

test('anonymous is refused on every route', async () => {
  const { id } = await add();
  for (const [method, path, body] of [
    ['GET', '', undefined], ['POST', '', { title: 'x' }], ['GET', `/${id}`, undefined], ['PATCH', `/${id}`, { title: 'x' }],
    ['POST', `/${id}/empty`, {}], ['DELETE', `/${id}`, undefined], ['GET', `/${id}/document`, undefined], ['PUT', `/${id}/content`, { html: PAGE }],
  ] as const) await refused(send(method, path, null, body), 401);
  assert.equal((await widget(send('GET', `/${id}`, session(ada)))).status, 'blank', 'nothing was written');
});

test('the daemon token, and a token of no mission, reach nothing', async () => {
  const { id } = await add();
  for (const auth of [daemon, { kind: 'api-token', userId: ada, missionId: null } as Fake]) {
    await refused(send('GET', '', auth), 403);
    await refused(send('PUT', `/${id}/content`, auth, { html: PAGE }), 403);
    await refused(send('GET', `/${id}/document`, auth), 403);
  }
});

test('an account the package is not open to does not learn that it exists', async () => {
  await refused(send('GET', '', session(ungranted)), 404, 'unknown plugin');
  await refused(send('POST', '', session(ungranted), { title: 'x' }), 404, 'unknown plugin');
});

test('a person adds, names and removes; an agent does none of it, and a person does not write the page', async () => {
  const { id } = await add();
  const agent = agentOf(mission('writer', ada));
  await refused(send('POST', '', agent, { title: 'Mine' }), 403);
  await refused(send('PATCH', `/${id}`, agent, { title: 'Mine' }), 403);
  await refused(send('POST', `/${id}/empty`, agent, {}), 403);
  await refused(send('DELETE', `/${id}`, agent), 403);
  await refused(send('PUT', `/${id}/content`, session(ada), { html: PAGE }), 403);
  assert.equal((await widget(send('PATCH', `/${id}`, session(ada), { title: 'Sales' }))).title, 'Sales');
  assert.equal((await send('DELETE', `/${id}`, session(ada))).status, 200);
  await refused(send('GET', `/${id}`, session(ada)), 404);
});

test('an agent fills a blank widget: author and date shown, page served sandboxed to the owner only', async () => {
  const { id } = await add();
  const agent = agentOf(mission('writer', ada));
  const before = Date.now();
  const filled = await widget(send('PUT', `/${id}/content`, agent, { html: PAGE }));
  assert.deepEqual([filled.status, filled.author, filled.title, filled.revision], ['filled', 'writer', 'Blank widget', 1]);
  assert.ok(filled.updatedAt! >= before);
  assert.ok(!('html' in (await widget(send('GET', `/${id}`, session(ada))))), 'the page leaves through /document only');
  assert.equal((await widget(send('GET', `/${id}`, agent))).html, PAGE, 'its author reads it back to change it');

  const document = await send('GET', `/${id}/document`, session(ada));
  assert.equal(document.status, 200);
  assert.equal(document.headers.get('content-security-policy'), DOCUMENT_CSP);
  assert.equal(document.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(document.headers.get('cache-control'), 'private, no-store');
  assert.match(await document.text(), /^<!doctype html><script>[\s\S]*<p>Sales<\/p>$/);
  await refused(send('GET', `/${id}/document`, agent), 403);
});

test('another account sees nothing of it, superadmin included', async () => {
  const { id } = await add();
  const strangerMission = agentOf(mission('writer', ben), ben);
  for (const auth of [session(ben), session(admin), strangerMission]) {
    await refused(send('GET', `/${id}`, auth), 404);
    assert.ok(!(await list(auth)).some((w) => w.id === id));
  }
  await refused(send('GET', `/${id}/document`, session(admin)), 404);
  await refused(send('PUT', `/${id}/content`, strangerMission, { html: PAGE }), 404);
  await refused(send('DELETE', `/${id}`, session(ben)), 404);
  // A mission that names another account's token holder is not that account's.
  await refused(send('GET', '', agentOf(mission('writer', ben), ada)), 403);
});

test('a page belongs to the agent that wrote it until the person empties the widget', async () => {
  const { id } = await add();
  const other = agentOf(mission('other', ada));
  await widget(send('PUT', `/${id}/content`, agentOf(mission('writer', ada)), { html: PAGE }));
  await refused(send('PUT', `/${id}/content`, other, { html: '<p>Mine</p>' }), 409, 'held_by_another_agent');
  const seen = await widget(send('GET', `/${id}`, other));
  assert.equal(seen.writable, false);
  assert.ok(!('html' in seen), 'nor does it read the page');
  assert.equal((await widget(send('PUT', `/${id}/content`, agentOf(mission('writer', ada)), { html: '<p>Later</p>' }))).revision, 2, 'from a later mission');

  const emptied = await widget(send('POST', `/${id}/empty`, session(ada), {}));
  assert.deepEqual([emptied.status, emptied.author, emptied.updatedAt], ['blank', null, null]);
  await refused(send('GET', `/${id}/document`, session(ada)), 404);
  assert.equal((await widget(send('PUT', `/${id}/content`, other, { html: '<p>Mine</p>' }))).author, 'other');
});

test('a renamed agent keeps its page; one that is gone holds nothing', async () => {
  const { id } = await add();
  await widget(send('PUT', `/${id}/content`, agentOf(mission('writer', ada)), { html: PAGE }));
  bus.publish({
    kind: 'agent_updated', changed: ['name'], previousName: 'writer',
    agent: { name: 'no-longer-there', backend: 'claude', model: null, project: null, role: null, has_system_prompt: false, created_by: null },
  });
  assert.equal((await widget(send('GET', `/${id}`, session(ada)))).author, 'no-longer-there');
  assert.equal((await widget(send('PUT', `/${id}/content`, agentOf(mission('other', ada)), { html: PAGE }))).author, 'other');
});

test('several widgets keep their own content, and the name the person gave', async () => {
  const [a, b] = [await add('Blank widget'), await add('Blank widget 2')];
  const agent = agentOf(mission('writer', ada));
  await widget(send('PATCH', `/${a.id}`, session(ada), { title: 'My numbers' }));
  assert.equal((await widget(send('PUT', `/${a.id}/content`, agent, { html: '<p>A</p>' }))).title, 'My numbers');
  assert.equal((await widget(send('PUT', `/${b.id}/content`, agent, { html: '<p>B</p>' }))).title, b.title);
  assert.match(await (await send('GET', `/${a.id}/document`, session(ada))).text(), /<p>A<\/p>/);
  assert.match(await (await send('GET', `/${b.id}/document`, session(ada))).text(), /<p>B<\/p>/);
});

test('what a request carries is checked: shape, size, title, path', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'timon-blank-widget-'));
  writeFileSync(join(cwd, 'page.html'), '<p>From a file</p>');
  const { id } = await add();
  const agent = agentOf(mission('writer', ada, cwd));
  for (const body of [{}, { html: '' }, { html: PAGE, path: join(cwd, 'page.html') }, { html: PAGE, command: 'date' }, { html: PAGE, title: 'Renamed' }]) {
    await refused(send('PUT', `/${id}/content`, agent, body), 400, 'invalid_request');
  }
  await refused(send('PUT', `/${id}/content`, agent, { html: 'é'.repeat(MAX_HTML_BYTES / 2 + 1) }), 413, 'document_too_large'); // french-ok: a two-byte letter that doubles the UTF-8 size
  assert.notEqual((await send('PUT', `/${id}/content`, agent, { path: join(tmpdir(), 'elsewhere.html') })).status, 200, 'outside the working directory');
  await refused(send('GET', '/not-an-id', session(ada)), 404);
  await refused(send('POST', '', session(ada), { title: 'x', html: PAGE }), 400, 'invalid_request');
  assert.equal((await widget(send('GET', `/${id}`, session(ada)))).revision, 0, 'nothing refused was kept');
  await widget(send('PUT', `/${id}/content`, agent, { path: join(cwd, 'page.html') }));
  assert.match(await (await send('GET', `/${id}/document`, session(ada))).text(), /From a file/);
});

test('a secret of the vault is masked before the page is kept', async (t) => {
  setRedactionSource(() => ['sk-very-secret-value-123456']);
  t.after(() => { setRedactionSource(() => []); });
  const { id } = await add();
  await widget(send('PUT', `/${id}/content`, agentOf(mission('writer', ada)), { html: '<p>sk-very-secret-value-123456</p>' }));
  assert.ok(!(await (await send('GET', `/${id}/document`, session(ada))).text()).includes('sk-very-secret-value-123456'));
});

test('the content survives a restart, and its owner alone is told of a change', async () => {
  const { id } = await add('Kept');
  const told: Array<string | null | undefined> = [];
  const hear = (event: { kind: string; ownerUserId?: string | null }) => { if (event.kind.startsWith('plugin')) told.push(event.ownerUserId); };
  bus.on('event', hear);
  await widget(send('PUT', `/${id}/content`, agentOf(mission('writer', ada)), { html: PAGE }));
  bus.off('event', hear);
  assert.deepEqual(told, [ada]);
  const before = await widget(send('GET', `/${id}`, session(ada)));
  await daemonUnderTest.stop();
  daemonUnderTest = await start();
  assert.deepEqual(await widget(send('GET', `/${id}`, session(ada))), before);
  assert.match(await (await send('GET', `/${id}/document`, session(ada))).text(), /<p>Sales<\/p>/);
});

test('the two tools: list, fill, read back, and a plain word when the package is off', async () => {
  const { handlers } = await import('../../bin/mcp-tools-blank-widgets.mjs') as unknown as {
    handlers: Record<string, (args: Record<string, unknown>, context: { call: Call; env: { missionId?: string }; hostFiles: boolean }) => Promise<unknown>>;
  };
  type Call = (method: string, path: string, body?: unknown) => Promise<unknown>;
  const { id } = await add('From the tools');
  const missionId = mission('writer', ada);
  // The error text of `httpCaller` (bin/timon-mcp-catalog.mjs), which the tools read.
  const call: Call = async (method, path, body) => {
    const res = await send(method, path.replace('/api/plugins/blank-widget/widgets', ''), agentOf(missionId), body);
    const data = await res.json() as { error?: string };
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${data.error}`);
    return data;
  };
  const context = { call, env: { missionId }, hostFiles: true };
  const { widgets } = await handlers.widgets_blank_get!({}, context) as { widgets: View[] };
  assert.deepEqual(widgets.filter((w) => w.id === id).map(({ status, writable }) => [status, writable]), [['blank', true]]);
  assert.equal((await handlers.widgets_blank_write!({ id, html: PAGE }, context) as View).author, 'writer');
  assert.equal((await handlers.widgets_blank_get!({ id }, context) as View).html, PAGE);
  await assert.rejects(handlers.widgets_blank_get!({ id: randomUUID() }, context), /not_found/);
  await assert.rejects(handlers.widgets_blank_write!({ id, path: '/x.html' }, { ...context, hostFiles: false }), /remote MCP endpoint/);
  await assert.rejects(handlers.widgets_blank_get!({}, { ...context, env: {} }), /inside a mission/);
  const off: Call = () => Promise.reject(new Error('GET /api/plugins/blank-widget/widgets → 404 unknown plugin [plugin_unknown]'));
  await assert.rejects(handlers.widgets_blank_get!({}, { ...context, call: off }), /off or removed/);
});

test('an account has a bounded number of them', async () => {
  const { MAX_WIDGETS_PER_ACCOUNT } = await import('../../../plugins/blank-widget/src/store.js');
  for (let n = (await list(session(ben))).length; n < MAX_WIDGETS_PER_ACCOUNT; n++) await add('Many', ben);
  await refused(send('POST', '', session(ben), { title: 'One more' }), 409, 'too_many_widgets');
});
