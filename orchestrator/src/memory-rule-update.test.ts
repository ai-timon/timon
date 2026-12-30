import './test-home.js';
/**
 * The in-place edit of a memory rule (`PATCH /api/memory/rules/:id`,
 * `memory_rule_update`, `timon memory rule update`): the rule keeps its id, a
 * bad edit writes nothing, and a new text resets the agents it reached unless
 * the caller says the meaning stays (`keep_conversations`).
 */
import '../tests/helpers/paid-license.js';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { after, test } from 'node:test';
import express from 'express';
import { cli, session, withDaemon } from '../tests/helpers/mcp-cli-parity.js';

const { dbApi } = await import('./db.js');
const { AGENTS_DIR, TIMON_HOME } = await import('./paths.js');
const { createDaemonAuthMiddleware } = await import('./plugins-bundled/http/auth.js');
const { createBodyParser } = await import('./kernel/body-parser.js');
const { registerRoutes } = await import('../../plugins/memory/src/routes.js');
const { useTimon } = await import('../../plugins/memory/src/timon.js');
const { systemApi } = await import('../tests/helpers/system-api.js');
useTimon(await systemApi('memory'));

const TOKEN = 'memory-rule-update-token';
const AGENTS = ['x.coder', 'x.reviewer', 'y.coder'];
for (const name of AGENTS) {
  mkdirSync(join(AGENTS_DIR, name), { recursive: true });
  writeFileSync(join(AGENTS_DIR, name, 'config.json'), JSON.stringify({ project: name[0], role: name.slice(2) }));
}

const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: true }));
app.use(createBodyParser());
registerRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => { server.closeAllConnections(); server.close(); });

async function patch(id: number | string, body: unknown, token: string | null = TOKEN): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${base}/api/memory/rules/${id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() as Record<string, unknown> };
}

const fences = () => AGENTS.map((agent) => dbApi.agentSessionFence(agent));
let serial = 0;
const projectRule = (text = `rule ${serial += 1}`) => dbApi.insertRule({ scope: 'project', project: 'x', kind: 'pitfall', text, source: 'synthesis', support: 3 });

test('a new text keeps the id and every other field, and resets the agents the rule reached', async () => {
  const id = projectRule();
  const before = dbApi.getRule(id);
  const edited = await patch(id, { text: '  reworded in place  ' });
  assert.equal(edited.status, 200);
  const { fresh_conversation: fresh, ...rule } = edited.body;
  assert.deepEqual(rule, { ...before, text: 'reworded in place' });
  assert.deepEqual(dbApi.getRule(id), { ...before, text: 'reworded in place' });
  assert.deepEqual(fresh, ['x.coder', 'x.reviewer']);
  assert.ok(dbApi.agentSessionFence('x.coder'));
  assert.equal(dbApi.agentSessionFence('y.coder'), null);
});

test('keep_conversations: a rewording resets nobody', async () => {
  const id = projectRule();
  const before = fences();
  const edited = await patch(id, { text: 'typo fixed', keep_conversations: true });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.text, 'typo fixed');
  assert.deepEqual(edited.body.fresh_conversation, []);
  assert.deepEqual(fences(), before);
});

test('keep_conversations covers the text only: an agent that loses the rule is still reset', async () => {
  for (const change of [{ status: 'archived' }, { scope: 'agent', project: null, agent: 'y.coder' }, { attended_only: true }]) {
    const edited = await patch(projectRule(), { text: `withdrawn ${serial}`, ...change, keep_conversations: true });
    assert.equal(edited.status, 200, JSON.stringify(edited.body));
    assert.deepEqual(edited.body.fresh_conversation, ['x.coder', 'x.reviewer'], JSON.stringify(change));
  }
});

test('a new kind or tier resets nobody', async () => {
  const id = projectRule();
  const before = fences();
  const edited = await patch(id, { kind: 'decision', tier: 'core' });
  assert.equal(edited.status, 200);
  assert.deepEqual([edited.body.kind, edited.body.tier, edited.body.fresh_conversation], ['decision', 'core', []]);
  assert.deepEqual(fences(), before);
});

test('an edit that is not valid is refused and writes nothing', async () => {
  const id = projectRule();
  const stored = dbApi.getRule(id);
  const before = fences();
  const invalid = [
    {}, { keep_conversations: true }, { source: 'plugin:acme' }, { text: '' }, { text: '   ' }, { text: 5 }, { text: null },
    { kind: 'opinion' }, { tier: 'urgent' }, { scope: 'planet' }, { status: 'gone' }, { supersedes: 'x' },
    { text: 'fine', keep_conversations: 'yes' }, [],
  ];
  for (const body of invalid) {
    const refused = await patch(id, body);
    assert.equal(refused.status, 400, JSON.stringify(body));
    assert.equal(refused.body.code, 'memory_rule_refused', JSON.stringify(body));
  }
  assert.deepEqual(dbApi.getRule(id), stored);
  assert.deepEqual(fences(), before);
});

