/**
 * The side question on a live Claude process, end to end from the daemon's side:
 * a fake CLI that speaks the control channel. Busy, idle, mute or dead, the
 * mission keeps no event of it, its turn goes on, and a process that does not
 * answer leaves the question to the transcript.
 */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import '../tests/helpers/no-load-gate.js';
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { randomUUID } from 'node:crypto';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
const { stubCliBinaries } = await import('../tests/helpers/official-providers.js');
await stubCliBinaries('claude');
await import('../tests/helpers/claude-provider.js');
const { getHost } = await import('./host/index.js');
const { askLiveAside, getTurnState, isRunning, spawnAgent, upsertAgent } = await import('./agent.js');
const { dbApi } = await import('./db.js');
const { askAside } = await import('./mission-aside.js');

type Process = { child: ChildProcessWithoutNullStreams; input: string[] };
type Frame = { type: string; request_id: string; request?: { subtype: string; question: string } };
const processes: Process[] = [];
/** What the fake CLI does with a side question. */
let onAside: (p: Process, frame: Frame) => void = () => {};

const host = getHost();
const originalSpawn = host.spawn;
host.spawn = (() => {
  const child = new EventEmitter() as ChildProcessWithoutNullStreams;
  child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
  child.pid = 4244; child.exitCode = null; child.signalCode = null;
  child.kill = () => { child.exitCode = 0; child.emit('exit', 0, null); child.emit('close', 0, null); return true; };
  const p: Process = { child, input: [] };
  child.stdin.on('data', (data: Buffer) => {
    for (const line of data.toString().split('\n').filter(Boolean)) {
      p.input.push(line);
      const frame = JSON.parse(line) as Frame;
      if (frame.request?.subtype === 'side_question') onAside(p, frame);
    }
  });
  processes.push(p);
  return child;
}) as typeof host.spawn;
// `AbortSignal.timeout` does not hold the event loop open by itself, and the fake process has no handle.
const hold = setInterval(() => {}, 1_000);
after(() => {
  clearInterval(hold);
  for (const { child } of processes) if (child.exitCode === null) child.kill();
  host.spawn = originalSpawn;
});
beforeEach(() => { onAside = () => {}; });

const emit = (p: Process, event: unknown): void => { p.child.stdout.emit('data', Buffer.from(`${JSON.stringify(event)}\n`)); };
const answers = (text: string) => (p: Process, { request_id }: Frame): void => {
  emit(p, { type: 'system', subtype: 'control_request_progress', request_id, status: 'started' });
  emit(p, { type: 'rate_limit_event', rate_limit_info: { status: 'allowed', rateLimitType: 'five_hour' } });
  emit(p, { type: 'control_response', response: { subtype: 'success', request_id, response: { response: text, synthetic: false } } });
};

async function chat({ busy }: { busy: boolean }): Promise<{ id: string; p: Process }> {
  const agent = `aside-${randomUUID().slice(0, 8)}`;
  upsertAgent({ name: agent, system_prompt: 'Test agent.', config: {
    cwd: process.env.TIMON_HOME, backend: 'claude', model: 'sonnet', skills: [], mcp_servers: [], memory_scope: 'NONE',
  } });
  const id = await spawnAgent(agent, 'The code word is MANGO.');
  const p = processes.at(-1)!;
  emit(p, { type: 'system', subtype: 'init', session_id: `session-${id}` });
  if (!busy) emit(p, { type: 'result', subtype: 'success', is_error: false, result: 'Noted.' });
  assert.equal(getTurnState(id)?.turnActive, busy);
  return { id, p };
}
const events = (id: string) => dbApi.listEvents(id).map((e) => e.type);

/** Runs the whole side question, the one-shot replaced. */
async function ask(id: string, timeoutMs = 30_000) {
  const transcripts: string[] = [];
  const out = await askAside(dbApi.getMission(id)!, { question: 'What is the code word?' }, {
    live: askLiveAside,
    timeoutMs: () => timeoutMs,
    oneShot: async (_agent, _cfg, prompt) => { transcripts.push(prompt); return 'from the transcript'; },
  });
  return { answer: out.answer, transcripts };
}

test('an idle process answers, and nothing of it is written in the mission', async () => {
  const { id } = await chat({ busy: false });
  const before = events(id);
  onAside = answers('MANGO');
  assert.deepEqual(await ask(id), { answer: 'MANGO', transcripts: [] });
  assert.deepEqual(events(id), before);
  assert.equal(getTurnState(id)?.turnActive, false, 'no turn was opened');
});

test('a turn in progress goes on: no event of the question, the turn still ends by itself', async () => {
  const { id, p } = await chat({ busy: true });
  const before = events(id);
  onAside = (proc, frame) => {
    emit(proc, { type: 'system', subtype: 'control_request_progress', request_id: frame.request_id, status: 'started' });
    emit(proc, { type: 'control_response', response: { subtype: 'success', request_id: frame.request_id, response: { response: 'MANGO' } } });
  };
  assert.equal((await ask(id)).answer, 'MANGO');
  assert.deepEqual(events(id), before);
  assert.equal(getTurnState(id)?.turnActive, true);
  emit(p, { type: 'result', subtype: 'success', is_error: false, result: 'Done.' });
  assert.equal(getTurnState(id)?.turnActive, false);
  assert.ok(events(id).includes('result'));
  assert.ok(!JSON.stringify(dbApi.listEvents(id)).includes('What is the code word?'));
});

test('a process that refuses leaves the question to the transcript', async () => {
  const { id } = await chat({ busy: false });
  const before = events(id);
  onAside = (p, { request_id }) => emit(p, { type: 'control_response', response: { subtype: 'error', request_id, error: 'Unsupported control request subtype' } });
  const { answer, transcripts } = await ask(id);
  assert.equal(answer, 'from the transcript');
  assert.match(transcripts[0]!, /The code word is MANGO\./);
  assert.deepEqual(events(id), before);
});

test('a mute process is given up in time, and its late answer stays out of the thread', async () => {
  const { id, p } = await chat({ busy: false });
  const before = events(id);
  let late: Frame | null = null;
  onAside = (_p, frame) => { late = frame; };
  assert.equal((await ask(id, 400)).answer, 'from the transcript');
  assert.ok(p.input.some((line) => (JSON.parse(line) as Frame).type === 'control_cancel_request'), 'the CLI is told to stop');
  answersLate(p, late!);
  assert.deepEqual(events(id), before);
  assert.ok(isRunning(id), 'the mission keeps its process');
});
function answersLate(p: Process, { request_id }: Frame): void {
  emit(p, { type: 'control_response', response: { subtype: 'success', request_id, response: { response: 'too late' } } });
}

test('a process that dies before answering leaves the question to the transcript at once', async () => {
  const { id } = await chat({ busy: false });
  onAside = (p) => { setImmediate(() => p.child.kill()); };
  const started = Date.now();
  assert.equal((await ask(id, 60_000)).answer, 'from the transcript');
  assert.ok(Date.now() - started < 20_000, 'it did not wait for the time limit');
  // And with no process at all, nobody is asked.
  onAside = () => assert.fail('no process to ask');
  assert.equal(isRunning(id), false);
  assert.equal((await ask(id)).answer, 'from the transcript');
  assert.ok(!JSON.stringify(dbApi.listEvents(id)).includes('What is the code word?'));
});
