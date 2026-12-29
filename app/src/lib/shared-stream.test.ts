/**
 * One global stream for every tab of a browser: the worker shipped to the
 * browser (`public/stream-worker.js`) run as is, with the tab side on top.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { announceAccount } from './account-change';

class Source extends EventTarget {
  static CLOSED = 2;
  readyState = 1;
  constructor(readonly url: string, private readonly opened: Source[]) {
    super();
    opened.push(this);
  }
  close() { this.readyState = Source.CLOSED; }
  send(type: string, data: string) { this.dispatchEvent(new MessageEvent(type, { data })); }
}

type Port = { onmessage: ((event: { data: unknown }) => void) | null; postMessage(data: unknown): void; close(): void };

/** A browser: one worker, and as many tabs as ask for it. Delivery is immediate. */
function browser() {
  const sources: Source[] = [];
  const workers: Array<{ name: string }> = [];
  const self: { onconnect?: (event: { ports: Port[] }) => void } = {};
  runInNewContext(readFileSync(new URL('../../public/stream-worker.js', import.meta.url), 'utf8'), {
    self,
    EventSource: class extends Source {
      constructor(url: string) { super(url, sources); }
    },
  });
  const connect = (): Port => {
    const tab: Port = { onmessage: null, postMessage: (data) => end.onmessage?.({ data }), close() {} };
    const end: Port = { onmessage: null, postMessage: (data) => tab.onmessage?.({ data }), close() {} };
    self.onconnect!({ ports: [end] });
    return tab;
  };
  const failures: Array<() => void> = [];
  class FakeSharedWorker {
    onerror: (() => void) | null = null;
    port = connect();
    constructor(_url: string, options: { name: string }) {
      workers.push(options);
      failures.push(() => this.onerror?.());
    }
  }
  const live = () => sources.filter((source) => source.readyState !== Source.CLOSED);
  return { sources, workers, failures, live, FakeSharedWorker };
}

async function withBrowser(run: (env: ReturnType<typeof browser>) => Promise<void>) {
  const env = browser();
  const globals = globalThis as Record<string, unknown>;
  globals.window = {};
  globals.SharedWorker = env.FakeSharedWorker;
  globals.EventSource = class extends Source {
    constructor(url: string) { super(url, env.sources); }
  };
  try {
    await run(env);
  } finally {
    delete globals.window;
    delete globals.SharedWorker;
    delete globals.EventSource;
    announceAccount(null);
  }
}

test('two tabs share one stream, each receiving what it listens to', () => withBrowser(async ({ live, sources, workers }) => {
  const { SharedStream } = await import('./shared-stream');
  const first = new SharedStream(() => {});
  const second = new SharedStream(() => {});
  const seen: string[] = [];
  first.addEventListener('task_done', (e) => seen.push(`first ${(e as MessageEvent).data}`));
  second.addEventListener('task_done', (e) => seen.push(`second ${(e as MessageEvent).data}`));
  second.addEventListener('plugins_changed', () => seen.push('second plugins'));
  assert.equal(sources.length, 1, 'one connection for both');
  assert.equal(workers[0]!.name, workers[1]!.name);
  const [path, query] = sources[0]!.url.split('?');
  assert.equal(path, '/api/ui/stream');
  assert.match(new URLSearchParams(query).get('client')!, /^[A-Za-z0-9._-]{1,64}$/);

  sources[0]!.send('task_done', '1');
  sources[0]!.send('plugins_changed', '{}');
  assert.deepEqual(seen, ['first 1', 'second 1', 'second plugins']);

  first.close();
  assert.equal(live().length, 1, 'the other tab still holds it');
  second.close();
  assert.equal(live().length, 0, 'the last tab gone, the stream goes');
}));

test('a stream the daemon refused is reopened by the next listener, with every type', () => withBrowser(async ({ sources }) => {
  const { SharedStream } = await import('./shared-stream');
  const tab = new SharedStream(() => {});
  let done = 0;
  let lost = 0;
  tab.addEventListener('task_done', () => done++);
  tab.addEventListener('error', () => lost++);
  sources[0]!.close();
  sources[0]!.dispatchEvent(new Event('error'));
  assert.equal(lost, 1);
  tab.addEventListener('license_changed', () => {});
  assert.equal(sources.length, 2);
  sources[1]!.send('task_done', '{}');
  assert.equal(done, 1);
  tab.close();
}));

test('another account signing in reopens the stream, the same one announced again does not', () => withBrowser(async ({ sources, live }) => {
  const { SharedStream } = await import('./shared-stream');
  const tab = new SharedStream(() => {});
  tab.addEventListener('task_done', () => {});
  announceAccount('u1');
  announceAccount('u1');
  assert.equal(sources.length, 1);
  // A page loaded since, signed in as someone else, joins the same worker.
  announceAccount('u2');
  const other = new SharedStream(() => {});
  other.addEventListener('task_done', () => {});
  assert.equal(sources.length, 2);
  assert.equal(live().length, 1);
  tab.close();
  other.close();
}));

test('sseOn holds no stream of its own, unless the worker fails to load', () => withBrowser(async ({ sources, failures, live }) => {
  const { sseOn } = await import('./sse-stream');
  let delivered = 0;
  const stop = sseOn('task_done', () => delivered++);
  assert.equal(sources.length, 1);
  sources[0]!.send('task_done', '{}');
  assert.equal(delivered, 1);

  failures[0]!();
  assert.equal(live().length, 1, "the worker let go, the tab's own stream replaces it");
  assert.match(sources.at(-1)!.url, /\.g$/);
  sources.at(-1)!.send('task_done', '{}');
  assert.equal(delivered, 2);
  stop();
  assert.equal(live().length, 0);
}));
