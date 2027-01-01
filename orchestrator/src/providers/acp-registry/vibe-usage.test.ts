/**
 * Mistral Vibe's plan usage: what its `/usage` command answers (`parseVibeUsage`), and the short ACP
 * session that asks it (`createVibeUsage`), over a scripted conversation. Nothing here starts a
 * program. Every figure is made up.
 */
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import type { AcpConversation } from '../../backends/acp/conversation-transport.js';

const { parseVibeUsage, createVibeUsage } = await import('./vibe-usage.js');
const { isUsageNotSignedInError } = await import('../../backends/usage-error.js');
const { accountUsageProblems } = await import('../../backends/account-usage.js');
const { usageVerdict } = await import('../../backend-recheck.js');

const NOW = Date.parse('2026-06-10T12:00:00Z');
const local = (year: number, month: number, day: number, hour: number, minute: number): string =>
  new Date(year, month - 1, day, hour, minute).toISOString();

/* ── Parser ─────────────────────────────────────────────────────────────── */

const monthly = (text: string, now = NOW) => parseVibeUsage(text, now)!.windows.monthly;
const weekly = (line: string, now = NOW) => parseVibeUsage(`Vibe plan: 10% used.\n${line}`, now)!.windows.seven_day;

test('the month: a percentage and a reset at midnight UTC of the day given', () => {
  const usage = parseVibeUsage('Vibe plan: 42% used, resets on 1 Jul 2026.', NOW);
  assert.deepEqual(usage, { windows: { monthly: { utilization: 42, resets_at: '2026-07-01T00:00:00.000Z' } }, extra: null });
  assert.deepEqual(accountUsageProblems(usage), []);
});

test('the month without a reset, and with either sentence after it', () => {
  assert.deepEqual(monthly('Vibe plan: 12% used.'), { utilization: 12, resets_at: null });
  assert.deepEqual(monthly('Vibe plan: 42% used, resets on 1 Jul 2026. Pay-as-you-go is on: usage past 100% is billed.'),
    { utilization: 42, resets_at: '2026-07-01T00:00:00.000Z' });
  assert.deepEqual(monthly('Vibe plan: 100% used. Vibe Code is paused until it resets.'), { utilization: 100, resets_at: null });
});

test('a reset day that has already begun in UTC moves to the following midnight', () => {
  assert.equal(monthly('Vibe plan: 3% used, resets on 10 Jun 2026.')!.resets_at, '2026-06-11T00:00:00.000Z');
  assert.equal(monthly('Vibe plan: 3% used, resets on 31 Dec 2026.', Date.parse('2026-12-31T08:00:00Z'))!.resets_at,
    '2027-01-01T00:00:00.000Z');
});

test('the week is a second window, its reset in local time', () => {
  const usage = parseVibeUsage('Vibe plan: 42% used, resets on 1 Jul 2026.\r\n- Week: 70% used, resets Mon 15 Jun 09:00.', NOW)!;
  assert.deepEqual(usage.windows.seven_day, { utilization: 70, resets_at: local(2026, 6, 15, 9, 0) });
  assert.equal(usage.windows.monthly!.utilization, 42);
  assert.deepEqual(accountUsageProblems(usage), []);
});

test('the week takes the year that puts its reset nearest to now', () => {
  assert.equal(weekly('- Week: 5% used, resets Fri 1 Jan 09:00.', Date.parse('2026-12-31T12:00:00Z'))!.resets_at,
    local(2027, 1, 1, 9, 0));
  assert.equal(weekly('- Week: 5% used, resets Thu 31 Dec 23:00.', Date.parse('2027-01-01T06:00:00Z'))!.resets_at,
    local(2026, 12, 31, 23, 0));
});

test('the week full, unstarted, or without a reset', () => {
  assert.deepEqual(weekly('- Week: 100% used, resets Mon 15 Jun 09:00. Vibe Code is paused until it resets.'),
    { utilization: 100, resets_at: local(2026, 6, 15, 9, 0) });
  assert.deepEqual(weekly('- Week: 100% used. Vibe Code is paused until it resets.'), { utilization: 100, resets_at: null });
  assert.deepEqual(weekly('- Week: starts with your next request.'), { utilization: 0, resets_at: null });
  assert.deepEqual(weekly('- Week: 8% used.'), { utilization: 8, resets_at: null });
});

