/**
 * A held one-shot: the launch of `oneShotPrompt` (no built-in tool, no Timon
 * server, plan mode), kept open so a conversation pays the provider's start
 * once. Each prompt gets its own answer, in order; the process and its launch
 * folder go with `close`.
 */
import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname } from 'node:path';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';

await import('../tests/helpers/paid-license.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
const { mountOfficialProviders } = await import('../tests/helpers/official-providers.js');
await mountOfficialProviders();
const { getHost } = await import('./host/index.js');
const { holdOneShot } = await import('./summary.js');
type AgentConfig = import('./agent.js').AgentConfig;

type Cli = { env?: NodeJS.ProcessEnv; args: string[]; prompts: string[]; killed: boolean };

/** A Claude CLI that answers `echo:<prompt>` to every user line, `silent` ones excepted. */
async function withConversingCli<T>(fn: (cli: Cli) => Promise<T>, silent: (prompt: string) => boolean = () => false): Promise<T> {
  const host = getHost();
  const original = host.spawn;
  const cli: Cli = { args: [], prompts: [], killed: false };
  host.spawn = ((_cmd: string, args: string[], options?: { env?: NodeJS.ProcessEnv }) => {
    const child = new EventEmitter() as ChildProcessWithoutNullStreams;
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = (() => {
      if (!cli.killed) { cli.killed = true; setImmediate(() => child.emit('exit', null, 'SIGTERM')); }
      return true;
    }) as ChildProcessWithoutNullStreams['kill'];
    cli.args = args;
    cli.env = options?.env;
    let buffer = '';
    child.stdin.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      let nl: number;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        const content = (JSON.parse(line) as { message: { content: string | Array<{ type: string; text?: string }> } }).message.content;
        const prompt = typeof content === 'string' ? content : content.filter((b) => b.type === 'text').map((b) => b.text).join('');
        cli.prompts.push(prompt);
        if (silent(prompt)) continue;
        setImmediate(() => {
          for (const text of ['echo:', prompt]) child.stdout.write(`${JSON.stringify({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } } })}\n`);
          child.stdout.write(`${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: `echo:${prompt}` }] } })}\n`);
          child.stdout.write(`${JSON.stringify({ type: 'result', subtype: 'success', is_error: false })}\n`);
        });
      }
    });
    return child;
  }) as typeof host.spawn;
  try { return await fn(cli); } finally { host.spawn = original; }
}

const cfg = { backend: 'claude', cwd: tmpdir() } as AgentConfig;
const scratch = (args: string[]) => dirname(args[args.indexOf('--system-prompt-file') + 1]!);

test('one process answers every prompt in turn, with no tool, and goes with close', async () => {
  await withConversingCli(async (cli) => {
    const held = await holdOneShot('live-dialogue', cfg, 'Be brief.', 'warm up');
    assert.ok(held);
    const [a, b] = await Promise.all([held.ask('first', 5000), held.ask('second', 5000)]);
    assert.deepEqual([a, b], ['echo:first', 'echo:second']);
    assert.deepEqual(cli.prompts, ['warm up', 'first', 'second'], 'the warm-up goes first, its answer is dropped');
    assert.ok(cli.args.includes('--tools=') && cli.args.includes('--strict-mcp-config'));
    assert.equal(cli.args[cli.args.indexOf('--permission-mode') + 1], 'plan');
    // Someone waits aloud: this prompt alone, and no thinking first.
    assert.ok(!cli.args.includes('--append-system-prompt-file'));
    assert.equal(readFileSync(cli.args[cli.args.indexOf('--system-prompt-file') + 1]!, 'utf8'), 'Be brief.');
    assert.equal(cli.env?.MAX_THINKING_TOKENS, '0');
    const folder = scratch(cli.args);
    held.close();
    await new Promise((r) => setImmediate(r));
    assert.equal(cli.killed, true);
    assert.equal(held.alive, false);
    assert.equal(existsSync(folder), false);
    await assert.rejects(held.ask('after', 5000));
  });
});

test('a prompt with no answer in time ends the process instead of hanging the call', async () => {
  await withConversingCli(async (cli) => {
    const held = await holdOneShot('live-dialogue', cfg, 'Be brief.', 'warm up');
    assert.ok(held);
    await assert.rejects(held.ask('stuck', 30), /timeout/);
    assert.equal(held.alive, false);
    assert.equal(cli.killed, true);
  }, (p) => p === 'stuck');
});

test('the text so far is handed over while an answer is written, for that prompt only', async () => {
  await withConversingCli(async (cli) => {
    const held = await holdOneShot('live-dialogue', cfg, 'Be brief.', 'warm up');
    assert.ok(held);
    const seen: string[] = [];
    assert.equal(await held.ask('first', 5000, (soFar) => seen.push(soFar)), 'echo:first');
    assert.deepEqual(seen, ['echo:', 'echo:first']);
    await held.ask('second', 5000);
    assert.equal(seen.length, 2);
    held.close();
    assert.equal(cli.killed, true);
  });
});

test('a thinking level named for the dialogue is kept', async () => {
  await withConversingCli(async (cli) => {
    const held = await holdOneShot('live-dialogue', cfg, 'Be brief.', 'warm up', 'high');
    assert.notEqual(cli.env?.MAX_THINKING_TOKENS, '0');
    held?.close();
  });
});
