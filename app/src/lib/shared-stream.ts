/**
 * A tab's end of the global stream shared by every tab of the browser
 * (`public/stream-worker.js`). It offers what `sse-stream.ts` uses of an
 * `EventSource`, so that the singleton there works the same on either.
 */
import { currentAccount, onAccountChange } from './account-change';
import { activeMachineId } from './machines/machine-storage';

const WORKER_URL = '/stream-worker.js';
/** Bumped with the messages: a running worker keeps the code it started with. */
const WORKER_PROTOCOL = 1;
const OPEN = 1;
const CLOSED = 2;

type Message = { type: string; data?: string; lastEventId?: string };

export class SharedStream extends EventTarget {
  readyState: number = OPEN;
  private readonly port: MessagePort;
  private readonly types = new Set<string>();
  private readonly release: Array<() => void> = [];

  /** Throws where the browser refuses the worker; `onBroken` when its script
   *  fails to load, which is only known later. */
  constructor(onBroken: () => void) {
    super();
    // One worker per machine: the daemon behind the stream is the one the page
    // was rendered for, and switching machines reloads this tab alone.
    const worker = new SharedWorker(WORKER_URL, { name: `timon-stream-${WORKER_PROTOCOL}:${activeMachineId()}` });
    worker.onerror = () => onBroken();
    this.port = worker.port;
    this.port.onmessage = ({ data }: MessageEvent<Message>) => {
      this.dispatchEvent(data.data === undefined
        ? new Event(data.type)
        : new MessageEvent(data.type, { data: data.data, lastEventId: data.lastEventId }));
    };
    const owner = currentAccount();
    if (owner !== null) this.port.postMessage({ kind: 'account', owner });
    this.release.push(onAccountChange((next) => this.port.postMessage({ kind: 'account', owner: next })));
    // A closed tab leaves no trace in the worker unless it says so; one restored
    // from the back-forward cache asks again for what it listens to.
    const leave = () => this.port.postMessage({ kind: 'bye' });
    const back = (event: PageTransitionEvent) => {
      if (event.persisted) for (const type of this.types) this.port.postMessage({ kind: 'listen', type });
    };
    window.addEventListener?.('pagehide', leave);
    window.addEventListener?.('pageshow', back);
    this.release.push(() => {
      window.removeEventListener?.('pagehide', leave);
      window.removeEventListener?.('pageshow', back);
    });
  }

  override addEventListener(
    type: string, listener: EventListenerOrEventListenerObject | null, options?: AddEventListenerOptions | boolean,
  ): void {
    super.addEventListener(type, listener, options);
    this.types.add(type);
    // Said on every listener: it is what reopens a stream the daemon refused.
    this.port.postMessage({ kind: 'listen', type });
  }

  close(): void {
    if (this.readyState === CLOSED) return;
    this.readyState = CLOSED;
    for (const release of this.release) release();
    this.port.postMessage({ kind: 'bye' });
    this.port.close();
  }
}
