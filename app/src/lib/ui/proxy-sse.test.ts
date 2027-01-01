import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { getEventListeners } from 'node:events';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

(globalThis as unknown as { AsyncLocalStorage: unknown }).AsyncLocalStorage = AsyncLocalStorage;

// A stand-in for the daemon's stream: counts the requests it is still holding.
// `/slow` answers its headers late, `/fast` at once.
let open = 0;
const urls: string[] = [];
const timers = new Set<NodeJS.Timeout>();
const server = createServer((req: IncomingMessage, res) => {
  open += 1;
  urls.push(req.url ?? '');
  req.on('close', () => { open -= 1; });
  const answer = () => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.flushHeaders();
    res.write(': hello\n\n');
  };
  if (req.url?.startsWith('/slow')) {
    const t = setTimeout(answer, 300);
    timers.add(t);
    req.on('close', () => clearTimeout(t));
  } else answer();
});
let proxySse!: (path: string, req: Request) => Promise<Response>;
let sseClientQuery!: (req: Request) => string;

test.before(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', () => done()));
  // `paths.ts` reads the daemon's address once, at import.
  process.env.ORCHESTRATOR_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  ({ proxySse, sseClientQuery } = await import('./proxy'));
});

test.after(() => {
  for (const t of timers) clearTimeout(t);
  server.closeAllConnections();
  server.close();
});

async function until(check: () => boolean, what: string, ms = 2000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) assert.fail(`still holding after ${ms} ms: ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

const stream = (signal?: AbortSignal) => new Request('http://app/api/ui/stream', signal ? { signal } : undefined);

test('a client that leaves while the daemon is still answering leaves no stream open', async () => {
  const gone = new AbortController();
  const pending = proxySse('/slow', stream(gone.signal));
  await until(() => open === 1, 'the daemon never saw the request');
  gone.abort();
  const res = await pending;
  assert.equal(res.body, null, 'nothing is relayed to a client that is gone');
  await until(() => open === 0, 'the upstream request outlived its client');
});

test('a client that leaves mid-stream without Next cancelling the body closes the upstream', async () => {
  const gone = new AbortController();
  const res = await proxySse('/fast', stream(gone.signal));
  assert.equal(res.status, 200);
  await until(() => open === 1, 'the daemon never saw the request');
  // Next returns early on a destroyed response and never touches the body.
  gone.abort();
  await until(() => open === 0, 'the upstream request outlived its client');
});

test('a consumer that cancels the body still closes the upstream', async () => {
  const res = await proxySse('/fast', stream());
  await until(() => open === 1, 'the daemon never saw the request');
  await res.body!.cancel();
  await until(() => open === 0, 'the upstream request outlived its consumer');
});

test('a request that is already aborted never reaches the daemon', async () => {
  const before = urls.length;
  const res = await proxySse('/fast', stream(AbortSignal.abort()));
  assert.equal(res.body, null);
  assert.equal(urls.length, before);
});

/** Records what every stream controller throws while `run` lasts: `pull` could
 *  swallow the error itself, so a clean body alone would not prove the point. */
async function controllerErrors(run: () => Promise<void>): Promise<string[]> {
  const errors: string[] = [];
  const proto = ReadableStreamDefaultController.prototype;
  const { close, enqueue } = proto;
  const record = (call: () => void): void => {
    try {
      call();
    } catch (err) {
      errors.push((err as { code?: string }).code ?? String(err));
      throw err;
    }
  };
  proto.close = function (this: ReadableStreamDefaultController) { record(() => close.call(this)); };
  proto.enqueue = function (this: ReadableStreamDefaultController, chunk?: unknown) { record(() => enqueue.call(this, chunk)); };
  try {
    await run();
    // Let the pending `pull` settle before the methods are put back.
    await new Promise((r) => setTimeout(r, 20));
  } finally {
    Object.assign(proto, { close, enqueue });
  }
  return errors;
}

/** Runs `run` with an upstream body the test drives by hand: a socket would not
 *  let it choose what settles the pending read. */
async function withUpstream(run: (upstream: ReadableStreamDefaultController<Uint8Array>) => Promise<void>): Promise<void> {
  const realFetch = globalThis.fetch;
  let upstream!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start(c) { upstream = c; } });
  globalThis.fetch = async () => new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  try {
    await run(upstream);
  } finally {
    globalThis.fetch = realFetch;
  }
}

const settled = () => new Promise((r) => setTimeout(r, 10));

test('an abort during a pending read closes the stream once', async () => {
  const errors = await controllerErrors(() => withUpstream(async () => {
    const gone = new AbortController();
    const res = await proxySse('/sse', stream(gone.signal));
    const read = res.body!.getReader().read();
    await settled();
    gone.abort();
    assert.deepEqual(await read, { value: undefined, done: true });
  }));
  assert.deepEqual(errors, []);
});

test('a chunk that lands together with the abort is dropped, not written to a closed stream', async () => {
  const errors = await controllerErrors(() => withUpstream(async (upstream) => {
    const gone = new AbortController();
    const res = await proxySse('/sse', stream(gone.signal));
    const read = res.body!.getReader().read();
    await settled();
    upstream.enqueue(new Uint8Array([1]));
    gone.abort();
    assert.deepEqual(await read, { value: undefined, done: true });
  }));
  assert.deepEqual(errors, []);
});

test('an upstream failure that lands together with the abort does not reach the reader', async () => {
  const errors = await controllerErrors(() => withUpstream(async (upstream) => {
    const gone = new AbortController();
    const res = await proxySse('/sse', stream(gone.signal));
    const read = res.body!.getReader().read();
    await settled();
    upstream.error(new Error('socket closed'));
    gone.abort();
    assert.deepEqual(await read, { value: undefined, done: true });
  }));
  assert.deepEqual(errors, []);
});

test('a consumer that cancels during a pending read does not close the stream again', async () => {
  const errors = await controllerErrors(() => withUpstream(async () => {
    const res = await proxySse('/sse', stream());
    await settled();
    await res.body!.cancel();
  }));
  assert.deepEqual(errors, []);
});

test('the abort listener goes away with the stream, however it ends', async () => {
  const endings: Array<[string, (upstream: ReadableStreamDefaultController<Uint8Array>, gone: AbortController) => void]> = [
    ['end', (upstream) => upstream.close()],
    ['failure', (upstream) => upstream.error(new Error('socket closed'))],
    ['abort', (_upstream, gone) => gone.abort()],
  ];
  for (const [name, end] of endings) {
    await withUpstream(async (upstream) => {
      const gone = new AbortController();
      const request = stream(gone.signal);
      const idle = getEventListeners(request.signal, 'abort').length;
      const res = await proxySse('/sse', request);
      assert.equal(getEventListeners(request.signal, 'abort').length, idle + 1, name);
      const read = res.body!.getReader().read().catch(() => {});
      end(upstream, gone);
      await read;
      assert.equal(getEventListeners(request.signal, 'abort').length, idle, name);
    });
  }
});

test('the stream carries the window id only when it is well formed', () => {
  const q = (url: string) => sseClientQuery(new Request(url));
  assert.equal(q('http://app/api/ui/stream?client=win-3f2a.chat'), '?client=win-3f2a.chat');
  assert.equal(q('http://app/api/ui/stream'), '');
  assert.equal(q('http://app/api/ui/stream?client='), '');
  assert.equal(q('http://app/api/ui/stream?client=a/b'), '');
  assert.equal(q('http://app/api/ui/stream?client=' + 'x'.repeat(65)), '');
});
