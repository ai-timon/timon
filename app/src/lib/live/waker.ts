/**
 * The desktop's wake-word detector as a chain part (`LiveWaker`): while a
 * call is on standby, a small local model listens for "Timon" and wakes the
 * call, even when the dictation writes the name wrong.
 *
 * The bridge is `window.timonDesktop.speech.wake` (desktop/src/preload.cts,
 * `speech-wake-ipc.ts`). Every answer is `unknown` and read through a guard:
 * an older desktop has no such bridge, and then there is simply no waker.
 */
import { startMicrophoneCapture, type CaptureHandlers, type MicrophoneCapture } from '@/lib/dictation/audio-capture';

import type { LiveWaker } from './chain';

/** `language`: the person's (`fr-FR`…): the desktop picks the model that fits it. */
export type WakeBridge = {
  getState(language?: string): Promise<unknown>;
  download(language?: string): Promise<unknown>;
  start(language?: string): Promise<unknown>;
  feed(listenId: string, samples: Float32Array): void;
  stop(listenId: string): Promise<void>;
  onEvent(listener: (event: unknown) => void): () => void;
};

/** What the person may be offered: `absent` asks for a download (6 MB), `ready` listens. */
export type WakeStatus = 'unavailable' | 'absent' | 'downloading' | 'ready' | 'error';

export type WakeSummary = { status: WakeStatus; totalBytes: number };

export function wakeBridge(win: unknown = typeof window === 'undefined' ? undefined : window): WakeBridge | null {
  const speech = (win as { timonDesktop?: { speech?: { wake?: unknown } } } | undefined)?.timonDesktop?.speech;
  const wake = speech && typeof speech === 'object' ? (speech as { wake?: unknown }).wake : undefined;
  if (!wake || typeof wake !== 'object') return null;
  const b = wake as Record<string, unknown>;
  const fns = ['getState', 'download', 'start', 'feed', 'stop', 'onEvent'];
  return fns.every((name) => typeof b[name] === 'function') ? (wake as WakeBridge) : null;
}

const STATUSES: readonly WakeStatus[] = ['absent', 'downloading', 'ready', 'error'];

/** The desktop's answer to `getState` or `download`, reduced to what the card shows. */
export function readWakeSummary(value: unknown): WakeSummary {
  const v = value as { engine?: unknown; model?: unknown; status?: unknown; totalBytes?: unknown } | null;
  if (!v || typeof v !== 'object') return { status: 'unavailable', totalBytes: 0 };
  if ('engine' in v && v.engine !== 'available') return { status: 'unavailable', totalBytes: 0 };
  const model = ('model' in v ? v.model : v) as { status?: unknown; totalBytes?: unknown } | null;
  const status = model && STATUSES.includes(model.status as WakeStatus) ? (model.status as WakeStatus) : 'unavailable';
  const total = model && typeof model.totalBytes === 'number' && Number.isFinite(model.totalBytes) ? model.totalBytes : 0;
  return { status, totalBytes: total };
}

export async function wakeSummary(language: string, bridge: WakeBridge | null = wakeBridge()): Promise<WakeSummary> {
  if (!bridge) return { status: 'unavailable', totalBytes: 0 };
  try {
    return readWakeSummary(await bridge.getState(language));
  } catch {
    return { status: 'unavailable', totalBytes: 0 };
  }
}

export async function downloadWakeModel(language: string, bridge: WakeBridge | null = wakeBridge()): Promise<WakeSummary> {
  if (!bridge) return { status: 'unavailable', totalBytes: 0 };
  try {
    return readWakeSummary(await bridge.download(language));
  } catch {
    return { status: 'error', totalBytes: 0 };
  }
}

type Capture = (handlers: CaptureHandlers) => Promise<MicrophoneCapture>;

/**
 * The waker part, or null without a desktop bridge. A detector that cannot
 * start (no model yet, engine missing, crash) leaves the call as it was: the
 * name in the dictation still wakes it.
 */
export function desktopWaker(
  language: () => string,
  bridge: WakeBridge | null = wakeBridge(),
  capture: Capture = startMicrophoneCapture,
): LiveWaker | null {
  if (!bridge) return null;
  // Each start gets a number: a stop, or a newer start, makes an older one's late answers moot.
  let run = 0;
  let close: (() => void) | null = null;
  // True only while a detector hears the microphone: until then, the dictation alone wakes the call.
  let hearing = false;

  return {
    part: 'desktop-kws',
    locality: 'local',
    listening: () => hearing,
    start(heard) {
      close?.();
      run += 1;
      const mine = run;
      let listenId: string | null = null;
      let mic: MicrophoneCapture | null = null;
      let unsubscribe: (() => void) | null = null;
      const end = (): void => {
        if (close === end) hearing = false;
        unsubscribe?.();
        unsubscribe = null;
        mic?.stop();
        mic = null;
        if (listenId) void bridge.stop(listenId).catch(() => undefined);
        listenId = null;
        if (close === end) close = null;
      };
      close = end;
      void (async () => {
        let started: unknown;
        try { started = await bridge.start(language()); } catch { started = null; }
        const ok = started && typeof started === 'object' && (started as { ok?: unknown }).ok === true
          && typeof (started as { listenId?: unknown }).listenId === 'string';
        if (!ok) {
          console.info(`[live] the waker is not listening (${String((started as { code?: unknown } | null)?.code ?? 'no answer')})`);
          if (mine === run) end();
          return;
        }
        listenId = (started as { listenId: string }).listenId;
        if (mine !== run || close !== end) { end(); return; }
        unsubscribe = bridge.onEvent((event) => {
          const e = event as { type?: unknown; listenId?: unknown } | null;
          if (!e || e.listenId !== listenId) return;
          if (e.type === 'heard') heard();
          else if (e.type === 'ended') { console.info('[live] the waker stopped on its own'); end(); }
        });
        try {
          const id = listenId;
          mic = await capture({ onChunk: (samples) => bridge.feed(id, samples), onDeviceLost: end });
        } catch {
          console.info('[live] the waker could not open the microphone');
          end();
          return;
        }
        if (close !== end) { mic.stop(); mic = null; return; }
        hearing = true;
      })();
    },
    stop() {
      run += 1;
      close?.();
      hearing = false;
    },
  };
}
