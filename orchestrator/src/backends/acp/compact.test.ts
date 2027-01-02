/**
 * An ACP agent that compacts its own session (`AcpAgentSpec.compact`): the command goes alone, the turn waits
 * past the agent's reply for what the provider's `notice` reads in its words, and a compaction that ended
 * becomes the `compact_boundary` the compaction runner and the context gauge read. The agent is the Kimi Code
 * stand-in, which compacts after its reply as Kimi Code does; the notice here is the test's own.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn as nodeSpawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NormalizedEvent } from '../types.js';

const TMP_HOME = mkdtempSync(join(tmpdir(), 'timon-acp-compact-'));
process.env.TIMON_HOME = TMP_HOME;
process.on('exit', () => rmSync(TMP_HOME, { recursive: true, force: true }));

const { AcpSessionDriver } = await import('./driver.js');
const { defineProvider } = await import('./provider.js');
type AcpCompact = import('./provider.js').AcpCompact;
type AcpCompactNotice = import('./provider.js').AcpCompactNotice;

const FAKE = join(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'fake-kimi-code-agent.mjs');

const notice = (said: string): AcpCompactNotice | null => {
  const done = /Compaction completed\.[\s\S]*Tokens before: ([\d,]+)[\s\S]*Tokens after: ([\d,]+)/.exec(said);
  if (done) return { state: 'done', preTokens: Number(done[1]!.replace(/,/g, '')), postTokens: Number(done[2]!.replace(/,/g, '')) };
  if (/cancelled|failed/.test(said)) return { state: 'failed' };
  if (/Context compaction started/.test(said)) return { state: 'running' };
  return null;
};
const COMPACT: AcpCompact = { command: '/compact', notice };

// `null` and not `undefined` for "no compaction": an `undefined` argument would take the default.
function rig(env: Record<string, string> = {}, compact: AcpCompact | null = COMPACT, compactWaitMs?: number) {
  const child = nodeSpawn(process.execPath, [FAKE], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  child.stderr.resume();
  const events: NormalizedEvent[] = [];
  const driver = new AcpSessionDriver({
    io: { stdin: child.stdin, stdout: child.stdout },
    host: { emit: (ev) => { events.push(ev); }, requestPermission: async () => ({ allow: false }) },
    cwd: TMP_HOME, systemPrompt: 'You are a Timon agent.', model: null, resumeSession: null, mcpServers: async () => [],
    permissionsByAgent: false, profileId: 'kimi-code',
    ...(compact ? { compact } : {}),
    ...(compactWaitMs !== undefined ? { compactWaitMs } : {}),
  });
  return { driver, events, close: () => { driver.close(); child.kill('SIGKILL'); } };
}

const said = (events: NormalizedEvent[]): string =>
  events.filter((e) => e.type === 'assistant_delta').map((e) => (e.payload as { text: string }).text).join('');
const boundaries = (events: NormalizedEvent[]) =>
  events.filter((e) => e.type === 'system' && (e.payload as { subtype?: string }).subtype === 'compact_boundary');
const result = (events: NormalizedEvent[]) => events.filter((e) => e.type === 'result').at(-1)?.payload as Record<string, unknown> | undefined;

async function calls(r: ReturnType<typeof rig>): Promise<string[]> {
  const from = r.events.length;
  await r.driver.prompt('calls');
  return JSON.parse(said(r.events.slice(from))) as string[];
}

test('the command goes alone, the turn waits for the compaction, and ends on its boundary', async () => {
  const r = rig();
  try {
    await r.driver.start();
    assert.equal((await r.driver.prompt('/compact')).stopReason, 'end_turn');
    const [boundary] = boundaries(r.events);
    assert.ok(boundary, 'a compact_boundary');
    assert.deepEqual((boundary.payload as { compact_metadata: unknown }).compact_metadata, { trigger: 'manual', pre_tokens: 12345, post_tokens: 1234 });
    const order = r.events.map((e) => e.type);
    assert.ok(order.indexOf('system') < order.lastIndexOf('result'), 'the boundary comes before the turn ends');
    assert.match(said(r.events), /Compaction completed\./, 'the agent\'s own words stay in the thread');
    assert.equal(result(r.events)?.is_error, false);
    // The first prompt of a fresh session would carry Timon's instructions in front: not this one.
    assert.deepEqual(await calls(r), ['compact blocks=1']);
  } finally {
    r.close();
  }
});

test('a compaction that is cancelled ends the turn without a boundary', async () => {
  const r = rig({ FAKE_KIMI_COMPACT: 'cancel' });
  try {
    await r.driver.start();
    assert.equal((await r.driver.prompt('/compact')).stopReason, 'end_turn');
    assert.equal(boundaries(r.events).length, 0);
  } finally {
    r.close();
  }
});

test('a compaction that cannot start ends with the agent\'s reply, without waiting', async () => {
  const r = rig({ FAKE_KIMI_COMPACT: 'refuse' }, COMPACT, 60_000);
  try {
    await r.driver.start();
    const started = Date.now();
    assert.equal((await r.driver.prompt('/compact')).stopReason, 'end_turn');
    assert.ok(Date.now() - started < 10_000);
    assert.equal(boundaries(r.events).length, 0);
  } finally {
    r.close();
  }
});

test('an agent that never says its compaction ended frees the session after the wait, with an error', async () => {
  const r = rig({ FAKE_KIMI_COMPACT: 'silent' }, COMPACT, 200);
  try {
    await r.driver.start();
    await r.driver.prompt('/compact');
    assert.equal(boundaries(r.events).length, 0);
    assert.equal(result(r.events)?.is_error, true);
    assert.match(String(result(r.events)?.error), /did not say its compaction ended/);
  } finally {
    r.close();
  }
});

test('a stop while the compaction runs ends the wait, and the turn is cancelled', async () => {
  const r = rig({ FAKE_KIMI_COMPACT: 'silent' }, COMPACT, 60_000);
  try {
    await r.driver.start();
    const turn = r.driver.prompt('/compact');
    setTimeout(() => { void r.driver.cancel(); }, 100);
    assert.equal((await turn).stopReason, 'cancelled');
    assert.equal(boundaries(r.events).length, 0);
  } finally {
    r.close();
  }
});

test('without a declared compaction, `/compact` is an ordinary prompt, behind Timon\'s instructions', async () => {
  const r = rig({}, null);
  try {
    await r.driver.start();
    await r.driver.prompt('/compact');
    assert.equal(boundaries(r.events).length, 0);
    assert.match(said(r.events), /sent to the model/);
  } finally {
    r.close();
  }
});

test('a notice that throws or answers nonsense says nothing: the turn still ends', async () => {
  for (const bad of [() => { throw new Error('boom'); }, () => ({ state: 'maybe' }) as unknown as AcpCompactNotice]) {
    const r = rig({}, { command: '/compact', notice: bad }, 60_000);
    try {
      await r.driver.start();
      assert.equal((await r.driver.prompt('/compact')).stopReason, 'end_turn');
      assert.equal(boundaries(r.events).length, 0);
    } finally {
      r.close();
    }
  }
});

test('the definition declares the command to the compaction runner, and refuses a malformed one', () => {
  const services = { mcp: async () => ({ servers: [] }) } as unknown as Parameters<typeof defineProvider>[0];
  const spec = { id: 'acme', args: ['acp'], binary: { names: ['acme-agent'] } };
  assert.deepEqual(defineProvider(services, { ...spec, compact: COMPACT }).session?.compact, { command: '/compact' });
  assert.equal(defineProvider(services, spec).session?.compact, undefined);
  for (const command of ['compact', '/compact now', '', '/']) {
    assert.throws(() => defineProvider(services, { ...spec, compact: { command, notice } }), /one slash command/, command);
  }
  assert.throws(() => defineProvider(services, { ...spec, compact: { command: '/compact' } as unknown as AcpCompact }), /must read the agent's words/);
});
