/**
 * The rule that picks a Live engine: the preferred one when it can run, else
 * the next in order; "local only" skips any engine with a part that may leave
 * the machine; an engine that does not answer in time is passed over, and
 * every engine passed over is named with its reason.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseLiveEngine, type EngineAvailability, type LiveEngineEntry, type Locality } from './registry';
import type { LiveEngine } from './engine';

function entry(id: string, locality: Locality, availability: () => Promise<EngineAvailability>): LiveEngineEntry {
  return {
    id, label: id,
    locality: () => locality,
    declaration: () => ({ id }),
    availability,
    create: () => ({ id } as unknown as LiveEngine),
  };
}

const ready = async (): Promise<EngineAvailability> => ({ ok: true });
const CHAIN = entry('chain', 'unknown', ready);
const NATIVE = entry('vendor-live', 'remote', ready);
const SIM = entry('simulation', 'local', ready);

test('auto takes the first engine that can run, in order', async () => {
  const down = entry('chain', 'local', async () => ({ ok: false, reason: 'no-dialogue' }));
  const choice = await chooseLiveEngine({ preferred: 'auto', localOnly: false }, [down, NATIVE, SIM]);
  assert.equal(choice.entry?.id, 'vendor-live');
  assert.deepEqual(choice.skipped, [{ id: 'chain', label: 'chain', reason: 'no-dialogue' }]);
});

test('the preferred engine goes first; an unknown preference means auto', async () => {
  assert.equal((await chooseLiveEngine({ preferred: 'simulation', localOnly: false }, [CHAIN, NATIVE, SIM])).entry?.id, 'simulation');
  assert.equal((await chooseLiveEngine({ preferred: 'gone-engine', localOnly: false }, [CHAIN, NATIVE, SIM])).entry?.id, 'chain');
});

test('local only skips every engine that may leave the machine, and says so', async () => {
  const choice = await chooseLiveEngine({ preferred: 'vendor-live', localOnly: true }, [CHAIN, NATIVE, SIM]);
  assert.equal(choice.entry?.id, 'simulation');
  assert.deepEqual(choice.skipped.map((s) => `${s.id}:${s.reason}`), ['vendor-live:not-local', 'chain:not-local']);
});

test('an engine that hangs or throws is passed over; none left is no engine', async () => {
  const hangs = entry('slow', 'local', () => new Promise<EngineAvailability>(() => {}));
  const throws = entry('broken', 'local', async () => { throw new Error('boom'); });
  const choice = await chooseLiveEngine({ preferred: 'auto', localOnly: false }, [hangs, throws], 20);
  assert.equal(choice.entry, null);
  assert.deepEqual(choice.skipped.map((s) => s.reason), ['no-answer', 'failed']);
});
