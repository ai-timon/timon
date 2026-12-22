import type { SpokenPiece } from './speech-tts-text.js';
import { ttsOutputSchema, type TtsInit, type TtsInput } from './speech-tts-protocol.js';

/**
 * Main-process side of the local voice: owns its utility process, and hands
 * it one piece of the answer at a time. A cut answer therefore costs at most
 * the piece being computed; nothing after it is ever synthesized.
 */

/** The slice of Electron's `UtilityProcess` used here; a fake in tests. */
export interface TtsPort {
  postMessage(message: TtsInput): void;
  on(event: 'message', listener: (message: unknown) => void): this;
  on(event: 'exit', listener: (code: number) => void): this;
  kill(): boolean;
}

export type UtteranceFailure = 'init-failed' | 'engine-crashed' | 'synthesis-failed' | 'replaced';

export type UtteranceEvent =
  | { type: 'audio'; utteranceId: string; index: number; samples: Float32Array; sampleRate: number; last: boolean }
  /** Nothing more comes for this utterance. */
  | { type: 'failed'; utteranceId: string; code: UtteranceFailure };

export type Utterance = {
  utteranceId: string;
  pieces: readonly SpokenPiece[];
  language: string;
  speaker: number;
  emit: (event: UtteranceEvent) => void;
};

export type TtsHostOptions = {
  spawn: (init: TtsInit) => TtsPort;
  initTimeoutMs?: number;
  /** A piece that takes longer than this is a stuck engine. */
  pieceTimeoutMs?: number;
  /** The process is ended after this long without a word to say. */
  idleMs?: number;
  log?: (message: string) => void;
};

type Worker = { port: TtsPort; key: string; alive: boolean; ready: Promise<boolean> };
type Current = Utterance & { next: number; timer: NodeJS.Timeout | undefined };

export class TtsHost {
  private readonly options: Required<TtsHostOptions>;
  private worker: Worker | null = null;
  private current: Current | null = null;
  private idleTimer: NodeJS.Timeout | undefined;

  constructor(options: TtsHostOptions) {
    this.options = {
      initTimeoutMs: 60_000,
      pieceTimeoutMs: 30_000,
      idleMs: 10 * 60_000,
      log: (message) => console.warn(message),
      ...options,
    };
  }

  /** Loads the voice before the first word; false when it cannot be. */
  async warm(init: TtsInit): Promise<boolean> {
    const worker = this.ensure(init);
    this.rest();
    return worker.ready;
  }

  /** Starts saying `utterance`, in place of the one under way. Its audio comes through `emit`. */
  say(init: TtsInit, utterance: Utterance): void {
    this.end('replaced');
    clearTimeout(this.idleTimer);
    const current: Current = { ...utterance, next: 0, timer: undefined };
    this.current = current;
    const worker = this.ensure(init);
    void worker.ready.then((ready) => {
      if (this.current !== current) return;
      if (ready) this.post(worker, current);
      else this.end('init-failed');
    });
  }

  /** Drops the rest of the utterance; no event follows. */
  cancel(utteranceId: string): void {
    if (this.current?.utteranceId !== utteranceId) return;
    clearTimeout(this.current.timer);
    this.current = null;
    this.rest();
  }

  /** Ends the process now: the app quits, or the voice is about to be deleted. */
  shutdown(): void {
    clearTimeout(this.idleTimer);
    this.end('engine-crashed');
    this.kill();
  }

  private rest(): void {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => { if (!this.current) this.kill(); }, this.options.idleMs);
    this.idleTimer.unref?.();
  }

  private end(code: UtteranceFailure): void {
    const current = this.current;
    if (!current) return;
    clearTimeout(current.timer);
    this.current = null;
    current.emit({ type: 'failed', utteranceId: current.utteranceId, code });
    this.rest();
  }

  private post(worker: Worker, current: Current): void {
    const piece = current.pieces[current.next];
    if (!piece) return;
    clearTimeout(current.timer);
    current.timer = setTimeout(() => {
      this.options.log(`[speech] the voice did not say a piece within ${this.options.pieceTimeoutMs} ms`);
      this.kill();
      this.end('engine-crashed');
    }, this.options.pieceTimeoutMs);
    worker.port.postMessage({
      type: 'synth', id: current.utteranceId, index: current.next, ...piece, language: current.language, speaker: current.speaker,
    });
  }

  private kill(): void {
    const worker = this.worker;
    this.worker = null;
    if (worker?.alive) {
      worker.alive = false;
      worker.port.kill();
    }
  }

  private ensure(init: TtsInit): Worker {
    const key = JSON.stringify(init);
    if (this.worker?.alive && this.worker.key === key) return this.worker;
    this.kill();
    return this.launch(init, key);
  }

  private launch(init: TtsInit, key: string): Worker {
    const port = this.options.spawn(init);
    let settle: (ready: boolean) => void = () => undefined;
    const worker: Worker = { port, key, alive: true, ready: new Promise((resolve) => { settle = resolve; }) };
    this.worker = worker;
    const failed = (reason: string): void => {
      this.options.log(`[speech] the voice could not start: ${reason}`);
      // Settled first: whoever waits for this process hears "it failed to start".
      settle(false);
      if (this.worker === worker) this.kill();
    };
    const timer = setTimeout(() => failed('it took too long to load'), this.options.initTimeoutMs);

    port.on('message', (raw) => {
      if (!worker.alive) return;
      const parsed = ttsOutputSchema.safeParse(raw);
      if (!parsed.success) return;
      const message = parsed.data;
      if (message.type === 'ready') { clearTimeout(timer); settle(true); return; }
      if (message.type === 'init-failed') { clearTimeout(timer); failed(message.message); return; }
      const current = this.current;
      // The piece of an answer cut meanwhile.
      if (!current || message.id !== current.utteranceId || message.index !== current.next) return;
      if (message.type === 'failed') {
        this.options.log(`[speech] the voice could not say a piece: ${message.message}`);
        this.end('synthesis-failed');
        return;
      }
      clearTimeout(current.timer);
      current.next += 1;
      const last = current.next >= current.pieces.length;
      // The next piece starts before this one is handed over: the engine never waits for the window.
      if (last) { this.current = null; this.rest(); } else this.post(worker, current);
      current.emit({
        type: 'audio', utteranceId: current.utteranceId, index: message.index, samples: message.samples, sampleRate: message.sampleRate, last,
      });
    });

    port.on('exit', (code) => {
      clearTimeout(timer);
      // Ended on purpose: the utterance under way belongs to the process that replaced it.
      const unexpected = worker.alive;
      worker.alive = false;
      settle(false);
      if (this.worker === worker) this.worker = null;
      if (!unexpected) return;
      this.options.log(`[speech] the voice process exited with code ${code}`);
      this.end('engine-crashed');
    });
    port.postMessage(init);
    return worker;
  }
}
