/**
 * The chain's concrete parts, each built from what Timon already has:
 *  - listening is the dictation the person chose (Settings → Voice): the
 *    desktop's local engine, a plugin's, or the browser's recognition, with
 *    the same consent and the same "where does my voice go" rule as the chat
 *    mic — an engine whose destination Timon cannot name is never used;
 *  - thinking is the daemon's dialogue route, on whatever provider it runs;
 *  - speaking is the system's voices, through the browser.
 */
import type { SpeakOutcome } from './engine';
import type { ListenerHandlers, LiveListener, LiveSpeaker, LiveThinker, ThinkResult } from './chain';
import type { Locality } from './registry';
import type { LiveFetch } from './session';
import { dictationEngine, dictationEngines } from '@/lib/dictation/engines';
import type { DictationChoice } from '@/lib/dictation/choice';
import { engineDestination, type VoiceDestination } from '@/lib/dictation/destination';
import { createRecognition, currentDictationRoute, dictationLang, routeEngineId, type DictationRoute } from '@/lib/dictation/recognition';
import type { RecognitionLike, RecognitionResultList } from '@/lib/dictation/engine-recognition';
import type { ConsentRequest } from '@/lib/dictation/consent';

/** The part name and locality the server knows for where the voice goes. */
export function listeningPart(route: DictationRoute, destination: VoiceDestination | null): { part: string; locality: Locality } | null {
  if (route === 'web-speech') return { part: 'web-speech', locality: 'remote' };
  if (!destination) return null;
  switch (destination.kind) {
    case 'device': return { part: 'sherpa-local', locality: 'local' };
    case 'window': return { part: 'dictation-window', locality: 'local' };
    case 'daemon': return { part: 'dictation-daemon', locality: 'local' };
    case 'hosts': return { part: 'dictation-remote', locality: 'remote' };
    case 'undeclared': return null;
  }
}

/** The part a dictation route listens through, or null when Timon cannot name where the voice goes. */
export function dictationPartOf(route: DictationRoute): string | null {
  const engineId = routeEngineId(route);
  const registered = engineId ? dictationEngine(engineId) : null;
  return listeningPart(route, registered ? engineDestination(registered.pluginId, registered.engine.id) : null)?.part ?? null;
}

/**
 * What a recognizer's results add since the last call: the finalized words
 * not yet handed over, and the words still moving. Works for Web Speech (one
 * result per phrase) and for an engine (one result holding every final so far).
 */
export function readResults(results: RecognitionResultList, consumed: string): { final: string; partial: string; consumed: string } {
  let finals = '';
  let partial = '';
  for (let i = 0; i < results.length; i += 1) {
    const r = results[i]!;
    if (r.isFinal) finals = `${finals} ${r[0].transcript}`.trim();
    else partial = `${partial} ${r[0].transcript}`.trim();
  }
  const fresh = finals.startsWith(consumed) ? finals.slice(consumed.length).trim() : finals;
  return { final: fresh, partial, consumed: finals };
}

type LevelSample = { at: number; level: number };

/**
 * The room's usual level among `levels` (sorted, low first): a low quarter, not
 * the middle. In a conversation the person's own voice fills half of the last
 * seconds or more; the middle level then becomes their voice, and their next
 * phrase no longer stands above "the room".
 */
function roomLevel(sorted: readonly number[]): number {
  return sorted[Math.floor(sorted.length / 4)] ?? 0;
}

/**
 * "Only a voice near the microphone": a phrase counts when its loudest moment
 * stands well above the room's usual level, measured over the seconds before
 * it. People talking further away, a television, reach the microphone weaker
 * than the person at it, and are left out. Before the room has been heard for
 * a moment, every phrase counts.
 */
export function voiceGate(opts: { ratio?: number; floor?: number; roomMs?: number; leadMs?: number } = {}) {
  // shortcut: one fixed ratio for every microphone; a per-device calibration if testers find it too strict or too loose.
  const ratio = opts.ratio ?? 2.5;
  const floor = opts.floor ?? 0.01;
  const roomMs = opts.roomMs ?? 20_000;
  const leadMs = opts.leadMs ?? 1_500;
  const samples: LevelSample[] = [];
  return {
    sample(at: number, level: number): void {
      samples.push({ at, level });
      while (samples.length > 0 && samples[0]!.at < at - roomMs) samples.shift();
    },
    /** Whether the phrase heard since `start` was said near the microphone. */
    near(start: number): boolean {
      const from = start - leadMs;
      const phrase = samples.filter((s) => s.at >= from).map((s) => s.level);
      const room = samples.filter((s) => s.at < from).map((s) => s.level).sort((a, b) => a - b);
      if (phrase.length === 0) return true;
      const peak = Math.max(...phrase);
      if (room.length < 20) return peak >= floor;
      return peak >= floor && peak >= roomLevel(room) * ratio;
    },
  };
}

