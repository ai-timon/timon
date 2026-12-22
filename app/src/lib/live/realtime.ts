/**
 * The real-time engine: one speech model at a provider hears the person and
 * answers with its own voice. The sound goes straight between this window and
 * the provider; the daemon only trades the session offer.
 *
 * Timon keeps three things to itself. Work: what the model hands over goes
 * through the dialogue step, and the server decides. Silence: the person
 * speaking over Timon mutes it here at once, without waiting for the provider
 * to notice. And the thread: both sides' words are recorded turn by turn.
 */
import type { EngineEvents, LiveEngine, SpeakOutcome } from './engine';
import { bareStop, type LiveThinker } from './chain';
import { bargeIn } from './parts';
import type { LiveFetch } from './session';

export const REALTIME_ENGINE_ID = 'chatgpt-voice';

export type WireHandlers = {
  event: (event: Record<string, unknown>) => void;
  /** The microphone's level. */
  level: (at: number, level: number) => void;
  /** The connection ended without being asked to. */
  lost: () => void;
};

/** What carries the call's sound and events. */
export type RealtimeWire = {
  open(callId: string, handlers: WireHandlers): Promise<void>;
  /** Silences the provider's voice here, or lets it be heard again. */
  mute(on: boolean): void;
  send(callId: string, kind: 'speech' | 'user', text: string): Promise<boolean>;
  close(): void;
};

/** A text handed to the voice that it never says: not waited for longer. */
const SPEAK_DEADLINE_MS = 30_000;
/** How long the end of a turn may follow the hand-over it asked for. */
const TURN_END_MS = 2_500;

const record = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' ? v as Record<string, unknown> : {});
const turnIdOf = (v: unknown, fallback: string): string => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v) ? v : fallback);

const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** Whether the voice said this text: it may rephrase a little, so half of its longer words are enough. */
export function sameWords(asked: string, said: string): boolean {
  // Scripts written without spaces are compared by pairs of characters.
  const words = (s: string): string[] => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).flatMap((run) => (
    UNSPACED.test(run) ? Array.from(run).slice(1).map((c, at) => `${Array.from(run)[at]}${c}`) : run.length >= 4 ? [run] : []));
  const wanted = new Set(words(asked));
  if (wanted.size === 0) return said.trim().length > 0;
  const heard = new Set(words(said));
  return [...wanted].filter((w) => heard.has(w)).length * 2 >= wanted.size;
}

