/** Plugin entry nodes: the optional business filter, and what counts as a trigger's last run. */
import { createTestAccount, grantTestPermissions } from '../../tests/helpers/accounts.js';
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, test } from 'node:test';
import { z } from 'zod';
import type { PluginWorkflowTriggerContext } from '../plugins/integration-types.js';

const { db, dbApi } = await import('../db.js');
const { integrationRegistries } = await import('../plugins/integration-host.js');
const { PluginIntegrationScope } = await import('../plugins/integration-registry.js');
const { publishPluginBusinessEvent } = await import('../plugins/business-events.js');
const { cancelRun } = await import('./engine.js');
const { armWorkflowTriggers, disarmWorkflowTriggers } = await import('./triggers.js');
const { refreshPluginWorkflowTriggers, startPluginWorkflowTriggers } = await import('./plugin-triggers.js');

const pluginId = 'trigger-witness';
const eventType = `${pluginId}:message.received@1`;
const account = createTestAccount(dbApi, { email: 'plugin-triggers@example.test', name: 'Owner', passwordHash: 'unused' });
grantTestPermissions(dbApi, account.id, [`plugin:${pluginId}`, 'missions:read']);

const workflows: string[] = [];
let scope: InstanceType<typeof PluginIntegrationScope>;
let stopRuntime: () => Promise<void>;
beforeEach(() => {
  scope = new PluginIntegrationScope(pluginId);
  scope.register(integrationRegistries.events, { name: 'message.received', version: 1, payloadSchema: z.object({ text: z.string() }) });
  stopRuntime = startPluginWorkflowTriggers(false);
});
afterEach(async () => {
  for (const id of workflows.splice(0)) {
    dbApi.updateWorkflow(id, { enabled: 0 });
    disarmWorkflowTriggers(id);
    for (const run of dbApi.listWorkflowRuns(id)) cancelRun(run.id);
  }
  await stopRuntime();
  scope.dispose();
});

/** Published and armed: entry node → a long wait, so its run stays busy until cancelled. */
function seed(type: string, config: Record<string, unknown>, settings: Record<string, unknown> = {}): string {
  const id = randomUUID();
  const now = Date.now();
  const definition = JSON.stringify({
    schemaVersion: 1,
    nodes: [{ id: 'start', type, config }, { id: 'hold', type: 'wait', config: { ms: 60_000 } }],
    edges: [{ id: 'e', from: 'start', fromPort: 'out', to: 'hold', toPort: 'in' }],
    variables: [], settings,
  });
  dbApi.insertWorkflow({ id, slug: `pt-${id}`, name: 'Plugin trigger', description: null, project: null, owner_user_id: account.id,
    draft: definition, published_version: null, enabled: 1, created_at: now, updated_at: now, agent_name: null });
  dbApi.insertWorkflowVersion({ workflow_id: id, version: 1, definition, published_at: now, published_by: account.id });
  workflows.push(id);
  armWorkflowTriggers(id);
  return id;
}
const business = (config: Record<string, unknown> = {}, settings?: Record<string, unknown>) =>
  seed('trigger.business', { event: eventType, ...config }, settings);
const publish = (id: string, text = 'hello') => publishPluginBusinessEvent(pluginId, eventType, account.id, { id, payload: { text } });
const lastRunAt = (id: string) =>
  (db.prepare('SELECT last_run_at FROM workflow_triggers WHERE workflow_id=?').get(id) as { last_run_at: number | null }).last_run_at;
/** A sentinel no clock can produce: any later write to the column shows. */
const resetLastRun = (id: string) => db.prepare('UPDATE workflow_triggers SET last_run_at=1 WHERE workflow_id=?').run(id);

for (const filter of ['', '   ']) {
  test(`a business trigger saved with the blank filter ${JSON.stringify(filter)} runs on every event`, async () => {
    const id = business({ filter });
    assert.equal(lastRunAt(id), null);
    const runs = await publish('blank');
    assert.deepEqual(runs, dbApi.listWorkflowRuns(id).map((run) => run.id));
    assert.equal(runs.length, 1);
    assert.ok(lastRunAt(id));
  });
}

test('a business filter still selects events, and a rejected event is not a run', async () => {
  const id = business({ filter: 'payload.text == "yes"' });
  assert.deepEqual(await publish('no-match', 'no'), []);
  assert.equal(dbApi.listWorkflowRuns(id).length, 0);
  assert.equal(lastRunAt(id), null);
  assert.equal((await publish('match', 'yes')).length, 1);
  assert.ok(lastRunAt(id));
});

test('an invalid business filter still fails the delivery', async () => {
  const id = business({ filter: 'payload.text ==' });
  await assert.rejects(publish('invalid'), AggregateError);
  assert.equal(lastRunAt(id), null);
});

test('a duplicate business event leaves last_run_at alone', async () => {
  // `parallel` rules the overlap policy out: only the source key can skip here.
  const id = business({}, { overlap: 'parallel' });
  assert.equal((await publish('same')).length, 1);
  resetLastRun(id);
  assert.deepEqual(await publish('same'), []);
  assert.equal(lastRunAt(id), 1);
  assert.equal((await publish('other')).length, 1);
  assert.notEqual(lastRunAt(id), 1);
});

test('a business event skipped by the overlap policy leaves last_run_at alone', async () => {
  const id = business({}, { overlap: 'skip' });
  assert.equal((await publish('first')).length, 1);
  resetLastRun(id);
  assert.deepEqual(await publish('second'), []);
  assert.equal(lastRunAt(id), 1);
});

test('a plugin trigger node records last_run_at only for an event that starts a run', async () => {
  let emit!: PluginWorkflowTriggerContext['emit'];
  scope.register(integrationRegistries.triggers, {
    name: 'signal', version: 1, configSchema: z.object({}),
    start: (context) => { emit = context.emit; return () => {}; },
  });
  const id = seed(`trigger.${pluginId}:signal@1`, {});
  await refreshPluginWorkflowTriggers();
  await emit({ id: 'same', payload: {} });
  assert.equal(dbApi.listWorkflowRuns(id).length, 1);
  assert.ok(lastRunAt(id));
  resetLastRun(id);
  await emit({ id: 'same', payload: {} });
  assert.equal(dbApi.listWorkflowRuns(id).length, 1);
  assert.equal(lastRunAt(id), 1);
});