/**
 * Cutting Timon by speaking over it, from the microphone's level rather than
 * recognized words (which come a second later). While Timon speaks, what the
 * microphone hears of it (its echo, often removed by the system) sets the
 * level to beat; a voice clearly above it for a moment cuts Timon. A strong
 * voice, far above that level, cuts sooner: a curt "stop" lasts under 250 ms.
 */
export function bargeIn(opts: { ratio?: number; floor?: number; settleMs?: number; holdMs?: number; strongFloor?: number; strongRatio?: number; strongHoldMs?: number } = {}) {
  const ratio = opts.ratio ?? 3;
  const floor = opts.floor ?? 0.02;
  const settleMs = opts.settleMs ?? 400;
  const holdMs = opts.holdMs ?? 250;
  const strongFloor = opts.strongFloor ?? 0.08;
  const strongRatio = opts.strongRatio ?? 6;
  const strongHoldMs = opts.strongHoldMs ?? 150;
  let since: number | null = null;
  let loudFrom: number | null = null;
  let peak = 0;
  let fired = false;
  const heard: number[] = [];
  return {
    timonSpeaking(on: boolean, at: number): void {
      since = on ? at : null;
      loudFrom = null;
      fired = false;
      heard.length = 0;
    },
    /** True once, when a voice has stood over Timon's long enough. */
    sample(at: number, level: number): boolean {
      if (since === null || fired) return false;
      if (at - since < settleMs || heard.length === 0) { heard.push(level); return false; }
      const sorted = [...heard].sort((a, b) => a - b);
      const usual = sorted[Math.floor(sorted.length / 2)]!;
      if (level >= floor && level >= usual * ratio) {
        if (loudFrom === null) { loudFrom = at; peak = 0; }
        peak = Math.max(peak, level);
        const strong = peak >= strongFloor && peak >= usual * strongRatio;
        if (at - loudFrom >= (strong ? strongHoldMs : holdMs)) { fired = true; return true; }
      } else {
        loudFrom = null;
        heard.push(level);
        if (heard.length > 200) heard.shift();
      }
      return false;
    },
  };
}

/**
 * Whether someone is still talking, from the level alone: a voice clearly
 * above the room's usual level in the last moment. Timon's own voice does not
 * count (nothing is answered while it speaks anyway).
 */
export function voiceActivity(opts: { ratio?: number; floor?: number; roomMs?: number; recentMs?: number } = {}) {
  const ratio = opts.ratio ?? 2.5;
  const floor = opts.floor ?? 0.015;
  const roomMs = opts.roomMs ?? 20_000;
  const recentMs = opts.recentMs ?? 450;
  const samples: LevelSample[] = [];
  let lastVoice = -Infinity;
  let timon = false;
  return {
    timonSpeaking(on: boolean): void { timon = on; },
    sample(at: number, level: number): void {
      samples.push({ at, level });
      while (samples.length > 0 && samples[0]!.at < at - roomMs) samples.shift();
      if (timon) return;
      const sorted = samples.map((s) => s.level).sort((a, b) => a - b);
      if (level >= floor && level >= roomLevel(sorted) * ratio) lastVoice = at;
    },
    active(at: number): boolean { return at - lastVoice < recentMs; },
  };
}

/** The microphone's level, sampled for the gate. Null where it cannot be read. */
async function micLevels(onLevel: (at: number, level: number) => void): Promise<(() => void) | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') return null;
  try {
    // No automatic gain: it would bring a far voice up to the level of a near one.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
    const stop = streamLevels(stream, onLevel);
    return () => {
      stop();
      for (const track of stream.getTracks()) track.stop();
    };
  } catch {
    return null;
  }
}

/** The level of an open microphone, every 50 ms; the returned function stops reading, not the microphone. */
export function streamLevels(stream: MediaStream, onLevel: (at: number, level: number) => void): () => void {
  const audio = new AudioContext();
  const analyser = audio.createAnalyser();
  analyser.fftSize = 1024;
  audio.createMediaStreamSource(stream).connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  const timer = window.setInterval(() => {
    analyser.getFloatTimeDomainData(buffer);
    let sum = 0;
    for (const v of buffer) sum += v * v;
    onLevel(Date.now(), Math.sqrt(sum / buffer.length));
  }, 50);
  return () => {
    window.clearInterval(timer);
    void audio.close();
  };
}