export function realtimeEngine(deps: {
  wire: RealtimeWire;
  thinker: Pick<LiveThinker, 'think'> | null;
  /** What Timon writes when the voice is not there (`failed`, `lost`), or when nobody can record the work (`no-dialogue`). */
  notice: (why: 'failed' | 'lost' | 'no-dialogue' | 'no-answer') => string;
  /** What Timon asks after a bare "stop". */
  askStop?: () => string;
  now?: () => number;
  turnEndMs?: number;
}): LiveEngine {
  const now = deps.now ?? (() => Date.now());
  const barge = bargeIn();
  let events: EngineEvents | null = null;
  let callId = '';
  let seq = 0;
  let stopped = false;
  let heard = '';
  let talking = false;
  /** The person cut the voice: silent until Timon answers what they said. */
  let muted = false;
  let answeredSince = false;
  /** The person only said "stop": the model's next turn goes on with its old idea, then Timon asks. */
  let stopAsked = false;
  /** The turn under way began while silenced: nobody hears it. */
  let unheard = false;
  /** The voice is gone: the call goes on in writing. */
  let written = false;
  let saying: { text: string; resolve: (o: SpeakOutcome) => void; timer: ReturnType<typeof setTimeout>; begun: boolean } | null = null;
  /** The last request handed over for each turn, until the turn ends (the model may refine it). */
  const handed = new Map<string, { text: string; timer: ReturnType<typeof setTimeout> }>();
  const done = new Set<string>();
  const asked = new Set<string>();
  const id = (prefix: string): string => { seq += 1; return `${prefix}${now().toString(36)}${seq.toString(36)}`; };

  function settle(outcome: SpeakOutcome): void {
    if (!saying) return;
    clearTimeout(saying.timer);
    const { resolve } = saying;
    saying = null;
    resolve(outcome);
  }

  function voice(on: boolean): void {
    if (talking === on) return;
    talking = on;
    barge.timonSpeaking(on, now());
    events?.speaking(on);
  }

  function cut(): void {
    if (!talking || muted) return;
    muted = true;
    answeredSince = false;
    deps.wire.mute(true);
    voice(false);
    if (saying?.begun) settle('interrupted');
  }

  /** Says a text aloud, or writes it once the voice is gone. */
  function tell(text: string): void {
    if (written) events?.turn({ turnId: id('a'), role: 'assistant', text });
    else void speak(text).then((outcome) => { if (outcome !== 'interrupted' && !stopped) events?.turn({ turnId: id('a'), role: 'assistant', text }); });
  }

  async function handOver(turnId: string, text: string): Promise<void> {
    if (!deps.thinker) { tell(deps.notice('no-dialogue')); return; }
    const reply = await deps.thinker.think(callId, turnId, text, { mustAnswer: true });
    if (stopped) return;
    if (!reply.ok) { tell(deps.notice(reply.code === 'live_dialogue_unavailable' ? 'no-dialogue' : 'no-answer')); return; }
    // The session says itself whether the work was recorded.
    if (reply.work) events?.proposal({ proposalKey: id('p'), turnId, project: reply.work.project, jobs: reply.work.jobs.map((job, at) => ({ ...job, key: `J${at + 1}` })) });
    if (reply.say && (written || !reply.work)) tell(reply.say);
  }

  /** The person's turn is whole: recorded first, then what it asked for. */
  function endOfTurn(turnId: string, text: string): void {
    heard = '';
    events?.userSpeaking(false, '');
    if (done.has(turnId)) return;
    done.add(turnId);
    const request = handed.get(turnId);
    if (request) { clearTimeout(request.timer); handed.delete(turnId); asked.add(turnId); }
    const words = text.trim() || request?.text || '';
    stopAsked = muted && bareStop(words);
    answeredSince = !stopAsked;
    if (!words) return;
    events?.turn({ turnId, role: 'user', text: words });
    if (request && !stopAsked) void handOver(turnId, words);
  }

  function wait(turnId: string, text: string): void {
    const before = handed.get(turnId);
    if (before) clearTimeout(before.timer);
    handed.set(turnId, { text, timer: setTimeout(() => endOfTurn(turnId, text), deps.turnEndMs ?? TURN_END_MS) });
  }

  function onEvent(event: Record<string, unknown>): void {
    if (stopped || written) return;
    const turn = record(event.turn);
    switch (event.type) {
      case 'input_transcript.added': {
        const text = record(event.item).text;
        if (typeof text !== 'string') return;
        heard += text;
        events?.userSpeaking(true, heard.trim());
        // Still talking: a request already handed over may not be whole.
        for (const [turnId, asked] of handed) wait(turnId, asked.text);
        return;
      }
      case 'turn.created':
        if (turn.role !== 'assistant') return;
        // What it goes on saying after a cut, before it has heard the person out, stays silent.
        if (muted && !answeredSince) { unheard = true; return; }
        if (muted) { muted = false; deps.wire.mute(false); }
        if (saying) saying.begun = true;
        voice(true);
        return;
      case 'turn.done': {
        const text = typeof turn.transcript === 'string' ? turn.transcript.trim() : '';
        if (turn.role === 'user') { endOfTurn(turnIdOf(turn.id, id('u')), text); return; }
        if (turn.role !== 'assistant') return;
        if (unheard) {
          unheard = false;
          if (stopAsked) { stopAsked = false; if (deps.askStop) tell(deps.askStop()); }
          return;
        }
        voice(false);
        // A text the session gave is already in the thread, in its own words.
        // Any other turn is the model's own: the text is still to be said.
        if (saying?.begun && sameWords(saying.text, text)) { settle('done'); return; }
        if (saying) saying.begun = false;
        if (text) events?.turn({ turnId: turnIdOf(turn.id, id('a')), role: 'assistant', text });
        return;
      }
      case 'delegation.created': {
        const item = record(event.item);
        const text = Array.isArray(item.content) ? item.content.map((c) => record(c).text).filter((t) => typeof t === 'string').join(' ').trim() : '';
        const turnId = turnIdOf(item.user_bidi_turn_id, id('u'));
        if (!text) return;
        // Handed over again after its turn: already asked for. A turn that ended without a request may still get one.
        if (done.has(turnId)) { if (!asked.has(turnId)) { asked.add(turnId); void handOver(turnId, text); } return; }
        wait(turnId, text);
        return;
      }
      default:
    }
  }

  function lose(why: 'failed' | 'lost'): void {
    if (stopped || written) return;
    written = true;
    voice(false);
    settle('stopped');
    deps.wire.close();
    events?.microphoneLost?.();
    events?.turn({ turnId: id('a'), role: 'assistant', text: deps.notice(why) });
  }

  function speak(text: string): Promise<SpeakOutcome> {
    // Written in the thread by the session: with no voice left, that is all there is.
    if (stopped || written) return Promise.resolve('stopped');
    settle('interrupted');
    // Timon has something to say: a voice cut earlier is heard again, even if the person said nothing since.
    answeredSince = true;
    return new Promise((resolve) => {
      const mine = { resolve, text, begun: false, timer: setTimeout(() => { if (saying === mine) settle('interrupted'); }, SPEAK_DEADLINE_MS) };
      saying = mine;
      void deps.wire.send(callId, 'speech', text).catch(() => false).then((sent) => { if (!sent && saying === mine) settle('stopped'); });
    });
  }

  return {
    id: REALTIME_ENGINE_ID,
    capabilities: { realMicrophone: true, bargeIn: true, local: false, direct: true },
    async start(handlers, call) {
      events = handlers;
      callId = call.callId;
      try {
        await deps.wire.open(callId, {
          event: onEvent,
          level: (at, level) => { if (barge.sample(at, level)) cut(); },
          lost: () => lose('lost'),
        });
      } catch { lose('failed'); }
    },
    stop() {
      if (stopped) return;
      stopped = true;
      for (const { timer } of handed.values()) clearTimeout(timer);
      handed.clear();
      settle('stopped');
      deps.wire.close();
    },
    hear(text) {
      if (stopped) return;
      cut();
      const turnId = id('u');
      events?.turn({ turnId, role: 'user', text });
      if (written) { void handOver(turnId, text); return; }
      stopAsked = false;
      answeredSince = true;
      void deps.wire.send(callId, 'user', text).catch(() => false);
    },
    speak,
    interrupt: cut,
  };
}

