import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ChannelStore } from './channels/store';
import { completedReply, processInbox, processReply } from './channels/processor';
import { sendMessage } from './channels/telegram-api';
import type { MissionDetails } from './orchestrator';
const mission: MissionDetails = { id: 'mission', agent_name: 'a', mission: 'hello', status: 'running', running: true, turn_active: false, started_at: 1, ended_at: null, exit_code: null, source_channel: 'tg', events: [
  { id: 1, type: 'assistant', timestamp: 1, payload: { message: { content: [{ type: 'text', text: 'Working on it' }] } } },
  { id: 2, type: 'assistant', timestamp: 2, payload: { message: { content: [{ type: 'text', text: 'Final answer' }] } } },
  { id: 3, type: 'result', timestamp: 3, payload: { is_error: false } },
] };

test('answer is ready at the end of a turn, without mission_complete or intermediate text', () => {
  assert.equal(completedReply(mission), 'Final answer');
  assert.equal(completedReply({ ...mission, events: mission.events.slice(0, 2), turn_active: true }), undefined);
  assert.equal(completedReply({ ...mission, status: 'failed', events: [] }), '(mission failed or stopped — no text output)');
});

test('offline completion is recovered; failed delivery retries the saved text and chunk cursor after restart', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'channel-replies-')), 'channels.db');
  let store = new ChannelStore(path);
  store.addReply('mission', 'tg', { chat_id: 42 });
  let sent = 0;
  await processReply(store, async () => mission, async args => {
    assert.equal(args.text, 'Final answer'); args.onPart!(1); sent++; throw new Error('second chunk failed');
  });
  assert.ok(store.getReply('mission')); store.close();
  store = new ChannelStore(path);
  store.db.prepare('UPDATE replies SET next_at=0').run();
  await processReply(store, async () => { throw new Error('saved response must not be recomputed'); }, async args => {
    assert.equal(args.startPart, 1); assert.equal(args.text, 'Final answer'); sent++;
  });
  assert.equal(store.getReply('mission'), undefined);
  assert.equal(await processReply(store, async () => mission, async () => { sent++; }), false);
  assert.equal(sent, 2); store.close();
});

test('live missions defer without sending and workers cannot claim the same reply', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'channel-claims-')), 'channels.db');
  const a = new ChannelStore(path), b = new ChannelStore(path);
  a.addReply('mission', 'tg', {});
  await processReply(a, async () => ({ ...mission, events: [] }), async () => { assert.fail('not finished'); });
  assert.equal(b.claimReply(), undefined);
  const row = b.claimReply(Date.now() + 6000)!;
  assert.equal(a.claimReply(Date.now() + 6000), undefined);
  a.completeReply('mission', 'stale'); assert.ok(b.getReply('mission'));
  b.completeReply('mission', row.lease); a.close(); b.close();
});

test('Telegram persists progress after each successful chunk and resumes at the failed chunk', async () => {
  const original = globalThis.fetch;
  const sent: string[] = [];
  let next = 0;
  globalThis.fetch = async (_url, init) => {
    const text = JSON.parse(init!.body as string).text;
    sent.push(text);
    return new Response(JSON.stringify({ ok: sent.length !== 2 }), { status: sent.length === 2 ? 500 : 200 });
  };
  try {
    const text = 'a'.repeat(3800) + 'b'.repeat(20);
    await assert.rejects(sendMessage('secret', 42, text, { onPart: part => { next = part; } }));
    assert.equal(next, 1);
    await sendMessage('secret', 42, text, { startPart: next, onPart: part => { next = part; } });
    assert.deepEqual(sent.map(s => s[0]), ['a', 'b', 'b']); assert.equal(next, 2);
  } finally { globalThis.fetch = original; }
});

