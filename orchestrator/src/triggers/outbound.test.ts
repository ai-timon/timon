/**
 * The webhook outbox: what it purges, and a call queued while a run is in
 * progress. Nothing leaves the machine: `outboxTransport.fetch` is swapped.
 */
import '../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { db } = await import('../db.js');
// Trigger secrets are sealed: the key goes to this test home's file, never to the OS keyring.
const { resolveMasterKey } = await import('../secrets/key.js');
resolveMasterKey({ keyring: null });
const { getTrigger, insertTrigger, setTriggerOutboundSecret } = await import('./store.js');
const { deliverDueWebhooks, enqueueWebhook, outboxTransport } = await import('./outbound.js');

const DAY_MS = 24 * 3600_000;
const URL_FIRST = 'https://receiver.example/first';
const URL_SECOND = 'https://receiver.example/second';

function outboundTrigger(name: string) {
  const row = insertTrigger({
    name, slug: null, source: 'event', enabled: true, config: { event: 'todo_done' }, filter: null,
    actions: [{ type: 'webhook', url: URL_FIRST }], secret: null, ownerUserId: null, createdBy: 'user',
    creatorAgent: null, actingAgent: null, grants: [], nextRunAt: null,
  });
  setTriggerOutboundSecret(row.id, `whsec_${Buffer.from('outbox-test-secret-0123456789').toString('base64')}`);
  return getTrigger(row.id)!;
}

/** Lets every callback already queued with `setImmediate` run. */
const nextLoopTurn = () => new Promise<void>((resolve) => { setImmediate(resolve); });

test('settled rows are purged after 7 days, given-up ones included', async () => {
  const now = Date.now();
  const insert = db.prepare(
    `INSERT INTO trigger_outbox (id, trigger_id, url, body, attempts, next_at, delivered_at, failed_at, created_at)
     VALUES (?, 'gone', ?, '{}', 1, ?, ?, ?, ?)`,
  );
  const old = now - 8 * DAY_MS;
  const recent = now - 6 * DAY_MS;
  insert.run('failed-old', URL_FIRST, old, null, old, old);
  insert.run('failed-recent', URL_FIRST, recent, null, recent, old);
  insert.run('delivered-old', URL_FIRST, old, old, null, old);
  insert.run('delivered-recent', URL_FIRST, recent, recent, null, old);
  // Neither delivered nor given up: its age alone never purges it.
  insert.run('waiting-old', URL_FIRST, now + DAY_MS, null, null, old);

  assert.equal(await deliverDueWebhooks(() => now), 0);

  const left = (db.prepare(`SELECT id FROM trigger_outbox ORDER BY id`).all() as Array<{ id: string }>).map((r) => r.id);
  assert.deepEqual(left, ['delivered-recent', 'failed-recent', 'waiting-old']);
  db.prepare(`DELETE FROM trigger_outbox`).run();
});

test('a call queued while another is being sent leaves as soon as that one ends', async () => {
  const trigger = outboundTrigger('overlap');
  const original = outboxTransport.fetch;
  const sent: string[] = [];
  let firstStarted!: () => void;
  const started = new Promise<void>((resolve) => { firstStarted = resolve; });
  let releaseFirst!: () => void;
  const released = new Promise<void>((resolve) => { releaseFirst = resolve; });
  outboxTransport.fetch = (async (url: string) => {
    sent.push(url);
    if (url === URL_FIRST) {
      firstStarted();
      await released;
    }
    return new Response(null, { status: 200 });
  }) as typeof fetch;
  try {
    const firstId = enqueueWebhook(trigger, URL_FIRST, '{}');
    const run = deliverDueWebhooks();
    await started;
    const secondId = enqueueWebhook(trigger, URL_SECOND, '{}');
    // Both wakeups fire now, and find the run still waiting for the first answer.
    await nextLoopTurn();
    assert.deepEqual(sent, [URL_FIRST], 'never two runs in parallel');

    releaseFirst();
    // No outbox timer runs here: only the run in progress can send the second call.
    assert.equal(await run, 2);
    assert.deepEqual(sent, [URL_FIRST, URL_SECOND], 'each call sent once');
    const delivered = db.prepare(`SELECT id FROM trigger_outbox WHERE delivered_at IS NOT NULL`).all() as Array<{ id: string }>;
    assert.deepEqual(new Set(delivered.map((r) => r.id)), new Set([firstId, secondId]));
  } finally {
    releaseFirst();
    outboxTransport.fetch = original;
  }
});
