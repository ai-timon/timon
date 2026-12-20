/**
 * The interchangeable chain: three parts, each replaceable on its own. A
 * listener turns the voice into finalized words (any dictation engine the
 * person chose), a thinker turns a turn into Timon's answer and the work it
 * proposes (any AI provider the daemon runs), a speaker says the answer (the
 * system's voices, Piper, a plugin's). No part knows the others.
 *
 * Barge-in: words heard while Timon speaks cut its voice at once. One answer
 * is thought about at a time; words heard meanwhile wait, and only the latest
 * waiting ones are answered.
 */
import type { EngineEvents, EngineProposal, LiveEngine, SpeakOutcome } from './engine';
import type { EngineDeclaration, Locality } from './registry';

export type ListenerHandlers = {
  partial: (text: string) => void;
  final: (text: string) => void;
  /** The listener stopped for good (microphone refused, engine gone). */
  failed: (code: string) => void;
  /** A voice rose clearly over Timon's while it spoke: cut it now, before any word is recognized. */
  voice?: () => void;
};

export type LiveListener = {
  readonly part: string;
  readonly locality: Locality;
  readonly realMicrophone: boolean;
  start(handlers: ListenerHandlers): void;
  /** Synchronous: the microphone closes now. */
  stop(): void;
  /** Timon's voice started or ended: the listener watches for a voice over it. */
  timonSpeaking?(on: boolean): void;
  /** Whether a voice is still heard right now (the microphone's level), words or not. */
  hearsVoice?(): boolean;
};

export type LiveSpeaker = {
  readonly part: string;
  readonly locality: Locality;
  speak(text: string): Promise<SpeakOutcome>;
  /** Cuts the current sentence now. */
  cancel(): void;
  /** A short sound, no words: Timon goes on standby, or is called back. */
  cue?(kind: 'standby' | 'wake'): void;
};

export type ThinkResult =
  | { ok: true; say: string; standby?: boolean; wait?: boolean; work: { project: string; jobs: Array<{ agent: string; kind: string; action: string; source: string | null; announce: 'never' | 'on_failure' }> } | null }
  | { ok: false; code: string };

export type LiveThinker = {
  readonly part: string;
  readonly locality: Locality;
  /** `mustAnswer`: the person stopped talking after a turn the thinker waited on; it answers now. */
  think(callId: string, turnId: string, text: string, opts?: { mustAnswer?: boolean }): Promise<ThinkResult>;
};

/**
 * An optional fourth part: it listens for Timon's name while the call is on
 * standby, when the dictation may write it wrong. It hears nothing else and
 * keeps nothing: it only says "the name was said".
 */
export type LiveWaker = {
  readonly part: string;
  readonly locality: Locality;
  /** Starts listening; `heard` may be called several times until `stop`. */
  start(heard: () => void): void;
  /** Synchronous: its microphone closes now. */
  stop(): void;
};

export type ChainParts = { listener: LiveListener; thinker: LiveThinker; speaker: LiveSpeaker; waker?: LiveWaker | null };

/** The worst locality of the parts: one part that may leave the machine makes the chain so. */
export function chainLocality(parts: ChainParts): Locality {
  const all = [parts.listener.locality, parts.thinker.locality, parts.speaker.locality, ...(parts.waker ? [parts.waker.locality] : [])];
  if (all.includes('remote')) return 'remote';
  if (all.includes('unknown')) return 'unknown';
  return 'local';
}

export function chainDeclaration(parts: ChainParts): EngineDeclaration {
  return { id: 'chain', parts: { stt: parts.listener.part, dialogue: parts.thinker.part, tts: parts.speaker.part } };
}

/** Whether the words call Timon by its name, whatever the case and accents. Only its own name: no look-alike. */
export function callsTimon(text: string): boolean {
  return /\btimon\b/.test(text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase());
}