test('Telegram chunks never split a surrogate pair and add up to the original text', async () => {
  const original = globalThis.fetch;
  let sent: string[] = [];
  globalThis.fetch = async (_url, init) => {
    sent.push(JSON.parse(init!.body as string).text);
    return new Response(JSON.stringify({ ok: true }));
  };
  const cases: { name: string; text: string; lengths: number[] }[] = [
    { name: 'pair across the boundary', text: 'a'.repeat(3799) + '🚀' + 'b'.repeat(20), lengths: [3799, 22] },
    { name: 'pair ending on the boundary', text: 'a'.repeat(3798) + '🚀' + 'b'.repeat(20), lengths: [3800, 20] },
    { name: 'several emoji around the boundary', text: 'a'.repeat(3797) + '🚀🎉🔥' + 'b'.repeat(20), lengths: [3799, 24] },
    { name: 'emoji across several boundaries', text: 'a' + '🚀'.repeat(4000) + 'b', lengths: [3799, 3800, 403] },
  ];
  try {
    for (const { name, text, lengths } of cases) {
      sent = [];
      await sendMessage('secret', 42, text);
      // With the `u` flag, only an unpaired surrogate matches.
      assert.ok(sent.every(part => !/\p{Surrogate}/u.test(part)), `${name}: unpaired surrogate`);
      assert.ok(sent.join('') === text, `${name}: text changed`);
      assert.deepEqual(sent.map(part => part.length), lengths, name);
    }
  } finally { globalThis.fetch = original; }
});

type Event = MissionDetails['events'][number];
const typed = (id: number, text: string): Event => ({ id, type: 'user', timestamp: id, payload: { type: 'user', message: { role: 'user', content: text } } });
const woken = (id: number, kind = 'mission_return'): Event => ({ id, type: 'user', timestamp: id,
  payload: { type: 'user', message: { role: 'user', content: '[wake] done' }, origin: { kind, from: 'worker' } } });
const says = (id: number, text: string): Event => ({ id, type: 'assistant', timestamp: id, payload: { text } });
const ended = (id: number, payload: Record<string, unknown> = {}): Event => ({ id, type: 'result', timestamp: id, payload: { is_error: false, ...payload } });
const withEvents = (events: Event[], over: Partial<MissionDetails> = {}): MissionDetails => ({ ...mission, turn_active: true, ...over, events });
const STOPPED = '(mission failed or stopped — no text output)';
const LATER = 60_000;

test('the answer of a wake under way when the message was sent is not the answer to the message', () => {
  for (const kind of ['mission_return', 'wake']) {
    const events = [woken(8, kind), says(9, 'checking'), typed(11, 'question'), says(12, 'wake answer'), ended(13, { result: 'wake answer' })];
    assert.equal(completedReply(withEvents(events), 9, 'question'), undefined);
    events.push(says(14, 'real'), ended(15, { result: 'real answer' }));
    assert.equal(completedReply(withEvents(events), 9, 'question'), 'real answer');
  }
});

test('a wake that slips in just before or just after the message does not answer it', () => {
  const before = [ended(7), woken(8), ended(9, { result: 'wake' })];
  assert.equal(completedReply(withEvents(before), 7, 'question'), undefined);
  assert.equal(completedReply(withEvents([...before, typed(10, 'question'), ended(11, { result: 'real' })]), 7, 'question'), 'real');
  const after = [ended(7), typed(8, 'question'), woken(9), ended(10, { result: 'real' }), ended(11, { result: 'wake' })];
  assert.equal(completedReply(withEvents(after), 7, 'question'), 'real');
});

test('the message is told by its text, else it is the first one typed', () => {
  const events = [ended(7), typed(8, 'from the app'), ended(9, { result: 'for the app' }), typed(10, 'question'), ended(11, { result: 'for the chat' })];
  assert.equal(completedReply(withEvents(events), 7, 'question\n'), 'for the chat');
  assert.equal(completedReply(withEvents(events), 7, '/expanded'), 'for the app');
  assert.equal(completedReply(withEvents(events), 7), 'for the app');
});

test('a message the running turn absorbed is answered by that turn, once nothing else follows', () => {
  const events = [woken(8), typed(11, 'question'), ended(13, { result: 'both' })];
  assert.equal(completedReply(withEvents(events, { turn_active: false }), 8, 'question', 1000), undefined, 'its own turn may be about to start');
  assert.equal(completedReply(withEvents(events), 8, 'question', LATER), undefined);
  assert.equal(completedReply(withEvents(events, { turn_active: false }), 8, 'question', LATER), 'both');
  assert.equal(completedReply(withEvents([...events, woken(14), ended(15, { result: 'later' })]), 8, 'question'), 'both');
  // Its own turn had begun when the mission died: the wake's answer stays out of it.
  const died = completedReply(withEvents([...events, says(14, 'mine')], { status: 'failed' }), 8, 'question');
  assert.equal(died, 'mine');
});

