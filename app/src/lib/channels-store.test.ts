import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { ChannelStore } from './channels/store';
import { processInbox } from './channels/processor';
const inbound = { channel: 'tg', text: 'hello', replyContext: { chat_id: 42 } };

test('receipts deduplicate across connections and survive restart, expired claims recover', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'channel-store-')), 'channels.db');
  const a = new ChannelStore(path), b = new ChannelStore(path);
  const row = a.accept(inbound, 'agent', 'event-1', 1);
  assert.equal(b.accept(inbound, 'agent', 'event-1').id, row.id);
  assert.notEqual(b.accept({ ...inbound, channel: 'other' }, 'agent', 'event-1').id, row.id);
  const claimed = a.claimInbox(1)!;
  assert.equal(claimed.id, row.id);
  assert.notEqual(b.claimInbox(1)?.id, row.id);
  a.close();
  const recovered = b.claimInbox(120_002)!;
  assert.equal(recovered.id, row.id);
  b.completeInbox(claimed, 'stale');
  assert.equal(b.getReply('stale'), undefined);
  b.completeInbox(recovered, 'mission');
  assert.equal(b.getReply('mission')!.channel, 'tg');
  b.setCursor('tg', 12); b.setCursor('tg', 10); b.close();
  const reopened = new ChannelStore(path);
  assert.equal(reopened.cursor('tg'), 12);
  assert.equal(reopened.accept(inbound, 'agent', 'event-1').mission_id, 'mission');
  reopened.close();
});

test('failed spawn retries with the same durable receipt and idempotency key', async () => {
  const store = new ChannelStore(join(mkdtempSync(join(tmpdir(), 'channel-retry-')), 'channels.db'));
  const receipt = store.accept(inbound, 'agent', 'event');
  const keys: unknown[] = [];
  await processInbox(store, async input => { keys.push(input.idempotencyKey); throw new Error('lost response'); });
  assert.equal(store.claimInbox(), undefined);
  store.db.prepare('UPDATE inbox SET next_at=0').run();
  await processInbox(store, async input => { keys.push(input.idempotencyKey); return 'mission'; });
  assert.deepEqual(keys, [`channel:${receipt.id}`, `channel:${receipt.id}`]);
  assert.ok(store.getReply('mission'));
  assert.equal(await processInbox(store, async () => { throw new Error('must not spawn'); }), false);
  store.close();
});

test('legacy reply mappings import exactly once without resurrecting delivered replies', () => {
  const dir = mkdtempSync(join(tmpdir(), 'channel-legacy-'));
  const path = join(dir, 'channels.db'), legacy = join(dir, 'old.json');
  writeFileSync(legacy, JSON.stringify({ mission: { channel: 'tg', replyContext: { chat_id: 42 } } }));
  const first = new ChannelStore(path, legacy);
  assert.ok(first.getReply('mission')); first.completeReply('mission'); first.close();
  const second = new ChannelStore(path, legacy);
  assert.equal(second.getReply('mission'), undefined); second.close();
});

test('ingress budget is durable and duplicate delivery does not consume another slot', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'channel-budget-')), 'channels.db');
  const a = new ChannelStore(path), b = new ChannelStore(path);
  const now = Date.now();
  for (let i = 0; i < 30; i++) a.accept(inbound, 'agent', `event-${i}`, now);
  assert.throws(() => b.accept(inbound, 'agent', 'extra', now), /rate limited/);
  assert.ok(b.accept(inbound, 'agent', 'event-0', now));
  assert.ok(b.accept(inbound, 'agent', 'extra', now + 60_001));
  a.close(); b.close();
});

test('messages sent before the first answer is delivered keep a reply of their own, across a restart', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'channel-rearm-')), 'channels.db');
  let store = new ChannelStore(path);
  store.rearmReply('mission', 'tg', { chat_id: 1 }, 10);
  const first = store.claimReply()!;
  store.rearmReply('mission', 'tg', { chat_id: 2 }, 20);
  store.rearmReply('mission', 'tg', { chat_id: 3 }, 30);
  assert.equal(store.getReply('mission')!.after_event, 10, 'the reply under way is untouched');
  store.completeReply('mission', 'stale');
  assert.equal(store.getReply('mission')!.after_event, 10, 'a stale worker moves nothing on');
  store.saveReplyText(first, 'one'); store.saveReplyPart(first, 1);
  store.completeReply('mission', first.lease);
  store.close();
  store = new ChannelStore(path);
  for (const [chat, after] of [[2, 20], [3, 30]]) {
    const next = store.claimReply()!;
    assert.deepEqual([JSON.parse(next.context), next.after_event, next.text, next.part], [{ chat_id: chat }, after, null, 0]);
    store.completeReply('mission', next.lease);
  }
  store.completeReply('mission');
  assert.equal(store.claimReply(), undefined);
  store.close();
});

test('a database of an earlier version keeps its pending and delivered replies', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'channel-upgrade-')), 'channels.db');
  const old = new Database(path);
  old.exec(`CREATE TABLE replies (
    mission_id TEXT PRIMARY KEY, channel TEXT NOT NULL, context TEXT NOT NULL,
    text TEXT, part INTEGER NOT NULL DEFAULT 0, delivered INTEGER NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0,
    lease TEXT, lease_until INTEGER NOT NULL DEFAULT 0);
    INSERT INTO replies(mission_id,channel,context,text,part) VALUES ('open','tg','{}','saved',1);
    INSERT INTO replies(mission_id,channel,context,delivered) VALUES ('done','tg','{}',1);`);
  old.close();
  const first = new ChannelStore(path), second = new ChannelStore(path);
  const row = first.claimReply()!;
  assert.deepEqual([row.mission_id, row.text, row.part, row.after_event], ['open', 'saved', 1, 0]);
  first.rearmReply('open', 'tg', {}, 5);
  second.completeReply('open', row.lease);
  assert.equal(second.getReply('open')?.after_event, 5);
  assert.equal(second.getReply('done'), undefined);
  first.close(); second.close();
});
