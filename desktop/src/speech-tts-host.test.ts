import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PIPER_SIWIS } from './speech-catalog/voices.js';
import { TtsHost, type TtsHostOptions, type TtsPort, type UtteranceEvent } from './speech-tts-host.js';
import { ttsInit } from './speech-tts-ipc.js';
import type { TtsInit, TtsInput, TtsPiece } from './speech-tts-protocol.js';

const init: TtsInit = ttsInit(PIPER_SIWIS, { addonDir: 'addon', modelDir: 'model', numThreads: 1 });
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

class FakePort implements TtsPort {
  sent: TtsInput[] = [];
  killed = false;
  private onMessage: ((message: unknown) => void)[] = [];
  private onExit: ((code: number) => void)[] = [];
  postMessage(message: TtsInput): void { this.sent.push(message); }
  on(event: 'message' | 'exit', listener: ((message: unknown) => void) | ((code: number) => void)): this {
    if (event === 'message') this.onMessage.push(listener as (message: unknown) => void);
    else this.onExit.push(listener as (code: number) => void);
    return this;
  }
  kill(): boolean { this.killed = true; return true; }
  say(message: unknown): void { for (const listener of this.onMessage) listener(message); }
  exit(code: number): void { for (const listener of this.onExit) listener(code); }
  get pieces(): TtsPiece[] { return this.sent.filter((message): message is TtsPiece => message.type === 'synth'); }
  answer(index = this.pieces.length - 1): void {
    const { id, index: at } = this.pieces[index]!;
    this.say({ type: 'audio', id, index: at, samples: new Float32Array(10).fill(0.1), sampleRate: 44_100 });
  }
}

function fixture(options: Partial<TtsHostOptions> = {}) {
  const ports: FakePort[] = [];
  const host = new TtsHost({ spawn: () => { const port = new FakePort(); ports.push(port); return port; }, log: () => undefined, ...options });
  const say = (...texts: string[]) => {
    const utteranceId = randomUUID();
    const events: UtteranceEvent[] = [];
    host.say(init, { utteranceId, pieces: texts.map((text) => ({ text, pauseMs: 0 })), language: 'fr', speaker: 0, emit: (event) => events.push(event) });
    return { utteranceId, events };
  };
  return { host, ports, say };
}

test('the pieces are computed one after another, the next before the last is handed over', async () => {
  const { ports, say } = fixture();
  const { events } = say('one', 'two');
  await settle();
  const port = ports[0]!;
  assert.equal(port.pieces.length, 0, 'nothing before the voice is loaded');
  port.say({ type: 'ready' });
  await settle();
  assert.deepEqual(port.pieces.map((piece) => piece.text), ['one']);
  port.answer();
  assert.deepEqual(port.pieces.map((piece) => piece.text), ['one', 'two']);
  port.answer();
  assert.deepEqual(events.map((event) => event.type === 'audio' && [event.index, event.last]), [[0, false], [1, true]]);
});

test('a cancel drops the rest: the piece under way is not heard, no other is computed', async () => {
  const { host, ports, say } = fixture();
  const { utteranceId, events } = say('one', 'two');
  ports[0]!.say({ type: 'ready' });
  await settle();
  host.cancel(utteranceId);
  ports[0]!.answer();
  assert.deepEqual(events, []);
  assert.equal(ports[0]!.pieces.length, 1);
  // The next answer runs in the same process.
  const next = say('three');
  await settle();
  ports[0]!.answer();
  assert.equal(next.events.length, 1);
  assert.equal(ports.length, 1);
});

test('a new utterance replaces the one under way, which hears it', async () => {
  const { ports, say } = fixture();
  const first = say('one', 'two');
  ports[0]!.say({ type: 'ready' });
  await settle();
  const second = say('three');
  await settle();
  assert.deepEqual(first.events, [{ type: 'failed', utteranceId: first.utteranceId, code: 'replaced' }]);
  ports[0]!.answer(0);
  assert.deepEqual(second.events, [], 'the audio of the replaced one is not taken for its own');
  ports[0]!.answer(1);
  assert.equal(second.events.length, 1);
});

test('a crash fails the utterance under way, and the next one starts a new process', async () => {
  const { ports, say } = fixture();
  const { utteranceId, events } = say('one');
  ports[0]!.say({ type: 'ready' });
  await settle();
  ports[0]!.exit(139);
  assert.deepEqual(events, [{ type: 'failed', utteranceId, code: 'engine-crashed' }]);
  const next = say('two');
  ports[1]!.say({ type: 'ready' });
  await settle();
  ports[1]!.answer();
  assert.equal(next.events[0]?.type, 'audio');
});

test('a voice that cannot load, or dies loading, fails its utterance once', async () => {
  for (const [end, code] of [
    [(port: FakePort) => port.say({ type: 'init-failed', message: 'bad file' }), 'init-failed'],
    [(port: FakePort) => port.exit(1), 'engine-crashed'],
  ] as const) {
    const { host, ports, say } = fixture();
    const { utteranceId, events } = say('one');
    end(ports[0]!);
    await settle();
    assert.deepEqual(events, [{ type: 'failed', utteranceId, code }]);
    const warm = host.warm(init);
    end(ports[1]!);
    assert.equal(await warm, false);
  }
});

test('a load or a piece that never ends is given up', async () => {
  const slow = fixture({ initTimeoutMs: 5 });
  const loading = slow.say('one');
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(loading.events[0]?.type === 'failed' && loading.events[0].code, 'init-failed');
  assert.ok(slow.ports[0]!.killed);

  const stuck = fixture({ pieceTimeoutMs: 5 });
  const waiting = stuck.say('one');
  stuck.ports[0]!.say({ type: 'ready' });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(waiting.events[0]?.type === 'failed' && waiting.events[0].code, 'engine-crashed');
  assert.ok(stuck.ports[0]!.killed);
});

test('warming loads once, the words that follow use it; idle, the process ends', async () => {
  const { host, ports, say } = fixture({ idleMs: 10 });
  const warm = host.warm(init);
  ports[0]!.say({ type: 'ready' });
  assert.equal(await warm, true);
  const { events } = say('one');
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.ok(!ports[0]!.killed, 'not while it has something to say');
  ports[0]!.answer();
  assert.equal(events.length, 1);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.ok(ports[0]!.killed);
  assert.equal(ports.length, 1);
});

test('shutdown ends the process now; malformed output is ignored', async () => {
  const { host, ports, say } = fixture();
  const { utteranceId, events } = say('one');
  ports[0]!.say({ type: 'ready' });
  await settle();
  ports[0]!.say({ type: 'audio', id: utteranceId, index: 0, samples: [1, 2], sampleRate: 44_100 });
  ports[0]!.say({ type: 'audio', id: utteranceId, index: 0, samples: new Float32Array(5), sampleRate: 1 });
  assert.deepEqual(events, []);
  host.shutdown();
  assert.ok(ports[0]!.killed);
  assert.equal(events.length, 1);
});
