import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import type { MissionDetails } from '../orchestrator';
import { processReply } from './processor';
import { ChannelStore } from './store';

const returned = { kind: 'mission_return', from: 'worker', mission_id: 'child', message_ids: ['receipt'] };
const input = (id: number, origin?: unknown) => ({
  id, timestamp: id, type: 'user', payload: { type: 'user', message: { role: 'user', content: '[wake] done' }, origin },
});
const result = (id: number, result: string) => ({
  id, timestamp: id, type: 'result', payload: { result, is_error: false },
});

function setup(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'returned-reply-'));
  const file = join(root, 'channels.db');
  let store = new ChannelStore(file);
  t.after(() => { store.close(); rmSync(root, { recursive: true, force: true }); });
  const mission = {
    id: 'parent', agent_name: 'a', source_channel: 'tg', mission: 'delegate', status: 'running', running: true,
    started_at: 1, ended_at: null, exit_code: null,
    children: [{ id: 'child', agent_name: 'worker', started_at: 2, status: 'running' }],
    events: [input(1), result(3, 'interim')] as MissionDetails['events'],
  };
  const sent: string[] = [];
  const context = { chat_id: 42 };
  store.setConversation('tg', 42, 'parent', 'a');
  store.addReply('parent', 'tg', context);
  const poll = () => processReply(store, async () => mission, async args => {
    assert.equal(args.channelName, 'tg');
    assert.deepEqual(args.replyContext, context);
    sent.push(args.text);
  });
  return {
    mission, sent, poll, get store() { return store; },
    restart() { store.close(); store = new ChannelStore(file); },
  };
}

for (const early of [true, false]) {
  test(`a child returns ${early ? 'before' : 'after'} the interim answer is delivered`, async t => {
    const h = setup(t);
    if (!early) await h.poll();
    h.mission.events.push(input(4, returned), result(5, 'final'));
    if (early) await h.poll();
    assert.deepEqual(h.sent, ['interim']);
    assert.equal(h.store.getReply('parent'), undefined);
    h.restart();
    await h.poll();
    await h.poll();
    h.restart();
    await h.poll();
    assert.deepEqual(h.sent, ['interim', 'final']);
  });
}

test('a local turn, mixed digest or unrelated mission never continues the channel reply', async t => {
  for (const origin of [
    undefined, { ...returned, kind: 'wake' }, { ...returned, from: 'orchestrator-wake' },
    { ...returned, message_ids: ['r1', 'r2'] }, { ...returned, mission_id: 'other' },
  ]) {
    const h = setup(t);
    await h.poll();
    h.mission.events.push(input(4, origin), result(5, 'private'), input(6, returned), result(7, 'later'));
    await h.poll();
    await h.poll();
    assert.deepEqual(h.sent, ['interim']);
  }
});

test('a reset or a new inbound message while reading the return invalidates the old lease', async t => {
  for (const reset of [true, false]) {
    const h = setup(t);
    await h.poll();
    h.mission.events.push(input(4, returned), result(5, 'late'));
    let read = false;
    let sent = false;
    await processReply(h.store, async () => {
      read = true;
      if (reset) h.store.clearConversation('tg', 42);
      else h.store.rearmReply('parent', 'tg', { chat_id: 42 }, 5);
      return h.mission;
    }, async () => { sent = true; });
    assert.ok(read);
    assert.equal(sent, false);
    if (!reset) {
      h.mission.events.push(input(6), result(7, 'new'));
      await h.poll();
      assert.deepEqual(h.sent, ['interim', 'new']);
    } else assert.deepEqual(h.sent, ['interim']);
  }
});

test('after a quiet poll only the new events are needed and each delegated child answers once', async t => {
  const h = setup(t);
  h.mission.children.push({ id: 'second', agent_name: 'worker', started_at: 2, status: 'running' });
  await h.poll();
  const cursors: (number | undefined)[] = [];
  const poll = () => processReply(h.store, async (_id, _channel, after) => {
    cursors.push(after);
    return { ...h.mission, events: h.mission.events.filter(e => e.id > (after ?? 0)) };
  }, async args => { h.sent.push(args.text); });
  await poll();
  assert.equal(await poll(), false);
  h.store.db.prepare('UPDATE replies SET next_at=0').run();
  h.mission.events.push(
    input(4, returned), result(5, 'first'),
    input(6, { ...returned, mission_id: 'second' }), result(7, 'second'),
  );
  await poll();
  h.restart();
  await poll();
  assert.equal(await poll(), false);
  assert.deepEqual(cursors, [3, 3, 5]);
  assert.deepEqual(h.sent, ['interim', 'first', 'second']);
});

test('an ordinary answer with no delegated task does not leave a polling job', async t => {
  const h = setup(t);
  h.mission.children = [];
  await h.poll();
  assert.equal(await h.poll(), false);
  assert.deepEqual(h.sent, ['interim']);
});

test('an idle parent can resume in place when its child returns', async t => {
  const h = setup(t);
  await h.poll();
  h.mission.status = 'terminated';
  h.mission.running = false;
  await h.poll();
  h.restart();
  h.store.db.prepare('UPDATE replies SET next_at=0').run();
  h.mission.status = 'running';
  h.mission.running = true;
  h.mission.events.push(input(4, returned), result(5, 'resumed'));
  await h.poll();
  assert.deepEqual(h.sent, ['interim', 'resumed']);
});

for (const end of ['turn_interrupted', 'terminated', 'error subtype', 'empty result']) {
  test(`a return that ends with ${end} stops polling without sending another message`, async t => {
    const h = setup(t);
    await h.poll();
    h.mission.events.push(input(4, returned));
    if (end === 'terminated') h.mission.status = 'terminated';
    if (end === 'turn_interrupted') h.mission.events.push({ id: 5, timestamp: 5, type: end, payload: {} });
    if (end === 'empty result') h.mission.events.push(result(5, ''));
    if (end === 'error subtype') h.mission.events.push({
      id: 5, timestamp: 5, type: 'result', payload: { subtype: 'error_during_execution', result: 'provider error' },
    });
    await h.poll();
    assert.deepEqual(h.sent, ['interim']);
    assert.equal(h.store.claimReply(Date.now() + 60_000), undefined);
  });
}

test('a partial return resumes at its saved chunk without fetching or sending the interim reply again', async t => {
  const h = setup(t);
  await h.poll();
  h.mission.events.push(input(4, returned), result(5, 'final'));
  const parts: number[] = [];
  await processReply(h.store, async () => h.mission, async args => {
    parts.push(args.startPart!);
    args.onPart!(1);
    throw new Error('offline');
  });
  h.restart();
  h.store.db.prepare('UPDATE replies SET next_at=0').run();
  await processReply(h.store, async () => assert.fail('must use saved answer'), async args => {
    parts.push(args.startPart!);
    h.sent.push(args.text);
  });
  assert.deepEqual(parts, [0, 1]);
  assert.deepEqual(h.sent, ['interim', 'final']);
});
