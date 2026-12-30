import './test-home.js';
/**
 * `last_run_at` is the last time a routine opened its task. A tick that opened
 * none, or the plan made at boot, moves `next_run_at` and nothing else: the
 * Triggers page would otherwise show a run that never happened.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { db, dbApi } = await import('./db.js');
const { createRoutine, startRoutines, tickRoutines } = await import('./routines.js');
const { listDeliveries } = await import('./triggers/store.js');

const routine = (name: string) =>
  createRoutine({ name, agent_name: 'helper', prompt: 'Report.', cron_expr: '0 9 * * *' });
const stored = (id: string) => dbApi.getRoutine(id)!;

test('a tick that opens no task moves the next run and keeps the last one', async () => {
  const never = routine('Never ran');
  const ran = routine('Ran before');
  dbApi.updateRoutine(never.id, { next_run_at: 1 });
  dbApi.markRoutineRun(ran.id, 1234, 1);
  db.exec(`CREATE TRIGGER refuse_tasks BEFORE INSERT ON tasks BEGIN SELECT RAISE(ABORT, 'no task'); END`);
  try { await tickRoutines(); }
  finally { db.exec('DROP TRIGGER refuse_tasks'); }

  for (const [id, last] of [[never.id, null], [ran.id, 1234]] as const) {
    assert.equal(listDeliveries(id)[0]?.status, 'error');
    assert.ok((stored(id).next_run_at ?? 0) > Date.now(), 'no retry loop');
    assert.equal(stored(id).last_run_at, last);
  }
});

test('a tick that opens its task records the run', async () => {
  const r = routine('Runs');
  dbApi.updateRoutine(r.id, { next_run_at: 1 });
  const before = Date.now();
  await tickRoutines();
  assert.equal(dbApi.listTasksByRoutine(r.id).length, 1);
  assert.ok((stored(r.id).last_run_at ?? 0) >= before);
});

test('the boot plans a routine without a next run and records no run', () => {
  const never = routine('Unplanned');
  const ran = routine('Unplanned, ran before');
  dbApi.markRoutineRun(ran.id, 1234, null);
  db.prepare('UPDATE triggers SET next_run_at = NULL WHERE id = ?').run(never.id);
  startRoutines()();
  assert.ok((stored(never.id).next_run_at ?? 0) > Date.now());
  assert.equal(stored(never.id).last_run_at, null);
  assert.ok((stored(ran.id).next_run_at ?? 0) > Date.now());
  assert.equal(stored(ran.id).last_run_at, 1234);
});
