/**
 * How the forms shim POSTs its long-poll (`postOnce` in bin/permission-mcp.mjs):
 *  - an `https://` TIMON_ORCH_URL goes through TLS, on port 443 by default;
 *  - a call retried many times leaves no abort listener behind on its signal.
 *
 * The real shim runs as a child, with a small module preloaded in front of it:
 * it shortens the retry backoffs, reports every request on stderr, and stands in
 * for TLS by handing `https.request` to the plain HTTP witness. No certificate,
 * no privileged port, no outside network.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const SHIM = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'permission-mcp.mjs');

/** One line of the preload's report: a request the shim just issued. */
type Sent = { via: 'http' | 'https'; hostname: string; port: number | string; path: string; listeners: number };
type Rpc = { id?: number; error?: { message: string }; result?: { content?: { text: string }[] } };

const PRELOAD = `
import http from 'node:http';
import https from 'node:https';
import { getEventListeners, setMaxListeners } from 'node:events';

const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => realSetTimeout(fn, ms >= 1000 ? 1 : ms, ...args);

// Recent Node versions switch the listener warning off for an AbortSignal:
// put the usual limit back so a leak warns on every version.
const signals = [];
const RealAbortController = globalThis.AbortController;
globalThis.AbortController = class extends RealAbortController {
  constructor() { super(); setMaxListeners(10, this.signal); signals.push(this.signal); }
};

const realRequest = http.request;
const witness = Number(process.env.WITNESS_PORT);
const report = (via) => (options, onResponse) => {
  const listeners = signals.reduce((n, s) => n + getEventListeners(s, 'abort').length, 0);
  const { hostname, port, path } = options;
  process.stderr.write('SENT ' + JSON.stringify({ via, hostname, port, path, listeners }) + '\\n');
  return realRequest({ ...options, hostname: '127.0.0.1', port: witness }, onResponse);
};
http.request = report('http');
https.request = report('https');
`;

/** Asks one question through the shim; `fail` handles the first `failures` POSTs. */
async function ask(
  orchUrl: string,
  failures = 0,
  fail: (n: number, req: http.IncomingMessage, res: http.ServerResponse) => void = () => {},
): Promise<{ sent: Sent[]; stderr: string; reply: Rpc }> {
  let posts = 0;
  const server = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      posts += 1;
      if (posts <= failures) return fail(posts, req, res);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ behavior: 'allow', updatedInput: { answers: { 'Ship it?': 'Yes' } } }));
    });
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const { port } = server.address() as { port: number };

  const child = spawn(
    process.execPath,
    ['--import', `data:text/javascript,${encodeURIComponent(PRELOAD)}`, SHIM],
    {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        PATH: process.env.PATH,
        TIMON_ORCH_URL: orchUrl,
        TIMON_MISSION_ID: 'mission-under-test',
        TIMON_AGENT: 'company.ceo',
        TIMON_API_TOKEN: 'mission-token',
        WITNESS_PORT: String(port),
      },
    },
  );
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk: string) => { stderr += chunk; });
  let reply: Rpc | undefined;
  readline.createInterface({ input: child.stdout }).on('line', (line) => {
    reply = JSON.parse(line) as Rpc;
    child.stdin.end(); // the shim exits by itself once its client is gone
  });
  // A shim that never answers is killed, so a bug fails instead of hanging.
  const guard = setTimeout(() => child.kill('SIGKILL'), 15_000);
  try {
    const closed = new Promise<void>((done) => child.on('close', () => done()));
    child.stdin.write(JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: {
        name: 'question',
        arguments: {
          questions: [{ question: 'Ship it?', header: 'Ship', options: [{ label: 'Yes' }, { label: 'No' }] }],
        },
      },
    }) + '\n');
    await closed;
  } finally {
    clearTimeout(guard);
    child.kill('SIGKILL');
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
  assert.ok(reply, `the shim answered; stderr: ${stderr}`);
  const sent = stderr.split('\n')
    .filter((line) => line.startsWith('SENT '))
    .map((line) => JSON.parse(line.slice('SENT '.length)) as Sent);
  return { sent, stderr, reply };
}

function assertAnswered(reply: Rpc): void {
  assert.equal(reply.error, undefined);
  assert.deepEqual(JSON.parse(reply.result!.content![0]!.text), { answers: { 'Ship it?': 'Yes' } });
}

const PATHNAME = '/api/permissions/request';

for (const [url, via, port] of [
  ['https://timon.example', 'https', 443],
  ['https://timon.example:8443', 'https', '8443'],
  ['http://timon.example', 'http', 80],
  ['http://timon.example:3000', 'http', '3000'],
] as const) {
  test(`${url} is reached over ${via} on port ${port}`, async () => {
    const { sent, reply } = await ask(url);
    assert.deepEqual(sent, [{ via, hostname: 'timon.example', port, path: PATHNAME, listeners: 0 }]);
    assertAnswered(reply);
  });
}

test('twelve failed attempts leave no abort listener on the signal of the call', async () => {
  // The three ways an attempt ends without an answer: a 5xx, a socket closed
  // before the response, a response cut in its body.
  const { sent, stderr, reply } = await ask('http://timon.example', 12, (n, req, res) => {
    if (n % 3 === 0) return void req.socket.destroy();
    if (n % 3 === 1) return void res.writeHead(503).end('restarting');
    res.writeHead(200, { 'content-length': '100' });
    res.write('{', () => req.socket.destroy());
  });
  assert.equal(sent.length, 13);
  assert.deepEqual(sent.map((s) => s.listeners), Array(13).fill(0), 'no listener left by an earlier attempt');
  assert.doesNotMatch(stderr, /MaxListenersExceededWarning/);
  assertAnswered(reply);
});
