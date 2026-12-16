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
};

export type LiveListener = {
  readonly part: string;
  readonly locality: Locality;
  readonly realMicrophone: boolean;
  start(handlers: ListenerHandlers): void;
  /** Synchronous: the microphone closes now. */
  stop(): void;
};

export type LiveSpeaker = {
  readonly part: string;
  readonly locality: Locality;
  speak(text: string): Promise<SpeakOutcome>;
  /** Cuts the current sentence now. */
  cancel(): void;
};

export type ThinkResult =
  | { ok: true; say: string; work: { project: string; jobs: Array<{ agent: string; kind: string; action: string; source: string | null; announce: 'never' | 'on_failure' }> } | null }
  | { ok: false; code: string };

export type LiveThinker = {
  readonly part: string;
  readonly locality: Locality;
  think(callId: string, turnId: string, text: string): Promise<ThinkResult>;
};

export type ChainParts = { listener: LiveListener; thinker: LiveThinker; speaker: LiveSpeaker };

/** The worst locality of the parts: one part that may leave the machine makes the chain so. */
export function chainLocality(parts: ChainParts): Locality {
  const all = [parts.listener.locality, parts.thinker.locality, parts.speaker.locality];
  if (all.includes('remote')) return 'remote';
  if (all.includes('unknown')) return 'unknown';
  return 'local';
}

export function chainDeclaration(parts: ChainParts): EngineDeclaration {
  return { id: 'chain', parts: { stt: parts.listener.part, dialogue: parts.thinker.part, tts: parts.speaker.part } };
}

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}`;
}

/**
 * `failLine` phrases, in the interface's language, what Timon says when the
 * thinker gives no answer: the call goes on, nothing was started.
 */
export function chainEngine(parts: ChainParts, failLine: (code: string) => string): LiveEngine {
  const { listener, thinker, speaker } = parts;
  let events: EngineEvents | null = null;
  let callId = '';
  let speaking = false;
  let thinking = false;
  let waiting: { turnId: string; text: string } | null = null;

  function setSpeaking(on: boolean): void {
    if (speaking === on) return;
    speaking = on;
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

  async function answer(turnId: string, text: string): Promise<void> {
    thinking = true;
    const mine = events;
    try {
      const result = await thinker.think(callId, turnId, text);
      if (!events || events !== mine) return;
      if (!result.ok) {
        const line = failLine(result.code);
        events.turn({ turnId: nextId('a'), role: 'assistant', text: line });
        void voice(line);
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
      if (next && events === mine) void answer(next.turnId, next.text);
    }
  }

  function heard(text: string): void {
    if (!events) return;
    const words = text.trim();
    if (!words) return;
    // Speaking over Timon cuts it.
    cut();
    const turnId = nextId('u');
    events.turn({ turnId, role: 'user', text: words });
    if (thinking) { waiting = { turnId, text: words }; return; }
    void answer(turnId, words);
  }

  return {
    id: 'chain',
    capabilities: { realMicrophone: listener.realMicrophone, bargeIn: true, local: chainLocality(parts) === 'local' },
    async start(handlers, call) {
      events = handlers;
      callId = call.callId;
      listener.start({
        partial: (text) => {
          if (!events) return;
          if (text.trim()) cut();
          events.userSpeaking(text.trim() !== '', text);
        },
        final: (text) => {
          events?.userSpeaking(false, '');
          heard(text);
        },
        failed: (code) => {
          events?.microphoneLost?.();
          events?.turn({ turnId: nextId('a'), role: 'assistant', text: failLine(`listener:${code}`) });
        },
      });
    },
    stop() {
      // Capture and sound end now; an answer still being thought about is dropped.
      listener.stop();
      speaker.cancel();
      epoch += 1;
      events = null;
      waiting = null;
      speaking = false;
    },
    hear: heard,
    speak: voice,
    interrupt: cut,
  };
}
