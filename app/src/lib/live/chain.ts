/**
 * The interchangeable chain: three parts, each replaceable on its own. A
 * listener turns the voice into finalized words (any dictation engine the
 * person chose), a thinker turns a turn into Timon's answer and the work it
 * proposes (any AI provider the daemon runs), a speaker says the answer (the
 * system's voices, Piper, a plugin's). No part knows the others.
 *
 * Barge-in: words heard while Timon speaks cut its voice at once. One answer
 * is thought about at a time; words heard meanwhile wait, and only the latest
 * waiting ones are answered. Words spoken before any answer was heard go on
 * with the same turn: it is answered whole. A call
 * of the name heard meanwhile is answered by the answer under way.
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
  /**
   * `mustAnswer`: the person stopped talking after a turn the thinker waited on; it answers now.
   * `onSay`: called at most once, with the first sentence of the answer, when a thinker has it
   * before the rest; the whole answer then starts with that sentence.
   */
  think(callId: string, turnId: string, text: string, opts?: { mustAnswer?: boolean; onSay?: (sentence: string) => void }): Promise<ThinkResult>;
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
  /**
   * Whether it hears the microphone right now (its model was there, its
   * microphone opened). The dictation wakes Timon too, by its name or by what
   * it writes for it ("Simon", "Timothy"): each hears calls the other misses.
   */
  listening?(): boolean;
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

