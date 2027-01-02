/**
 * `missions.send(…, { fallback })` and the quota a `turn_complete` carries (API 45):
 * a plugin that drives a conversation learns that a subscription ran dry, and goes
 * on with the next backend of the chain, in the same conversation.
 */
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import '../../tests/helpers/no-load-gate.js';
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { randomUUID } from 'node:crypto';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import type { BusEvent } from '../bus.js';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
process.env.TIMON_FALLBACK_ENABLED = '1';
// The conversations of this file stay open together, more than the lower ceiling of the day allows.
process.env.TIMON_HARD_MAX_LIVE_MISSIONS = '500';
const { stubCliBinaries, stubCodexSignIn } = await import('../../tests/helpers/official-providers.js');
await stubCliBinaries('claude', 'codex');
await stubCodexSignIn();
await import('../../tests/helpers/claude-provider.js');
const { getHost } = await import('../host/index.js');
const { spawnAgent, upsertAgent, getTurnState, killAgent } = await import('../agent.js');
const { dbApi } = await import('../db.js');
const { bus } = await import('../bus.js');
const { clearBackendCooldown, fallbackFor, noteBackendRateLimit } = await import('../backend-fallback.js');
const { catalogBackend } = await import('../backends/index.js');
const { purgeMissionRows } = await import('../mission-purge.js');
const { TimonConfigSchema } = await import('../config/schema.js');
const { setConfig, resetConfig } = await import('../config/load.js');
const { resetPluginPolicyState } = await import('./policy.js');
const { missionControlFor, PluginMissionError } = await import('./missions-facade.js');

type Launch = { child: ChildProcessWithoutNullStreams; args: readonly string[]; input: string[] };
const launches: Launch[] = [];
const host = getHost();
const originalSpawn = host.spawn;
host.spawn = ((_cmd: string, args: readonly string[]) => {
  const child = new EventEmitter() as ChildProcessWithoutNullStreams;
  child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
  child.pid = 4244; child.exitCode = null; child.signalCode = null;
  child.kill = () => { child.exitCode = 0; child.emit('exit', 0); child.emit('close', 0); return true; };
  const launch: Launch = { child, args: args ?? [], input: [] };
  child.stdin.on('data', (data: Buffer) => { launch.input.push(data.toString()); });
  launches.push(launch);
  return child;
}) as typeof host.spawn;
const missions: string[] = [];
after(() => {
  for (const id of missions) killAgent(id, { source: 'test' });
  for (const { child } of launches) if (child.exitCode === null) child.kill();
  host.spawn = originalSpawn;
  resetConfig(); resetPluginPolicyState();
});

const PLUGIN = 'goals';
const REOPENS = Math.floor((Date.now() + 3_600_000) / 1000) * 1000;
const limit = { kind: 'rate_limit' as const, window: 'five_hour', resetsAt: REOPENS, source: 'event' as const, pending: false };
beforeEach(() => {
  setConfig(TimonConfigSchema.parse({ pluginPolicy: { spawn: { approved: [PLUGIN], byPlugin: { [PLUGIN]: null } } } }));
  resetPluginPolicyState();
  for (const backend of ['claude', 'codex']) clearBackendCooldown(backend);
});

const emit = (launch: Launch, event: unknown): void => { launch.child.stdout.emit('data', Buffer.from(`${JSON.stringify(event)}\n`)); };
async function until(check: () => boolean, label: string): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** A conversation on claude, which goes to `next` when claude is dry (`null`: nowhere). */
async function chat({ next = 'codex', ended = true }: { next?: string | null; ended?: boolean } = {}): Promise<{ id: string; launch: Launch }> {
  const agent = `send-${randomUUID().slice(0, 8)}`;
  upsertAgent({ name: agent, system_prompt: 'Test agent.', config: {
    cwd: process.env.TIMON_HOME, backend: 'claude', model: 'opus', skills: [], mcp_servers: [], memory_scope: 'NONE',
  } });
  const id = await spawnAgent(agent, 'First question.');
  missions.push(id);
  dbApi.setSeriesFallback(dbApi.seriesIdForMission(id) ?? id, 'orchestrator', next, null);
  const launch = launches.at(-1)!;
  if (ended) {
    emit(launch, { type: 'system', subtype: 'init', session_id: `session-${id}` });
    emit(launch, { type: 'result', subtype: 'success', is_error: false, result: 'Answered.' });
    assert.notEqual(getTurnState(id)?.turnActive, true);
  }
  return { id, launch };
}
const control = () => missionControlFor({ pluginId: PLUGIN, viewer: { id: 'root', isSuperadmin: true, permissions: [] }, transcript: false });
const NEXT = 'Go on with the goal.';
const reached = (from: number): Launch[] => launches.slice(from).filter((l) => [...l.args, ...l.input].join('\n').includes(NEXT));

