import './test-home.js';
/**
 * `auto_fallback: false` keeps an agent on its own backend (issue #598): none of
 * the automatic levels moves it (chat, spawn, wake, pilot, series switchover),
 * a fallback someone declared still does, and an agent with the default config
 * moves as before.
 */
import '../tests/helpers/unfenced.js';
import '../tests/helpers/paid-license.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { randomUUID } from 'node:crypto';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
process.env.TIMON_FALLBACK_ENABLED = '1';
process.env.TIMON_FALLBACK_BACKEND = 'codex';
process.env.TIMON_FALLBACK_MODEL = '';

const { getHost } = await import('./host/index.js');
const { spawnAgent, upsertAgent, patchAgentConfig, getAgent, listAgents } = await import('./agent.js');
const { dbApi } = await import('./db.js');
const { backendNames } = await import('./backends/index.js');
const {
  clearBackendCooldown, fallbackFor, noteBackendRateLimit, redirectIfStillDry, redirectTaskSpawn, switchSeriesToFallback,
} = await import('./backend-fallback.js');
const { seriesPlanDefaults } = await import('./series-plan-defaults.js');
const { mountOfficialProviders, stubCliBinaries, stubCodexSignIn } = await import('../tests/helpers/official-providers.js');
await stubCliBinaries('claude', 'codex');
await stubCodexSignIn();
await mountOfficialProviders();

const agent = (name: string, extra: Record<string, unknown> = {}): string => {
  upsertAgent({ name, system_prompt: 'Test agent.', config: {
    cwd: process.env.TIMON_HOME, backend: 'claude', model: 'sonnet', role: 'coder',
    skills: [], mcp_servers: [], memory_scope: 'NONE', permission_mode: 'acceptEdits', ...extra,
  } });
  return name;
};
const LOOSE = agent('loose.coder');
const PINNED = agent('pinned.coder', { auto_fallback: false });

const dryClaude = (): void => noteBackendRateLimit('claude', {
  kind: 'rate_limit', window: 'five_hour', resetsAt: Date.now() + 3600_000, source: 'event', pending: false,
});
beforeEach(() => { for (const backend of backendNames()) clearBackendCooldown(backend); });

test('the default is on, and a full rewrite that omits the switch keeps it', () => {
  assert.ok(!('auto_fallback' in getAgent(LOOSE)!), 'never set: not answered, read as on');
  assert.equal(getAgent(PINNED)!.auto_fallback, false);
  assert.equal(listAgents().find((a) => a.name === PINNED)!.auto_fallback, false);
  agent(PINNED);
  assert.equal(getAgent(PINNED)!.auto_fallback, false);
  patchAgentConfig(PINNED, { auto_fallback: true });
  assert.ok(fallbackFor('claude', { seriesId: null, scope: 'code', agentName: PINNED }), 'read live: switched back on, it moves');
  patchAgentConfig(PINNED, { auto_fallback: false });
});

test('the automatic levels leave the agent; a declared fallback still moves it', () => {
  for (const scope of ['code', 'orchestrator'] as const) {
    assert.equal(fallbackFor('claude', { seriesId: null, scope, agentName: LOOSE })?.backend, 'codex', scope);
    assert.equal(fallbackFor('claude', { seriesId: null, scope, agentName: PINNED }), null, scope);
  }
  const declared = { backend: 'codex' as const, model: 'gpt-6.1-sol' };
  assert.deepEqual(fallbackFor('claude', { seriesId: null, scope: 'code', agentName: PINNED }, declared), declared);
  const seriesId = randomUUID();
  dbApi.setSeriesFallback(seriesId, 'code', 'codex', 'gpt-6.1-sol');
  assert.deepEqual(fallbackFor('claude', { seriesId, scope: 'code', agentName: PINNED }), declared);
});

test('a task spawn and a wake on a dry backend are not redirected', async () => {
  dryClaude();
  const scope = (agentName: string) => ({ seriesId: null, scope: 'code' as const, agentName });
  assert.equal((await redirectTaskSpawn('claude', scope(LOOSE)))?.backend, 'codex');
  assert.equal(await redirectTaskSpawn('claude', scope(PINNED)), null);
  const wake = (agentName: string) => ({ seriesId: null, scope: 'orchestrator' as const, agentName });
  assert.equal((await redirectIfStillDry('claude', wake(LOOSE)))?.backend, 'codex');
  assert.equal(await redirectIfStillDry('claude', wake(PINNED)), null);
});

