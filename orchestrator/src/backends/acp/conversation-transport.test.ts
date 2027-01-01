/**
 * The ACP client over a conversation the daemon opened for a provider
 * (`conversation-transport.ts`): bytes cross both ways, the end of the process
 * ends the client, and `stop()` hands the process back to the daemon exactly once.
 */
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AcpTransportError } from './transport.js';

const { acpTransportOver } = await import('./conversation-transport.js');

type Listener = (chunk: Uint8Array) => void;

/** A conversation with a scripted peer: `reply` decides what stdout says to each line written. */
function peer(reply: (line: string, say: (text: string) => void, end: () => void) => void) {
  const listeners = new Set<Listener>();
  let end!: () => void;
  let crash!: (err: Error) => void;
  const exited = new Promise<void>((resolve, reject) => { end = resolve; crash = reject; });
  const written: string[] = [];
  let stops = 0;
  const say = (text: string): void => { for (const l of [...listeners]) l(Buffer.from(text)); };
  return {
    written,
    stops: () => stops,
    listening: () => listeners.size,
    /** Rejects `exited`, as when the daemon loses track of the process. */
    crash: (err: Error) => crash(err),
    conversation: {
      cwd: '/home/timon',
      write(data: string | Uint8Array) {
        const text = typeof data === 'string' ? data : Buffer.from(data).toString();
        for (const line of text.split('\n').filter(Boolean)) { written.push(line); reply(line, say, end); }
      },
      onData(listener: Listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
      exited,
      stderr: () => 'tail',
      async stop() { stops += 1; end(); },
    },
  };
}

test('requests go out as lines and the answers come back through onData', async () => {
  const agent = peer((line, say) => {
    const m = JSON.parse(line) as { id: number; method: string };
    say(`${JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1, authMethods: [] } })}\n`);
  });
  const channel = acpTransportOver(agent.conversation);
  try {
    assert.equal(channel.cwd, '/home/timon');
    assert.equal(channel.stderr(), 'tail');
    const init = await channel.transport.initialize();
    assert.deepEqual(init.authMethods, []);
    assert.equal(JSON.parse(agent.written[0]!).method, 'initialize');
  } finally {
    await channel.stop();
  }
});

test('a probe that asks for them hears the session updates', async () => {
  const agent = peer((line, say) => {
    const m = JSON.parse(line) as { id: number };
    say(`${JSON.stringify({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: 's-1', update: {} } })}\n`);
    say(`${JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: 1 } })}\n`);
  });
  const heard: unknown[] = [];
  const channel = acpTransportOver(agent.conversation, { onSessionUpdate: (params) => heard.push(params) });
  try {
    await channel.transport.initialize();
    assert.deepEqual(heard, [{ sessionId: 's-1', update: {} }]);
  } finally {
    await channel.stop();
  }
});

test('a process that ends mid-request fails the request, it does not hang it', async () => {
  const agent = peer((_line, _say, end) => end());
  const channel = acpTransportOver(agent.conversation, { requestTimeoutMs: 5_000 });
  try {
    await assert.rejects(channel.transport.initialize(), (err: unknown) => err instanceof AcpTransportError);
  } finally {
    await channel.stop();
  }
});

test('stop() lets go of the protocol and ends the conversation once, however often it is called', async () => {
  const agent = peer(() => undefined);
  const channel = acpTransportOver(agent.conversation);
  await Promise.all([channel.stop(), channel.stop()]);
  await channel.stop();
  assert.equal(agent.stops(), 1);
  assert.equal(channel.transport.alive, false);
});

test('a rejected exit fails the pending request and stops listening, with no unhandled rejection', async () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => { unhandled.push(reason); };
  process.on('unhandledRejection', onUnhandled);
  try {
    const agent = peer(() => agent.crash(new Error('exit lost')));
    const channel = acpTransportOver(agent.conversation, { requestTimeoutMs: 5_000 });
    try {
      assert.equal(agent.listening(), 1);
      await assert.rejects(channel.transport.initialize(), (err: unknown) =>
        err instanceof AcpTransportError && err.kind === 'exited');
      assert.equal(agent.listening(), 0);
      // Node reports an unhandled rejection once the microtasks have drained.
      await new Promise((resolve) => { setImmediate(resolve); });
      assert.deepEqual(unhandled, []);
    } finally {
      await channel.stop();
    }
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

test('a transport that fails to stop still ends the conversation, and its error comes through', async () => {
  const agent = peer(() => undefined);
  const channel = acpTransportOver(agent.conversation);
  const failure = new Error('transport stop failed');
  const stopTransport = channel.transport.stop.bind(channel.transport);
  channel.transport.stop = async () => { throw failure; };
  try {
    await assert.rejects(channel.stop(), (err: unknown) => err === failure);
    assert.equal(agent.listening(), 0);
    assert.equal(agent.stops(), 1);
    await assert.rejects(channel.stop(), (err: unknown) => err === failure);
    assert.equal(agent.stops(), 1);
  } finally {
    await stopTransport();
  }
});
