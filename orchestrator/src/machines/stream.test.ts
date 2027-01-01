/**
 * The event-stream reader of the push relay: the parser alone, then what the
 * stream does with a machine that answers anything but a stream.
 */
import { createServer } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventStreamParser, openMachineStream, type MachineStreamEnd } from './stream.js';

test('the parser dispatches named events, joins data lines and skips comments', () => {
  const seen: Array<[string, string]> = [];
  const parser = new EventStreamParser((name, data) => seen.push([name, data]), 1024);
  assert.equal(parser.push(': ping\n\nevent: notifications_changed\r\ndata: {"a"'), true);
  assert.equal(parser.push(':1}\r\n\r\ndata: one\ndata: two\n\n'), true);
  assert.deepEqual(seen, [['notifications_changed', '{"a":1}'], ['message', 'one\ntwo']]);
});

test('the parser refuses one event larger than its cap, not many small ones', () => {
  const parser = new EventStreamParser(() => {}, 64);
  assert.equal(parser.push('data: x\n\n'.repeat(50)), true, 'many small events in one chunk');
  assert.equal(parser.push(`data: ${'x'.repeat(100)}`), false, 'one oversized event');
});

/** Feeds the chunks to one parser and returns what it dispatched. */
function parsed(...chunks: string[]): Array<[string, string]> {
  const seen: Array<[string, string]> = [];
  const parser = new EventStreamParser((name, data) => seen.push([name, data]), 1024);
  for (const chunk of chunks) assert.equal(parser.push(chunk), true);
  return seen;
}

test('a CRLF split between two chunks is one line ending', () => {
  const joined = [['patch', 'line1\nline2']];
  assert.deepEqual(parsed('event: patch\r\ndata: line1\r', '\ndata: line2\r\n\r\n'), joined);
  assert.deepEqual(parsed('event: patch\r\ndata: line1\r', '', '\ndata: line2\r\n\r\n'), joined, 'an empty chunk in between');
  assert.deepEqual(parsed(...'event: patch\r\ndata: line1\r\ndata: line2\r\n\r\n'), joined, 'one character at a time');
});

test('a blank line next to a chunk boundary still ends the event', () => {
  const two = [['a', '1'], ['message', '2']];
  assert.deepEqual(parsed('event: a\r\ndata: 1\r\n\r', '\ndata: 2\r\n\r\n'), two, 'the blank line itself is split');
  assert.deepEqual(parsed('event: a\r\ndata: 1\r', '\n\r\ndata: 2\r\n\r\n'), two, 'the line before it is split');
  assert.deepEqual(parsed('event: a\rdata: 1\r', '\rdata: 2\r\r'), two, 'CR alone as the line ending');
  assert.deepEqual(parsed('event: a\ndata: 1\n', '\ndata: 2\n\n'), two, 'LF alone as the line ending');
});

test('a complete event larger than the cap is refused, never dispatched', () => {
  const oversized: Record<string, string> = {
    'one line': `data: ${'x'.repeat(100)}\n\n`,
    'many lines': `${`data: ${'x'.repeat(20)}\n`.repeat(5)}\n`,
    'empty lines': `${'data:\n'.repeat(100)}\n`,
    'multi-byte characters': `data: ${'€'.repeat(30)}\n\n`,
  };
  for (const [label, event] of Object.entries(oversized)) {
    const seen: string[] = [];
    const parser = new EventStreamParser((_name, data) => seen.push(data), 64);
    assert.equal(parser.push(`data: before\n\n${event}data: after\n\n`), false, label);
    assert.equal(parser.push('\n\ndata: later\n\n'), false, `${label}: the parser stays refused`);
    assert.deepEqual(seen, ['before'], label);
  }
});

const server = createServer((req, res) => {
  if (req.url === '/redirect') {
    res.writeHead(302, { location: 'http://169.254.169.254/' });
    res.end();
  } else if (req.url === '/silent') {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.flushHeaders();
  } else {
    res.writeHead(401, { 'content-type': 'application/json' });
    res.end('{"error":"unauthorized"}');
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.closeAllConnections(); server.close(); });

function endOf(path: string, idleMs?: number): Promise<MachineStreamEnd> {
  return new Promise((resolve) => {
    openMachineStream(base, { path, token: 'tdev_x', idleMs }, { onEvent: () => {}, onEnd: resolve });
  });
}

test('a refusal, a redirect, a silent stream and a refused URL each end the stream, typed', async () => {
  assert.deepEqual(await endOf('/api/stream'), { kind: 'refused', status: 401 });
  const redirect = await endOf('/redirect');
  assert.equal(redirect.kind === 'error' && redirect.error.code, 'redirect');
  const silent = await endOf('/silent', 100);
  assert.equal(silent.kind === 'error' && silent.error.code, 'timeout');
  const refused = await new Promise<MachineStreamEnd>((resolve) => {
    openMachineStream('http://example.com', { path: '/api/stream', token: 'tdev_x' }, { onEvent: () => {}, onEnd: resolve });
  });
  assert.equal(refused.kind === 'error' && refused.error.code, 'invalid_url');
});
