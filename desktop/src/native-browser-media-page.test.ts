import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { mediaPage } from './native-browser-media-page.js';

const MP4_OPUS = 'video/mp4;codecs=avc1.42E01E,opus';
const MP4_AAC = 'video/mp4;codecs=avc1.42E01E,mp4a.40.2';
const MP4_VIDEO = 'video/mp4;codecs=avc1.42E01E';
const WEBM_OPUS = 'video/webm;codecs=vp8,opus';

type Track = { kind: string; stop(): void; onended?: () => void; contentHint?: string };
type Started = { mimeType: string; audio: boolean };
type Offer = { type: string; sdp: string };

/** Runs the capture page's script against a fake recorder that encodes only `encodable`. */
async function start(encodable: string[], viewer: string[] | null, audio = true, { width = 640, height = 480, offer = null as Offer | null } = {}) {
  const script = /<script>([\s\S]*)<\/script>/.exec(mediaPage)?.[1];
  assert.ok(script);
  const tracks: Track[] = [{ kind: 'video', contentHint: '', stop() {} }, ...(audio ? [{ kind: 'audio', stop() {} }] : [])];
  class FakeStream {
    constructor(readonly list: Track[] = tracks) {}
    getTracks() { return this.list; }
    getVideoTracks() { return this.list.filter((track) => track.kind === 'video'); }
    getAudioTracks() { return this.list.filter((track) => track.kind === 'audio'); }
  }
  const recorders: Array<{ stream: FakeStream; mimeType: string; videoBitsPerSecond: number }> = [];
  const constraints: Array<{ video: { width: { max: number }; height: { max: number } } }> = [];
  const encodings: Array<{ maxBitrate: number }> = [];
  class FakePeer {
    iceGatheringState = 'complete'; localDescription = { type: 'answer', sdp: 'v=0' };
    addTrack() {
      return { getParameters: () => ({}), setParameters: async (value: { encodings: Array<{ maxBitrate: number }> }) => { encodings.push(...value.encodings); } };
    }
    async setRemoteDescription() {} async setLocalDescription() {} async createAnswer() { return {}; }
  }
  class FakeRecorder {
    static isTypeSupported(type: string) { return encodable.includes(type); }
    state = 'inactive'; mimeType: string; videoBitsPerSecond: number;
    constructor(readonly stream: FakeStream, options: { mimeType: string; videoBitsPerSecond: number }) {
      this.mimeType = options.mimeType; this.videoBitsPerSecond = options.videoBitsPerSecond; recorders.push(this);
    }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; }
  }
  const window: Record<string, unknown> = {};
  runInNewContext(script, {
    window, MediaRecorder: FakeRecorder, MediaStream: FakeStream, RTCPeerConnection: FakePeer, setTimeout, clearTimeout,
    navigator: { mediaDevices: { getDisplayMedia: async (asked: typeof constraints[number]) => { constraints.push(asked); return new FakeStream(); } } },
  });
  const media = window.timonMedia as { start(audio: boolean, offer: Offer | null, viewer: string[] | null, width: number, height: number): Promise<Started> };
  const result = await media.start(audio, offer, viewer, width, height);
  return { result, recorded: recorders[0]?.stream ?? new FakeStream([]), recorder: recorders[0], tracks, encodings, asked: constraints[0]!.video };
}

test('a HiDPI capture keeps its pixels and gets the bits they need, as text and not as motion', async () => {
  const offer = { type: 'offer', sdp: 'v=0' };
  const plain = await start([], null, true, { width: 1366, height: 768, offer });
  assert.deepEqual(plain.encodings.map((each) => each.maxBitrate), [3_000_000], 'an ordinary page streams at the rate it always had');
  const hidpi = await start([], null, true, { width: 1950, height: 1200, offer });
  assert.deepEqual([hidpi.asked.width.max, hidpi.asked.height.max], [1950, 1200]);
  assert.ok(hidpi.encodings[0]!.maxBitrate > 6_000_000);
  assert.deepEqual(hidpi.tracks.map((track) => track.contentHint), ['detail', undefined], 'only the picture carries the hint');
  const largest = await start([], null, true, { width: 3840, height: 2160, offer });
  assert.equal(largest.encodings[0]!.maxBitrate, 12_000_000);
});

test('the recorded stream follows the pixels too, within what a slow link can read', async () => {
  const rate = async (width: number, height: number) => (await start([WEBM_OPUS], null, true, { width, height })).recorder!.videoBitsPerSecond;
  assert.equal(await rate(640, 480), 2_500_000);
  assert.equal(await rate(3840, 2160), 5_000_000);
});

test('a Linux host without AAC records MP4 with Opus for an MP4-only viewer', async () => {
  const { result, recorded } = await start([WEBM_OPUS, MP4_OPUS, MP4_VIDEO], [MP4_OPUS, MP4_AAC, MP4_VIDEO]);
  assert.deepEqual({ ...result }, { mimeType: MP4_OPUS, audio: true });
  assert.equal(recorded.getAudioTracks().length, 1);
});

test('a host with an AAC encoder still serves a viewer that cannot play Opus in MP4', async () => {
  const { result } = await start([MP4_OPUS, MP4_AAC, MP4_VIDEO], [MP4_AAC, MP4_VIDEO]);
  assert.deepEqual({ ...result }, { mimeType: MP4_AAC, audio: true });
});

test('no shared audio format falls back to silent video and drops the audio track from the recorder', async () => {
  const { result, recorded } = await start([MP4_VIDEO], [MP4_AAC, MP4_VIDEO]);
  assert.deepEqual({ ...result }, { mimeType: MP4_VIDEO, audio: false });
  assert.equal(recorded.getAudioTracks().length, 0);
  assert.equal(recorded.getVideoTracks().length, 1);
});

test('WebM with Opus stays the first choice when both sides support it', async () => {
  const { result } = await start([WEBM_OPUS, MP4_OPUS, MP4_VIDEO], null);
  assert.equal(result.mimeType, WEBM_OPUS);
});

test('nothing in common is still an error', async () => {
  await assert.rejects(start([WEBM_OPUS], [MP4_AAC, MP4_VIDEO]), /not supported/);
});
