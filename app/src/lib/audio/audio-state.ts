import { useSyncExternalStore } from 'react';

/**
 * What the audio panel reads and writes, shared by every chat of the window:
 * the two cuts, what plays, and the latencies measured here. In memory only:
 * nothing is stored or sent, and a reload starts with both cuts off.
 */

export const LATENCY_KEYS = ['micReady', 'firstTranscript', 'finalTranscript', 'firstResponse', 'playbackStart'] as const;
export type LatencyKey = typeof LATENCY_KEYS[number];

export type AudioErrorCode = 'denied' | 'service' | 'capture' | 'device-fallback' | 'device-lost' | 'dictation' | 'output';

export type AudioState = {
  /** The user cut their microphone: nothing may capture. */
  micCut: boolean;
  /** The user cut Timon's voice: nothing may play. Dictation is not concerned. */
  voiceCut: boolean;
  /** Dictation stopped listening and still owes its last words. */
  transcribing: boolean;
  playing: boolean;
  error: AudioErrorCode | null;
  /** Milliseconds; null while not measured. */
  latencies: Readonly<Record<LatencyKey, number | null>>;
};

const initial = (): AudioState => ({
  micCut: false,
  voiceCut: false,
  transcribing: false,
  playing: false,
  error: null,
  latencies: { micReady: null, firstTranscript: null, finalTranscript: null, firstResponse: null, playbackStart: null },
});

let state = initial();
const listeners = new Set<() => void>();
const pending = new Map<LatencyKey, { owner: string; at: number }>();

export function getAudioState(): AudioState {
  return state;
}

export function subscribeAudio(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const serverState = initial();
export function useAudioState(): AudioState {
  return useSyncExternalStore(subscribeAudio, getAudioState, () => serverState);
}

function update(patch: Partial<AudioState>): void {
  if (Object.entries(patch).every(([key, value]) => state[key as keyof AudioState] === value)) return;
  state = { ...state, ...patch };
  for (const listener of [...listeners]) listener();
}

export function setMicCut(micCut: boolean): void { update({ micCut }); }
export function setVoiceCut(voiceCut: boolean): void { update({ voiceCut }); }
export function setTranscribing(transcribing: boolean): void { update({ transcribing }); }
export function setPlaying(playing: boolean): void { update({ playing }); }
export function setAudioError(error: AudioErrorCode | null): void { update({ error }); }

function record(key: LatencyKey, value: number | null): void {
  if (state.latencies[key] !== value) update({ latencies: { ...state.latencies, [key]: value } });
}

/** `owner` ties both ends to one chat: two side by side would cross their measures. */
export function startLatency(key: LatencyKey, owner: string, now: number = performance.now()): void {
  pending.set(key, { owner, at: now });
  record(key, null);
}

export function endLatency(key: LatencyKey, owner: string, now: number = performance.now()): void {
  const started = pending.get(key);
  if (!started || started.owner !== owner) return;
  pending.delete(key);
  record(key, Math.round(now - started.at));
}

export function cancelLatency(key: LatencyKey, owner: string): void {
  if (pending.get(key)?.owner === owner) pending.delete(key);
}

export function resetAudioStateForTests(): void {
  state = initial();
  listeners.clear();
  pending.clear();
}
