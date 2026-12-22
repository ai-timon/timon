/**
 * The desktop's local neural voice as a chain part (`LiveSpeaker`): the words
 * go to a process of the desktop app, their audio comes back sentence by
 * sentence and plays here, in the page. Nothing leaves this computer.
 *
 * It plays through Web Audio, like any sound of the page: the echo canceller
 * of the call's microphone works on what the audio output plays, whichever
 * API produced it.
 *
 * The bridge is `window.timonDesktop.speech.voice` (desktop/src/preload.cts,
 * `speech-tts-ipc.ts`). Every answer is `unknown` and read through a guard: an
 * older desktop, or a browser, has no such bridge, and then the system's
 * voices speak as before.
 */
import type { LiveSpeaker } from './chain';
import type { SpeakOutcome } from './engine';

export type VoiceBridge = {
  list(): Promise<unknown>;
  warm(language: string, speaker?: string): Promise<unknown>;
  say(request: { utteranceId: string; text: string; language: string; speaker?: string }): Promise<unknown>;
  cancel(utteranceId: string): Promise<void>;
  onEvent(listener: (event: unknown) => void): () => void;
};

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function speechOf(win: unknown): Record<string, unknown> | null {
  return record(record(record(win)?.timonDesktop)?.speech);
}

const page = (): unknown => (typeof window === 'undefined' ? undefined : window);

export function voiceBridge(win: unknown = page()): VoiceBridge | null {
  const voice = record(speechOf(win)?.voice);
  return voice && ['list', 'warm', 'say', 'cancel', 'onEvent'].every((name) => typeof voice[name] === 'function')
    ? (voice as VoiceBridge)
    : null;
}

/** An installed voice: the languages it speaks and the names of its speakers. */
export type InstalledVoice = { languages: string[]; speakers: string[] };

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

/** The voices ready to speak, from the desktop's `list`; none when the answer is not understood. */
export function readInstalledVoices(value: unknown): InstalledVoice[] {
  const overview = record(value);
  if (overview?.engine !== 'available' || !Array.isArray(overview.voices)) return [];
  return overview.voices
    .filter((entry) => record(record(entry)?.state)?.status === 'ready')
    .map((entry) => {
      const model = record(record(entry)?.model);
      return { languages: strings(record(model?.languages)?.codes), speakers: strings(model?.speakers) };
    });
}

/**
 * The speaker a call would use, or null when no installed voice fits. A name
 * set by the person picks one of the local speakers; a name none of them has
 * belongs to a system voice, which then keeps speaking.
 */
export function fittingSpeaker(voices: readonly InstalledVoice[], language: string, voiceName: string): { speaker?: string } | null {
  const code = language.toLowerCase().split(/[-_]/)[0] ?? '';
  // The desktop speaks with the first installed voice of the language that holds the name.
  const fitting = voices.filter((v) => v.languages.includes(code));
  if (fitting.length === 0) return null;
  const wanted = voiceName.trim().toLowerCase();
  if (!wanted) return {};
  const speaker = fitting.flatMap((v) => v.speakers).find((s) => s.toLowerCase() === wanted);
  return speaker ? { speaker } : null;
}

/**
 * What is installed, known ahead: a call opens without waiting for the
 * desktop. Read at start, when the window comes back, and when a download ends.
 */
export function installedVoices(bridge: VoiceBridge | null = voiceBridge(), win: unknown = page()) {
  let voices: InstalledVoice[] = [];
  let reading = 0;
  async function refresh(): Promise<void> {
    if (!bridge) return;
    reading += 1;
    const mine = reading;
    const answer = await bridge.list().catch(() => null);
    // A newer reading knows better.
    if (mine === reading) voices = readInstalledVoices(answer);
  }
  return {
    refresh,
    fitting: (language: string, voiceName: string) => fittingSpeaker(voices, language, voiceName),
    /** Follows the downloads and deletions; the returned function stops. */
    watch(): () => void {
      const speech = speechOf(win);
      if (!bridge || typeof speech?.onEvent !== 'function') return () => undefined;
      let last = '';
      const stop: unknown = (speech.onEvent as (listener: (event: unknown) => void) => unknown)((event) => {
        const e = record(event);
        const state = e?.type === 'model-state' ? record(e.state) : null;
        if (!state) return;
        // A download says where it stands many times a second: only a change of status matters.
        const now = `${String(state.modelId)} ${String(state.status)}`;
        if (now !== last) { last = now; void refresh(); }
      });
      return () => { if (typeof stop === 'function') (stop as () => void)(); };
    },
  };
}

/** Where the audio plays: pieces one after the other, cut without a click. A fake in tests. */
export type VoiceOutput = {
  /** Plays after what is already queued; `ended` once this piece has been heard. */
  play(samples: Float32Array, sampleRate: number, ended: () => void): void;
  /** Silences what plays and drops the rest. */
  cut(): void;
};

/** Short enough to feel immediate, long enough that the ear hears no click. */
const FADE_S = 0.025;

/** One audio output for the page, whatever the number of calls: each one left open would hold the sound card. */
let shared: AudioContext | null = null;
function pageAudio(): AudioContext {
  if (!shared || shared.state === 'closed') shared = new AudioContext();
  return shared;
}