const ICE_TIMEOUT_MS = 5_000;

/** The browser's wire: WebRTC to the provider, the offer traded by the daemon. */
export function webrtcWire(fetch: LiveFetch, opts: { lang?: () => string; levels: (stream: MediaStream, onLevel: (at: number, level: number) => void) => () => void }): RealtimeWire {
  let peer: RTCPeerConnection | null = null;
  let mic: MediaStream | null = null;
  let stopLevels: (() => void) | null = null;
  let closed = false;
  const audio = typeof Audio === 'undefined' ? null : new Audio();

  function close(): void {
    closed = true;
    stopLevels?.();
    stopLevels = null;
    for (const track of mic?.getTracks() ?? []) track.stop();
    mic = null;
    peer?.close();
    peer = null;
    if (audio) audio.srcObject = null;
  }

  return {
    async open(callId, handlers) {
      const pc = new RTCPeerConnection();
      peer = pc;
      pc.addEventListener('track', (event) => {
        if (!audio || closed) return;
        audio.srcObject = new MediaStream([event.track]);
        void audio.play().catch(() => { /* the click that opened the call allows it */ });
      });
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      // Hung up while the microphone was being granted: it closes at once.
      if (closed) { for (const track of stream.getTracks()) track.stop(); return; }
      mic = stream;
      for (const track of stream.getAudioTracks()) pc.addTrack(track, stream);
      stopLevels = opts.levels(stream, handlers.level);
      const channel = pc.createDataChannel('oai-events');
      channel.addEventListener('message', ({ data }) => {
        if (closed || typeof data !== 'string') return;
        let event: unknown;
        try { event = JSON.parse(data); } catch { return; }
        handlers.event(record(event));
      });
      channel.addEventListener('close', () => { if (!closed) handlers.lost(); });
      pc.addEventListener('connectionstatechange', () => { if (!closed && pc.connectionState === 'failed') handlers.lost(); });
      await pc.setLocalDescription(await pc.createOffer());
      if (pc.iceGatheringState !== 'complete') {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, ICE_TIMEOUT_MS);
          pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); } });
        });
      }
      if (closed) return;
      const lang = opts.lang?.();
      const res = await fetch(`/calls/${callId}/realtime`, { method: 'POST', body: { sdp: pc.localDescription?.sdp ?? '', ...(lang && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,3}$/.test(lang) ? { lang } : {}) } });
      if (closed) return;
      if (!res.ok || typeof res.body.sdp !== 'string') throw new Error(typeof res.body.code === 'string' ? res.body.code : `http_${res.status}`);
      await pc.setRemoteDescription({ type: 'answer', sdp: res.body.sdp });
    },
    mute(on) { if (audio) audio.muted = on; },
    async send(callId, kind, text) {
      return (await fetch(`/calls/${callId}/realtime/say`, { method: 'POST', body: { kind, text: text.slice(0, 4_000) } })).ok;
    },
    close,
  };
}