/** Sounds that carry no words in any language: a phrase made only of them is noise. */
const FILLERS = new Set(['um', 'umm', 'uh', 'uhh', 'hm', 'hmm', 'mm', 'mmm', 'mhm', 'oh', 'ah', 'eh', 'h', 'euh', 'heu', 'hein']); // french-ok: hesitation sounds
/**
 * Short English words a dictation model invents on a far voice or a noise
 * when the person does not speak English: alone, they are noise too. Never
 * one that is also a short answer elsewhere ("no" in Spanish or Italian).
 */
const MISHEARD_ENGLISH = new Set(['yeah', 'yes', 'yep', 'nope', 'so', 'but', 'right', 'wait', 'hey', 'well', 'mine', 'him', 'i', 'it', 'that', 'the', 'now', 'like', 'thank', 'you', 'peace', 'interesting', 'whatever', 'sure']);

/**
 * Whether a phrase is only noise for a person speaking `lang` (a BCP 47 tag):
 * hesitation sounds, or, when they do not speak English, a few lone English
 * words. "OK" stays a word: people say it in every language.
 */
export function onlyNoise(text: string, lang: string): boolean {
  // Letters and digits of every script: a phrase in Japanese, Russian or Greek is words too.
  const words = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length === 0) return true;
  // A lone Latin letter ("S") is a cut-off sound, not a word said to Timon (a lone ideogram can be a whole word).
  if (words.length === 1 && /^[a-z]$/.test(words[0]!)) return true;
  const english = lang.toLowerCase().startsWith('en');
  return words.length <= 4 && words.every((w) => FILLERS.has(w) || (!english && MISHEARD_ENGLISH.has(w)));
}

