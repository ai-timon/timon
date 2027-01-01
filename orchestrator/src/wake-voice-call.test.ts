/**
 * A mission in a voice call takes turns from its person alone: work returns,
 * requests and workflow reports stay pending, open no turn and no second
 * mission, and all reach the mission once the call is over.
 */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import '../tests/helpers/no-load-gate.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { randomUUID } from 'node:crypto';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
process.env.TIMON_WAKE_SWEEP_MS = '100';
const { getHost } = await import('./host/index.js');
await import('../tests/helpers/claude-provider.js');

const { spawnAgent, upsertAgent, getTurnState, sendToAgent } = await import('./agent.js');
const { dbApi } = await import('./db.js');
const { startWake } = await import('./wake.js');
const { callControl } = await import('./plugins/voice-facade.js');
const { flushWorkflowReports } = await import('./workflows/coordinator.js');

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}`);
    await sleep(20);
  }
}

test('what comes back during a voice call waits for its end, and none of it is lost', { timeout: 60000 }, async () => {
  for (const name of ['call.main', 'call.helper']) upsertAgent({ name, system_prompt: 'Test agent.',
    config: { cwd: process.env.TIMON_HOME, backend: 'claude', skills: [], mcp_servers: [], memory_scope: 'NONE' } });
  const host = getHost();
  const original = host.spawn;
  const children = new Map<string, ChildProcessWithoutNullStreams>();
  host.spawn = ((_cmd, _args, options) => {
    const child = new EventEmitter() as ChildProcessWithoutNullStreams;
    child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
    child.pid = 4246;
    child.kill = () => { child.emit('exit', 0); child.emit('close', 0); return true; };
    children.set(String(options?.env?.TIMON_MISSION_ID), child);
    return child;
  }) as typeof host.spawn;
  const control = callControl();
  let stop: (() => void) | undefined;
  try {
    const talking = await spawnAgent('call.main', 'Hello.');
    const endTurn = async () => {
      children.get(talking)!.stdout.emit('data', Buffer.from(JSON.stringify({
        type: 'result', subtype: 'success', is_error: false, result: 'done', session_id: 's-call' }) + '\n'));
      await until(() => !getTurnState(talking)?.turnActive, 'the turn to end');
    };
    await endTurn();
    assert.equal(control.begin({ auth: { kind: 'session', user: { id: 'ada' } } }, 'the-call', 'acme', 'one'), true);
    control.follow('the-call', talking);

    const helper = randomUUID();
    dbApi.createMission(helper, 'call.helper', 'help', { channel: 'dispatcher' });
    dbApi.setMissionLineage(helper, { parentMissionId: talking, parentAgent: 'call.main', taskId: null });
    stop = startWake();
    const from = { fromMission: helper, fromAgent: 'call.helper', toAgent: 'call.main', toMission: talking };
    const waiting = [
      dbApi.enqueueMessage({ ...from, id: randomUUID(), kind: 'notification',
        payload: JSON.stringify({ kind: 'mission_complete', mission_id: helper, agent: 'call.helper', status: 'completed' }) }),
      dbApi.enqueueMessage({ ...from, id: randomUUID(), kind: 'request', payload: 'Which branch?' }),
      dbApi.enqueueMessage({ ...from, id: `workflow-report:${randomUUID()}:terminal`, kind: 'msg', payload: '{"status":"completed"}' }),
    ].map((message) => message.id);
    const statuses = () => waiting.map((id) => dbApi.getMessage(id)?.status);

    // Several debounced sweeps.
    await sleep(3500);
    await flushWorkflowReports();
    assert.deepEqual(statuses(), ['pending', 'pending', 'pending']);
    assert.equal(getTurnState(talking)?.turnActive, false, 'the conversation is free');
    assert.equal(dbApi.listMissions(50, ['call.main']).length, 1, 'no second mission of the agent');

    // The person speaks: their turn opens at once, and its end releases nothing.
    assert.equal(await sendToAgent(talking, 'And now?'), 'delivered');
    await endTurn();
    await sleep(1500);
    assert.deepEqual(statuses(), ['pending', 'pending', 'pending']);

    control.end('the-call');
    const deadline = Date.now() + 20_000;
    while (statuses().includes('pending') && Date.now() < deadline) {
      if (getTurnState(talking)?.turnActive) await endTurn();
      await flushWorkflowReports();
      await sleep(50);
    }
    assert.deepEqual(statuses(), ['picked', 'picked', 'picked']);
    assert.equal(dbApi.listMissions(50, ['call.main']).length, 1, 'delivered in the conversation itself');
  } finally {
    control.dispose();
    stop?.();
    for (const child of children.values()) child.kill();
    host.spawn = original;
  }
});