test('a dry backend refuses the message, with the reopening; `exhausted` sends it on the next one', async () => {
  const { id } = await chat();
  noteBackendRateLimit('claude', limit);
  await assert.rejects(control().send(id, NEXT), (err: unknown) =>
    err instanceof PluginMissionError && err.code === 'backend_exhausted' && err.resetsAt === REOPENS);
  const count = launches.length;
  const sent = await control().send(id, NEXT, { fallback: 'exhausted' });
  assert.equal(sent.switched?.from, 'claude');
  assert.equal(sent.switched?.backend, 'codex');
  assert.equal(dbApi.getMission(id)?.backend_override, 'codex');
  await until(() => reached(count).length === 1, 'the message on the next backend');
  assert.equal(dbApi.listEvents(id).filter((e) => e.type === 'user' && e.payload.includes(NEXT)).length, 1, 'kept once in the thread');
});

test('`exhausted` with nowhere to go stays a refusal, and a healthy backend keeps the conversation', async () => {
  const stuck = await chat({ next: null });
  noteBackendRateLimit('claude', limit);
  await assert.rejects(control().send(stuck.id, NEXT, { fallback: 'exhausted' }), (err: unknown) =>
    err instanceof PluginMissionError && err.code === 'backend_exhausted');
  clearBackendCooldown('claude');
  const healthy = await chat();
  assert.deepEqual(await control().send(healthy.id, NEXT, { fallback: 'exhausted' }), { resumed: false });
  assert.notEqual(dbApi.getMission(healthy.id)?.backend_override, 'codex');
});

test('`now` leaves a backend that still answers, and stays when there is nowhere to go', async () => {
  const { id } = await chat();
  assert.equal((await control().send(id, NEXT, { fallback: 'now' })).switched?.backend, 'codex');
  const alone = await chat({ next: null });
  assert.deepEqual(await control().send(alone.id, NEXT, { fallback: 'now' }), { resumed: false });
  const busy = await chat({ ended: false });
  await assert.rejects(control().send(busy.id, NEXT, { fallback: 'now' }), (err: unknown) =>
    err instanceof PluginMissionError && err.code === 'turn_in_progress');
  await assert.rejects(control().send(id, NEXT, { fallback: 'later' as never }), (err: unknown) =>
    err instanceof PluginMissionError && err.code === 'invalid');
});

test('`instructions` reach the agent with the message, and the thread keeps them folded above it', async () => {
  const { id } = await chat();
  const shown = () => dbApi.listEvents(id).filter((e) => e.type === 'user').map((e) => JSON.parse(e.payload) as {
    message: { content: string }; timon_origin?: unknown;
  }).filter((e) => JSON.stringify(e).includes(NEXT));
  const folded = (payload: object) => {
    const found = /"parts":(\[.*?\}\])/.exec(JSON.stringify(payload))?.[1];
    return (JSON.parse(found ?? 'null') as Array<{ kind: string; text: string }> | null)?.map(({ kind, text }) => [kind, text.trim()]);
  };
  const expected = [['instruction', 'Run the tests first.\n\n---'], ['text', NEXT]];
  const count = launches.length;
  await control().send(id, NEXT, { instructions: 'Run the tests first.' });
  assert.deepEqual(folded(shown()[0]!), expected);
  emit(launches.at(-1)!, { type: 'result', subtype: 'success', is_error: false, result: 'Done.' });
  // The same on the way to another backend.
  const moved = await control().send(id, NEXT, { instructions: 'Run the tests first.', fallback: 'now' });
  assert.equal(moved.switched?.backend, 'codex');
  await until(() => reached(count).length >= 1, 'the message on the next backend');
  assert.match(reached(count).map((l) => [...l.args, ...l.input].join('\n')).join('\n'), /Run the tests first\./);
  assert.deepEqual(folded(shown().at(-1)!), expected);
  await assert.rejects(control().send(id, NEXT, { instructions: 'x'.repeat(50_001) }), (err: unknown) =>
    err instanceof PluginMissionError && err.code === 'invalid');
});

