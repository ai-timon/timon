import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { IpcMainLike, SenderEvent, EngineAvailability } from './speech-ipc.js';
import { DICTATION_SAMPLE_RATE, MAX_FEED_SAMPLES } from './speech-protocol.js';
import { KEYWORDS_FILE, type WakeModel, type WakeState } from './speech-wake.js';
import { wakeOutputSchema, type WakeInit, type WakeInput } from './speech-wake-session.js';

/**
 * The Live wake-word detector over IPC (`window.timonDesktop.speech.wake`).
 * Same sender checks as the dictation channels; the renderer names nothing
 * but its own listening id: the model, its folder and its keywords are this
 * process's choice.
 */

export const WAKE_CHANNELS = {
  state: 'timon:speech-wake-state',
  download: 'timon:speech-wake-download',
  start: 'timon:speech-wake-start',
  feed: 'timon:speech-wake-feed',
  stop: 'timon:speech-wake-stop',
  /** Main → renderer: `WakeEvent`. */
  event: 'timon:speech-wake-event',
} as const;

export type WakeEvent =
  | { type: 'heard'; listenId: string }
  /** The detector stopped on its own (crash): the call goes on with the name in the dictation. */
  | { type: 'ended'; listenId: string }
  | { type: 'model-state'; state: WakeState };

export type WakeStartResult =
  | { ok: true; listenId: string }
  | { ok: false; code: 'engine-unavailable' | 'model-missing' | 'init-failed' | 'engine-crashed'; message: string };

export type WakeOverview = { engine: EngineAvailability; model: WakeState; listening: boolean };

const listenId = z.string().uuid();
export const wakeFeedSchema = z.object({
  listenId,
  samples: z.custom<Float32Array>((value) => value instanceof Float32Array && value.length > 0 && value.length <= MAX_FEED_SAMPLES),
  sampleRate: z.literal(DICTATION_SAMPLE_RATE),
}).strict();
export const wakeStopSchema = z.object({ listenId }).strict();
/** `auto` or a BCP 47 tag whose primary language is read (`fr`, `fr-FR`). */
export const wakeLanguageSchema = z.object({
  language: z.string().max(35).regex(/^(auto|[A-Za-z]{2,3}([-_][A-Za-z0-9]{1,8})*)$/),
}).strict().optional();

/** The slice of Electron's `UtilityProcess` used here; a fake in tests. */
export interface WakePort {
  postMessage(message: WakeInput): void;
  on(event: 'message', listener: (message: unknown) => void): this;
  on(event: 'exit', listener: (code: number) => void): this;
  kill(): boolean;
}

/** The slice of `WakeModelStore` used here. */
export interface WakeStore {
  readonly model: WakeModel;
  state(): Promise<WakeState>;
  ready(): Promise<{ dir: string; model: WakeModel } | null>;
  download(): Promise<WakeState>;
}

export type WakeControllerOptions = {
  /** The store of the model for a person speaking `language` (`wakeModelFor`). */
  storeFor: (language: string | null) => WakeStore;
  spawn: (init: WakeInit) => WakePort;
  availability: () => EngineAvailability;
  addonDir: () => string | null;
  emit: (event: WakeEvent) => void;
  initTimeoutMs?: number;
  /** The process is ended after this long without a listening: standby comes and goes in a call. */
  idleMs?: number;
  log?: (message: string) => void;
};

const UNAVAILABLE = 'The wake-word detector is not available on this computer.';

export function wakeInit(model: WakeModel, dir: string, addonDir: string): WakeInit {
  const path = (role: 'encoder' | 'decoder' | 'joiner' | 'tokens'): string => model.files.find((file) => file.role === role)?.path ?? '';
  return {
    type: 'init',
    addonDir,
    modelDir: dir,
    files: { encoder: path('encoder'), decoder: path('decoder'), joiner: path('joiner'), tokens: path('tokens'), keywords: KEYWORDS_FILE },
    threshold: model.threshold,
    sampleRate: DICTATION_SAMPLE_RATE,
    // A 3 MB model: one thread is plenty, the dictation keeps the others.
    numThreads: 1,
  };
}

/** `key`: the model folder it loaded; another model needs another process. */
type Process = { port: WakePort; alive: boolean; ready: Promise<void>; key: string };

export class WakeController {
  private readonly options: WakeControllerOptions;
  private process: Process | null = null;
  private listening: string | null = null;
  private idleTimer: NodeJS.Timeout | undefined;

  constructor(options: WakeControllerOptions) {
    this.options = options;
  }

  private log(message: string): void {
    (this.options.log ?? ((line: string) => console.warn(line)))(message);
  }

  async state(language: string | null = null): Promise<WakeOverview> {
    return { engine: this.options.availability(), model: await this.options.storeFor(language).state(), listening: this.listening !== null };
  }

  download(language: string | null = null): Promise<WakeState> {
    return this.options.storeFor(language).download();
  }

  /** Starts listening for the name in `language`'s model; a listening still open is replaced. */
  async start(language: string | null = null): Promise<WakeStartResult> {
    const addonDir = this.options.availability() === 'available' ? this.options.addonDir() : null;
    if (!addonDir) return { ok: false, code: 'engine-unavailable', message: UNAVAILABLE };
    const ready = await this.options.storeFor(language).ready();
    if (!ready) return { ok: false, code: 'model-missing', message: 'Download the wake-word detector first.' };
    clearTimeout(this.idleTimer);
    if (this.process?.alive && this.process.key !== ready.dir) this.kill();
    const process = this.process?.alive ? this.process : this.launch(wakeInit(ready.model, ready.dir, addonDir));
    try {
      await process.ready;
    } catch (error) {
      this.kill();
      // The listening the old process served (another language's) is over too: its window hears it.
      const orphan = this.listening;
      this.listening = null;
      if (orphan) this.options.emit({ type: 'ended', listenId: orphan });
      return { ok: false, code: (error as { code?: string }).code === 'engine-crashed' ? 'engine-crashed' : 'init-failed', message: 'The wake-word detector could not start.' };
    }
    const id = randomUUID();
    // One listening at a time: the one replaced (another window) is told it ended.
    const replaced = this.listening;
    this.listening = id;
    if (replaced) this.options.emit({ type: 'ended', listenId: replaced });
    process.port.postMessage({ type: 'listen', listenId: id });
    return { ok: true, listenId: id };
  }

