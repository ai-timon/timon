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
import { dictationEngine } from '@/lib/dictation/engines';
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

/**
 * The person's chosen dictation, kept listening for the whole call. Null when
 * it cannot listen here (no engine, an engine that declared no destination).
 */
export function dictationListener(present: (request: ConsentRequest) => boolean): LiveListener | null {
  const route = currentDictationRoute();
  if (route.startsWith('unavailable')) return null;
  const engineId = routeEngineId(route);
  const registered = engineId ? dictationEngine(engineId) : null;
  const where = listeningPart(route, registered ? engineDestination(registered.pluginId, registered.engine.id) : null);
  if (!where) return null;

  let recognition: RecognitionLike | null = null;
  let running = false;
  let consumed = '';

  function open(handlers: ListenerHandlers): void {
    const rec = createRecognition(route, present);
    if (!rec) { running = false; handlers.failed('unavailable'); return; }
    recognition = rec;
    consumed = '';
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = dictationLang();
    rec.onresult = (event) => {
      const read = readResults(event.results, consumed);
      consumed = read.consumed;
      if (read.final) handlers.final(read.final);
      else handlers.partial(read.partial);
    };
    rec.onerror = (event) => {
      // Silence is not a failure: the recognizer is opened again on its end.
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      running = false;
      handlers.failed(event.error);
    };
    rec.onend = () => {
      // A recognizer stops after a pause; the call is still on, so it listens again.
      if (running && recognition === rec) open(handlers);
    };
    rec.start();
  }

  return {
    part: where.part,
    locality: where.locality,
    realMicrophone: true,
    start(handlers) {
      running = true;
      open(handlers);
    },
    stop() {
      running = false;
      const rec = recognition;
      recognition = null;
      if (rec) { rec.onresult = null; rec.onend = null; rec.onerror = null; rec.abort(); }
    },
  };
}

/** The most natural voice for `lang`: a neural one when the system has it, else
 *  the language's default, else none (the browser then picks). */
export function pickVoice(voices: readonly Pick<SpeechSynthesisVoice, 'lang' | 'name' | 'default'>[], lang: string): number {
  const base = lang.toLowerCase().split('-')[0] ?? '';
  const rank = (v: Pick<SpeechSynthesisVoice, 'lang' | 'name' | 'default'>): number => {
    const l = v.lang.toLowerCase().replace('_', '-');
    if (!l.startsWith(base)) return -1;
    return (l === lang.toLowerCase() ? 4 : 0) + (/natural|neural|online/i.test(v.name) ? 2 : 0) + (v.default ? 1 : 0);
  };
  let best = -1;
  voices.forEach((v, i) => { if (rank(v) >= 0 && (best < 0 || rank(v) > rank(voices[best]!))) best = i; });
  return best;
}

/** The system's voices, through the browser. Null where the browser has none. */
export function systemSpeaker(): LiveSpeaker | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const synth = window.speechSynthesis;
  let current: { resolve: (o: SpeakOutcome) => void } | null = null;

  function settle(outcome: SpeakOutcome): void {
    const c = current;
    current = null;
    c?.resolve(outcome);
  }

  return {
    part: 'browser-voice',
    // A browser may route its voices to an online service: Timon cannot tell.
    locality: 'unknown',
    speak(text) {
      settle('interrupted');
      synth.cancel();
      return new Promise<SpeakOutcome>((resolve) => {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = dictationLang();
        const voices = synth.getVoices();
        const voice = voices[pickVoice(voices, utterance.lang)];
        if (voice) utterance.voice = voice;
        const mine = { resolve };
        current = mine;
        utterance.onend = () => { if (current === mine) settle('done'); };
        utterance.onerror = () => { if (current === mine) settle('interrupted'); };
        synth.speak(utterance);
      });
    },
    cancel() {
      settle('interrupted');
      synth.cancel();
    },
  };
}

/** The daemon's dialogue route: the provider it runs is its business. */
export function serverThinker(fetch: LiveFetch): LiveThinker {
  return {
    part: 'timon-dialogue',
    locality: 'unknown',
    async think(callId, turnId, text): Promise<ThinkResult> {
      const res = await fetch(`/calls/${callId}/think`, { method: 'POST', body: { turnId, text } });
      if (!res.ok) return { ok: false, code: typeof res.body.code === 'string' ? res.body.code : `http_${res.status}` };
      const say = typeof res.body.say === 'string' ? res.body.say : '';
      if (!say) return { ok: false, code: 'live_dialogue_unreadable' };
      const work = res.body.work as Extract<ThinkResult, { ok: true }>['work'] | null | undefined;
      return { ok: true, say, work: work ?? null };
    },
  };
}
