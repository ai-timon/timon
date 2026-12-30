/**
 * The next run of a routine follows its switch (#779). Turning a routine off
 * passed a null `next_run_at` that the update read as "keep the stored one",
 * so a routine that was off still announced a run.
 */
import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { dbApi } = await import('./db.js');
const { createRoutine, updateRoutine } = await import('./routines.js');

const HOURLY = '0 * * * *';

function routine(name: string) {
  const row = createRoutine({ name, agent_name: 'assistant', prompt: 'Report.', cron_expr: HOURLY });
  assert.ok(row.next_run_at, 'an enabled routine has a next run');
  return row;
}

test('turning a routine off clears its next run', () => {
  const { id } = routine('Switched off');
  const off = updateRoutine(id, { enabled: false });
  assert.equal(off.enabled, 0);
  assert.equal(off.next_run_at, null);
});

test('changing the schedule of a routine that is off gives it no next run', () => {
  const { id } = routine('Edited while off');
  updateRoutine(id, { enabled: false });
  const edited = updateRoutine(id, { cron_expr: '30 8 * * *' });
  assert.equal(edited.cron_expr, '30 8 * * *');
  assert.equal(edited.next_run_at, null);
});

test('an edit that touches neither the switch nor the schedule keeps the next run', () => {
  const { id } = routine('Renamed');
  // A value no cron computation returns: a recomputed one would differ.
  const planned = Date.now() + 123_457;
  dbApi.updateRoutine(id, { next_run_at: planned });
  const edited = updateRoutine(id, { name: 'New name', prompt: 'Report again.' });
  assert.equal(edited.name, 'New name');
  assert.equal(edited.prompt, 'Report again.');
  assert.equal(edited.next_run_at, planned);
});

test('turning a routine back on plans a fresh next run', () => {
  const { id } = routine('Switched back on');
  dbApi.updateRoutine(id, { next_run_at: 1 });
  updateRoutine(id, { enabled: false });
  const before = Date.now();
  const on = updateRoutine(id, { enabled: true });
  assert.equal(on.enabled, 1);
  assert.ok(on.next_run_at !== null && on.next_run_at > before, 'the next run is in the future');
  assert.ok(on.next_run_at <= before + 2 * 3_600_000, 'the next run follows the hourly schedule');
});
