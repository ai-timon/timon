/**
 * A write of an agent's configuration is a line in `audit_log`: who made it,
 * and which keys it moved. Without those lines a save that silently drops a
 * field (issue #490) is only visible afterwards by diffing config.json by hand.
 *
 * The line carries KEYS, never values: the audit log is read by every
 * superadmin and copied into backups, and an agent's config holds free text a
 * person wrote. Isolated TIMON_HOME, witness on 127.0.0.1:0.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-agent-save-audit-'));
await import('../../../tests/helpers/paid-license.js');
await import('../../../tests/helpers/claude-provider.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes: registerUserRoutes } = await import('../users/routes.js');
const { registerRoutes: registerAgentRoutes } = await import('./routes.js');
const { dbApi } = await import('../../db.js');
const { SESSION_COOKIE } = await import('../../users/session.js');
const { decodeAuditDetail } = await import('../../users/audit-detail.js');

const TOKEN = 'witness-daemon-token';

const app = express();
app.use(createDaemonAuthMiddleware({ token: TOKEN, required: true }));
app.use(express.json());
registerUserRoutes(app, { setupPolicy: 'free' });
registerAgentRoutes(app);

const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const { port } = server.address() as AddressInfo;
assert.notEqual(port, 3000, 'the witness must not take the production port');
const base = `http://127.0.0.1:${port}`;
test.after(() => { server.close(); });

type Result = { status: number; json: unknown; res: Response };

async function call(method: string, path: string, opts: { body?: unknown; cookie?: string; bearer?: string } = {}): Promise<Result> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.cookie) headers.cookie = `${SESSION_COOKIE}=${encodeURIComponent(opts.cookie)}`;
  if (opts.bearer) headers.authorization = `Bearer ${opts.bearer}`;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    ...(opts.body === undefined ? {} : { body: JSON.stringify(opts.body) }),
  });
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, json, res };
}

function sessionCookie(res: Response): string | undefined {
  const lines = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')!] : []);
  for (const line of lines) {
    const match = new RegExp(`(?:^|,\\s*)${SESSION_COOKIE}=([^;]+)`).exec(line);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return undefined;
}

/** The keys the line says moved; none when a write changed nothing. */
function changedKeys(action: string, target: string): string[] | undefined {
  const row = dbApi.listAuditLog(100).find((line) => line.action === action && line.target === target);
  return row ? decodeAuditDetail(row.detail).after?.changed as string[] | undefined : undefined;
}

const PROMPT = 'Do not print me in a log.';
const NAME = 'audit.writer';

const setup = await call('POST', '/api/auth/setup', {
  body: { email: 'admin@example.com', name: 'Admin', password: 'admin-secret' },
});
assert.equal(setup.status, 201);
const adminId = (setup.json as { user: { id: string } }).user.id;
const login = await call('POST', '/api/auth/login', {
  body: { email: 'admin@example.com', password: 'admin-secret' },
});
const cookie = sessionCookie(login.res)!;
assert.ok(cookie);

test('a save through POST /api/agents says who saved it and which keys it wrote', async () => {
  const sent = { role: 'coder', model: 'sonnet', memory_scope: 'AGENT', disallowed_tools: ['Bash'] };
  const r = await call('POST', '/api/agents', {
    bearer: TOKEN,
    body: { name: NAME, system_prompt: PROMPT, config: sent },
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));

  const changed = changedKeys('agent.save', `agent:${NAME}`);
  assert.ok(changed, 'the save is a line of the audit log');
  for (const key of Object.keys(sent)) assert.ok(changed.includes(key), `${key} is among the keys the save wrote`);

  const row = dbApi.listAuditLog(100).find((line) => line.action === 'agent.save')!;
  // The daemon token is a fallback identity, not an author.
  assert.equal(row.actor, 'daemon');
  assert.equal(row.user_id, null);
  assert.ok(!row.detail?.includes(PROMPT), 'the system prompt never reaches the audit log');
  assert.ok(!row.detail?.includes('sonnet'), 'a value never reaches it either, only the key that moved');
});

test('a partial update attributes itself to the person and names only the keys it moved', async () => {
  const r = await call('PATCH', `/api/agents/${NAME}/config`, { cookie, body: { model: 'opus' } });
  assert.equal(r.status, 200, JSON.stringify(r.json));

  const row = dbApi.listAuditLog(100).find((line) => line.action === 'agent.config.update' && line.target === `agent:${NAME}`);
  assert.ok(row, 'the update is a line of the audit log');
  assert.equal(row.user_id, adminId, 'a session gesture is attributed to the person who made it');
  assert.equal(row.actor, null);
  assert.deepEqual(decodeAuditDetail(row.detail).after?.changed, ['model'], 'only the key the patch touched');
});

test('a save that writes back what it read changes nothing, and is a line with no key among them', async () => {
  // What the agent editor does: read the agent, send its own values back.
  const read = await call('GET', `/api/agents/${NAME}`, { bearer: TOKEN });
  assert.equal(read.status, 200, JSON.stringify(read.json));
  const stored = read.json as { model?: string; excluded_mcp_servers?: string[] };
  const before = dbApi.listAuditLog(100).filter((line) => line.action === 'agent.save' && line.target === `agent:${NAME}`).length;
  const r = await call('POST', '/api/agents', {
    bearer: TOKEN,
    body: {
      name: NAME,
      system_prompt: PROMPT,
      config: {
        role: 'coder',
        model: stored.model ?? '',
        memory_scope: 'AGENT',
        disallowed_tools: ['Bash'],
        excluded_mcp_servers: stored.excluded_mcp_servers ?? [],
      },
    },
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));

  const rows = dbApi.listAuditLog(100).filter((line) => line.action === 'agent.save' && line.target === `agent:${NAME}`);
  assert.equal(rows.length, before + 1, 'the second save is a line too');
  assert.deepEqual(decodeAuditDetail(rows[0]!.detail).after?.changed, [], 'nothing moved, so no key');
});

test('a refused write is not recorded as a write', async () => {
  const before = dbApi.listAuditLog(100).length;
  const r = await call('PATCH', `/api/agents/${NAME}/config`, { cookie, body: { memory_scope: 'EVERYWHERE' } });
  assert.equal(r.status, 400, JSON.stringify(r.json));
  assert.equal(dbApi.listAuditLog(100).length, before, 'a refused update leaves no agent.config.update line');
});
