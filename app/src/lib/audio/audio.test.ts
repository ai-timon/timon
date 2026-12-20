/**
 * The audio panel's logic: the two cuts are independent, the chosen input
 * falls back when its device left, a mic test releases what it opened, and a
 * latency nobody measured stays unknown.
 */
import { strict as assert } from 'node:assert';
import { beforeEach, test } from 'node:test';

import {
  cancelLatency, endLatency, getAudioState, resetAudioStateForTests, setMicCut, setVoiceCut, startLatency,
} from './audio-state';
import { listInputDevices, openMicrophone } from './devices';
import { startMicTest } from './mic-test';

beforeEach(() => resetAudioStateForTests());

const named = (name: string) => Object.assign(new Error(name), { name });

function fakeStream() {
  const listeners: Array<() => void> = [];
  const track = {
    stopped: false,
    stop() { this.stopped = true; },
    addEventListener: (_: string, listener: () => void) => { listeners.push(listener); },
    removeEventListener: () => {},
  };
  return {
    track,
    unplug: () => { for (const listener of listeners) listener(); },
    stream: { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream,
  };
}

function fakeContext() {
  const context = {
    closed: false,
    state: 'running',
    createAnalyser: () => ({ fftSize: 0, getByteTimeDomainData: (data: Uint8Array) => data.fill(128) }),
    createMediaStreamSource: () => ({ connect: () => {} }),
    resume: async () => {},
    close: async () => { context.closed = true; context.state = 'closed'; },
  };
  return context;
}

test('each cut is its own: muting the voice leaves the microphone on', () => {
  setVoiceCut(true);
  assert.equal(getAudioState().micCut, false);
  setMicCut(true);
  setVoiceCut(false);
  assert.equal(getAudioState().micCut, true);
});

test('a latency is null until both ends were seen by the same owner', () => {
  assert.equal(getAudioState().latencies.firstResponse, null);
  startLatency('firstResponse', 'chat-a', 100);
  endLatency('firstResponse', 'chat-b', 150);
  assert.equal(getAudioState().latencies.firstResponse, null);
  endLatency('firstResponse', 'chat-a', 340.6);
  assert.equal(getAudioState().latencies.firstResponse, 241);
  // A second end without a start changes nothing.
  endLatency('firstResponse', 'chat-a', 900);
  assert.equal(getAudioState().latencies.firstResponse, 241);
});

test('a cancelled measure reads as unknown, not as the previous one', () => {
  startLatency('micReady', 'a', 0);
  endLatency('micReady', 'a', 20);
  startLatency('micReady', 'a', 30);
  cancelLatency('micReady', 'a');
  endLatency('micReady', 'a', 60);
  assert.equal(getAudioState().latencies.micReady, null);
});

test('only inputs with an id are listed', async () => {
  const media = {
    enumerateDevices: async () => [
      { kind: 'audioinput', deviceId: 'a', label: 'USB mic' },
      { kind: 'audioinput', deviceId: '', label: '' },
      { kind: 'audiooutput', deviceId: 'o', label: 'Speakers' },
    ],
  } as unknown as MediaDevices;
  assert.deepEqual(await listInputDevices(media), [{ id: 'a', label: 'USB mic' }]);
});

test('a chosen device that left falls back to the default one, and says so', async () => {
  const asked: MediaStreamConstraints[] = [];
  const { stream } = fakeStream();
  const media = {
    getUserMedia: async (constraints: MediaStreamConstraints) => {
      asked.push(constraints);
      if (asked.length === 1) throw named('OverconstrainedError');
      return stream;
    },
  } as unknown as MediaDevices;
  const opened = await openMicrophone({ channelCount: 1 }, media, 'gone');
  assert.equal(opened.fellBack, true);
  assert.deepEqual(asked[0], { audio: { channelCount: 1, deviceId: { exact: 'gone' } } });
  assert.deepEqual(asked[1], { audio: { channelCount: 1 } });
});

test('a refused permission is not retried on another device', async () => {
  let calls = 0;
  const media = { getUserMedia: async () => { calls += 1; throw named('NotAllowedError'); } } as unknown as MediaDevices;
  await assert.rejects(openMicrophone({}, media, 'a'), { name: 'NotAllowedError' });
  assert.equal(calls, 1);
});

test('stopping a mic test releases the track and the audio context', async () => {
  const { stream, track } = fakeStream();
  const context = fakeContext();
  const ended: string[] = [];
  const running = await startMicTest(
    { onLevel: () => {}, onEnd: (reason) => ended.push(reason) },
    { open: async () => ({ stream, fellBack: false }), createContext: () => context as unknown as AudioContext },
  );
  running.stop();
  running.stop();
  assert.equal(track.stopped, true);
  assert.equal(context.closed, true);
  assert.deepEqual(ended, ['stopped']);
});

test('a device unplugged during a test ends it and releases it', async () => {
  const { stream, track, unplug } = fakeStream();
  const ended: string[] = [];
  await startMicTest(
    { onLevel: () => {}, onEnd: (reason) => ended.push(reason) },
    { open: async () => ({ stream, fellBack: false }), createContext: () => fakeContext() as unknown as AudioContext },
  );
  unplug();
  assert.equal(track.stopped, true);
  assert.deepEqual(ended, ['device-lost']);
});

test('cutting the microphone ends a running test', async () => {
  const { stream, track } = fakeStream();
  const ended: string[] = [];
  await startMicTest(
    { onLevel: () => {}, onEnd: (reason) => ended.push(reason) },
    { open: async () => ({ stream, fellBack: false }), createContext: () => fakeContext() as unknown as AudioContext },
  );
  setVoiceCut(true);
  assert.equal(track.stopped, false);
  setMicCut(true);
  assert.equal(track.stopped, true);
  assert.deepEqual(ended, ['cut']);
});

test('no test opens a microphone that is cut, or keeps one cut while it opened', async () => {
  const { stream, track } = fakeStream();
  let opened = 0;
  const deps = {
    open: async () => { opened += 1; setMicCut(true); return { stream, fellBack: false }; },
    createContext: () => fakeContext() as unknown as AudioContext,
  };
  const handlers = { onLevel: () => {}, onEnd: () => {} };
  await assert.rejects(startMicTest(handlers, deps), { name: 'MicCutError' });
  assert.equal(track.stopped, true);
  await assert.rejects(startMicTest(handlers, deps), { name: 'MicCutError' });
  assert.equal(opened, 1);
});