test('past 100% reads as full when Vibe says the window is spent or billed', () => {
  assert.equal(monthly('Vibe plan: 104% used. Pay-as-you-go is on: usage past 100% is billed.')!.utilization, 100);
  assert.equal(monthly('Vibe plan: 101% used. Vibe Code is paused until it resets.')!.utilization, 100);
  assert.equal(weekly('- Week: 103% used. Vibe Code is paused until it resets.')!.utilization, 100);
  const billed = 'Vibe plan: 60% used. Pay-as-you-go is on: usage past 100% is billed.\n- Week: 120% used.';
  assert.equal(parseVibeUsage(billed, NOW)!.windows.seven_day!.utilization, 100);
});

test('a spent plan keeps the backend aside until its reset, unless the rest is billed', () => {
  const verdict = (text: string) => usageVerdict(parseVibeUsage(text, NOW)!, NOW);
  const resetsAt = Date.parse('2026-07-01T00:00:00Z');
  assert.deepEqual(verdict('Vibe plan: 100% used, resets on 1 Jul 2026. Vibe Code is paused until it resets.'),
    { state: 'dry', resetsAt, window: 'monthly' });
  const billed = ' Pay-as-you-go is on: usage past 100% is billed.';
  assert.equal(verdict(`Vibe plan: 100% used, resets on 1 Jul 2026.${billed}`), null);
  assert.equal(verdict(`Vibe plan: 60% used, resets on 1 Jul 2026.${billed}\n- Week: 100% used, resets Mon 15 Jun 09:00.`), null);
});

test('no plan usage to show is null, never a zero', () => {
  for (const text of [
    'No Vibe plan usage to show. It needs a Vibe plan and a Mistral model.',
    'Your API key is billed per use, so there is no Vibe plan usage to show.',
    'Codestral keys have no Vibe plan usage to show.',
    'Vibe plan usage only counts Mistral models. Switch to a Mistral model to see it.',
  ]) assert.equal(parseVibeUsage(text, NOW), null, text);
});

test('signed out is the typed error', () => {
  assert.throws(() => parseVibeUsage('Sign in to Mistral to see your Vibe plan usage.', NOW), isUsageNotSignedInError);
});

test('a failed reading and any unknown wording throw, without quoting the answer', () => {
  const unknown = [
    'Couldn\'t read your Vibe plan usage. Try again later.',
    'Couldn\'t read your Vibe plan usage. Try again in a moment.',
    'Couldn\'t read your Team plan usage. Your admin can see it.',
    '',
    'Vibe plan: 101% used.',
    'Vibe plan: % used.',
    'Vibe plan: lots used.',
    'Vibe plan: -1% used.',
    'Vibe plan: 42% used, resets on 31 Apr 2026.',
    'Vibe plan: 42% used, resets on 1 Foo 2026.',
    'Vibe plan: 42% used. Something new.',
    'Vibe plan: 42% used.\n- Week: 101% used.',
    'Vibe plan: 42% used.\n- Week: 5% used, resets Mon 15 Jun 25:00.',
    'Vibe plan: 42% used.\n- Day: 5% used.',
    'Vibe plan: 42% used.\n- Week: 5% used.\n- Day: 5% used.',
    `SECRET-MARKER ${'x'.repeat(5_000)}`,
  ];
  for (const text of unknown) {
    assert.throws(() => parseVibeUsage(text, NOW), (error: unknown) => {
      assert.ok(error instanceof Error && !isUsageNotSignedInError(error), text);
      assert.ok(error.message.length < 200 && !error.message.includes('SECRET-MARKER'), error.message);
      assert.match(error.message, /Mistral Vibe/);
      return true;
    }, text.slice(0, 60));
  }
});

/* ── Probe ──────────────────────────────────────────────────────────────── */

type Message = { id?: number; method?: string; params?: Record<string, unknown>; result?: unknown };

type Script = {
  /** Commands announced after `session/new`; null: no announcement at all. */
  commands?: Array<{ name: string; description: string }> | null;
  answer?: string;
  /** Stays silent on these methods. */
  silent?: string[];
  /** JSON-RPC error code answered to `session/new`. */
  newSessionError?: number;
  /** Asks for a permission before it answers the prompt. */
  asksPermission?: boolean;
};

