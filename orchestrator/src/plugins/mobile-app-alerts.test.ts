/** Which events of the agents become a notification on the phones of a person, and what an outage holds up. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relayEvents } from '../../../plugins/mobile-app/src/alerts.js';
import { useTimon, type Context, type Timon } from '../../../plugins/mobile-app/src/timon.js';

/** `origin`: who started it, as the daemon says. */
type Row = { origin?: string; user_engaged?: number };
type Handler = (event: Record<string, unknown>) => Promise<void> | undefined;

/** `rows`: the missions this account sees. `send`: what the notification service does. */
function setup(rows: Record<string, Row>, { on = true, send = async () => {} }: { on?: boolean; send?: () => Promise<void> } = {}) {
  const handlers = new Map<string, Handler>();
  const sent: string[] = [];
  const warnings: string[] = [];
  const ctx = {
    user: () => ({ id: 'alice' }),
    missions: { get: async (id: string) => rows[id] },
    events: { on: (name: string, handler: Handler) => { handlers.set(name, handler); return () => handlers.delete(name); } },
    log: { warn: (line: string) => { warnings.push(line); } },
  } as unknown as Context;
  const push = { event: async (owner: string, event: { kind: unknown; mission: unknown }) => { sent.push(`${owner} ${event.kind} ${event.mission}`); await send(); } };
  useTimon({ missions: { originOf: (id: string) => rows[id]?.origin ?? 'user' } } as unknown as Timon);
  const stop = relayEvents(ctx, push as unknown as Parameters<typeof relayEvents>[1], () => on);
  return {
    sent, warnings, handlers, stop,
    question: async (missionId: string) => handlers.get('question_pending')?.({ question: { missionId, agent: 'worker' } }),
    reply: async (missionId: string, outcome = 'completed') => handlers.get('turn_complete')?.({ missionId, agent: 'worker', outcome }),
  };
}

test('a mission this account does not see is never told to it', async () => {
  const { sent, question, reply } = setup({});
  await question('hidden');
  await reply('hidden');
  assert.deepEqual(sent, []);
});

test('a question always reaches the person; a reply when a person waits for it', async () => {
  const { sent, question, reply } = setup({
    chat: { origin: 'user' }, scheduled: { origin: 'routine' },
    task: { origin: 'task' }, delegated: { origin: 'agent' }, upkeep: { origin: 'system' },
    joinedTask: { origin: 'task', user_engaged: 1 }, joinedAgent: { origin: 'agent', user_engaged: 1 },
  });
  for (const id of ['chat', 'scheduled', 'task', 'delegated', 'upkeep', 'joinedTask', 'joinedAgent']) await reply(id);
  assert.deepEqual(sent, ['alice reply chat', 'alice reply scheduled', 'alice reply joinedTask', 'alice reply joinedAgent']);
  sent.length = 0;
  await reply('chat', 'cancelled');
  assert.deepEqual(sent, []);
  for (const id of ['chat', 'task']) await question(id);
  assert.deepEqual(sent, ['alice question chat', 'alice question task']);
});

test('off, nothing is sent; stopped, nothing is listened to', async () => {
  const off = setup({ chat: {} }, { on: false });
  await off.question('chat');
  assert.deepEqual(off.sent, []);
  off.stop();
  assert.equal(off.handlers.size, 0);
});

test('an outage of the notification service holds up no other event, and does not pile up', async () => {
  let end = (): void => {};
  const outage = new Promise<void>((resolve) => { end = resolve; });
  const { sent, warnings, reply } = setup({ chat: {} }, { send: () => outage });
  for (let turn = 0; turn < 25; turn++) await reply('chat');
  assert.equal(sent.length, 20);
  assert.equal(warnings.length, 5);
  end();
  await new Promise((resolve) => { setImmediate(resolve); });
  await reply('chat');
  assert.equal(sent.length, 21);
});