/** The words of a phrase, lower case, without accents, split at anything that is not a letter or a digit. */
function wordsOf(text: string): string[] {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/**
 * What a dictation writes for "Timon" said in a call (heard in real calls:
 * "Simon", "Timothy", "Jimon", "Tim on"). One word, or two in a row.
 */
const LOOK_ALIKES = new Set(['simon', 'timo', 'timot', 'timoth', 'timmo', 'thymon', 'timond', 'jimon', 'dimon', 'gimon', 'thimon', 'timmon', 'tymon', 'timone', 'timan', 'timen', 'timothy']);
const LOOK_ALIKE_PAIRS = new Set(['t mol', 't mall', 'tim on', 'tim mon', 'ti mon', 'team on']);
/** Words said before a name to call someone ("Hey Timon", "Oui Timon"). */
const GREETINGS = new Set(['hey', 'hi', 'hello', 'ok', 'okay', 'oui', 'bonjour', 'salut', 'coucou', 'allo', 'dis', 'bon', 'alors', 'he', 'eh', 'ah', 'oh']); // french-ok: words said before a name

/** How many words, from `i`, are a look-alike of the name (0 when none). */
function lookAlikeAt(words: readonly string[], i: number): number {
  if (i < 0 || i >= words.length) return 0;
  if (LOOK_ALIKES.has(words[i]!)) return 1;
  return i + 1 < words.length && LOOK_ALIKE_PAIRS.has(`${words[i]} ${words[i + 1]}`) ? 2 : 0;
}

/**
 * Whether the words call Timon when no wake-word detector listens: its name
 * anywhere, or a look-alike where a name is said to call someone: first (after
 * a greeting) and set apart ("Simon, are you there?", "Simon."), or last.
 * "Simon came by this morning" and "I saw Simon at lunch" do not.
 */
export function callsTimonLoosely(text: string): boolean {
  if (callsTimon(text)) return true;
  const plain = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const tokens = [...plain.matchAll(/([\p{L}\p{N}]+)([^\p{L}\p{N}]*)/gu)].map((m) => ({ word: m[1]!, after: m[2]! }));
  const words = tokens.map((t) => t.word);
  const n = words.length;
  if (n === 0) return false;
  const first = GREETINGS.has(words[0]!) ? 1 : 0;
  const head = lookAlikeAt(words, first);
  // Set apart: a mark after it, or nothing more.
  if (head > 0 && (first + head === n || /[,.!?…]/.test(tokens[first + head - 1]!.after))) return true;
  return lookAlikeAt(words, n - 1) === 1 || lookAlikeAt(words, n - 2) === 2;
}

/** Whether the phrase is only a call of the name ("Timon?", "Hey Timon", "Simon."), with nothing asked. */
export function onlyCallsTimon(text: string): boolean {
  const words = wordsOf(text).filter((w) => !GREETINGS.has(w) && !FILLERS.has(w));
  if (words.length === 1) return words[0] === 'timon' || LOOK_ALIKES.has(words[0]!);
  return words.length === 2 && lookAlikeAt(words, 0) === 2;
}

/** Words that stop, alone or with the name and a "please" ("Stop.", "Stop, Timon!"). */
const STOPS = new Set(['stop', 'stoppe', 'stoppez', 'arrete', 'arretez', 'halte', 'pause']); // french-ok: what a person says to stop
const STOP_COMPANIONS = new Set(['timon', 'tout', 'please', 's', 'il', 'te', 'vous', 'plait', 'maintenant', 'now']); // french-ok: words said with a stop

/**
 * Whether the phrase is a bare "stop": it says neither what to stop nor what
 * to do next. Timon never takes it for words not meant for it: it asks.
 */
export function bareStop(text: string): boolean {
  const words = wordsOf(text).filter((w) => !GREETINGS.has(w) && !FILLERS.has(w));
  if (words.length === 0 || words.length > 6) return false;
  return words.some((w) => STOPS.has(w)) && words.every((w) => STOPS.has(w) || STOP_COMPANIONS.has(w) || LOOK_ALIKES.has(w));
}

/** The same with their accents: "sûr" is not "sur", "là" is not "la". french-ok: the pairs it tells apart */
function accentedWordsOf(text: string): string[] {
  return text.toLowerCase().normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Words a sentence does not end on: heard last, the person was cut by a pause, not done. */
const DANGLING = new Set([
  // french-ok-start: the words a French sentence stops on in the middle
  'et', 'ou', 'mais', 'donc', 'car', 'puis', 'ensuite', 'alors', 'parce', 'que', 'qu', 'qui', 'quand', 'si', 'comme', 'dont', 'lorsque', 'puisque',
  // i18n-exempt: French speech this reads, never shown
  'de', 'du', 'des', 'd', 'le', 'la', 'l', 'les', 'un', 'une', 'a', 'à', 'au', 'aux', 'en', 'dans', 'sur', 'sous', 'pour', 'par', 'avec', 'sans', 'chez', 'vers', 'entre', // french-ok: French speech is what this reads
  'je', 'j', 'tu', 'il', 'on', 'nous', 'ils', 'elles', 'ce', 'cet', 'cette', 'ces', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'notre', 'votre', 'vos', 'nos', 'leur', 'leurs',
  // i18n-exempt: French speech this reads, never shown
  'ne', 'n', 'très', 'est', 'sont', 'c', 's', 'm', 't', 'euh', 'heu', // french-ok: French speech is what this reads
  // french-ok-end
  'and', 'or', 'but', 'because', 'the', 'an', 'to', 'of', 'for', 'with', 'from', 'my', 'your', 'his', 'her', 'their', 'our', 'i', 'we', 'they', 'when', 'if', 'then', 'um', 'uh',
]);

/**
 * Whether a phrase sounds finished: the recognizer closed it with a full stop,
 * a question or an exclamation mark, and its last word is not one a sentence
 * goes on from ("…the report, and."). Without that mark, or on "…", it may go on.
 */
export function soundsFinished(text: string): boolean {
  const said = text.trim();
  if (/(\.\.|…)["'”»)]*$/u.test(said) || !/[.!?。！？]["'”»)]*$/u.test(said)) return false; // french-ok: French speech is what this reads
  const last = accentedWordsOf(said).at(-1);
  return last !== undefined && !DANGLING.has(last);
}

/** Sounds that carry no words in any language: a phrase made only of them is noise. */
const FILLERS = new Set(['um', 'umm', 'uh', 'uhh', 'huh', 'hm', 'hmm', 'mm', 'mmm', 'mhm', 'oh', 'ah', 'eh', 'h', 'euh', 'heu', 'hein']); // french-ok: hesitation sounds
/**
 * Small English words a dictation model invents on a far voice or a noise when
 * the person does not speak English ("Yeah.", "As from", "You've got the").
 * Never one that is also a short answer elsewhere ("no" in Spanish or Italian).
 */
const MISHEARD_ENGLISH = new Set([
  'yeah', 'yes', 'yep', 'nope', 'but', 'right', 'wait', 'hey', 'well', 'mine', 'him', 'i', 'it', 'that', 'the', 'now', 'like', 'thank', 'thanks', 'you', 'peace', 'interesting', 'whatever', 'sure', 'awesome',
  'who', 'what', 'why', 'where', 'when', 'how', 'which', 'and', 'or', 'because', 'then', 'there', 'this', 'these', 'those', 'they', 'he', 'she', 'my', 'your', 'his', 'her', 'our', 'their',
  'from', 'with', 'should', 'would', 'could', 'can', 'will', 'have', 'has', 'had', 'got', 'get', 'just', 'again', 'really', 'okay', 'been', 'were', 'are', 'does', 'did', 'don', 'll', 've', 're',
]);
/** Words English shares with other languages: they never make a phrase noise on their own ("Tu as", "Is dat zo"). */
const SHARED_WITH_ENGLISH = new Set(['so', 'a', 'an', 'as', 'is', 'to', 'of', 'in', 'on', 'for', 'me', 'we', 'was', 'be', 'do', 'go', 'want', 's', 't', 'm', 'd', 'if', 'up', 'at', 'by']);

/**
 * Whether a phrase is only noise for a person speaking `lang` (a BCP 47 tag):
 * hesitation sounds, or, when they do not speak English, a few small English
 * words and nothing else. "OK" stays a word: people say it in every language.
 */
export function onlyNoise(text: string, lang: string): boolean {
  // Letters and digits of every script: a phrase in Japanese, Russian or Greek is words too.
  const words = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length === 0) return true;
  // A lone Latin letter ("S") is a cut-off sound, not a word said to Timon (a lone ideogram can be a whole word).
  if (words.length === 1 && /^[a-z]$/.test(words[0]!)) return true;
  const english = lang.toLowerCase().startsWith('en');
  if (words.length > 5 || (words.length === 1 && words[0] === 'okay')) return false;
  // A whole short question is asked by someone ("How are you?"), whatever language the interface is in.
  if (words.length >= 3 && /[?？]\s*$/.test(text)) return false;
  const empty = (w: string): boolean => FILLERS.has(w) || (!english && MISHEARD_ENGLISH.has(w));
  return words.some(empty) && words.every((w) => empty(w) || (!english && SHARED_WITH_ENGLISH.has(w)));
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
export function chainEngine(
  parts: ChainParts,
  failLine: (code: string) => string,
  opts: { holdMs?: number; settledMs?: number; patienceMs?: number; lang?: () => string; askStop?: () => string } = {},
): LiveEngine {
  // The person's language: a phrase that is only noise for it is never shown, sent, nor cuts Timon.
  const noise = (text: string): boolean => opts.lang !== undefined && onlyNoise(text, opts.lang());
  const { listener, thinker, speaker } = parts;
  const waker = parts.waker ?? null;
  // Whether spoken words call Timon back: its name, or what the dictation writes for it, even with a
  // detector listening: on a real voice the detector alone missed calls the dictation had written "Simon".
  const calls = callsTimonLoosely;
  chains += 1;
  const tag = `[live] chain ${chains}`;
  // A thought the thinker waited on: its words stay shown, the next words join
  // them, and after this much silence Timon answers what it has.
  const patienceMs = opts.patienceMs ?? 6_000;
  let unfinished: { pieces: string[]; turnId: string; text: string; quietSince: number; timer: ReturnType<typeof setInterval> } | null = null;

  function dropUnfinished(): { pieces: string[]; text: string } | null {
    const u = unfinished;
    if (!u) return null;
    clearInterval(u.timer);
    unfinished = null;
    return { pieces: u.pieces, text: u.text };
  }

  function awaitRest(turnId: string, text: string, pieces: string[]): void {
    dropUnfinished();
    const u = { pieces, turnId, text, quietSince: Date.now(), timer: setInterval(() => {
      if (unfinished !== u) return;
      // Still talking, or a phrase held for its end: the silence starts again.
      if (listener.hearsVoice?.() || held) { u.quietSince = Date.now(); return; }
      if (Date.now() - u.quietSince < patienceMs) return;
      dropUnfinished();
      if (thinking) return;
      void answer(u.turnId, u.text, true, u.pieces);
    }, 250) };
    unfinished = u;
  }
  // A recognizer closes a phrase at the first short pause; the person often
  // goes on. A finished phrase waits this long for more words before Timon answers.
  const holdMs = opts.holdMs ?? 0;
  // When told, Timon starts thinking after this much shorter wait, and what is left of `holdMs` after a
  // phrase that sounds unfinished is spent thinking: nothing is said before it ends, and the words that
  // come meanwhile join the same turn.
  const settledMs = opts.settledMs ?? holdMs;
  /** Nothing is said before this moment: the person's last phrase may go on. */
  let mayGoOnUntil = 0;
  /** Words are being recognized since this moment (0: none); their final text is still to come. */
  let hearingSince = 0;
  /** A recognizer that gives partial words and never their final ones blocks nothing longer than this. */
  const HEARING_CAP_MS = 2_500;
  let held: { text: string; since: number; timer: ReturnType<typeof setTimeout> | null } | null = null;
  /** However long the person keeps sounding, a phrase is answered after this. */
  const HOLD_CAP_MS = 6_000;
  /** However long the room keeps sounding without a word, an answer that is ready is said after this. */
  const QUIET_CAP_MS = 8_000;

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
  /** When the turn being thought about was sent. */
  let thinkingSince = 0;
  /** The answer under way has begun to be said: words heard now are a new turn, no longer the rest of it. */
  let begun = false;
  /**
   * Words heard while Timon thinks. `rest`: spoken soon after the turn being
   * thought about, so its continuation; `summons`: only a call of the name; `pieces`: every turn
   * they were shown as, so that a standby erases them all.
   */
  let waiting: { pieces: string[]; turnId: string; text: string; rest: boolean; summons: boolean } | null = null;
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

  /** Resolves once the person is silent and no phrase is held, or after a while (a noisy room never blocks Timon). */
  async function quiet(mine: EngineEvents | null): Promise<void> {
    let until = Date.now() + QUIET_CAP_MS;
    const busy = (): boolean => held !== null || Date.now() < mayGoOnUntil || Date.now() - hearingSince < HEARING_CAP_MS || (listener.hearsVoice?.() ?? false);
    while (events === mine && mine && busy() && Date.now() < until) {
      // Words keep coming: that is a person, not the room.
      if (held || Date.now() - hearingSince < HEARING_CAP_MS) until = Date.now() + QUIET_CAP_MS;
      await new Promise<void>((resolve) => { setTimeout(resolve, 50); });
    }
  }

  async function answer(turnId: string, text: string, mustAnswer = false, pieces: string[] = [turnId]): Promise<void> {
    thinking = true;
    thinkingSince = Date.now();
    const mine = events;
    // Whether Timon said something back to this turn: a call of its name heard meanwhile is then answered.
    let said = false;
    // The first sentence, said before the whole answer is there, and the moment it was: a cut since then drops the rest.
    let early: { sentence: string; epoch: number } | null = null;
    let whole = false;
    begun = false;
    const onSay = (sentence: string): void => {
      void quiet(mine).then(() => {
        if (whole || early || !events || events !== mine || resting || waiting?.rest) return;
        begun = true;
        said = true;
        early = { sentence, epoch };
        void voice(sentence);
      });
    };
    const spoken = (): { sentence: string; epoch: number } | null => early;
    try {
      let result: ThinkResult;
      try {
        result = await thinker.think(callId, turnId, text, { onSay, ...(mustAnswer ? { mustAnswer } : {}) });
      } catch {
        // A thinker that throws (a plugin's) gets the same spoken failure as one that says it failed.
        result = { ok: false, code: 'thinker_failed' };
      }
      // Never the words: how long the answer took, where a spoken answer's wait goes.
      console.info(`${tag}: thought about in ${Date.now() - thinkingSince} ms`);
      // Waiting again once the person has stopped would ask the provider forever: a failure instead.
      if (result.ok && result.wait && mustAnswer) result = { ok: false, code: 'live_dialogue_unreadable' };
      // The person went on meanwhile: Timon never starts talking over them, it hears the rest first.
      if (!spoken()) await quiet(mine);
      whole = true;
      const first = spoken();
      if (!events || events !== mine) return;
      const more = waiting;
      // (Not after a standby: words not meant for Timon are erased, never sent again.)
      if (more?.rest && !first && !(result.ok && result.standby)) {
        // The person went on right after a short pause: this answer is to half a sentence. Nothing
        // of it is said or proposed; the whole sentence, one turn, is answered instead.
        // Its pieces stay as they were said, none erased (an erasure would also replace the held
        // dialogue model in the middle of the next answer): the last one carries the whole.
        console.info('[live] the rest of the sentence came while thinking: answered whole');
        waiting = { pieces: [...pieces, ...more.pieces], turnId: more.turnId, text: `${text} ${more.text}`, rest: false, summons: false };
        return;
      }
      if (result.ok && result.standby && opts.askStop && bareStop(text)) {
        // "Stop" alone pauses, and only a clear order stops for good: never a silent standby, whatever the model.
        console.info('[live] a bare stop is asked about, not taken for a standby');
        result = { ok: true, say: opts.askStop(), work: null };
      }
      if (result.ok && result.wait) {
        // The person is laying out a thought: nothing said yet, the rest is heard first
        // (words already heard meanwhile are that rest: answered next, this turn in their history).
        console.info('[live] waiting for the rest of the thought');
        if (!waiting) awaitRest(turnId, text, pieces);
        return;
      }
      if (first && (!result.ok || result.standby || result.wait || epoch !== first.epoch)) {
        // Only the first sentence was heard. The rest never came, or the person spoke over it: they may be
        // refusing what it announced, so nothing is started, and the thread says so.
        events.turn({ turnId: nextId('a'), role: 'assistant', text: first.sentence });
        const cutOff = epoch !== first.epoch;
        if (cutOff && !(result.ok && result.work)) return;
        const line = failLine(cutOff ? 'cut_before_work' : result.ok ? 'live_dialogue_unreadable' : result.code);
        events.turn({ turnId: nextId('a'), role: 'assistant', text: line });
        if (!cutOff) void voice(line);
        return;
      }
      if (!result.ok) {
        const line = failLine(result.code);
        events.turn({ turnId: nextId('a'), role: 'assistant', text: line });
        said = true;
        void voice(line);
        return;
      }
      if (result.standby) {
        // Words not meant for Timon: no words back, no work, a short sound, and they are erased.
        rest(true, 'not for Timon');
        for (const id of pieces) events.forget?.(id);
        return;
      }
      // Another answer than the one begun (the provider started over): both are said, and its work counts.
      const follows = first !== null && result.say.startsWith(first.sentence);
      events.turn({ turnId: nextId('a'), role: 'assistant', text: first && !follows ? `${first.sentence} ${result.say}` : result.say });
      if (result.work) {
        const proposal: EngineProposal = {
          proposalKey: `p${turnId}`,
          turnId,
          project: result.work.project,
          jobs: result.work.jobs.map((job, i) => ({ key: `j${i + 1}`, ...job })),
        };
        events.proposal(proposal);
      }
      said = true;
      const left = first && follows ? result.say.slice(first.sentence.length).trim() : result.say;
      if (left) void voice(left);
    } finally {
      thinking = false;
      let next = waiting;
      waiting = null;
      // Its name called again while Timon was answering ("Timon?… Timon!"): the answer just given
      // answers that call too, never a second "Yes, I'm here".
      if (next?.summons && said && events === mine && !resting) {
        console.info('[live] a call of the name while answering: answered by that answer');
        next = null;
      }
      // Words that waited while Timon went on standby are answered only if they call it.
      if (next && events === mine && resting) {
        if (calls(next.text)) rest(false, 'name, while answering');
        else for (const id of next.pieces) mine?.forget?.(id);
      }
      if (next && events === mine && !resting) void answer(next.turnId, next.text, false, next.pieces);
    }
  }

  function heard(text: string, typed = false): void {
    if (!events) return;
    const words = text.trim();
    if (!words) return;
    if (resting) {
      // Typed words are always for Timon; spoken ones only with its name.
      if (!typed && !calls(words)) { console.info(`[live] standby: a phrase was left out · ${tag}`); return; }
      rest(false, typed ? 'typed' : callsTimon(words) ? 'name' : 'a look-alike of the name');
    }
    // Speaking over Timon cuts it.
    cut();
    // The rest of a thought Timon waited on: one turn, shown whole, in place of its beginning.
    const prior = dropUnfinished();
    if (prior) for (const id of prior.pieces) events.forget?.(id);
    const said = prior ? `${prior.text} ${words}` : words;
    const turnId = nextId('u');
    // Never the words: how they came in, and the state they found.
    console.info(`${tag}: a phrase is answered (${typed ? 'typed' : 'spoken'}, ${said.length} characters${prior ? ', joined to a waited thought' : ''})`);
    events.turn({ turnId, role: 'user', text: said });
    if (thinking) {
      const summons = onlyCallsTimon(said);
      // A call of the name never takes the place of words already waiting: they get the answer.
      if (summons && waiting && !waiting.summons) { waiting.pieces.push(turnId); return; }
      // Spoken before any answer was heard, and not a stop: the person goes on with the same turn.
      const rest = !begun && !typed && !prior && !summons && !bareStop(said);
      // Two pieces of that rest: both are kept, in order.
      waiting = { pieces: [...(waiting?.pieces ?? []), turnId], turnId, text: rest && waiting?.rest ? `${waiting.text} ${said}` : said, rest, summons };
      return;
    }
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
          hearingSince = text.trim() ? Date.now() : 0;
          if (held && text.trim()) hold(held.text, Math.max(holdMs * 4, 3_000));
          if (unfinished && text.trim()) unfinished.quietSince = Date.now();
          if (resting && !calls(text) && !(held && calls(held.text))) return;
          if (text.trim()) cut();
          // The words held for their end stay shown before the new ones.
          events.userSpeaking(text.trim() !== '', held && text.trim() ? `${held.text} ${text.trim()}` : text);
        },
        final: (text) => {
          hearingSince = 0;
          if (text.trim() && noise(text)) {
            console.info(`[live] noise was left out · ${tag}`);
            if (!held) events?.userSpeaking(false, '');
            return;
          }
          const words = text.trim();
          if (!words || holdMs <= 0) { events?.userSpeaking(false, ''); if (words) heard(words); return; }
          const whole = held ? `${held.text} ${words}` : words;
          mayGoOnUntil = settledMs < holdMs && !soundsFinished(whole) ? Date.now() + holdMs : 0;
          hold(whole, settledMs);
          // Still the person's turn while the phrase waits for its end: it stays on screen
          // (on standby only when it calls Timon, other words are never shown).
          const shown = held?.text ?? '';
          if (!resting || calls(shown)) events?.userSpeaking(true, shown);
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
