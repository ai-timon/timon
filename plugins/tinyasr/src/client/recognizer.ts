/** The page's side of the worker: started with one language's files, then one dictation at a time. */
import type { Language } from '../assets.js';
import { transcriptOf, type Transcript } from './transcript.js';
import { WORKER_SOURCE } from './worker-source.js';

/** The worker and its ~120 MB go once nobody has dictated for this long. */
const IDLE_MS = 5 * 60_000;

export type RunHandlers = {
  onTranscript(transcript: Transcript): void;
  /** The recognizer is gone; nothing follows. */
  onCrash(message: string): void;
};

export type Run = {
  feed(pcm: Float32Array): void;
  /** Resolves once the last words were handed over, or the recognizer is gone. */
  stop(): Promise<void>;
  cancel(): void;
};

type Reply =
  | { type: 'loaded' }
  | { type: 'started'; id: number }
  | { type: 'events'; id: number; events: unknown }
  | { type: 'finished'; id: number; events: unknown }
  | { type: 'failed'; message: string };

type Active = RunHandlers & { id: number; started: () => void; failed: (error: Error) => void; finished: (() => void) | null };

/** What a browser needs besides WebAssembly's vector instructions, which every one that has these has too. */
export function supported(): boolean {
  return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof DecompressionStream !== 'undefined';
}

function concat(chunks: readonly Float32Array[]): Float32Array {
  const all = new Float32Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) { all.set(chunk, at); at += chunk.length; }
  return all;
}

class LoadedWorker {
  private readonly worker: Worker;
  private readonly url: string;
  private active: Active | null = null;
  private runs = 0;
  private ready: { resolve: () => void; reject: (error: Error) => void } | null = null;
  gone = false;

  constructor(readonly language: Language) {
    this.url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
    this.worker = new Worker(this.url);
    this.worker.onmessage = (message: MessageEvent<Reply>) => this.onReply(message.data);
    this.worker.onerror = (event) => this.crash(event.message || 'the worker stopped');
  }

  load(files: { engine: ArrayBuffer; vad: ArrayBuffer; model: ArrayBuffer }): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.gone) { reject(new Error('closed')); return; }
      this.ready = { resolve, reject };
      this.worker.postMessage({ type: 'load', ...files }, [files.engine, files.vad, files.model]);
    });
  }

  start(handlers: RunHandlers): Promise<Run> {
    const id = this.runs += 1;
    // A slow computer falls behind: what is said meanwhile waits here, and
    // goes in one piece when the worker is free again.
    let waiting: Float32Array[] = [];
    let busy = false;
    let stopping = false;
    const send = () => {
      if (this.gone || this.active?.id !== id || busy) return;
      if (waiting.length > 0) {
        const pcm = concat(waiting);
        waiting = [];
        busy = true;
        this.worker.postMessage({ type: 'feed', id, pcm }, [pcm.buffer]);
      } else if (stopping) {
        busy = true;
        this.worker.postMessage({ type: 'stop', id });
      }
    };
    const run: Run = {
      feed: (pcm) => {
        if (stopping) return;
        waiting.push(pcm);
        send();
      },
      stop: () => new Promise((resolve) => {
        const { active } = this;
        if (this.gone || active?.id !== id) { resolve(); return; }
        active.finished = resolve;
        stopping = true;
        send();
      }),
      cancel: () => {
        waiting = [];
        if (this.gone || this.active?.id !== id) return;
        this.active.finished?.();
        this.active = null;
        this.worker.postMessage({ type: 'cancel' });
      },
    };
    return new Promise((resolve, reject) => {
      if (this.gone) { reject(new Error('closed')); return; }
      this.active = {
        id, finished: null, onCrash: handlers.onCrash, started: () => resolve(run), failed: reject,
        onTranscript: (transcript) => {
          handlers.onTranscript(transcript);
          busy = false;
          send();
        },
      };
      this.worker.postMessage({ type: 'start', id, language: this.language });
    });
  }

  close(): void {
    if (this.gone) return;
    this.gone = true;
    this.worker.terminate();
    // WebKit still reads it after the constructor returned: kept for the worker's life.
    URL.revokeObjectURL(this.url);
    this.ready?.reject(new Error('closed'));
    this.active?.failed(new Error('closed'));
    this.active?.finished?.();
    this.active = null;
  }

  private crash(message: string): void {
    const { active, ready } = this;
    ready?.reject(new Error(message));
    active?.failed(new Error(message));
    active?.onCrash(message);
    this.close();
  }

  private onReply(reply: Reply): void {
    if (this.gone) return;
    switch (reply.type) {
      case 'loaded':
        this.ready?.resolve();
        this.ready = null;
        return;
      case 'failed':
        this.crash(reply.message);
        return;
      default:
    }
    const { active } = this;
    // An answer to a dictation that was cancelled meanwhile.
    if (active?.id !== reply.id) return;
    if (reply.type === 'started') active.started();
    else {
      // The last words before the end is told: a final after it would be lost.
      if (reply.type === 'finished') this.active = null;
      active.onTranscript(transcriptOf(reply.events));
      if (reply.type === 'finished') active.finished?.();
    }
  }
}

/** Keeps the worker of the last language between two dictations; another language takes its place. */
export function createRecognizer(read: (name: 'engine' | 'vad' | Language) => Promise<ArrayBuffer>) {
  let current: LoadedWorker | null = null;
  let loading: Promise<LoadedWorker> | null = null;
  let idle: ReturnType<typeof setTimeout> | undefined;

  function rest(): void {
    clearTimeout(idle);
    idle = setTimeout(close, IDLE_MS);
  }

  function close(): void {
    clearTimeout(idle);
    current?.close();
    current = null;
    loading = null;
  }

  async function loaded(language: Language): Promise<LoadedWorker> {
    if (current && !current.gone && current.language === language && loading) return loading;
    close();
    const worker = new LoadedWorker(language);
    current = worker;
    loading = (async () => {
      try {
        const [engine, vad, model] = await Promise.all([read('engine'), read('vad'), read(language)]);
        await worker.load({ engine, vad, model });
        return worker;
      } catch (error) {
        worker.close();
        throw error;
      }
    })();
    return loading;
  }

  return {
    async start(language: Language, handlers: RunHandlers): Promise<Run> {
      clearTimeout(idle);
      try {
        return await (await loaded(language)).start(handlers);
      } finally {
        rest();
      }
    },
    /** Called when a dictation ends: the countdown starts from there. */
    rest,
    /** Holds the worker for the time of a dictation. */
    hold: (): void => { clearTimeout(idle); },
    close,
  };
}

export type Recognizer = ReturnType<typeof createRecognizer>;