/** How long before its final words a phrase handed over in one piece may have begun. */
const FINAL_ONLY_SPAN_MS = 8_000;

/** Recognizer errors worth a new try rather than the end of listening. */
const PASSING_ERRORS = new Set(['no-speech', 'aborted', 'network', 'audio-capture']);
/**
 * Errors counted against `MAX_RETRIES`: a network hiccup, or a microphone not
 * free yet (the call's own level meter can hold it for a moment as it opens).
 */
const COUNTED_ERRORS = new Set(['network', 'audio-capture']);
/** Counted errors in a row before listening gives up, each new try waiting longer (about a minute in all). */
const MAX_RETRIES = 10;

/**
 * What a recognizer error means for listening: a new try (counted or not), or
 * the end. `retries` is the count of counted errors in a row before this one.
 */
export function afterRecognizerError(error: string, retries: number): { goOn: boolean; retries: number } {
  if (!PASSING_ERRORS.has(error)) return { goOn: false, retries };
  if (!COUNTED_ERRORS.has(error)) return { goOn: true, retries };
  return { goOn: retries + 1 <= MAX_RETRIES, retries: retries + 1 };
}

/** How long to wait before opening the recognizer again after `retries` failed tries in a row. */
export function retryDelay(retries: number): number {
  return retries <= 0 ? 0 : Math.min(500 * 2 ** (retries - 1), 8_000);
}

/**
 * The dictation choice Timon Live names (`web-speech`, or a registered
 * engine's id), or null for the chat's own choice. `unknown` when the id names
 * no engine registered here.
 */
export function liveDictationChoice(setting: string, engines: ReadonlyArray<{ pluginId: string; engine: { id: string; label: string } }>): { choice: DictationChoice | null; unknown: boolean } {
  const id = setting.trim();
  if (!id) return { choice: null, unknown: false };
  if (id === 'web-speech') return { choice: { kind: 'web-speech' }, unknown: false };
  const found = engines.find((e) => e.engine.id === id);
  if (!found) return { choice: null, unknown: true };
  return { choice: { kind: 'engine', pluginId: found.pluginId, engineId: found.engine.id, label: found.engine.label }, unknown: false };
}

/** The route a Live call listens through: the one the settings name when it can listen, else the chat's. */
export function liveDictationRoute(setting: string): { route: DictationRoute; passedOver: boolean } {
  const { choice, unknown } = liveDictationChoice(setting, dictationEngines());
  if (choice) {
    const route = currentDictationRoute(choice);
    if (!route.startsWith('unavailable')) return { route, passedOver: false };
  }
  return { route: currentDictationRoute(), passedOver: unknown || choice !== null };
}

/**
 * The person's chosen dictation, kept listening for the whole call. Null when
 * it cannot listen here (no engine, an engine that declared no destination).
 * With `nearVoice`, a phrase said far from the microphone is not handed over.
 */
