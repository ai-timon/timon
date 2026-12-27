/** The chime of a call that opens: it always ends, and it is on for whoever never chose. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playChime } from './chime';
import { callChime, chooseEngine, chosenEngine, setCallChime } from './choice';

function fakeContext() {
  const notes: Array<{ onended: (() => void) | null; stopAt: number }> = [];
  const gains: Array<{ disconnected: boolean }> = [];
  const gain = () => {
    const node = {
      disconnected: false, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect: (to: unknown) => to, disconnect() { node.disconnected = true; },
    };
    gains.push(node);
    return node;
  };
  const oscillator = () => {
    const note = { frequency: { value: 0 }, onended: null, stopAt: 0, connect: (to: unknown) => to, start() {}, stop(at: number) { note.stopAt = at; } };
    notes.push(note);
    return note;
  };
  const context = { currentTime: 0, destination: {}, outputLatency: 0, createGain: gain, createOscillator: oscillator };
  return { context: context as unknown as AudioContext, notes, gains };
}

const settled = async (promise: Promise<void>) => {
  let done = false;
  void promise.then(() => { done = true; });
  await Promise.resolve();
  await Promise.resolve();
  return done;
};

test('the chime is over once its last note is no longer heard', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { context, notes } = fakeContext();
  const over = playChime(context);
  for (const note of notes) note.onended?.();
  assert.equal(await settled(over), false, 'rendered, still in the room');
  t.mock.timers.tick(200);
  assert.equal(await settled(over), true);
});

test('a context that never runs neither keeps the microphone shut nor rings later', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { context, gains } = fakeContext();
  const over = playChime(context);
  t.mock.timers.tick(3_000);
  assert.equal(await settled(over), true);
  assert.equal(gains[0]!.disconnected, true);
});

test('a browser that cannot ring does not hold the call', async () => {
  await playChime({} as AudioContext);
});

test('on for who never chose, and the choice leaves the other call settings alone', (t) => {
  const store = new Map<string, string>();
  const localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: Object.assign(new EventTarget(), { localStorage }), configurable: true, writable: true });
  t.after(() => { if (saved) Object.defineProperty(globalThis, 'window', saved); else Reflect.deleteProperty(globalThis, 'window'); });

  chooseEngine('rom', 'voice', { pluginId: 'acme', engineId: 'one', label: 'One' });
  const before = [...store];
  assert.equal(callChime('rom'), true);
  assert.deepEqual([...store], before, 'reading writes nothing');
  setCallChime('rom', false);
  assert.equal(callChime('rom'), false);
  assert.equal(callChime('ana'), true);
  assert.equal(chosenEngine('rom', 'voice')?.engineId, 'one');
  setCallChime('rom', true);
  assert.deepEqual([...store], before);
});
