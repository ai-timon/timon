/**
 * The nightly window is read on the local clock, so "already ran today" must be
 * too: with the UTC day, a window crossing UTC midnight ran the pass twice.
 */
import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as settle } from 'node:timers/promises';

process.env.TZ = 'Etc/GMT+8'; // UTC-8 all year: UTC midnight is 16:00 local
process.env.TIMON_MEMORY_SYNTH_ENABLED = '1';
process.env.TIMON_MEMORY_SYNTH_HOUR = '15';
process.env.TIMON_MEMORY_SYNTH_WINDOW_H = '3';

const { dbApi } = await import('./db.js');
const { startMemorySynthesizer } = await import('./memory-synthesize.js');

test('the synthesis runs once per local day when its window crosses UTC midnight', async (t) => {
  const start = new Date('2026-03-10T23:00:00Z');
  assert.equal(start.getHours(), 15, 'the test time zone is applied');
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: start });
  const passes = t.mock.method(dbApi, 'projectsWithRawLearnings', () => []);
  const stop = startMemorySynthesizer();
  t.after(stop);

  const halfHours = async (count: number) => {
    for (let i = 0; i < count; i++) {
      t.mock.timers.tick(30 * 60_000);
      await settle(); // lets a started pass finish, so the next one does not join it
    }
  };
  await halfHours(6); // 15:30 to 18:00 local, across 00:00 UTC
  assert.equal(passes.mock.callCount(), 1);
  await halfHours(48); // the next local day
  assert.equal(passes.mock.callCount(), 2);
});
