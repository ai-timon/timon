import '../../test-home.js';
/**
 * `auto_fallback` through the agent routes and the CLI: a boolean only, refused
 * to an anonymous caller, read back in the agent sheet, and sent by
 * `timon agent update --auto-fallback` and the MCP `agent_update`.
 */
import '../../../tests/helpers/paid-license.js';
import '../../../tests/helpers/claude-provider.js';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { cli } from '../../../tests/helpers/mcp-cli-parity.js';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes } = await import('./routes.js');
const { upsertAgent } = await import('../../agent.js');
const { loadConfig } = await import('../../agent-config.js');
const { pickAgentConfig } = await import('../../../bin/mcp-tools-agents.mjs') as {
  pickAgentConfig: (args: Record<string, unknown>) => Record<string, unknown>;
};

const TOKEN = 'witness-daemon-token';
const AGENT = 'fallback.target';
const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: true }));
app.use(express.json());
registerRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.closeAllConnections(); server.close(); });

upsertAgent({ name: AGENT, system_prompt: 'witness', config: { cwd: process.env.TIMON_HOME } });
const stored = (): unknown => loadConfig(AGENT).auto_fallback;

async function call(method: string, path: string, body?: unknown, token: string | null = TOKEN): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, json: await res.json() as Record<string, unknown> };
}
const patch = (value: unknown, token?: string | null) => call('PATCH', `/api/agents/${AGENT}/config`, { auto_fallback: value }, token);

test('an anonymous caller is refused and nothing is written', async () => {
  assert.equal((await patch(false, null)).status, 401);
  assert.equal(stored(), undefined);
});

test('a value that is not a boolean is refused by both routes', async () => {
  for (const bad of ['false', 0, null, [false]]) {
    const refused = await patch(bad);
    assert.equal(refused.status, 400, JSON.stringify(bad));
    assert.match(JSON.stringify(refused.json), /auto_fallback must be true or false/);
    const rewrite = await call('POST', '/api/agents', { name: AGENT, system_prompt: 'x', config: { auto_fallback: bad } });
    assert.equal(rewrite.status, 400, JSON.stringify(bad));
  }
  assert.equal(stored(), undefined);
});

/** What the sheet and the list answer for the agent, `absent` when the key is not there. */
async function answered(): Promise<unknown[]> {
  const sheet = (await call('GET', `/api/agents/${AGENT}`)).json;
  const list = (await call('GET', '/api/agents')).json.agents as Record<string, unknown>[];
  const row = list.find((agent) => agent.name === AGENT);
  assert.ok(row, 'the agent is listed');
  return [sheet, row].map((agent) => 'auto_fallback' in agent ? agent.auto_fallback : 'absent');
}

test('an agent that never set it answers without the field', async () => {
  assert.equal(stored(), undefined);
  assert.deepEqual(await answered(), ['absent', 'absent']);
});

test('the PATCH turns it off and on; the sheet and the list read it back', async () => {
  assert.equal((await patch(false)).status, 200);
  assert.equal(stored(), false);
  assert.deepEqual(await answered(), [false, false]);
  assert.equal((await patch(true)).status, 200);
  assert.equal(stored(), true);
  assert.deepEqual(await answered(), [true, true]);
});

test('the CLI and the MCP tool carry the switch', async () => {
  const update = (value: string) => cli(base, ['agent', 'update', AGENT, '--auto-fallback', value], { TIMON_API_TOKEN: TOKEN }, '');
  const off = await update('false');
  assert.equal(off.code, 0, off.out);
  assert.equal(stored(), false);
  const wrong = await update('no');
  assert.equal(wrong.code, 64);
  assert.match(wrong.out, /--auto-fallback expects true or false/);
  assert.equal(stored(), false);
  assert.deepEqual(pickAgentConfig({ auto_fallback: false }), { auto_fallback: false });
});