const USAGE_COMMAND = { name: 'usage', description: 'Show Vibe plan usage and when it resets' };
const ANSWER = 'Vibe plan: 25% used, resets on 1 Jul 2026.';

/** A conversation whose peer plays Vibe as `script` says. */
function fakeVibe(script: Script = {}) {
  const received: Message[] = [];
  const listeners = new Set<(chunk: Uint8Array) => void>();
  let stops = 0;
  let cwd: string | null = null;
  let cwdExisted = false;
  let end!: () => void;
  const exited = new Promise<void>((resolve) => { end = resolve; });
  const say = (...messages: object[]): void => {
    const text = messages.map((m) => `${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`).join('');
    for (const listener of [...listeners]) listener(Buffer.from(text));
  };
  const update = (sessionId: string, body: object) => ({ method: 'session/update', params: { sessionId, update: body } });
  const chunk = (sessionId: string, text: string) =>
    update(sessionId, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } });

  const reply = (m: Message): void => {
    if (!m.method || script.silent?.includes(m.method)) return;
    if (m.method === 'initialize') {
      say({ id: m.id, result: { protocolVersion: 1, agentCapabilities: { sessionCapabilities: { close: {} } }, authMethods: [] } });
    } else if (m.method === 'session/new') {
      cwd = m.params!.cwd as string;
      cwdExisted = existsSync(cwd);
      if (script.newSessionError) { say({ id: m.id, error: { code: script.newSessionError, message: 'agent text' } }); return; }
      const commands = script.commands === undefined ? [USAGE_COMMAND] : script.commands;
      // In one write: the announcement may be read before the reply is acted on.
      say({ id: m.id, result: { sessionId: 's-1' } },
        ...(commands ? [update('s-1', { sessionUpdate: 'available_commands_update', availableCommands: commands })] : []));
    } else if (m.method === 'session/prompt') {
      const answer = script.answer ?? ANSWER;
      say(
        ...(script.asksPermission ? [{
          id: 900, method: 'session/request_permission',
          params: { sessionId: 's-1', toolCall: {}, options: [{ optionId: 'yes', name: 'Allow', kind: 'allow_once' }] },
        }] : []),
        chunk('another-session', 'Vibe plan: 99% used.'),
        chunk('s-1', answer.slice(0, 5)),
        chunk('s-1', answer.slice(5)),
        { id: m.id, result: { stopReason: 'end_turn' } },
      );
    } else {
      say({ id: m.id, result: {} });
    }
  };

  const conversation: AcpConversation = {
    cwd: process.cwd(),
    write(data) {
      for (const line of Buffer.from(data as Uint8Array).toString().split('\n').filter(Boolean)) {
        const message = JSON.parse(line) as Message;
        received.push(message);
        queueMicrotask(() => reply(message));
      }
    },
    onData(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    exited,
    stderr: () => '',
    async stop() { stops += 1; end(); },
  };
  return {
    conversation,
    received,
    methods: () => received.flatMap((m) => (m.method ? [m.method] : [])),
    stops: () => stops,
    scratch: () => ({ cwd, existed: cwdExisted }),
  };
}

/** A gauge over a fresh fake Vibe per start, on a clock the test moves. */
function gauge(script: Script = {}, limits: { timeoutMs?: number; announceMs?: number } = {}) {
  const started: ReturnType<typeof fakeVibe>[] = [];
  const clock = { now: NOW };
  const read = createVibeUsage({
    open: async () => {
      const vibe = fakeVibe(script);
      started.push(vibe);
      return vibe.conversation;
    },
    now: () => clock.now,
    ...limits,
  });
  return { read, started, clock };
}

test('one session: asks /usage, closes, stops, removes its scratch folder', async () => {
  const { read, started } = gauge();
  assert.deepEqual(await read(), { windows: { monthly: { utilization: 25, resets_at: '2026-07-01T00:00:00.000Z' } }, extra: null });
  const vibe = started[0]!;
  assert.deepEqual(vibe.methods(), ['initialize', 'session/new', 'session/prompt', 'session/close']);
  assert.deepEqual(vibe.received[2]!.params, { sessionId: 's-1', prompt: [{ type: 'text', text: '/usage' }] });
  assert.deepEqual(vibe.received[1]!.params!.mcpServers, []);
  assert.equal(vibe.stops(), 1);
  const { cwd, existed } = vibe.scratch();
  assert.notEqual(cwd, process.cwd());
  assert.equal(existed, true);
  assert.equal(existsSync(cwd!), false);
});

