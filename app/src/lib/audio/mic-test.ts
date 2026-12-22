import { getAudioState, subscribeAudio } from './audio-state';
import { openMicrophone } from './devices';

/**
 * The panel's microphone test: a level meter and nothing else. No recorder, no
 * engine: the samples are read for their loudness and dropped.
 */

/** A forgotten test must not keep the microphone open. */
export const MIC_TEST_MAX_MS = 15_000;
const METER_INTERVAL_MS = 60;

export type MicTestEnd = 'stopped' | 'timeout' | 'device-lost' | 'cut';

export class MicCutError extends Error {
  override readonly name = 'MicCutError';
}

export type MicTestDeps = {
  open: () => Promise<{ stream: MediaStream; fellBack: boolean }>;
  createContext: () => AudioContext;
};

const defaults: MicTestDeps = {
  open: () => openMicrophone({ echoCancellation: true, noiseSuppression: true, autoGainControl: true }),
  createContext: () => new AudioContext(),
};

export async function startMicTest(
  handlers: { onLevel: (level: number) => void; onEnd: (reason: MicTestEnd) => void },
  deps: MicTestDeps = defaults,
): Promise<{ fellBack: boolean; stop: () => void }> {
  if (getAudioState().micCut) throw new MicCutError('microphone cut');
  const { stream, fellBack } = await deps.open();
  const releaseTracks = () => { for (const track of stream.getTracks()) track.stop(); };
  // Cut while the device was opening.
  if (getAudioState().micCut) {
    releaseTracks();
    throw new MicCutError('microphone cut');
  }

  let context: AudioContext;
  let analyser: AnalyserNode;
  try {
    context = deps.createContext();
    await context.resume();
    analyser = context.createAnalyser();
    analyser.fftSize = 256;
    context.createMediaStreamSource(stream).connect(analyser);
  } catch (error) {
    releaseTracks();
    throw error;
  }

  const samples = new Uint8Array(256);
  let done = false;
  const end = (reason: MicTestEnd) => {
    if (done) return;
    done = true;
    clearInterval(meter);
    clearTimeout(limit);
    unsubscribe();
    releaseTracks();
    if (context.state !== 'closed') void context.close();
    handlers.onLevel(0);
    handlers.onEnd(reason);
  };
  const meter = setInterval(() => {
    analyser.getByteTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
    // Speech sits far below full scale: the gain makes it readable.
    handlers.onLevel(Math.min(1, Math.sqrt(sum / samples.length) * 4));
  }, METER_INTERVAL_MS);
  const limit = setTimeout(() => end('timeout'), MIC_TEST_MAX_MS);
  const unsubscribe = subscribeAudio(() => { if (getAudioState().micCut) end('cut'); });
  for (const track of stream.getAudioTracks()) track.addEventListener('ended', () => end('device-lost'));

  return { fellBack, stop: () => end('stopped') };
}
