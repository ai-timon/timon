/**
 * The desktop waker part with a stand-in bridge and microphone: it starts a
 * listening, feeds the microphone to it, reports only its own "heard", and
 * closes everything on stop, even when the stop comes before the start ended.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CaptureHandlers, MicrophoneCapture } from '@/lib/dictation/audio-capture';
import { desktopWaker, readWakeSummary, wakeBridge, type WakeBridge } from './waker';

const tick = () => new Promise<void>((r) => { setTimeout(r, 0); });

function bridge(start: unknown = { ok: true, listenId: 'L1' }) {
  const fed: Array<[string, number]> = [];
  const stopped: string[] = [];
  const languages: Array<string | undefined> = [];
  const listeners = new Set<(event: unknown) => void>();
  const b: WakeBridge = {
    getState: async () => ({ engine: 'available', model: { status: 'ready', totalBytes: 6_000_000 } }),
    download: async () => ({ status: 'ready', totalBytes: 6_000_000 }),
    start: async (language) => { languages.push(language); return start; },
    feed: (id, samples) => { fed.push([id, samples.length]); },
    stop: async (id) => { stopped.push(id); },
    onEvent: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
  return { b, fed, stopped, languages, say: (event: unknown) => { for (const l of listeners) l(event); }, listeners };
}

function microphone() {
  let handlers: CaptureHandlers | null = null;
  let open = false;
  const capture = async (h: CaptureHandlers): Promise<MicrophoneCapture> => {
    handlers = h;
    open = true;
    return { stop: () => { open = false; return null; } };
  };
  return { capture, chunk: () => handlers?.onChunk(new Float32Array(1600)), isOpen: () => open };
}

test('a listening feeds the microphone and reports its own "heard" only', async () => {
  const d = bridge();
  const mic = microphone();
  const waker = desktopWaker(() => 'fr-FR', d.b, mic.capture)!;
  let heard = 0;
  waker.start(() => { heard += 1; });
  await tick();
  assert.equal(mic.isOpen(), true);
  assert.deepEqual(d.languages, ['fr-FR'], 'the person\'s language picks the model');
  mic.chunk();
  assert.deepEqual(d.fed, [['L1', 1600]]);
  d.say({ type: 'heard', listenId: 'other' });
  d.say({ type: 'heard', listenId: 'L1' });
  assert.equal(heard, 1);
  waker.stop();
  assert.equal(mic.isOpen(), false);
  assert.deepEqual(d.stopped, ['L1']);
  assert.equal(d.listeners.size, 0);
});

test('a stop before the start ended leaves no microphone open', async () => {
  const d = bridge();
  const mic = microphone();
  const waker = desktopWaker(() => 'fr', d.b, mic.capture)!;
  waker.start(() => {});
  waker.stop();
  await tick();
  assert.equal(mic.isOpen(), false);
  assert.deepEqual(d.stopped, ['L1']);
});

test('without a model, the waker stays quiet and opens nothing', async () => {
  const d = bridge({ ok: false, code: 'model-missing', message: 'x' });
  const mic = microphone();
  const waker = desktopWaker(() => 'fr', d.b, mic.capture)!;
  waker.start(() => {});
  await tick();
  assert.equal(mic.isOpen(), false);
  waker.stop();
});

test('a detector that stops on its own closes the microphone', async () => {
  const d = bridge();
  const mic = microphone();
  const waker = desktopWaker(() => 'fr', d.b, mic.capture)!;
  waker.start(() => {});
  await tick();
  d.say({ type: 'ended', listenId: 'L1' });
  assert.equal(mic.isOpen(), false);
});

test('the waker says it listens only while its detector hears the microphone', async () => {
  const d = bridge();
  const mic = microphone();
  const waker = desktopWaker(() => 'fr', d.b, mic.capture)!;
  assert.equal(waker.listening?.(), false, 'not started');
  waker.start(() => {});
  await tick();
  assert.equal(waker.listening?.(), true);
  d.say({ type: 'ended', listenId: 'L1' });
  assert.equal(waker.listening?.(), false, 'the detector stopped on its own');
  waker.start(() => {});
  await tick();
  waker.stop();
  assert.equal(waker.listening?.(), false, 'stopped');

  const missing = bridge({ ok: false, code: 'model-missing', message: 'x' });
  const none = desktopWaker(() => 'fr', missing.b, microphone().capture)!;
  none.start(() => {});
  await tick();
  assert.equal(none.listening?.(), false, 'no model: the dictation wakes the call alone');
  none.stop();
});

test('no bridge, no waker; a malformed bridge or answer reads as unavailable', () => {
  assert.equal(desktopWaker(() => 'fr', null), null);
  assert.equal(wakeBridge({ timonDesktop: { speech: {} } }), null);
  assert.equal(wakeBridge({ timonDesktop: { speech: { wake: { getState: 1 } } } }), null);
  assert.deepEqual(readWakeSummary(null), { status: 'unavailable', totalBytes: 0 });
  assert.deepEqual(readWakeSummary({ engine: 'not-installed', model: { status: 'ready' } }), { status: 'unavailable', totalBytes: 0 });
  assert.deepEqual(readWakeSummary({ engine: 'available', model: { status: 'absent', totalBytes: 6 } }), { status: 'absent', totalBytes: 6 });
  assert.deepEqual(readWakeSummary({ status: 'weird' }), { status: 'unavailable', totalBytes: 0 });
});
