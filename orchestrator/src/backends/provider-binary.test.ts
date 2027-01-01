/**
 * The deadline of `ctx.provider.binary.converse`: how long a caller may ask for,
 * and how the end of the process tells a deadline from an exit of its own.
 * Real processes; the rest of the service is in `plugins/provider-services.test.ts`.
 */
import '../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const { witnessCli } = await import('../../tests/helpers/witness-cli.js');
const dir = mkdtempSync(join(tmpdir(), 'timon-converse-'));
witnessCli(dir, 'acme-converse');
process.env.PATH = `${dir}${delimiter}${process.env.PATH ?? ''}`;

const { createProviderBinary, MAX_CONVERSATION_MS } = await import('./provider-binary.js');
const { api } = createProviderBinary({ pluginId: 'acme-converse', trusted: false, authorizedBinaries: ['acme-converse'] });

/** Ends with 0 as soon as stdin closes, like `codex app-server`. */
const UNTIL_STDIN_ENDS = ['-e', "process.stdin.resume(); process.stdin.on('end', () => process.exit(0));"];

/** The delays given to `setTimeout` while `run` lasts. */
async function delaysDuring(run: () => Promise<void>): Promise<unknown[]> {
  const original = globalThis.setTimeout;
  const delays: unknown[] = [];
  globalThis.setTimeout = new Proxy(original, {
    apply(target, self, args: unknown[]) {
      delays.push(args[1]);
      return Reflect.apply(target, self, args) as unknown;
    },
  });
  try { await run(); } finally { globalThis.setTimeout = original; }
  return delays;
}

test('converse: an explicit budget above 600 s is kept, the default stays short, the ceiling still holds', async () => {
  for (const [asked, applied] of [[900_000, 900_000], [undefined, 20_000], [MAX_CONVERSATION_MS * 100, MAX_CONVERSATION_MS]] as const) {
    const delays = await delaysDuring(async () => {
      const talk = await api.converse('acme-converse', UNTIL_STDIN_ENDS, asked === undefined ? {} : { timeoutMs: asked });
      await talk.stop();
    });
    assert.ok(delays.includes(applied), `asked ${asked}: ${delays.join(', ')}`);
    assert.equal(delays.includes(600_000), false);
  }
});

test('converse: `exited` says when the deadline ended the process, and only then', async () => {
  const late = await api.converse('acme-converse', UNTIL_STDIN_ENDS, { timeoutMs: 200 });
  assert.equal((await late.exited as { timedOut?: true }).timedOut, true);

  const early = await api.converse('acme-converse', ['-e', 'process.exit(0)'], { timeoutMs: 30_000 });
  assert.deepEqual(await early.exited, { code: 0, signal: null });

  const stopped = await api.converse('acme-converse', UNTIL_STDIN_ENDS, { timeoutMs: 30_000 });
  await stopped.stop();
  assert.equal('timedOut' in await stopped.exited, false);
});
