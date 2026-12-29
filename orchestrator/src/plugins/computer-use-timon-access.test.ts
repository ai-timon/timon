/**
 * The setting that opens Timon's own windows to computer use: off unless a superadmin signed in to the
 * interface chose otherwise, unreachable by anything an agent holds, and sent to the desktop by the daemon.
 */
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { createTestAccount } from '../../tests/helpers/accounts.js';
import { systemApi } from '../../tests/helpers/system-api.js';
import { registerComputerRoutes } from '../../../plugins/computer-use/src/routes.js';
import { useTimon } from '../../../plugins/computer-use/src/timon.js';
import { offerAfterRefusal } from '../computer-use/proposals.js';
import { setTimonAccess, TIMON_ACCESS_KEY, timonAccess } from '../computer-use/timon-access.js';
import { dbApi } from '../db.js';
import { callNativeComputer, NativeComputerError } from '../native-computer-provider.js';
import { agentConfig, agentDir } from '../paths.js';
import { createDaemonAuthMiddleware } from '../plugins-bundled/http/auth.js';
import { resolveAll, setSetting } from '../settings.js';
import { issueMissionApiToken } from '../users/api-tokens.js';
import { issuePairingCode, redeemPairingCode } from '../users/devices.js';
import { hashSessionToken, SESSION_COOKIE } from '../users/session.js';

const DAEMON = 'timon-access-test-daemon';
const admin = createTestAccount(dbApi, { email: 'access-admin@example.test', name: 'Admin', passwordHash: 'unused', isSuperadmin: true });
const member = createTestAccount(dbApi, { email: 'access-member@example.test', name: 'Member', passwordHash: 'unused' });
function sessionOf(userId: string): string {
  const cookie = randomUUID();
  dbApi.createSession({ tokenHash: hashSessionToken(cookie), userId, expiresAt: Date.now() + 60_000 });
  return `${SESSION_COOKIE}=${cookie}`;
}
// The strongest agent there is: computer use on, working for the superadmin.
const AGENT = 'timon-access-agent';
mkdirSync(agentDir(AGENT), { recursive: true });
writeFileSync(agentConfig(AGENT), JSON.stringify({ computer_use: true }));
const mission = randomUUID();
dbApi.createMission(mission, AGENT, 'test', undefined, admin.id);
const paired = redeemPairingCode({ code: issuePairingCode(admin.id).code, name: 'Laptop', ip: null, userAgent: null });
if (paired.kind !== 'ok') throw new Error('pairing failed');

