/**
 * A mission that ignores SIGTERM must hold neither the daemon's stop nor the
 * boot of the next one: `systemctl stop` is asked without waiting, and what is
 * still there after the grace is killed.
 *
 * `systemctl` is faked: nothing here reaches the real user manager.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { cancelScopeKillsForTest, stopScopesWithoutWaiting } from './mission-scopes.js';
import { setSystemctlForTest } from './systemd.js';

const HUNG = 'timon-aaaaaaaa-mission-11111111-a.scope';
const QUICK = 'timon-aaaaaaaa-mission-22222222-b.scope';

/** `systemctl` where `HUNG` outlives its stop and `QUICK` is gone at once. */
function fakeSystemctl(stillThere: readonly string[]): string[][] {
  const calls: string[][] = [];
  setSystemctlForTest((args) => {
    calls.push([...args]);
    if (args[0] !== 'list-units') return { ok: true, out: '' };
    return { ok: true, out: stillThere.map((u) => `${u} loaded deactivating stop-sigterm`).join('\n') };
  });
  return calls;
}

const elapse = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  cancelScopeKillsForTest();
  setSystemctlForTest(null);
});

test('the stop is asked without waiting, and nothing is killed before the grace', () => {
  const calls = fakeSystemctl([HUNG]);
  stopScopesWithoutWaiting([HUNG, QUICK], { graceMs: 60_000 });
  assert.deepEqual(calls, [['stop', '--no-block', HUNG, QUICK]]);
});

test('after the grace, only what is still there is killed', async () => {
  const calls = fakeSystemctl([HUNG]);
  stopScopesWithoutWaiting([HUNG, QUICK], { graceMs: 10 });
  await elapse(50);
  assert.deepEqual(calls.filter((a) => a[0] === 'kill'), [['kill', '--signal=SIGKILL', HUNG]]);
});

test('every scope gone in time: nothing is killed', async () => {
  const calls = fakeSystemctl([]);
  stopScopesWithoutWaiting([HUNG, QUICK], { graceMs: 10 });
  await elapse(50);
  assert.equal(calls.some((a) => a[0] === 'list-units'), true);
  assert.equal(calls.some((a) => a[0] === 'kill'), false);
});

test('a unit that was not asked to stop is never killed', async () => {
  const later = 'timon-aaaaaaaa-mission-33333333-c.scope';
  const calls = fakeSystemctl([later]);
  stopScopesWithoutWaiting([HUNG], { graceMs: 10 });
  await elapse(50);
  assert.equal(calls.some((a) => a[0] === 'kill'), false);
});

test('no unit: no systemctl call', () => {
  const calls = fakeSystemctl([]);
  stopScopesWithoutWaiting([]);
  assert.deepEqual(calls, []);
});
