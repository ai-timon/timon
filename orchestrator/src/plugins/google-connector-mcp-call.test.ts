/**
 * How `callMcpTool` reads an answer: event boundaries wherever the network cuts
 * them, the three line endings of an event stream, and a media type in any case.
 */
import '../test-home.js';
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { callMcpTool, type McpCallOutcome } from '../../../plugins/google-connector/src/mcp-call.js';

const RESULT = { jsonrpc: '2.0', id: 2, result: { content: [{ type: 'text', text: 'a thread' }] } };
const OK: McpCallOutcome = { kind: 'result', result: { content: [{ type: 'text', text: 'a thread' }], isError: false } };

/** A body that delivers exactly these chunks, then ends unless `open`. */
function body(chunks: string[], open = false): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      if (!open) controller.close();
    },
  });
}

/** Calls a tool on a server whose `tools/call` answer is this one. */
async function callAnswered(t: TestContext, contentType: string, answer: BodyInit): Promise<McpCallOutcome> {
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const { method } = JSON.parse(String(init.body)) as { method: string };
    if (method === 'initialize') return Response.json({ jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-06-18' } });
    if (method === 'notifications/initialized') return new Response(null, { status: 202 });
    return new Response(answer, { headers: { 'content-type': contentType } });
  });
  return callMcpTool({ url: 'https://mcp.example.com/', token: 'at-test', tool: 'get_thread', args: {} });
}

const data = `data: ${JSON.stringify(RESULT)}`;

test('an event whose CRLF CRLF end is cut before the last line feed is read', async (t) => {
  assert.deepEqual(await callAnswered(t, 'text/event-stream', body([`${data}\r\n\r`, '\n'])), OK);
});

test('a CRLF stream is read wherever it is cut', async (t) => {
  const stream = `event: message\r\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\r\n\r\nevent: message\r\n${data}\r\n\r\n`;
  for (let cut = 1; cut < stream.length; cut++) {
    assert.deepEqual(await callAnswered(t, 'text/event-stream', body([stream.slice(0, cut), stream.slice(cut)])), OK, `cut at ${cut}`);
    t.mock.restoreAll();
  }
  assert.deepEqual(await callAnswered(t, 'text/event-stream', body([...stream])), OK, 'one character at a time');
});

test('a CRLF cut between two data lines does not end the event', async (t) => {
  const [head, tail] = [data.slice(0, data.indexOf(',') + 1), data.slice(data.indexOf(',') + 1)];
  assert.deepEqual(await callAnswered(t, 'text/event-stream', body([`${head}\r`, `\ndata: ${tail}\r\n\r\n`])), OK);
});

test('LF and lone CR line endings are read, the event being handed over as soon as it ends', { timeout: 10_000 }, async (t) => {
  for (const eol of ['\n', '\r']) {
    // The stream stays open: nothing after the blank line may be waited for.
    assert.deepEqual(await callAnswered(t, 'text/event-stream', body([`event: message${eol}${data}${eol}${eol}`], true)), OK, JSON.stringify(eol));
    t.mock.restoreAll();
  }
});

test('an event stream is recognised whatever the case of its media type', async (t) => {
  assert.deepEqual(await callAnswered(t, 'Text/Event-Stream', body([`${data}\n\n`])), OK);
});

test('a JSON answer is recognised whatever the case of its media type', async (t) => {
  assert.deepEqual(await callAnswered(t, 'Application/JSON; Charset=UTF-8', JSON.stringify(RESULT)), OK);
});
