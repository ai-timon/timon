import '../test-home.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';

const { dbApi } = await import('../db.js');
const { registerRoutes } = await import('../../../plugins/workflows/src/routes.js');

const wid = randomUUID();
const now = Date.now();
const definition = JSON.stringify({ schemaVersion: 1, nodes: [
  { id: 'a', type: 'agent', config: { ref: 'witness', completion: 'explicit', retries: 1 } },
], edges: [], variables: [], settings: { maxParallel: 1, onError: 'fail' } });
dbApi.insertWorkflow({ id: wid, slug: 'node-done-owner', name: 'Owner witness', description: null, project: null,
  owner_user_id: null, draft: definition, published_version: 1, enabled: 1, created_at: now,
  updated_at: now, agent_name: 'node-done-owner' });
dbApi.insertWorkflowVersion({ workflow_id: wid, version: 1, definition, published_at: now, published_by: null });

const coordinatedWid = randomUUID();
const coordinated = JSON.stringify({ schemaVersion: 1, nodes: [
  { id: 'a', type: 'agent', config: { ref: 'witness', completion: 'explicit' } },
  { id: 'b', type: 'agent', config: { ref: 'witness', completion: 'explicit' } },
  { id: 's', type: 'script', config: { path: 'witness.sh' } },
], edges: [], variables: [], settings: { maxParallel: 3, onError: 'fail' } });
dbApi.insertWorkflow({ id: coordinatedWid, slug: 'node-done-pilot', name: 'Pilot witness', description: null, project: null,
  owner_user_id: null, draft: coordinated, published_version: 1, enabled: 1, created_at: now,
  updated_at: now, agent_name: 'node-done-owner' });
dbApi.insertWorkflowVersion({ workflow_id: coordinatedWid, version: 1, definition: coordinated, published_at: now, published_by: null });

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  const missionId = req.header('x-test-mission');
  const user = req.header('x-test-user');
  if (missionId) req.auth = (user ? { kind: 'api-token', missionId, actorId: user, permissions: [] } : { kind: 'mission', missionId }) as typeof req.auth;
  next();
});
const { useTimon } = await import('../../../plugins/workflows/src/timon.js');
const { systemApi } = await import('../../tests/helpers/system-api.js');
useTimon(await systemApi('workflows'));
registerRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/workflows`;
test.after(() => { server.closeAllConnections(); server.close(); });

const done = (runId: string, mission?: string) => fetch(`${base}/runs/${runId}/nodes/a/done`, {
  method: 'POST', headers: { 'content-type': 'application/json', ...(mission ? { 'x-test-mission': mission } : {}) },
  body: JSON.stringify({ output: { ok: true }, route: 'done' }),
});

function retriedRun() {
  const runId = randomUUID(); const first = randomUUID(); const second = randomUUID();
  dbApi.insertWorkflowRun({ id: runId, workflow_id: wid, version: 1, status: 'running', trigger: '{}', input: '{}',
    context: JSON.stringify({ input: {}, vars: {}, trigger: {}, nodes: {}, run: { id: runId, started_at: now } }),
    error: null, started_at: now, ended_at: null, owner_user_id: null, tokens_in: null, tokens_out: null, cost_usd: null });
  const base = { run_id: runId, node_id: 'a', input: null, output: null, error: null, taken_port: null, tokens_in: null, tokens_out: null };
  dbApi.insertWorkflowRunNode({ ...base, attempt: 1, status: 'error', mission_id: first, started_at: now, ended_at: now });
  dbApi.insertWorkflowRunNode({ ...base, attempt: 2, status: 'running', mission_id: second, started_at: now, ended_at: null });
  return { runId, first, second };
}

/** A run with its pilot, two agent nodes in flight and a script node, which has no mission. */
function coordinatedRun(owner: string | null = null) {
  const runId = randomUUID(); const pilot = randomUUID(); const a = randomUUID(); const b = randomUUID();
  dbApi.insertWorkflowRun({ id: runId, workflow_id: coordinatedWid, version: 1, status: 'running', trigger: '{}', input: '{}',
    context: JSON.stringify({ supervised: true, coordinatorMissionId: pilot, input: {}, vars: {}, trigger: {}, nodes: {}, run: { id: runId, started_at: now } }),
    error: null, started_at: now, ended_at: null, owner_user_id: owner, tokens_in: null, tokens_out: null, cost_usd: null });
  for (const [node_id, mission_id] of [['a', a], ['b', b], ['s', null]] as const) {
    dbApi.insertWorkflowRunNode({ run_id: runId, node_id, attempt: 1, status: 'running', mission_id, input: null, output: null,
      error: null, taken_port: null, started_at: now, ended_at: null, tokens_in: null, tokens_out: null });
  }
  return { runId, pilot, a, b };
}
const nodeOf = (runId: string, id: string) => dbApi.listWorkflowRunNodes(runId).find((n) => n.node_id === id)!;
const close = (runId: string, node: string, mission: string, user?: string) => fetch(`${base}/runs/${runId}/nodes/${node}/done`, {
  method: 'POST', headers: { 'content-type': 'application/json', 'x-test-mission': mission, ...(user ? { 'x-test-user': user } : {}) },
  body: JSON.stringify({ output: { by: 'pilot' }, route: 'approved' }),
});

test('the coordinator of a run closes an agent node of that run, once', async () => {
  const { runId, pilot, b } = coordinatedRun();
  assert.equal((await close(runId, 'a', pilot)).status, 200);
  const closed = nodeOf(runId, 'a');
  assert.equal(closed.status, 'ok');
  assert.deepEqual(JSON.parse(closed.output!), { by: 'pilot' });
  assert.equal(closed.taken_port, 'approved');
  assert.equal(nodeOf(runId, 'b').status, 'running');
  const again = await close(runId, 'a', pilot);
  assert.equal(again.status, 409);
  assert.equal((await again.json() as { code: string }).code, 'workflow_node_inactive');
  assert.equal((await close(runId, 'b', b)).status, 200, 'the owner still closes its own node');
});

test('neither a sibling node nor the coordinator of another run closes a node', async () => {
  const { runId, b } = coordinatedRun();
  const other = coordinatedRun();
  assert.equal((await close(runId, 'a', b)).status, 403);
  assert.equal((await close(runId, 'a', other.pilot)).status, 403);
  assert.equal(nodeOf(runId, 'a').status, 'running');
});

test('the coordinator does not close a node no mission runs, nor an unknown one', async () => {
  const { runId, pilot } = coordinatedRun();
  assert.equal((await close(runId, 's', pilot)).status, 403);
  assert.equal(nodeOf(runId, 's').status, 'running');
  assert.equal((await close(runId, 'missing', pilot)).status, 403);
  assert.equal((await close(randomUUID(), 'a', pilot)).status, 403);
});

test('the coordinator only closes nodes of a run its account may see', async () => {
  const { runId, pilot } = coordinatedRun('user-a');
  assert.equal((await close(runId, 'a', pilot, 'user-b')).status, 403);
  assert.equal(nodeOf(runId, 'a').status, 'running');
  assert.equal((await close(runId, 'a', pilot, 'user-a')).status, 200);
});

test('the mission of the current attempt owns a retried explicit node, an older one does not', async () => {
  const { runId, first, second } = retriedRun();
  assert.equal((await done(runId)).status, 401);
  assert.equal((await done(runId, first)).status, 403);
  assert.equal((await done(runId, randomUUID())).status, 403);
  assert.equal((await done(runId, second)).status, 200);
  assert.equal(dbApi.listWorkflowRunNodes(runId).find(n => n.attempt === 2)!.status, 'ok');
});