export function dictationListener(present: (request: ConsentRequest) => boolean, opts: { nearVoice?: boolean; route?: DictationRoute } = {}): LiveListener | null {
  const route = opts.route ?? currentDictationRoute();
  if (route.startsWith('unavailable')) return null;
  const engineId = routeEngineId(route);
  const registered = engineId ? dictationEngine(engineId) : null;
  const where = listeningPart(route, registered ? engineDestination(registered.pluginId, registered.engine.id) : null);
  if (!where) return null;

  let recognition: RecognitionLike | null = null;
  let running = false;
  let consumed = '';
  let retries = 0;
  const gate = opts.nearVoice ? voiceGate() : null;
  const barge = bargeIn();
  const activity = voiceActivity();
  let current: ListenerHandlers | null = null;
  let stopLevels: (() => void) | null = null;
  // When the phrase being heard began: its first words, or the end of the last phrase.
  let phraseStart: number | null = null;
  let lastPhraseEnd = 0;

  function open(handlers: ListenerHandlers): void {
    const rec = createRecognition(route, present);
    if (!rec) { running = false; handlers.failed('unavailable'); return; }
    recognition = rec;
    consumed = '';
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = dictationLang();
    // Someone waits for the answer: a phrase ends after a shorter silence than in a written text.
    rec.pace = 'conversation';
    rec.onresult = (event) => {
      retries = 0;
      const read = readResults(event.results, consumed);
      consumed = read.consumed;
      // An engine that gives no partial words hands the phrase over only once it is said: it
      // began after the last phrase ended, up to a few seconds before (the gate looks at all of it).
      phraseStart ??= read.final ? Math.max(lastPhraseEnd, Date.now() - FINAL_ONLY_SPAN_MS) : Date.now();
      const near = !gate || gate.near(phraseStart);
      if (read.final) {
        phraseStart = null;
        lastPhraseEnd = Date.now();
        if (near) handlers.final(read.final);
        else console.info('[live] a phrase said far from the microphone was left out');
      } else if (near) handlers.partial(read.partial);
    };
    rec.onerror = (event) => {
      if (event.error !== 'no-speech') console.warn(`[live] recognizer: ${event.error}`);
      // Silence is not a failure, nor a short network hiccup or a busy microphone: the recognizer is opened again on its end.
      const next = afterRecognizerError(event.error, retries);
      retries = next.retries;
      if (next.goOn) return;
      running = false;
      console.warn(`[live] listening stopped: ${event.error}`);
      handlers.failed(event.error);
    };
    rec.onend = () => {
      // A recognizer stops after a pause; the call is still on, so it listens again,
      // after a short wait when the network just failed.
      if (!running || recognition !== rec) return;
      const wait = retryDelay(retries);
      if (wait === 0) { open(handlers); return; }
      setTimeout(() => { if (running && recognition === rec) open(handlers); }, wait);
    };
    rec.start();
  }

  return {
    part: where.part,
    locality: where.locality,
    realMicrophone: true,
    start(handlers) {
      running = true;
      retries = 0;
      phraseStart = null;
      lastPhraseEnd = 0;
      current = handlers;
      void micLevels((at, level) => {
        gate?.sample(at, level);
        activity.sample(at, level);
        if (barge.sample(at, level)) current?.voice?.();
      }).then((stop) => { if (running) stopLevels = stop; else stop?.(); });
      open(handlers);
    },
    timonSpeaking(on) { barge.timonSpeaking(on, Date.now()); activity.timonSpeaking(on); },
    hearsVoice: () => activity.active(Date.now()),
    stop() {
      running = false;
      current = null;
      stopLevels?.();
      stopLevels = null;
      const rec = recognition;
      recognition = null;
      if (rec) { rec.onresult = null; rec.onend = null; rec.onerror = null; rec.abort(); }
    },
  };
}

/** The most natural voice for `lang`: a neural one when the system has it, else
 *  the language's default, else none (the browser then picks). */
export function pickVoice(voices: readonly Pick<SpeechSynthesisVoice, 'lang' | 'name' | 'default'>[], lang: string, name = ''): number {
  const base = lang.toLowerCase().split('-')[0] ?? '';
  const wanted = name.trim().toLowerCase();
  const rank = (v: Pick<SpeechSynthesisVoice, 'lang' | 'name' | 'default'>): number => {
    // A voice named in the settings wins, whatever its language: the person asked for it.
    if (wanted && v.name.toLowerCase().includes(wanted)) return 100;
    const l = v.lang.toLowerCase().replace('_', '-');
    if (!l.startsWith(base)) return -1;
    return (l === lang.toLowerCase() ? 4 : 0) + (/natural|neural|online/i.test(v.name) ? 2 : 0) + (v.default ? 1 : 0);
  };
  let best = -1;
  voices.forEach((v, i) => { if (rank(v) >= 0 && (best < 0 || rank(v) > rank(voices[best]!))) best = i; });
  return best;
}

