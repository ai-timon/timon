import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dialogueSessions, type HeldModel } from './held-dialogue.js';

function fakeHeld(answer: (msg: string) => Promise<string>) {
  const state = { alive: true, closed: 0, asked: [] as string[] };
  const held: HeldModel = {
    get alive() { return state.alive; },
    ask: async (msg) => { state.asked.push(msg); return answer(msg); },
    close: () => { state.alive = false; state.closed += 1; },
  };
  return { held, state };
}

test('a call holds one model from its start to its end, every turn goes to it', async () => {
  const { held, state } = fakeHeld(async (m) => `held:${m}`);
  let holds = 0;
  const once: string[] = [];
  const s = dialogueSessions({ hold: async () => { holds += 1; return held; }, once: async (_s, u) => { once.push(u); return 'once'; }, timeoutMs: 1000 });
  s.warm('c1', 'sys');
  assert.equal(await s.think('sys', 'a', 'c1'), 'held:a');
  assert.equal(await s.think('sys', 'b', 'c1'), 'held:b');
  assert.equal(holds, 1);
  assert.deepEqual(once, []);
  s.end('c1');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(state.closed, 1);
  assert.equal(s.size, 0);
});

test('no held model, or one that died, falls back to a one-shot per turn', async () => {
  const none = dialogueSessions({ hold: async () => null, once: async () => 'once', timeoutMs: 1000 });
  assert.equal(await none.think('sys', 'a', 'c1'), 'once');
  const failing = dialogueSessions({ hold: async () => { throw new Error('no provider'); }, once: async () => 'once', timeoutMs: 1000 });
  assert.equal(await failing.think('sys', 'a', 'c1'), 'once');
  const { held, state } = fakeHeld(async () => { state.alive = false; throw new Error('exited'); });
  const dying = dialogueSessions({ hold: async () => held, once: async () => 'once', timeoutMs: 1000 });
  assert.equal(await dying.think('sys', 'a', 'c1'), 'once');
  assert.equal(await dying.think('sys', 'b', 'c1'), 'once');
  assert.deepEqual(state.asked, ['a']);
  none.closeAll(); failing.closeAll(); dying.closeAll();
});

test('a silent call gives its model back', async () => {
  const { held, state } = fakeHeld(async () => 'x');
  const s = dialogueSessions({ hold: async () => held, once: async () => 'once', timeoutMs: 1000, idleMs: 20 });
  s.warm('c1', 'sys');
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(state.closed, 1);
  assert.equal(s.size, 0);
});