let seq = 0;
/** Each chain of the page, numbered in its log lines: a second one running shows at once. */
let chains = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}`;
}

/**
 * `failLine` phrases, in the interface's language, what Timon says when the
 * thinker gives no answer: the call goes on, nothing was started.
 */
export function chainEngine(parts: ChainParts, failLine: (code: string) => string, opts: { holdMs?: number; patienceMs?: number; lang?: () => string } = {}): LiveEngine {
  // The person's language: a phrase that is only noise for it is never shown, sent, nor cuts Timon.
  const noise = (text: string): boolean => opts.lang !== undefined && onlyNoise(text, opts.lang());
  const { listener, thinker, speaker } = parts;
  const waker = parts.waker ?? null;
  chains += 1;
  const tag = `[live] chain ${chains}`;
  // A thought the thinker waited on: its words stay shown, the next words join
  // them, and after this much silence Timon answers what it has.
  const patienceMs = opts.patienceMs ?? 6_000;
  let unfinished: { turnId: string; text: string; quietSince: number; timer: ReturnType<typeof setInterval> } | null = null;

  function dropUnfinished(): { turnId: string; text: string } | null {
    const u = unfinished;
    if (!u) return null;
    clearInterval(u.timer);
    unfinished = null;
    return { turnId: u.turnId, text: u.text };
  }

  function awaitRest(turnId: string, text: string): void {
    dropUnfinished();
    const u = { turnId, text, quietSince: Date.now(), timer: setInterval(() => {
      if (unfinished !== u) return;
      // Still talking, or a phrase held for its end: the silence starts again.
      if (listener.hearsVoice?.() || held) { u.quietSince = Date.now(); return; }
      if (Date.now() - u.quietSince < patienceMs) return;
      dropUnfinished();
      if (thinking) return;
      void answer(u.turnId, u.text, true);
    }, 250) };
    unfinished = u;
  }
  // A recognizer closes a phrase at the first short pause; the person often
  // goes on. A finished phrase waits this long for more words before Timon answers.
  const holdMs = opts.holdMs ?? 0;
  let held: { text: string; since: number; timer: ReturnType<typeof setTimeout> | null } | null = null;
  /** However long the person keeps sounding, a phrase is answered after this. */
  const HOLD_CAP_MS = 6_000;

  function release(): void {
    const h = held;
    if (!h) return;
    // Still talking (the level says so, even before any word): wait a little more.
    if (listener.hearsVoice?.() && Date.now() - h.since < HOLD_CAP_MS) {
      h.timer = setTimeout(release, 250);
      return;
    }
    held = null;
    if (h.timer) clearTimeout(h.timer);
    events?.userSpeaking(false, '');
    heard(h.text);
  }

  function hold(text: string, ms: number): void {
    if (held?.timer) clearTimeout(held.timer);
    held = { text, since: held?.since ?? Date.now(), timer: setTimeout(release, ms) };
  }
  let events: EngineEvents | null = null;
  let callId = '';
  let speaking = false;
  let thinking = false;
  let waiting: { turnId: string; text: string } | null = null;
  // On standby, what the microphone hears is neither shown, kept nor sent until Timon's name is said.
  let resting = false;

  function rest(on: boolean, why: string): void {
    if (resting === on) return;
    resting = on;
    // Never the words: only what changed, and why.
    console.info(`[live] standby ${on ? 'on' : 'off'} (${why}) · ${tag}`);
    speaker.cue?.(on ? 'standby' : 'wake');
    events?.standby?.(on);
    // The waker listens only while Timon rests; without one, the name in the dictation still wakes it.
    if (on) waker?.start(() => { if (events && resting) rest(false, 'name, heard by the waker'); });
    else waker?.stop();
  }

  function setSpeaking(on: boolean): void {
    if (speaking === on) return;
    speaking = on;
    listener.timonSpeaking?.(on);
    events?.speaking(on);
  }

  // Timon's sentences queue up (an answer, then "request recorded"); the
  // person's voice, an interruption or the hang-up drops the whole queue.
  let epoch = 0;
  let line: Promise<unknown> = Promise.resolve();

  function cut(): void {
    epoch += 1;
    if (!speaking) return;
    speaker.cancel();
    setSpeaking(false);
  }

  function voice(text: string): Promise<SpeakOutcome> {
    if (!events) return Promise.resolve('stopped');
    const mine = events;
    const at = epoch;
    const run = line.then(async (): Promise<SpeakOutcome> => {
      if (events !== mine) return 'stopped';
      if (epoch !== at) return 'interrupted';
      setSpeaking(true);
      try {
        return await speaker.speak(text);
      } finally {
        if (events === mine && epoch === at) setSpeaking(false);
      }
    });
    line = run.catch(() => undefined);
    return run;
  }

  async function answer(turnId: string, text: string, mustAnswer = false): Promise<void> {
    thinking = true;
    const mine = events;
    try {
      let result: ThinkResult;
      try {
        result = await thinker.think(callId, turnId, text, mustAnswer ? { mustAnswer } : undefined);
      } catch {
        // A thinker that throws (a plugin's) gets the same spoken failure as one that says it failed.
        result = { ok: false, code: 'thinker_failed' };
      }
      // Waiting again once the person has stopped would ask the provider forever: a failure instead.
      if (result.ok && result.wait && mustAnswer) result = { ok: false, code: 'live_dialogue_unreadable' };
      if (!events || events !== mine) return;
      if (result.ok && result.wait) {
        // The person is laying out a thought: nothing said yet, the rest is heard first
        // (words already heard meanwhile are that rest: answered next, this turn in their history).
        console.info('[live] waiting for the rest of the thought');
        if (!waiting) awaitRest(turnId, text);
        return;
      }
      if (!result.ok) {
        const line = failLine(result.code);
        events.turn({ turnId: nextId('a'), role: 'assistant', text: line });
        void voice(line);
        return;
      }
      if (result.standby) {
        // Words not meant for Timon: no words back, no work, a short sound, and they are erased.
        rest(true, 'not for Timon');
        events.forget?.(turnId);
        return;
      }
      events.turn({ turnId: nextId('a'), role: 'assistant', text: result.say });
      if (result.work) {
        const proposal: EngineProposal = {
          proposalKey: `p${turnId}`,
          turnId,
          project: result.work.project,
          jobs: result.work.jobs.map((job, i) => ({ key: `j${i + 1}`, ...job })),
        };
        events.proposal(proposal);
      }
      void voice(result.say);
    } finally {
      thinking = false;
      const next = waiting;
      waiting = null;
      // Words that waited while Timon went on standby are answered only if they call it.
      if (next && events === mine && resting) {
        if (callsTimon(next.text)) rest(false, 'name, while answering');
        else mine?.forget?.(next.turnId);
      }
      if (next && events === mine && !resting) void answer(next.turnId, next.text);
    }
  }

  function heard(text: string, typed = false): void {
    if (!events) return;
    const words = text.trim();
    if (!words) return;
    if (resting) {
      // Typed words are always for Timon; spoken ones only with its name.
      if (!typed && !callsTimon(words)) { console.info(`[live] standby: a phrase was left out · ${tag}`); return; }
      rest(false, typed ? 'typed' : 'name');
    }
    // Speaking over Timon cuts it.
    cut();
    // The rest of a thought Timon waited on: one turn, shown whole, in place of its beginning.
    const prior = dropUnfinished();
    if (prior) events.forget?.(prior.turnId);
    const said = prior ? `${prior.text} ${words}` : words;
    const turnId = nextId('u');
    // Never the words: how they came in, and the state they found.
    console.info(`${tag}: a phrase is answered (${typed ? 'typed' : 'spoken'}, ${said.length} characters${prior ? ', joined to a waited thought' : ''})`);
    events.turn({ turnId, role: 'user', text: said });
    if (thinking) { waiting = { turnId, text: said }; return; }
    void answer(turnId, said);
  }

  return {
    id: 'chain',
    capabilities: { realMicrophone: listener.realMicrophone, bargeIn: true, local: chainLocality(parts) === 'local' },
    async start(handlers, call) {
      console.info(`${tag} starts`);
      events = handlers;
      callId = call.callId;
      listener.start({
        partial: (text) => {
          if (!events) return;
          if (text.trim() && noise(text)) return;
          // The person goes on after a pause: the held phrase waits for the rest
          // (a recognizer that never closes the phrase still lets it through).
          if (held && text.trim()) hold(held.text, Math.max(holdMs * 4, 3_000));
          if (unfinished && text.trim()) unfinished.quietSince = Date.now();
          if (resting && !callsTimon(text) && !(held && callsTimon(held.text))) return;
          if (text.trim()) cut();
          // The words held for their end stay shown before the new ones.
          events.userSpeaking(text.trim() !== '', held && text.trim() ? `${held.text} ${text.trim()}` : text);
        },
        final: (text) => {
          if (text.trim() && noise(text)) {
            console.info(`[live] noise was left out · ${tag}`);
            if (!held) events?.userSpeaking(false, '');
            return;
          }
          const words = text.trim();
          if (!words || holdMs <= 0) { events?.userSpeaking(false, ''); if (words) heard(words); return; }
          hold(held ? `${held.text} ${words}` : words, holdMs);
          // Still the person's turn while the phrase waits for its end: it stays on screen
          // (on standby only when it calls Timon, other words are never shown).
          const shown = held?.text ?? '';
          if (!resting || callsTimon(shown)) events?.userSpeaking(true, shown);
          else events?.userSpeaking(false, '');
        },
        voice: () => { if (!resting) cut(); },
        failed: (code) => {
          events?.microphoneLost?.();
          events?.turn({ turnId: nextId('a'), role: 'assistant', text: failLine(`listener:${code}`) });
        },
      });
    },
    stop() {
      // Capture and sound end now; an answer still being thought about is dropped.
      console.info(`${tag} stops`);
      listener.stop();
      waker?.stop();
      speaker.cancel();
      epoch += 1;
      if (held?.timer) clearTimeout(held.timer);
      held = null;
      dropUnfinished();
      events = null;
      waiting = null;
      speaking = false;
      resting = false;
    },
    hear: (text) => heard(text, true),
    speak: voice,
    interrupt: cut,
    wake: () => { if (events) rest(false, 'button'); },
  };
}