test('a cancelled turn is never delivered as a finished answer', () => {
  const cut = ended(3, { subtype: 'cancelled', result: 'half' });
  assert.equal(completedReply(withEvents([typed(1, 'q'), cut]), 0, null, LATER), undefined);
  assert.equal(completedReply(withEvents([typed(1, 'q'), cut, ended(4, { result: 'whole' })])), 'whole');
  // Stopped by someone: the agent may stay alive, and the chat is told.
  const stopped = completedReply(withEvents([typed(1, 'q'), says(2, 'half'), cut], { turn_active: false }), 0, null, LATER);
  assert.match(stopped ?? '', /^half\n\n\(.*stopped.*\)$/);
  const empty = ended(3, { subtype: 'cancelled' });
  assert.equal(completedReply(withEvents([typed(1, 'q'), empty], { status: 'terminated' })), STOPPED);
  assert.equal(completedReply(withEvents([typed(1, 'q'), empty, typed(4, 'next'), ended(5, { result: 'for next' })])), STOPPED);
});

test('a turn cut without a result does not take the answer of the next message, but may be resumed by the daemon', () => {
  const cut: Event = { id: 2, type: 'turn_interrupted', timestamp: 2, payload: { turn_active: true } };
  const next = [typed(1, 'q'), cut, typed(3, 'next'), ended(4, { result: 'for next' })];
  assert.equal(completedReply(withEvents(next)), STOPPED);
  assert.equal(completedReply(withEvents(next), 2, 'next'), 'for next');
  assert.equal(completedReply(withEvents([typed(1, 'q'), cut, woken(3, 'system'), ended(4, { result: 'resumed' })])), 'resumed');
});

test('a steered turn is answered by what the steer leads to', () => {
  const events = [typed(1, 'q'), { id: 2, type: 'turn_interrupted', timestamp: 2, payload: { reason: 'steered' } },
    typed(3, 'rather this'), ended(4, { subtype: 'cancelled', result: 'half', timon_steered: true })];
  assert.equal(completedReply(withEvents(events, { turn_active: false }), 0, null, LATER), undefined);
  assert.equal(completedReply(withEvents([...events, ended(5, { result: 'steered answer' })])), 'steered answer');
});

test('a failure is logged with its reason, without any token or raw object', async () => {
  const store = new ChannelStore(join(mkdtempSync(join(tmpdir(), 'channel-logs-')), 'channels.db'));
  const original = console.error, logged: unknown[][] = [];
  console.error = (...args) => { logged.push(args); };
  const token = '123456789:AAF-abcdefghijklmnopqrstuvwxyz_012345';
  try {
    store.addReply('mission', 'tg', { chat_id: 42 });
    await processReply(store, async () => mission, async () => {
      throw new Error(`telegram sendMessage 502 https://api.telegram.org/bot${token}/sendMessage\nBearer abc.def ${token}`);
    });
    store.accept({ channel: 'tg', text: 'hi', replyContext: {} }, 'agent', 'event');
    await processInbox(store, async () => { throw new Error('orchestrator spawn failed: 503'); });
    store.accept({ channel: 'tg', text: '/new', replyContext: { chat_id: 42 } }, 'agent', 'reset');
    await processInbox(store, async () => assert.fail('must not spawn'), {
      config: () => ({ type: 'telegram', bot_token_env: 'X', default_agent: 'agent' }), botName: async () => undefined,
      say: async () => { throw 'telegram sendMessage 429'; },
    });
  } finally { console.error = original; store.close(); }
  assert.ok(logged.every(args => args.length === 1 && typeof args[0] === 'string' && !args[0].includes('\n')));
  const lines = logged.map(args => String(args[0]));
  assert.match(lines[0]!, /telegram sendMessage 502/);
  assert.match(lines[1]!, /orchestrator spawn failed: 503/);
  assert.match(lines[2]!, /notice failed.*telegram sendMessage 429/);
  assert.ok(!lines.join().includes('AAF-') && !lines.join().includes('abc.def'));
});