test('a series switchover moves the tasks of the other agents only, whichever comes first', async () => {
  for (const order of [[PINNED, LOOSE], [LOOSE, PINNED]]) {
    const pilot = randomUUID();
    dbApi.createMission(pilot, LOOSE, 'pilot');
    dbApi.setMissionLlmOverrides(pilot, 'codex', null);
    const ids = new Map(order.map((name) => [name, randomUUID()] as const));
    for (const name of order) {
      dbApi.createTask(ids.get(name)!, name, name, { creatorMissionId: pilot, type: 'code' });
      dbApi.setTaskInterrupted(ids.get(name)!, 'rate_limit', 'quota', null);
      assert.equal(dbApi.getTask(ids.get(name)!)!.status, 'BLOCKED');
    }
    dryClaude();
    await switchSeriesToFallback(dbApi.seriesIdForMission(pilot)!, { pilotMissionId: pilot, reason: 'claude dry' });
    const moved = dbApi.getTask(ids.get(LOOSE)!)!;
    assert.deepEqual([moved.backend_override, moved.status], ['codex', 'PENDING']);
    const kept = dbApi.getTask(ids.get(PINNED)!)!;
    assert.deepEqual([kept.backend_override, kept.status], [null, 'BLOCKED'], 'waits on its own backend');
  }
});

test('a series switchover still follows a rule declared for the series', async () => {
  const pilot = randomUUID();
  dbApi.createMission(pilot, LOOSE, 'pilot');
  const task = randomUUID();
  dbApi.createTask(task, 'declared', PINNED, { creatorMissionId: pilot, type: 'code' });
  const seriesId = dbApi.seriesIdForMission(pilot)!;
  dbApi.setSeriesFallback(seriesId, 'code', 'codex', 'gpt-6.1-sol');
  await switchSeriesToFallback(seriesId, { pilotMissionId: pilot, ruleScope: 'code' });
  assert.equal(dbApi.getTask(task)!.backend_override, 'codex');
});

test('the planning form offers no automatic fallback for such an agent', () => {
  const mission = (name: string): string => {
    const id = randomUUID();
    dbApi.createMission(id, name, 'plan');
    return id;
  };
  assert.ok(seriesPlanDefaults(mission(LOOSE), LOOSE).orchestrator?.fallback);
  assert.equal(seriesPlanDefaults(mission(PINNED), PINNED).orchestrator?.fallback, undefined);
});

test('a chat: a real 429 moves the default agent only, a failed sign-in moves nobody', { timeout: 30_000 }, async () => {
  const host = getHost();
  const original = host.spawn;
  const children: ChildProcessWithoutNullStreams[] = [];
  host.spawn = (() => {
    const child = new EventEmitter() as ChildProcessWithoutNullStreams;
    child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
    child.stdin.resume();
    child.pid = 4242; child.exitCode = null; child.signalCode = null;
    child.kill = () => { child.exitCode = 0; child.emit('exit', 0); child.emit('close', 0); return true; };
    children.push(child);
    return child;
  }) as unknown as typeof host.spawn;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 100));
  const failTurn = async (name: string, result: string): Promise<string> => {
    for (const backend of backendNames()) clearBackendCooldown(backend);
    const id = await spawnAgent(name, 'Answer me.');
    const emit = (event: unknown) => children.at(-1)!.stdout.emit('data', Buffer.from(`${JSON.stringify(event)}\n`));
    emit({ type: 'system', subtype: 'init', session_id: randomUUID() });
    emit({ type: 'result', subtype: 'success', is_error: true, api_error_status: 429, result,
      usage: { input_tokens: 3, output_tokens: 0 }, num_turns: 2, duration_ms: 5000 });
    return id;
  };
  try {
    const signIn = await failTurn(LOOSE, 'HTTP 429 … no Claude subscription login found');
    await settle();
    assert.equal(dbApi.getBackendCooldown('claude'), undefined, 'the backend is not sidelined');
    assert.equal(dbApi.getMission(signIn)!.backend_override, null, 'the conversation stays');
    assert.notEqual(dbApi.getMission(signIn)!.interrupted_reason, 'rate_limit');

    const pinned = await failTurn(PINNED, "You've hit your session limit");
    await settle();
    assert.ok(dbApi.getBackendCooldown('claude'), 'the quota is still recorded');
    assert.equal(dbApi.getMission(pinned)!.backend_override, null);
    assert.equal(dbApi.getMission(pinned)!.interrupted_reason, 'rate_limit', 'paused, with its reason');

    const loose = await failTurn(LOOSE, "You've hit your session limit");
    const deadline = Date.now() + 8000;
    while (dbApi.getMission(loose)!.backend_override !== 'codex') {
      assert.ok(Date.now() < deadline, 'the default agent moves to its fallback');
      await settle();
    }
  } finally {
    for (const child of children) if (child.exitCode === null) child.kill();
    host.spawn = original;
  }
});