export function webAudioOutput(open: () => AudioContext = pageAudio): VoiceOutput {
  let audio: AudioContext | null = null;
  let gain: GainNode | null = null;
  let playing: AudioBufferSourceNode[] = [];
  let nextAt = 0;
  return {
    play(samples, sampleRate, ended) {
      audio ??= open();
      const context = audio;
      if (context.state === 'suspended') void context.resume();
      if (!gain) {
        gain = context.createGain();
        gain.connect(context.destination);
      }
      const buffer = context.createBuffer(1, samples.length, sampleRate);
      buffer.getChannelData(0).set(samples);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      const at = Math.max(nextAt, context.currentTime);
      nextAt = at + buffer.duration;
      playing.push(source);
      source.onended = () => {
        playing = playing.filter((s) => s !== source);
        ended();
      };
      source.start(at);
    },
    cut() {
      nextAt = 0;
      if (!audio || !gain) return;
      const now = audio.currentTime;
      gain.gain.setValueAtTime(1, now);
      gain.gain.linearRampToValueAtTime(0, now + FADE_S);
      for (const source of playing) source.stop(now + FADE_S);
      playing = [];
      // What comes next has its own gain: this one keeps fading alone.
      gain = null;
    },
  };
}

/** No sound for this long after the words were sent: the voice is stuck. */
const SILENCE_MS = 8_000;

export type DesktopSpeakerOptions = {
  bridge: VoiceBridge;
  language: () => string;
  speaker?: string;
  /** The voice that takes over for the rest of the call if this one breaks; null when none is allowed to. */
  fallback: () => LiveSpeaker | null;
  cue?: LiveSpeaker['cue'];
  output?: VoiceOutput;
  silenceMs?: number;
};

type Utterance = {
  id: string;
  resolve: (outcome: SpeakOutcome | 'broken') => void;
  heard: boolean;
  /** Pieces queued and not yet heard. */
  queued: number;
  complete: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  unsubscribe: () => void;
};

export function desktopSpeaker(opts: DesktopSpeakerOptions): LiveSpeaker {
  const { bridge } = opts;
  const silenceMs = opts.silenceMs ?? SILENCE_MS;
  const output = opts.output ?? webAudioOutput();
  let current: Utterance | null = null;
  let instead: LiveSpeaker | null = null;
  /** When the audio handed over so far should have been heard. */
  let playUntil = 0;

  // The engine loads while the call opens, so the first answer does not wait for it.
  void bridge.warm(opts.language(), opts.speaker).catch(() => undefined);

  function settle(u: Utterance, outcome: SpeakOutcome | 'broken'): void {
    if (current !== u) return;
    current = null;
    clearTimeout(u.timer);
    u.unsubscribe();
    if (outcome !== 'done') {
      output.cut();
      void bridge.cancel(u.id).catch(() => undefined);
    }
    u.resolve(outcome);
  }

  function watch(u: Utterance): void {
    clearTimeout(u.timer);
    u.timer = setTimeout(() => settle(u, 'broken'), silenceMs);
  }

  function hear(u: Utterance, event: unknown): void {
    const e = record(event);
    if (!e || e.utteranceId !== u.id || current !== u) return;
    if (e.type === 'failed') { settle(u, 'broken'); return; }
    if (e.type !== 'audio' || !(e.samples instanceof Float32Array) || typeof e.sampleRate !== 'number') return;
    clearTimeout(u.timer);
    if (e.last === true) u.complete = true;
    const ended = (): void => {
      if (current !== u) return;
      u.queued -= 1;
      if (u.queued > 0) return;
      if (u.complete) settle(u, 'done');
      // The next sentence is late: wait for it, not forever.
      else watch(u);
    };
    u.queued += 1;
    if (e.samples.length === 0) { ended(); return; }
    try {
      output.play(e.samples, e.sampleRate, ended);
      u.heard = true;
    } catch {
      settle(u, 'broken');
      return;
    }
    // A sound card that never plays must not hold the call: the audio's own length, and a margin.
    watchPlayback(u, (e.samples.length / e.sampleRate) * 1_000);
  }

  function watchPlayback(u: Utterance, ms: number): void {
    playUntil = Math.max(playUntil, Date.now()) + ms;
    clearTimeout(u.timer);
    u.timer = setTimeout(() => settle(u, 'broken'), playUntil - Date.now() + silenceMs);
  }

  function utter(text: string): Promise<{ outcome: SpeakOutcome | 'broken'; heard: boolean }> {
    return new Promise((resolve) => {
      playUntil = 0;
      const u: Utterance = {
        id: crypto.randomUUID(),
        resolve: (outcome) => resolve({ outcome, heard: u.heard }),
        heard: false,
        queued: 0,
        complete: false,
        timer: undefined,
        unsubscribe: () => undefined,
      };
      current = u;
      u.unsubscribe = bridge.onEvent((event) => hear(u, event));
      watch(u);
      const request = { utteranceId: u.id, text, language: opts.language(), ...(opts.speaker ? { speaker: opts.speaker } : {}) };
      bridge.say(request).then(
        (answer) => {
          const a = record(answer);
          if (a?.ok === true) return;
          // Only signs or an emoji: there was nothing to hear.
          settle(u, a?.code === 'nothing-to-say' ? 'done' : 'broken');
        },
        () => settle(u, 'broken'),
      );
    });
  }

  return {
    part: 'desktop-voice',
    locality: 'local',
    async speak(text) {
      if (instead) return instead.speak(text);
      if (current) settle(current, 'interrupted');
      const { outcome, heard } = await utter(text);
      if (outcome !== 'broken') return outcome;
      // One voice for the whole call: once this one has broken, the other keeps the floor.
      console.warn('[live] the local voice stopped working');
      instead = opts.fallback();
      // Words already begun are not said again from the start.
      return instead && !heard ? instead.speak(text) : 'interrupted';
    },
    cancel() {
      if (current) settle(current, 'interrupted');
      instead?.cancel();
    },
    ...(opts.cue ? { cue: opts.cue } : {}),
  };
}
