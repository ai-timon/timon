import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { test, type TestContext } from 'node:test';

(globalThis as unknown as { AsyncLocalStorage: unknown }).AsyncLocalStorage = AsyncLocalStorage;

type Listener = Parameters<AbortSignal['addEventListener']>[1];

/** A browser request whose signal records the abort listeners put on it and taken off it. */
function trackedRequest(signal: AbortSignal = new AbortController().signal) {
  const req = new Request('http://app/api/ui/native-browser/p1/downloads/d1?clientId=c1', { signal });
  const own = req.signal;
  const added: Listener[] = [];
  const removed: Listener[] = [];
  const add = own.addEventListener.bind(own);
  const remove = own.removeEventListener.bind(own);
  own.addEventListener = (type: string, listener: Listener, options?: boolean | AddEventListenerOptions) => {
    if (type === 'abort') added.push(listener);
    add(type, listener, options);
  };
  own.removeEventListener = (type: string, listener: Listener, options?: boolean | EventListenerOptions) => {
    // Only a listener that is really attached counts, and only once.
    if (type === 'abort' && added.includes(listener) && !removed.includes(listener)) removed.push(listener);
    remove(type, listener, options);
  };
  return { req, added, removed };
}

function assertReleased({ added, removed }: ReturnType<typeof trackedRequest>): void {
  assert.equal(added.length, 1);
  assert.deepEqual(removed, added);
}

function chunk(text: string, offset: number, eof: boolean): Response {
  return Response.json({ result: {
    data: Buffer.from(text).toString('base64'), offset, size: 6, name: 'report.txt', mimeType: 'text/plain', eof,
  } });
}

/** Answers the daemon's reads in order; like the real fetch, an aborted signal rejects. */
function daemon(t: TestContext, ...answers: Array<() => Response>) {
  const signals: AbortSignal[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string | URL | Request, init?: RequestInit) => {
    const signal = init?.signal;
    assert.ok(signal, 'every read carries a signal');
    signals.push(signal);
    signal.throwIfAborted();
    const answer = answers.shift();
    assert.ok(answer, 'the daemon got one read too many');
    return answer();
  });
  return signals;
}

async function download(req: Request): Promise<Response> {
  const { streamBrowserDownload } = await import('./native-browser-download');
  return streamBrowserDownload(req, 'p1', 'd1');
}

test('a download read to its end takes its abort listener off the request', async (t) => {
  const tracked = trackedRequest();
  const signals = daemon(t, () => chunk('abc', 0, false), () => chunk('def', 3, true));
  const response = await download(tracked.req);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'abcdef');
  assertReleased(tracked);
  assert.equal(signals.some((signal) => signal.aborted), false);
});

test('a first read the daemon refuses takes the abort listener off the request', async (t) => {
  const tracked = trackedRequest();
  daemon(t, () => Response.json({ error: 'gone' }, { status: 404 }));
  const response = await download(tracked.req);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'gone' });
  assertReleased(tracked);
});

test('a read that fails midway takes the abort listener off the request', async (t) => {
  const tracked = trackedRequest();
  daemon(t, () => chunk('abc', 0, false), () => Response.json({ error: 'lost' }, { status: 500 }));
  const response = await download(tracked.req);
  await assert.rejects(response.text(), /lost/);
  assertReleased(tracked);
});

test('a cancelled download takes the abort listener off the request and aborts its reads', async (t) => {
  const tracked = trackedRequest();
  const signals = daemon(t, () => chunk('abc', 0, false));
  const response = await download(tracked.req);
  assert.ok(response.body);
  await response.body.cancel();
  assertReleased(tracked);
  assert.equal(signals[0]?.aborted, true);
});

test('a client that leaves during the download aborts the reads', async (t) => {
  const client = new AbortController();
  const tracked = trackedRequest(client.signal);
  const signals = daemon(t, () => chunk('abc', 0, false));
  const response = await download(tracked.req);
  client.abort();
  assert.equal(signals[0]?.aborted, true);
  await assert.rejects(response.text());
  assertReleased(tracked);
});

test('a request aborted beforehand reads with an aborted signal and gets no listener', async (t) => {
  const tracked = trackedRequest(AbortSignal.abort());
  const signals = daemon(t, () => chunk('abcdef', 0, true));
  const response = await download(tracked.req);
  assert.equal(response.status, 502);
  assert.deepEqual(signals.map((signal) => signal.aborted), [true]);
  assert.equal(tracked.added.length, 0);
});