/** The system's voices, through the browser. Null where the browser has none. */
export function systemSpeaker(opts: { voiceName?: string } = {}): LiveSpeaker | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const synth = window.speechSynthesis;
  let current: { resolve: (o: SpeakOutcome) => void } | null = null;
  // One voice for the whole call: voices differ in loudness, and the list
  // fills late, so picking at each sentence made Timon louder or softer.
  let chosen: SpeechSynthesisVoice | null = null;
  let tickets = 0;

  async function voiceFor(lang: string): Promise<SpeechSynthesisVoice | null> {
    if (chosen) return chosen;
    let voices = synth.getVoices();
    if (voices.length === 0) {
      await new Promise<void>((resolve) => {
        const done = () => { synth.removeEventListener('voiceschanged', done); resolve(); };
        synth.addEventListener('voiceschanged', done);
        setTimeout(done, 1_500);
      });
      voices = synth.getVoices();
    }
    chosen = voices[pickVoice(voices, lang, opts.voiceName)] ?? null;
    return chosen;
  }

  function settle(outcome: SpeakOutcome): void {
    const c = current;
    current = null;
    c?.resolve(outcome);
  }

  return {
    part: 'browser-voice',
    // A browser may route its voices to an online service: Timon cannot tell.
    locality: 'unknown',
    async speak(text) {
      settle('interrupted');
      synth.cancel();
      const lang = dictationLang();
      const ticket = ++tickets;
      const voice = await voiceFor(lang);
      // Cut or replaced while the voices were loading: never said.
      if (ticket !== tickets) return 'interrupted';
      return new Promise<SpeakOutcome>((resolve) => {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        if (voice) utterance.voice = voice;
        // The same level, pace and pitch for every sentence.
        utterance.volume = 1;
        utterance.rate = 1;
        utterance.pitch = 1;
        const mine = { resolve };
        current = mine;
        utterance.onend = () => { if (current === mine) settle('done'); };
        utterance.onerror = () => { if (current === mine) settle('interrupted'); };
        synth.speak(utterance);
      });
    },
    cancel() {
      tickets += 1;
      settle('interrupted');
      synth.cancel();
    },
    cue: playCue,
  };
}

let cueAudio: AudioContext | null = null;

/** Two soft notes: falling when Timon steps back, rising when it is called. No file, no words. */
export function playCue(kind: 'standby' | 'wake'): void {
  if (typeof AudioContext === 'undefined') return;
  try {
    cueAudio ??= new AudioContext();
    const audio = cueAudio;
    const notes = kind === 'standby' ? [660, 440] : [440, 660];
    notes.forEach((hz, i) => {
      const at = audio.currentTime + i * 0.14;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at + 0.14);
    });
  } catch {
    // No sound is no failure: the card still shows the standby.
  }
}

/** Reads a reply sent line by line, each a JSON object; the last one is returned. */
export async function readLines(stream: ReadableStream<Uint8Array>, onLine: (line: Record<string, unknown>) => void): Promise<Record<string, unknown>> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let last: Record<string, unknown> = {};
  const take = (raw: string): void => {
    if (!raw.trim()) return;
    const line: unknown = JSON.parse(raw);
    if (line === null || typeof line !== 'object' || Array.isArray(line)) return;
    last = line as Record<string, unknown>;
    onLine(last);
  };
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) take(line);
    if (done) { take(buffer); return last; }
  }
}

/** The daemon's dialogue route: the provider it runs is its business. */
export function serverThinker(fetch: LiveFetch, opts: { lang?: () => string } = {}): LiveThinker {
  return {
    part: 'timon-dialogue',
    locality: 'unknown',
    async think(callId, turnId, text, how): Promise<ThinkResult> {
      // The language of the person's settings, for words that show none (a name said alone).
      const lang = opts.lang?.();
      const body = { turnId, text, ...(lang && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,3}$/.test(lang) ? { lang } : {}), ...(how?.mustAnswer ? { mustAnswer: true } : {}), ...(how?.onSay ? { stream: true } : {}) };
      let early = false;
      const sent = await fetch(`/calls/${callId}/think`, {
        method: 'POST', body,
        ...(how?.onSay ? { onLine: (line) => { if (typeof line.early === 'string' && line.early) { early = true; how.onSay!(line.early); } } } : {}),
      });
      // After a first sentence, the last line carries the whole reply, or why it never came.
      const record = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' ? v as Record<string, unknown> : {});
      const res = early ? { ...sent, ok: sent.ok && 'reply' in sent.body, body: record(sent.body.reply ?? sent.body.failed) } : sent;
      if (!res.ok) return { ok: false, code: typeof res.body.code === 'string' ? res.body.code : `http_${res.status}` };
      const say = typeof res.body.say === 'string' ? res.body.say : '';
      if (res.body.standby === true) return { ok: true, say: '', standby: true, work: null };
      if (res.body.wait === true) return { ok: true, say: '', wait: true, work: null };
      if (!say) return { ok: false, code: 'live_dialogue_unreadable' };
      // The daemon checked the proposal; a reply of another shape (an older daemon) proposes nothing.
      const raw = res.body.work as { project?: unknown; jobs?: unknown } | null | undefined;
      const work = raw && typeof raw.project === 'string' && Array.isArray(raw.jobs) ? raw as Extract<ThinkResult, { ok: true }>['work'] : null;
      return { ok: true, say, work };
    },
  };
}
