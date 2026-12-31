import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { GitReadCache } from './git-read-cache.js';

test('a throwing cacheable predicate evicts the entry without an unhandled rejection', async () => {
  const cache = new GitReadCache<string>();
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => { unhandled.push(reason); };
  let loads = 0;
  const load = async () => `v${++loads}`;

  process.on('unhandledRejection', onUnhandled);
  try {
    const first = await cache.read('key', load, () => { throw new Error('predicate failed'); });
    assert.equal(first, 'v1', 'the caller still gets the loaded value');

    // Read again at once: the eviction must already have happened when the caller resumes.
    assert.equal(await cache.read('key', load, () => true), 'v2');
    assert.equal(await cache.read('key', load, () => true), 'v2', 'the fresh value is cached');
    assert.equal(loads, 2);

    await nextTurn();
    assert.deepEqual(unhandled, []);
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

test('a failed load is evicted before its caller can retry', async () => {
  const cache = new GitReadCache<string>();
  await assert.rejects(cache.read('key', async () => { throw new Error('load failed'); }, () => true), /load failed/);
  assert.equal(await cache.read('key', async () => 'recovered', () => true), 'recovered');
});