const app = express();
app.use(createDaemonAuthMiddleware({ required: true, token: DAEMON }));
app.use(express.json());
useTimon(await systemApi('computer-use'));
registerComputerRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
test.after(() => server.close());
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/computer/timon-access`;

const CALLERS = {
  anonymous: {},
  'a wrong token': { authorization: 'Bearer nope' },
  'the daemon token (CLI, MCP)': { authorization: `Bearer ${DAEMON}` },
  'the token of a superadmin\'s mission': { authorization: `Bearer ${issueMissionApiToken(mission)}` },
  'a paired device of the superadmin': { authorization: `Bearer ${paired.token}` },
  'a signed-in person without the right': { cookie: sessionOf(member.id) },
  'a signed-in superadmin': { cookie: sessionOf(admin.id) },
} satisfies Record<string, Record<string, string>>;

async function ask(method: 'GET' | 'PUT', headers: Record<string, string>, body?: unknown): Promise<{ status: number; json: { level?: string; code?: string } }> {
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, json: await res.json().catch(() => ({})) as { level?: string; code?: string } };
}

test('nothing stored, or nonsense, is off', () => {
  assert.equal(timonAccess(), 'off');
  dbApi.setSetting(TIMON_ACCESS_KEY, 'everything');
  assert.equal(timonAccess(), 'off');
  dbApi.deleteSetting(TIMON_ACCESS_KEY);
});

test('only a superadmin\'s own session changes the level', async () => {
  const expected: Record<keyof typeof CALLERS, number> = {
    anonymous: 401, 'a wrong token': 401, 'the daemon token (CLI, MCP)': 403, 'the token of a superadmin\'s mission': 403,
    'a paired device of the superadmin': 403, 'a signed-in person without the right': 403, 'a signed-in superadmin': 200,
  };
  for (const [caller, headers] of Object.entries(CALLERS)) {
    const res = await ask('PUT', headers, { level: 'full' });
    assert.equal(res.status, expected[caller as keyof typeof CALLERS], caller);
    assert.equal(timonAccess(), res.status === 200 ? 'full' : 'off', caller);
  }
  assert.equal((await ask('PUT', CALLERS['a signed-in superadmin'], { level: 'off' })).json.level, 'off');
  assert.equal(TIMON_ACCESS_KEY in dbApi.getAllSettings(), false);
});

test('at any level, an agent still cannot change it', async () => {
  setTimonAccess('full');
  try {
    for (const caller of ['the daemon token (CLI, MCP)', 'the token of a superadmin\'s mission'] as const) {
      const res = await ask('PUT', CALLERS[caller], { level: 'protected' });
      assert.deepEqual([res.status, res.json.code], [403, 'computer_timon_access_people_only']);
    }
    assert.equal(timonAccess(), 'full');
  } finally { setTimonAccess('off'); }
});

test('people read the level, agents and the daemon token do not', async () => {
  assert.equal((await ask('GET', CALLERS.anonymous)).status, 401);
  assert.equal((await ask('GET', CALLERS['the daemon token (CLI, MCP)'])).status, 403);
  assert.equal((await ask('GET', CALLERS['the token of a superadmin\'s mission'])).status, 403);
  for (const caller of ['a signed-in superadmin', 'a signed-in person without the right', 'a paired device of the superadmin'] as const) {
    assert.deepEqual((await ask('GET', CALLERS[caller])).json, { ok: true, level: 'off' }, caller);
  }
});

test('a body that is not exactly a level is refused', async () => {
  for (const body of [{}, { level: 'on' }, { level: 3 }, { level: 'full', actor: 'human' }, []]) {
    assert.equal((await ask('PUT', CALLERS['a signed-in superadmin'], body)).status, 400, JSON.stringify(body));
  }
  assert.equal(timonAccess(), 'off');
});

test('the generic settings, open to a permission a token may hold, do not know the key', () => {
  assert.equal(setSetting(TIMON_ACCESS_KEY, 'full').ok, false);
  assert.equal(timonAccess(), 'off');
  setTimonAccess('full');
  try { assert.equal(resolveAll().some((setting) => setting.def.key === TIMON_ACCESS_KEY), false); } finally { setTimonAccess('off'); }
});

test('the daemon sends its own level to the desktop, with an agent\'s commands only, and passes its refusal on', async () => {
  const bodies: Record<string, unknown>[] = [];
  const desktop = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += String(chunk); });
    req.on('end', () => {
      bodies.push(JSON.parse(raw) as Record<string, unknown>);
      res.statusCode = 403;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ ok: false, code: 'computer_timon_protected', error: 'Tell them where to click.' }));
    });
  });
  desktop.listen(0, '127.0.0.1');
  await once(desktop, 'listening');
  const home = mkdtempSync(join(tmpdir(), 'timon-access-'));
  mkdirSync(join(home, 'computer-native'));
  writeFileSync(join(home, 'computer-native', 'provider.json'), JSON.stringify({ version: 1, origin: `http://127.0.0.1:${(desktop.address() as AddressInfo).port}`, token: 'x'.repeat(40), pid: 1 }));
  const send = async (actor: 'agent' | 'human'): Promise<Record<string, unknown>> => {
    // A caller has no way to name a level: whatever it adds is not read.
    const options = { home, timonAccess: 'full' };
    await assert.rejects(callNativeComputer('screenshot', {}, actor, options), (error: NativeComputerError) => {
      assert.deepEqual([error.status, error.body.code, error.body.error], [403, 'computer_timon_protected', 'Tell them where to click.']);
      return true;
    });
    return bodies.at(-1)!;
  };
  try {
    assert.equal('timonAccess' in await send('agent'), false, 'off: an older desktop reads what it always read');
    setTimonAccess('protected');
    assert.equal((await send('agent')).timonAccess, 'protected');
    assert.equal('timonAccess' in await send('human'), false);
  } finally { setTimonAccess('off'); desktop.close(); }
});

test('the card that allows an application is offered for Timon only once Timon is open to agents', () => {
  const refused = { name: 'Timon', bundle: 'com.timon.desktop', exe: 'Timon', needs: 'foreground' as const };
  assert.equal(offerAfterRefusal(mission, refused), null);
  setTimonAccess('protected');
  try { assert.equal(offerAfterRefusal(mission, refused)?.created, true); } finally { setTimonAccess('off'); }
});