test('a permission Vibe asks for is never granted', async () => {
  const { read, started } = gauge({ asksPermission: true });
  await read();
  const answer = started[0]!.received.find((m) => m.id === 900);
  assert.deepEqual(answer!.result, { outcome: { outcome: 'cancelled' } });
});

test('without the usage command, /usage is never sent: it would be a billed prompt', async () => {
  for (const commands of [[], [{ name: 'compact', description: 'Compact' }], [{ name: 'usage', description: 'A skill of my own' }], null]) {
    const { read, started } = gauge({ commands }, { announceMs: 30 });
    await assert.rejects(read(), /update.*3\.2\.5/i);
    assert.equal(started[0]!.methods().includes('session/prompt'), false, JSON.stringify(commands));
    assert.equal(started[0]!.stops(), 1);
  }
});

test('auth required on session/new is signed out', async () => {
  const { read, started } = gauge({ newSessionError: -32000 });
  await assert.rejects(read(), isUsageNotSignedInError);
  assert.equal(started[0]!.stops(), 1);
});

test('another refusal names its code, not the agent\'s text', async () => {
  const { read } = gauge({ newSessionError: -32603 });
  await assert.rejects(read(), (error: Error) => /-32603/.test(error.message) && !error.message.includes('agent text'));
});

test('silence runs into the deadline and the process is stopped', async () => {
  for (const method of ['initialize', 'session/new', 'session/prompt']) {
    const { read, started } = gauge({ silent: [method] }, { timeoutMs: 60 });
    await assert.rejects(read(), /did not answer in time/, method);
    assert.equal(started[0]!.stops(), 1, method);
  }
});

test('a program that cannot start says so', async () => {
  const read = createVibeUsage({ open: async () => { throw new Error('spawn failed at /some/path'); } });
  await assert.rejects(read(), (error: Error) => /could not be started/.test(error.message) && !error.message.includes('/some/path'));
});

test('an endless answer is refused', async () => {
  const { read, started } = gauge({ answer: `Vibe plan: 25% used.${' '.repeat(10_000)}` });
  await assert.rejects(read(), /unexpected size/);
  assert.equal(started[0]!.stops(), 1);
});

test('a reading is reused for 15 minutes, unless forced or older than notBefore', async () => {
  const { read, started, clock } = gauge();
  await read();
  clock.now += 14 * 60_000;
  await read();
  await read({ notBefore: NOW - 1 });
  assert.equal(started.length, 1);
  await read({ notBefore: NOW + 1 });
  assert.equal(started.length, 2);
  await read({ force: true });
  assert.equal(started.length, 3);
  clock.now += 15 * 60_000;
  await read();
  assert.equal(started.length, 4);
});

test('no plan usage is cached like a reading', async () => {
  const { read, started, clock } = gauge({ answer: 'Codestral keys have no Vibe plan usage to show.' });
  assert.equal(await read(), null);
  clock.now += 14 * 60_000;
  assert.equal(await read(), null);
  assert.equal(started.length, 1);
});

test('a failure is kept a minute, signed out 15 minutes; notBefore retries neither', async () => {
  const failed = gauge({ answer: 'Couldn\'t read your Vibe plan usage. Try again later.' });
  await assert.rejects(failed.read());
  failed.clock.now += 59_000;
  await assert.rejects(failed.read({ notBefore: failed.clock.now }));
  assert.equal(failed.started.length, 1);
  failed.clock.now += 2_000;
  await assert.rejects(failed.read());
  assert.equal(failed.started.length, 2);

  const signedOut = gauge({ answer: 'Sign in to Mistral to see your Vibe plan usage.' });
  await assert.rejects(signedOut.read(), isUsageNotSignedInError);
  signedOut.clock.now += 14 * 60_000;
  await assert.rejects(signedOut.read(), isUsageNotSignedInError);
  assert.equal(signedOut.started.length, 1);
});

test('two callers share one process', async () => {
  const { read, started } = gauge();
  const [a, b] = await Promise.all([read(), read({ force: true })]);
  assert.equal(a, b);
  assert.equal(started.length, 1);
});
