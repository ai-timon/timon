/**
 * `timon plugin install|update` and a plugin no person reviewed (`community`):
 * the CLI says it is unverified, and a sensitive permission it asks for is
 * accepted in so many words — `--accept-unreviewed` next to `--yes`, or a
 * second answer at the terminal. `official` and `verified` are asked once, as
 * before. The daemon is a fake `io`: what matters is what the CLI sends.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { cmdPluginCatalog, unreviewedRisk } = await import('../bin/cli-marketplace.mjs');

type Trust = 'official' | 'verified' | 'community';
type Call = { method: string; path: string; body: unknown };

function staged(trust: Trust, sensitive: string[], runsInDaemon?: boolean) {
  return {
    preview: { token: 'a'.repeat(48), label: 'Shell helper', pkg: 'shell-helper', installable: true, installed: null, runsInDaemon },
    catalog: {
      id: 'shell-helper', version: '1.0.0', channel: 'stable', publisher: 'acme', trust,
      permissions: ['usage:read', ...sensitive], sensitive, checks: [{ check: 'review', reviewed: trust !== 'community' }],
    },
    children: [],
  };
}

async function run(argv: string[], answer: { trust: Trust; sensitive: string[]; runsInDaemon?: boolean }, replies: boolean[] = []) {
  const calls: Call[] = [];
  const questions: string[] = [];
  let out = '';
  let err = '';
  let code: number | null = null;
  const io = {
    api: 'http://127.0.0.1:1',
    httpRaw: async (method: string, path: string, body: unknown) => {
      calls.push({ method, path, body });
      if (path === '/api/marketplace/install') return { ok: true, status: 201, body: staged(answer.trust, answer.sensitive, answer.runsInDaemon) };
      if (path === '/api/plugins/-/install/confirm') return { ok: true, status: 200, body: { ok: true, id: 'shell-helper', version: '1.0.0', refused: null } };
      return { ok: true, status: 200, body: {} };
    },
    confirm: async (question: string) => { questions.push(question); return replies.shift() ?? false; },
    out: (text: string) => { out += text; },
    err: (text: string) => { err += text; },
    exit: (value: number) => { code = value; },
  };
  await cmdPluginCatalog('install', argv, io);
  const confirms = calls.filter((call) => call.path === '/api/plugins/-/install/confirm').map((call) => call.body as Record<string, unknown>);
  const discards = calls.filter((call) => call.method === 'DELETE').length;
  return { out, err, code, questions, confirms, discards };
}

test('a community plugin with a sensitive permission: --yes alone installs nothing', async () => {
  const r = await run(['shell-helper', '--yes'], { trust: 'community', sensitive: ['host:exec'] });
  assert.equal(r.code, 1);
  assert.match(r.out, /UNVERIFIED: checked automatically and signed by Timon, but no person at Timon reviewed its code/);
  assert.match(r.out, /UNREVIEWED SENSITIVE PERMISSIONS: host:exec/);
  assert.match(r.err, /--accept-unreviewed/);
  assert.deepEqual(r.confirms, []);
  assert.equal(r.discards, 1, 'the staged preview is dropped');
});

test('--yes --accept-unreviewed installs it, telling the daemon the permissions were acknowledged', async () => {
  const r = await run(['shell-helper', '--yes', '--accept-unreviewed'], { trust: 'community', sensitive: ['host:exec'] });
  assert.equal(r.code, null);
  assert.deepEqual(r.questions, []);
  assert.deepEqual(r.confirms, [{ token: 'a'.repeat(48), confirm: true, acknowledgeUnreviewed: true }]);
});

test('at the terminal, a second answer accepts the unreviewed permissions', async () => {
  const declined = await run(['shell-helper'], { trust: 'community', sensitive: ['host:exec'] }, [true, false]);
  assert.equal(declined.questions.length, 2);
  assert.match(declined.questions[1] ?? '', /No person reviewed this plugin, and it asks for host:exec/);
  assert.deepEqual(declined.confirms, []);
  assert.equal(declined.code, 1);

  const accepted = await run(['shell-helper'], { trust: 'community', sensitive: ['host:exec'] }, [true, true]);
  assert.deepEqual(accepted.confirms, [{ token: 'a'.repeat(48), confirm: true, acknowledgeUnreviewed: true }]);
});

test('a community plugin without a sensitive permission: warned, asked once', async () => {
  const r = await run(['shell-helper', '--yes'], { trust: 'community', sensitive: [] });
  assert.match(r.out, /UNVERIFIED/);
  assert.doesNotMatch(r.out, /UNREVIEWED SENSITIVE/);
  assert.deepEqual(r.confirms, [{ token: 'a'.repeat(48), confirm: true }]);
});

for (const trust of ['official', 'verified'] as const) {
  test(`a ${trust} plugin with a sensitive permission: no unverified warning, --yes is enough`, async () => {
    const r = await run(['shell-helper', '--yes'], { trust, sensitive: ['host:exec'] });
    assert.doesNotMatch(r.out, /UNVERIFIED|UNREVIEWED/);
    assert.deepEqual(r.confirms, [{ token: 'a'.repeat(48), confirm: true }]);
  });
}

test('the daemon warning follows what the daemon says of the package, and stays when it says nothing', async () => {
  const asked = async (runsInDaemon?: boolean): Promise<string> =>
    (await run(['shell-helper'], { trust: 'official', sensitive: [], runsInDaemon }, [false])).questions[0] ?? '';
  assert.match(await asked(true), /runs IN the daemon process/);
  assert.match(await asked(), /runs IN the daemon process/);
  assert.equal(await asked(false), 'Install and activate? [y/N] ');
});

async function update(argv: string[], standing: { trust: Trust; sensitive: string[] }, replies: boolean[] = []) {
  const calls: Call[] = [];
  const questions: string[] = [];
  let out = '';
  let err = '';
  let code: number | null = null;
  const io = {
    api: 'http://127.0.0.1:1',
    httpRaw: async (method: string, path: string, body: unknown) => {
      calls.push({ method, path, body });
      if (path.endsWith('/prepare')) {
        return { ok: true, status: 201, body: {
          id: 'shell-helper', from: '1.0.0', to: '1.1.0', diff: { added: {}, removed: {}, requiresConsent: false },
          preview: { token: 'a'.repeat(48), installable: true }, standing: { publisher: 'acme', ...standing },
        } };
      }
      return { ok: true, status: 200, body: { ok: true, refused: null } };
    },
    confirm: async (question: string) => { questions.push(question); return replies.shift() ?? false; },
    out: (text: string) => { out += text; },
    err: (text: string) => { err += text; },
    exit: (value: number) => { code = value; },
  };
  await cmdPluginCatalog('update', argv, io);
  const confirms = calls.filter((call) => call.path === '/api/plugins/-/install/confirm').map((call) => call.body as Record<string, unknown>);
  const discards = calls.filter((call) => call.method === 'DELETE').length;
  return { out, err, code, questions, confirms, discards };
}

const acknowledged = { token: 'a'.repeat(48), confirm: true, acknowledgeUnreviewed: true };

test('updating a community plugin with a sensitive permission: --yes alone updates nothing', async () => {
  const r = await update(['shell-helper', '--yes'], { trust: 'community', sensitive: ['host:exec'] });
  assert.equal(r.code, 1);
  assert.match(r.out, /UNVERIFIED/);
  assert.match(r.out, /UNREVIEWED SENSITIVE PERMISSIONS: host:exec/);
  assert.match(r.err, /not updated: no person reviewed shell-helper 1\.1\.0 and it asks for host:exec\..*--accept-unreviewed/);
  assert.deepEqual(r.confirms, []);
  assert.equal(r.discards, 1, 'the staged preview is dropped');

  const accepted = await update(['shell-helper', '--yes', '--accept-unreviewed'], { trust: 'community', sensitive: ['host:exec'] });
  assert.equal(accepted.code, null);
  assert.deepEqual(accepted.questions, []);
  assert.deepEqual(accepted.confirms, [acknowledged]);
});

test('updating it at the terminal takes a second answer', async () => {
  const declined = await update(['shell-helper'], { trust: 'community', sensitive: ['host:exec'] }, [true, false]);
  assert.match(declined.questions[1] ?? '', /No person reviewed this version, and it asks for host:exec/);
  assert.deepEqual(declined.confirms, []);
  assert.equal(declined.discards, 1);

  const accepted = await update(['shell-helper'], { trust: 'community', sensitive: ['host:exec'] }, [true, true]);
  assert.deepEqual(accepted.confirms, [acknowledged]);
});

test('updating a reviewed plugin, or one asking for nothing sensitive, takes --yes alone', async () => {
  for (const standing of [{ trust: 'community', sensitive: [] }, { trust: 'verified', sensitive: ['host:exec'] }] as const) {
    const r = await update(['shell-helper', '--yes'], { trust: standing.trust, sensitive: [...standing.sensitive] });
    assert.doesNotMatch(r.out, /UNREVIEWED SENSITIVE/);
    assert.deepEqual(r.confirms, [{ token: 'a'.repeat(48), confirm: true }]);
  }
});

test('a bundle\'s community child counts: its sensitive permissions are listed once', () => {
  const root = staged('verified', ['host:exec']);
  const child = { id: 'child-one', state: 'staged', preview: {}, catalog: { trust: 'community', sensitive: ['agents:write', 'host:exec'] } };
  const other = { id: 'child-two', state: 'staged', preview: {}, catalog: { trust: 'community', sensitive: ['host:exec'] } };
  assert.deepEqual(unreviewedRisk({ ...root, children: [child, other] }), { unreviewed: true, sensitive: ['agents:write', 'host:exec'] });
  assert.deepEqual(unreviewedRisk(root), { unreviewed: false, sensitive: [] });
});