  feed(id: string, samples: Float32Array): boolean {
    if (id !== this.listening || !this.process?.alive) return false;
    this.process.port.postMessage({ type: 'feed', listenId: id, samples });
    return true;
  }

  stop(id: string): void {
    if (id !== this.listening) return;
    this.listening = null;
    if (this.process?.alive) this.process.port.postMessage({ type: 'end', listenId: id });
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => { if (!this.listening) this.kill(); }, this.options.idleMs ?? 2 * 60_000);
    this.idleTimer.unref?.();
  }

  dispose(): void {
    clearTimeout(this.idleTimer);
    this.listening = null;
    this.kill();
  }

  private kill(): void {
    const process = this.process;
    this.process = null;
    if (process?.alive) {
      process.alive = false;
      process.port.kill();
    }
  }

  private launch(init: WakeInit): Process {
    const port = this.options.spawn(init);
    let settle: { resolve: () => void; reject: (error: Error) => void } | null = null;
    const ready = new Promise<void>((resolve, reject) => { settle = { resolve, reject }; });
    ready.catch(() => undefined);
    const process: Process = { port, alive: true, ready, key: init.modelDir };
    this.process = process;
    const fail = (code: 'init-failed' | 'engine-crashed', message: string): void => {
      settle?.reject(Object.assign(new Error(message), { code }));
      settle = null;
    };
    const timer = setTimeout(() => fail('init-failed', 'The wake-word detector took too long to load.'), this.options.initTimeoutMs ?? 30_000);
    port.on('message', (raw) => {
      const parsed = wakeOutputSchema.safeParse(raw);
      if (!parsed.success) return;
      const message = parsed.data;
      switch (message.type) {
        case 'ready':
          clearTimeout(timer);
          settle?.resolve();
          settle = null;
          return;
        case 'init-failed':
          clearTimeout(timer);
          this.log(`[speech] the wake-word detector could not load its model: ${message.message}`);
          fail('init-failed', 'The wake-word detector could not load its model.');
          return;
        case 'heard':
          if (message.listenId === this.listening) this.options.emit({ type: 'heard', listenId: message.listenId });
          return;
        case 'error':
          this.log('[speech] the wake-word detector failed on a chunk');
          return;
      }
    });
    port.on('exit', (code) => {
      clearTimeout(timer);
      // A process stopped on purpose (another model, idle, dispose) says nothing:
      // the listening open now belongs to the process that replaced it.
      const current = this.process === process && process.alive;
      process.alive = false;
      if (this.process === process) this.process = null;
      fail('engine-crashed', `The wake-word detector exited (code ${code}) while loading.`);
      const id = current ? this.listening : null;
      if (id) {
        this.log(`[speech] the wake-word detector exited with code ${code} while listening`);
        this.listening = null;
        this.options.emit({ type: 'ended', listenId: id });
      }
    });
    port.postMessage(init);
    return process;
  }
}

/**
 * Which window each listening belongs to: its `heard` and `ended` go there, not
 * to the window that started the next one (a second window replaces the first's
 * listening, and the first must hear that it ended).
 */
export class WakeOwners<T> {
  private readonly owners = new Map<string, T>();

  opened(listenId: string, owner: T | null): void {
    if (owner) this.owners.set(listenId, owner);
  }

  closed(listenId: unknown): void {
    if (typeof listenId === 'string') this.owners.delete(listenId);
  }

  /** The window an event goes to; the model's state goes to `fallback`, and `ended` forgets its listening. */
  route(event: WakeEvent, fallback: T | null): T | null {
    if (event.type === 'model-state') return fallback;
    const owner = this.owners.get(event.listenId) ?? null;
    if (event.type === 'ended') this.owners.delete(event.listenId);
    return owner;
  }
}

/** Same sender check as the dictation channels: the Timon window, main frame, its origin. */
export function registerWakeIpc(ipc: IpcMainLike, isTrusted: (event: SenderEvent) => boolean, controller: () => WakeController): void {
  const guard = (event: SenderEvent): void => {
    if (!isTrusted(event)) throw new Error('The wake-word detector is only available to the Timon window.');
  };
  // These three take only the person's language, which picks the model: never a path or a model id.
  const language = (input: unknown): string | null => wakeLanguageSchema.parse(input)?.language ?? null;
  ipc.handle(WAKE_CHANNELS.state, (event, input) => {
    guard(event);
    return controller().state(language(input));
  });
  ipc.handle(WAKE_CHANNELS.download, (event, input) => {
    guard(event);
    return controller().download(language(input));
  });
  ipc.handle(WAKE_CHANNELS.start, (event, input) => {
    guard(event);
    return controller().start(language(input));
  });
  ipc.on(WAKE_CHANNELS.feed, (event, input) => {
    if (!isTrusted(event)) return;
    const parsed = wakeFeedSchema.safeParse(input);
    if (parsed.success) controller().feed(parsed.data.listenId, parsed.data.samples);
  });
  ipc.handle(WAKE_CHANNELS.stop, (event, input) => {
    guard(event);
    controller().stop(wakeStopSchema.parse(input).listenId);
  });
}