/** The quota refuses the turn under way. */
function refuse(launch: Launch, id: string): void {
  emit(launch, { type: 'system', subtype: 'init', session_id: `session-${id}` });
  emit(launch, { type: 'rate_limit_event', rate_limit_info: { status: 'rejected', rateLimitType: 'five_hour', resetsAt: REOPENS / 1000 } });
  emit(launch, { type: 'result', subtype: 'success', is_error: true, result: 'You have hit your limit' });
}

test('a move announced that opens no turn is taken back, though nothing was thrown', async () => {
  const meanwhile: Record<string, (id: string, model: string | null) => void> = {
    'the mission is already there': (id, model) => dbApi.setMissionLlmOverrides(id, 'codex', model),
    'the mission is gone': (id) => { purgeMissionRows(id); },
  };
  for (const [label, change] of Object.entries(meanwhile)) {
    clearBackendCooldown('claude');
    const { id, launch } = await chat({ ended: false });
    const { model } = fallbackFor('claude', { seriesId: dbApi.seriesIdForMission(id) ?? id, scope: 'orchestrator', quiet: true }) ?? { model: null };
    const heard: BusEvent[] = [];
    const listen = (ev: BusEvent): void => {
      if (!('missionId' in ev) || ev.missionId !== id) return;
      if (ev.kind === 'turn_complete' && ev.quota?.continues) change(id, model ?? catalogBackend('codex')?.defaultModel ?? null);
      if (ev.kind === 'turn_complete' || ev.kind === 'turn_stranded') heard.push(ev);
    };
    bus.on('event', listen);
    try {
      const count = launches.length;
      refuse(launch, id);
      await until(() => heard.some((ev) => ev.kind === 'turn_stranded'), label);
      assert.deepEqual(heard.map((ev) => ev.kind), ['turn_complete', 'turn_stranded'], label);
      const [announced, taken] = heard as Array<Extract<BusEvent, { kind: 'turn_stranded' }>>;
      assert.deepEqual(taken!.quota, { ...announced!.quota, continues: false }, label);
      assert.equal(launches.length, count, label);
    } finally { bus.off('event', listen); }
  }
});

test('a turn the quota stopped is announced with it, going on elsewhere or not', async () => {
  const heard: Array<Extract<BusEvent, { kind: 'turn_complete' }>> = [];
  const listen = (ev: BusEvent): void => { if (ev.kind === 'turn_complete') heard.push(ev); };
  bus.on('event', listen);
  try {
    const moving = await chat({ ended: false });
    refuse(moving.launch, moving.id);
    const said = heard.find((ev) => ev.missionId === moving.id);
    assert.equal(said?.quota?.backend, 'claude');
    assert.equal(said?.quota?.kind, 'rate_limit');
    assert.equal(said?.quota?.resetsAt, REOPENS);
    assert.equal(said?.quota?.continues, true);
    await until(() => dbApi.getMission(moving.id)?.backend_override === 'codex', 'the move');

    clearBackendCooldown('claude');
    const stuck = await chat({ next: null, ended: false });
    refuse(stuck.launch, stuck.id);
    assert.equal(heard.find((ev) => ev.missionId === stuck.id)?.quota?.continues, false);

    clearBackendCooldown('claude');
    const fine = await chat();
    assert.equal(heard.find((ev) => ev.missionId === fine.id)?.quota, undefined, 'an answered turn names no quota');
  } finally { bus.off('event', listen); }
});
