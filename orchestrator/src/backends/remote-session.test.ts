/**
 * The lifecycle of `deferredDriver`: `start()` and `close()` can cross while the
 * credentials are still being resolved, and no opened driver may be left behind.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deferredDriver } from './remote-session.js';
import type { SessionDriver, SessionInfo } from './types.js';

const CLOSED = /the session was closed before it opened/;

function fakeDriver() {
  const calls = { start: 0, close: 0 };
  const info = {} as SessionInfo;
  const driver: SessionDriver = {
    info,
    async start() { calls.start += 1; return info; },
    async prompt() { return { stopReason: 'end_turn' }; },
    async cancel() { /* nothing runs */ },
    close() { calls.close += 1; },
  };
  return { driver, calls, info };
}

/** An `open()` the test settles by hand, counting its calls. */
function heldOpen() {
  const gate = Promise.withResolvers<SessionDriver>();
  const calls = { open: 0 };
  return { gate, calls, open: () => { calls.open += 1; return gate.promise; } };
}

test('start() after close() rejects without opening anything', async () => {
  const held = heldOpen();
  held.gate.resolve(fakeDriver().driver);
  const session = deferredDriver(held.open);
  session.close();
  await assert.rejects(session.start(), CLOSED);
  assert.equal(held.calls.open, 0);
});

test('concurrent start() calls open once and share the driver', async () => {
  const opened: ReturnType<typeof fakeDriver>[] = [];
  const session = deferredDriver(async () => {
    const fake = fakeDriver();
    opened.push(fake);
    return fake.driver;
  });
  const [first, second] = await Promise.all([session.start(), session.start()]);
  assert.equal(opened.length, 1);
  assert.equal(first, opened[0].info);
  assert.equal(second, opened[0].info);
  session.close();
  assert.equal(opened[0].calls.close, 1);
});

test('close() while open() is in flight closes the driver once and rejects every start()', async () => {
  const held = heldOpen();
  const { driver, calls } = fakeDriver();
  const session = deferredDriver(held.open);
  const starts = Promise.allSettled([session.start(), session.start()]);
  session.close();
  held.gate.resolve(driver);
  for (const result of await starts) {
    assert.equal(result.status, 'rejected');
    assert.match(String(result.reason), CLOSED);
  }
  session.close();
  assert.equal(held.calls.open, 1);
  assert.deepEqual(calls, { start: 0, close: 1 });
  assert.equal(session.info, null);
});

test('close() at any point around the end of open() closes once and never starts afterwards', async () => {
  // One microtask further each time: before, between and after the steps that
  // hand the opened driver over to the waiting start().
  for (let ticks = 0; ticks < 8; ticks += 1) {
    const held = heldOpen();
    const { driver, calls } = fakeDriver();
    const session = deferredDriver(held.open);
    const settled = Promise.allSettled([session.start()]);
    held.gate.resolve(driver);
    for (let i = 0; i < ticks; i += 1) await Promise.resolve();
    const startedBeforeClose = calls.start;
    session.close();
    await settled;
    assert.equal(calls.close, 1, `closed once after ${ticks} ticks`);
    assert.equal(calls.start, startedBeforeClose, `not started once closed after ${ticks} ticks`);
  }
});

test('a failed open() rejects the waiting start() calls and lets the next one retry', async () => {
  const { driver, calls, info } = fakeDriver();
  let opens = 0;
  const session = deferredDriver(async () => {
    opens += 1;
    if (opens === 1) throw new Error('no key');
    return driver;
  });
  const results = await Promise.allSettled([session.start(), session.start()]);
  assert.deepEqual(results.map((r) => r.status), ['rejected', 'rejected']);
  assert.equal(opens, 1);
  assert.equal(await session.start(), info);
  assert.equal(opens, 2);
  assert.deepEqual(calls, { start: 1, close: 0 });
});

test('an open() that throws synchronously can be retried too', async () => {
  const { driver, info } = fakeDriver();
  let opens = 0;
  const session = deferredDriver(() => {
    opens += 1;
    if (opens === 1) throw new Error('no key');
    return Promise.resolve(driver);
  });
  await assert.rejects(session.start(), /no key/);
  assert.equal(await session.start(), info);
});
