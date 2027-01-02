/** Several event streams on one connection: whole frames, and one that fails leaves the others. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSse } from './merge-sse';

function source() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({ start: (c) => { controller = c; }, cancel: () => { cancelled = true; } });
  return {
    response: new Response(body, { headers: { 'content-type': 'text/event-stream' } }),
    send: (bytes: string | Uint8Array) => controller.enqueue(typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes),
    end: () => controller.close(),
    fail: () => controller.error(new Error('gone')),
    cancelled: () => cancelled,
  };
}

const turn = () => new Promise((resolve) => setTimeout(resolve, 0));

test('frames cut in the middle never mix', async () => {
  const [a, b] = [source(), source()];
  const merged = mergeSse([a.response, b.response]);
  assert.equal(merged.headers.get('content-type'), 'text/event-stream');
  const text = merged.text();
  const accent = new TextEncoder().encode('data: déjà\n\n');
  a.send(accent.slice(0, 8));
  await turn();
  b.send('event: event\ndata: b1\n\n');
  await turn();
  a.send(accent.slice(8));
  await turn();
  a.end();
  b.end();
  assert.equal(await text, 'event: event\ndata: b1\n\ndata: déjà\n\n');
});

test('a source that breaks or was refused leaves the others running', async () => {
  const [a, b] = [source(), source()];
  const text = mergeSse([new Response('no', { status: 404 }), a.response, b.response]).text();
  a.fail();
  await turn();
  b.send('data: still here\n\n');
  await turn();
  b.end();
  assert.equal(await text, 'data: still here\n\n');
});

test('only refusals: the refusal is the answer', () => {
  assert.equal(mergeSse([new Response('no', { status: 401 })]).status, 401);
});

test('the reader leaving closes every source', async () => {
  const [a, b] = [source(), source()];
  await mergeSse([a.response, b.response]).body!.cancel();
  await turn();
  assert.deepEqual([a.cancelled(), b.cancelled()], [true, true]);
});
