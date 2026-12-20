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

test('a call ended during a turn starts no one-shot, and a late turn holds nothing', async () => {
  let rejectAsk: ((e: Error) => void) | null = null;
  let alive = true;
  const held: HeldModel = {
    get alive() { return alive; },
    ask: () => new Promise<string>((_resolve, reject) => { rejectAsk = reject; }),
    close: () => { alive = false; rejectAsk?.(new Error('closed')); },
  };
  let onces = 0;
  let holds = 0;
  const s = dialogueSessions({ hold: async () => { holds += 1; return held; }, once: async () => { onces += 1; return 'once'; }, timeoutMs: 1000 });
  s.warm('c1', 'sys');
  const pending = s.think('sys', 'hello', 'c1').catch(() => 'ended');
  await new Promise((r) => setTimeout(r, 20));
  s.end('c1');
  assert.equal(await pending, 'ended');
  assert.equal(onces, 0, 'nobody waits for that answer');
  // A turn racing the end: answered once, but no held model (and its folder) nobody would end.
  assert.equal(await s.think('sys', 'late', 'c1'), 'once');
  assert.equal(s.size, 0);
  assert.equal(holds, 1);
  // Warmed again (its erased words forgotten), the call holds a fresh model.
  alive = true;
  s.warm('c1', 'sys');
  assert.equal(s.size, 1);
  assert.equal(holds, 2);
  s.closeAll();
});

test('a call silent past the idle delay holds a model again at its next turn', async () => {
  let holds = 0;
  let onces = 0;
  const s = dialogueSessions({
    hold: async () => { holds += 1; return fakeHeld(async () => 'held').held; },
    once: async () => { onces += 1; return 'once'; },
    timeoutMs: 1000, idleMs: 20,
  });
  s.warm('c1', 'sys');
  assert.equal(await s.think('sys', 'a', 'c1'), 'held');
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(s.size, 0, 'the silence gave the model back');
  assert.equal(await s.think('sys', 'b', 'c1'), 'held');
  assert.equal(await s.think('sys', 'c', 'c1'), 'held');
  assert.equal(onces, 0);
  assert.equal(holds, 2);
  s.closeAll();
});

test('a silent call gives its model back', async () => {
  const { held, state } = fakeHeld(async () => 'x');
  const s = dialogueSessions({ hold: async () => held, once: async () => 'once', timeoutMs: 1000, idleMs: 20 });
  s.warm('c1', 'sys');
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(state.closed, 1);
  assert.equal(s.size, 0);
});
