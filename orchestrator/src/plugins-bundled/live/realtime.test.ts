import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';

import { RealtimeFailure, realtimePrompt, realtimeSessions, type AppServerProcess } from './realtime.js';

type Sent = { id?: number; method?: string; params?: Record<string, unknown>; error?: { code: number } };

/** A stand-in for the app server: answers each request with what `on` returns. */
function server(on: (m: Sent, send: (o: object) => void) => object | null | undefined) {
  const seen = { sent: [] as Sent[], killed: 0, cwd: '' };
  let send: (o: object) => void = () => {};
  const spawn = (cwd: string): AppServerProcess => {
    seen.cwd = cwd;
    const emitter = new EventEmitter();
    const stdin = new PassThrough(), stdout = new PassThrough(), stderr = new PassThrough();
    send = (o) => { stdout.write(`${JSON.stringify(o)}\n`); };
    stdin.setEncoding('utf8');
    let rest = '';
    stdin.on('data', (chunk: string) => {
      rest += chunk;
      for (let at = rest.indexOf('\n'); at >= 0; at = rest.indexOf('\n')) {
        const m = JSON.parse(rest.slice(0, at)) as Sent;
        rest = rest.slice(at + 1);
        seen.sent.push(m);
        const reply = on(m, send);
        if (m.id !== undefined && m.method && reply) send({ id: m.id, ...reply });
      }
    });
    return { stdin, stdout, stderr, on: (e, l) => emitter.on(e, l), kill: () => { seen.killed += 1; setImmediate(() => emitter.emit('exit')); return true; } };
  };
  return { seen, spawn, push: (o: object) => send(o) };
}
const good = (m: Sent, send: (o: object) => void): object | null => {
  if (m.method === 'thread/start') return { result: { thread: { id: 't1' } } };
  if (m.method === 'thread/realtime/start') setImmediate(() => send({ method: 'thread/realtime/sdp', params: { threadId: 't1', sdp: 'ANSWER' } }));
  return { result: {} };
};
const kind = (k: string) => (e: unknown) => e instanceof RealtimeFailure && e.kind === k;

test('the offer is traded, texts pass, and the process goes with the call', async () => {
  const s = server(good);
  const live = realtimeSessions({ spawn: s.spawn });
  assert.equal(await live.open('c1', 'OFFER', 'PROMPT'), 'ANSWER');
  const start = s.seen.sent.find((m) => m.method === 'thread/realtime/start')!.params!;
  assert.deepEqual(start.transport, { type: 'webrtc', sdp: 'OFFER' });
  assert.equal(start.prompt, 'PROMPT');
  assert.equal(start.clientManagedHandoffs, true);
  assert.equal(start.includeStartupContext, false);
  const thread = s.seen.sent.find((m) => m.method === 'thread/start')!.params!;
  assert.deepEqual([thread.sandbox, thread.approvalPolicy, thread.ephemeral], ['read-only', 'never', true]);
  assert.equal(await live.say('c1', 'speech', 'Hello.'), true);
  assert.equal(s.seen.sent.at(-1)!.method, 'thread/realtime/appendSpeech');
  assert.equal(await live.say('c1', 'user', 'Typed.'), true);
  assert.equal(s.seen.sent.at(-1)!.params!.role, 'user');
  // Whatever the app server asks for is refused.
  s.push({ id: 77, method: 'item/commandExecution/requestApproval', params: {} });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(s.seen.sent.at(-1)!.error?.code, -32601);
  live.end('c1');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(s.seen.killed, 1);
  assert.equal(existsSync(s.seen.cwd), false);
  assert.equal(await live.say('c1', 'speech', 'Hello.'), false);
});

test('a failure is told by its kind, and leaves no process', async () => {
  const signIn = server((m, send) => {
    if (m.method !== 'thread/realtime/start') return good(m, send);
    setImmediate(() => send({ method: 'thread/realtime/error', params: { message: 'realtime conversation requires API key auth' } }));
    return { result: {} };
  });
  await assert.rejects(realtimeSessions({ spawn: signIn.spawn }).open('c1', 'O', 'P'), kind('sign-in'));
  assert.equal(signIn.seen.killed, 1);
  const refused = server((m, send) => (m.method === 'thread/realtime/start' ? { error: { message: 'secret words' } } : good(m, send)));
  await assert.rejects(realtimeSessions({ spawn: refused.spawn }).open('c1', 'O', 'P'), (e) => kind('refused')(e) && !(e as Error).message.includes('secret'));
  const mute = server(() => null);
  await assert.rejects(realtimeSessions({ spawn: mute.spawn, answerMs: 20 }).open('c1', 'O', 'P'), kind('timeout'));
  assert.equal(mute.seen.killed, 1);
  await assert.rejects(realtimeSessions({ spawn: () => { throw new Error('ENOENT'); } }).open('c1', 'O', 'P'), kind('start'));
});

test('a call hung up while its voice opens gets none', async () => {
  const s = server((m, send) => (m.method === 'thread/realtime/start' ? { result: {} } : good(m, send)));
  const live = realtimeSessions({ spawn: s.spawn });
  const opening = live.open('c1', 'O', 'P');
  await new Promise((r) => setTimeout(r, 10));
  live.end('c1');
  await assert.rejects(opening, kind('closed'));
  assert.equal(s.seen.killed, 1);
});

test('the prompt names only what the account may start work on', () => {
  const prompt = realtimePrompt([{ project: 'atlas', agents: ['lea', 'paul'] }], 'fr-FR');
  assert.match(prompt, /- atlas: lea, paul/);
  assert.match(prompt, /fr-FR/);
  assert.match(realtimePrompt([], undefined), /\(none\)/);
});