test('a text another active rule of the scope already has is refused; its own is not', async () => {
  const twin = projectRule('already said');
  const id = projectRule();
  const stored = dbApi.getRule(id);
  const before = fences();
  const refused = await patch(id, { text: 'Already  said' });
  assert.equal(refused.status, 409);
  assert.equal((refused.body.duplicate as { id: number }).id, twin);
  assert.deepEqual(dbApi.getRule(id), stored);
  assert.deepEqual(fences(), before);
  assert.equal((await patch(twin, { text: 'Already said' })).status, 200);
  const elsewhere = dbApi.insertRule({ scope: 'project', project: 'y', kind: 'pitfall', text: 'said in y' });
  assert.equal((await patch(elsewhere, { text: 'already said' })).status, 200);
});

test('a missing rule, a bad id and an anonymous caller are refused', async () => {
  const missing = await patch(999_999, { text: 'nowhere' });
  assert.deepEqual([missing.status, missing.body.code], [404, 'rule_not_found']);
  const invalid = await patch('abc', { text: 'nowhere' });
  assert.deepEqual([invalid.status, invalid.body.code], [400, 'rule_id_invalid']);

  const id = projectRule('kept from strangers');
  const anonymous = await patch(id, { text: 'planted' }, null);
  assert.equal(anonymous.status, 401);
  assert.ok(!JSON.stringify(anonymous.body).includes('kept from strangers'));
  assert.equal(dbApi.getRule(id)?.text, 'kept from strangers');
});

const EDITED = { id: 5, scope: 'project', project: 'x', kind: 'pitfall', tier: 'core', text: 'new wording' };
const answering = (fresh: string[]) => ({ status: 200, body: { ...EDITED, fresh_conversation: fresh } });
const FULL = { text: 'new wording', kind: 'pitfall', tier: 'core', keep_conversations: true };

test('memory_rule_update and `timon memory rule update` send the same edit', async () => {
  await withDaemon(async (daemon, seen) => {
    await session(daemon, [{ method: 'tools/call', params: { name: 'memory_rule_update', arguments: { id: 5, ...FULL } } }]);
    const fromMcp = seen.filter((request) => request.method === 'PATCH');
    assert.deepEqual(fromMcp, [{ method: 'PATCH', url: '/api/memory/rules/5', body: FULL }]);

    const file = join(TIMON_HOME, 'rule.txt');
    writeFileSync(file, 'new wording\n');
    const flags = ['--kind', 'pitfall', '--tier', 'core', '--keep-conversations'];
    for (const argv of [['5', 'new', 'wording', ...flags], [...flags, '5', 'new wording'], ['5', '--text-file', file, ...flags]]) {
      seen.length = 0;
      const { code, out } = await cli(daemon, ['memory', 'rule', 'update', ...argv]);
      assert.equal(code, 0, out);
      assert.deepEqual(seen, fromMcp, argv.join(' '));
      assert.equal(out, 'rule #5 updated (project)\n  new wording\n');
    }

    seen.length = 0;
    assert.equal((await cli(daemon, ['memory', 'rule', 'update', '5', '--tier', 'core'])).code, 0);
    assert.deepEqual(seen.map((request) => request.body), [{ tier: 'core' }]);
  }, answering([]));
});

test('both name the agents that start over, as the daemon answers', async () => {
  await withDaemon(async (daemon) => {
    const [reply] = await session(daemon, [{ method: 'tools/call', params: { name: 'memory_rule_update', arguments: { id: 5, ...FULL } } }]);
    const { note, ...result } = JSON.parse(reply?.result?.content?.[0]?.text ?? '{}') as Record<string, unknown>;
    assert.deepEqual(result, { rule: EDITED, fresh_conversation: ['x.coder'] });
    assert.match(String(note), /fresh conversation/);
    const { out } = await cli(daemon, ['memory', 'rule', 'update', '5', 'new wording', '--keep-conversations']);
    assert.match(out, /start a fresh conversation at their next mission: x\.coder/);
  }, answering(['x.coder']));
});

test('timon memory rule update: a misspelt flag, a missing id or an empty edit sends nothing', async () => {
  await withDaemon(async (daemon, seen) => {
    for (const argv of [[], ['5'], ['5', '--keep-conversations'], ['new wording'], ['5', 'new wording', '--keep-conversation'], ['--tier', 'core']]) {
      const refused = await cli(daemon, ['memory', 'rule', 'update', ...argv]);
      assert.equal(refused.code, 64, argv.join(' '));
      assert.match(refused.out, /usage: timon memory rule update <id>/);
    }
    assert.deepEqual(seen, []);
  });
});

test('timon memory rule update: a refusal is an error, a duplicate has its own exit code', async () => {
  for (const [status, code] of [[409, 3], [404, 2], [400, 2]] as const) {
    await withDaemon(async (daemon) => {
      const refused = await cli(daemon, ['memory', 'rule', 'update', '5', 'new wording']);
      assert.equal(refused.code, code);
      assert.match(refused.out, /timon memory rule update: refused here/);
    }, { status, body: { error: 'refused here' } });
  }
});
