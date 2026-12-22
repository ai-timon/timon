/**
 * The contract every voice engine of Timon Live fulfils, and the simulated
 * engine that lets the whole spoken path be tried with no microphone, no key
 * and no network.
 *
 * An engine only carries words: it hears the person, says what it is given,
 * and may PROPOSE work in a structured form tied to the finalized turn that
 * asked for it. It never starts anything: the session hands proposals to the
 * server, which decides. The chain (dictation, dialogue model, synthesis) and
 * any provider's native live voice implement the same contract, and are
 * picked by the rule of `registry.ts`.
 */

export type EngineTurn = { turnId: string; role: 'user' | 'assistant'; text: string };

export type ProposedJob = {
  key: string;
  agent: string;
  kind: string;
  action: string;
  source?: string | null;
  announce: 'never' | 'on_failure';
};

export type EngineProposal = { proposalKey: string; turnId: string; project: string; jobs: ProposedJob[] };

export type EngineEvents = {
  /** A finalized turn, the person's or the engine's own words. */
  turn: (turn: EngineTurn) => void;
  /** Work the dialogue asked for, tied to the turn that asked. */
  proposal: (proposal: EngineProposal) => void;
  /** The person is talking (partial words, or the engine's voice activity). */
  userSpeaking: (on: boolean, partial: string) => void;
  /** The engine's voice is playing. */
  speaking: (on: boolean) => void;
  /** The microphone closed on its own (refused, engine gone): the call goes on in writing. */
  microphoneLost?: () => void;
  /** Timon waits in silence for its name (`true`), or was called back (`false`). */
  standby?: (on: boolean) => void;
  /** The person's turns that were not meant for Timon: erased from the thread. */
  forget?: (turnId: string) => void;
};

/** What the engine can actually do, shown as such rather than assumed. */
export type EngineCapabilities = {
  realMicrophone: boolean;
  /** The person can cut the engine's voice by speaking over it. */
  bargeIn: boolean;
  /** Every part runs on this machine. */
  local: boolean;
  /** The sound goes from this window to a provider without passing by the daemon: a call the daemon no longer knows must close here. */
  direct?: boolean;
};

export type SpeakOutcome = 'done' | 'interrupted' | 'stopped';

export type LiveEngine = {
  /** The id it registered under (`registry.ts`). */
  readonly id: string;
  readonly capabilities: EngineCapabilities;
  start(events: EngineEvents, call: { callId: string }): Promise<void>;
  /** Hang-up: capture and output stop now, synchronously. */
  stop(): void;
  /** The person's words, typed or injected: the written fallback of a call. */
  hear(text: string): void;
  /** Says a text; resolves when the voice is done or was cut. */
  speak(text: string): Promise<SpeakOutcome>;
  /** Cuts the voice now; the call stays open. */
  interrupt(): void;
  /** Ends a standby at the person's gesture (a button), as its name would. */
  wake?(): void;
};

export type Timers = {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
};

/** The demonstration's fixed facts: what the scripted dialogue proposes. */
export type DemoScript = {
  project: string;
  testsAgent: string;
  docsAgent: string;
  report: string;
  guide: string;
  /** The sentences the dialogue recognises, in the interface's language. */
  request: string;
  followUp: string;
  ambiguousStop: string;
  /** What the dialogue answers. */
  replies: { followUp: string; ambiguousStop: string; unknown: string };
  /** The two jobs' instructions, in the interface's language. */
  actions: { tests: string; docs: string };
};

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}`;
}

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * The simulated engine. It never opens the microphone: the person's words
 * come from the keyboard or the scripted demonstration. Its "voice" is the
 * text shown as spoken for a time proportional to its length. Its dialogue
 * recognises the demonstration's sentences only, and proposes the
 * demonstration's two jobs for the first one.
 */
export function simulatedEngine(script: DemoScript, timers: Timers, msPerChar = 45): LiveEngine {
  let events: EngineEvents | null = null;
  let voice: { handle: unknown; resolve: (o: SpeakOutcome) => void } | null = null;

  function endVoice(outcome: SpeakOutcome): void {
    if (!voice) return;
    timers.clearTimeout(voice.handle);
    const { resolve } = voice;
    voice = null;
    events?.speaking(false);
    resolve(outcome);
  }

  function reply(text: string): void {
    events?.turn({ turnId: nextId('a'), role: 'assistant', text });
  }

  return {
    id: 'simulation',
    capabilities: { realMicrophone: false, bargeIn: true, local: true },
    async start(handlers) { events = handlers; },
    stop() {
      endVoice('stopped');
      events = null;
    },
    hear(text) {
      if (!events) return;
      // Speaking over the voice cuts it, as a real engine with barge-in does.
      endVoice('interrupted');
      const turnId = nextId('u');
      events.turn({ turnId, role: 'user', text });
      if (same(text, script.request)) {
        events.proposal({
          proposalKey: nextId('p'),
          turnId,
          project: script.project,
          jobs: [
            { key: 'tests', agent: script.testsAgent, kind: 'test-report', action: script.actions.tests, source: script.report, announce: 'on_failure' },
            { key: 'docs', agent: script.docsAgent, kind: 'doc-review', action: script.actions.docs, source: script.guide, announce: 'never' },
          ],
        });
      } else if (same(text, script.followUp)) {
        reply(script.replies.followUp);
      } else if (same(text, script.ambiguousStop)) {
        reply(script.replies.ambiguousStop);
      } else {
        reply(script.replies.unknown);
      }
    },
    speak(text) {
      if (!events) return Promise.resolve('stopped');
      endVoice('interrupted');
      events.speaking(true);
      return new Promise<SpeakOutcome>((resolve) => {
        const handle = timers.setTimeout(() => endVoice('done'), Math.min(8_000, 600 + text.length * msPerChar));
        voice = { handle, resolve };
      });
    },
    interrupt() { endVoice('interrupted'); },
  };
}
