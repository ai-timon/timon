/**
 * The live model switch of an ACP agent: `defineProvider(...).session.setModel`, as the runner calls it with
 * the process's own pipes, reaching the session driver that holds them. Against the Kimi Code 2.10.1
 * stand-in (`__fixtures__/fake-kimi-code-agent.mjs`), whose `state` and `calls` prompts report what it runs
 * and what it was asked.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn as nodeSpawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';

const TMP_HOME = mkdtempSync(join(tmpdir(), 'timon-acp-live-model-'));
process.env.TIMON_HOME = TMP_HOME;
process.on('exit', () => rmSync(TMP_HOME, { recursive: true, force: true }));

const { defineProvider } = await import('./provider.js');
type NormalizedEvent = import('../types.js').NormalizedEvent;
type SessionDriver = import('../types.js').SessionDriver;

const FAKE_KIMI = join(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'fake-kimi-code-agent.mjs');
const services = { mcp: async () => ({ servers: [] }) } as unknown as Parameters<typeof defineProvider>[0];

type Cfg = { model?: string; reasoningEffort?: string };

/**
 * A session of the provider over the stand-in's process. The driver writes through a wrapper of the
 * process's stdin, as a plugin driver does (`mission-token-seal.ts`); `switchTo` is the runner's call, with
 * the process's own pipes.
 */
function open(cfg: Cfg = {}, env: Record<string, string> = {}, onEvent?: (ev: NormalizedEvent, driver: SessionDriver) => void) {
  const definition = defineProvider(services, { id: 'kimi-code', args: ['acp'], binary: { names: ['kimi'] } });
  if (definition.codec.kind !== 'driver') throw new Error('an ACP provider drives a session');
  const setModel = definition.session.setModel;
  assert.ok(setModel, 'an ACP provider switches models live');
  const child = nodeSpawn(process.execPath, [FAKE_KIMI], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  child.stderr.resume();
  const sealed = new PassThrough();
  sealed.pipe(child.stdin);
  const events: NormalizedEvent[] = [];
  const spawn = {
    agentName: 'kimi', systemPrompt: '', message: 'hi', resumeSession: null, missionId: `m-${Math.random()}`,
    cfg: { cwd: TMP_HOME, ...cfg },
  } as never;
  const driver: SessionDriver = definition.codec.openSession({
    io: { stdin: sealed, stdout: child.stdout },
    spawn,
    host: {
      emit: (ev) => { events.push(ev); onEvent?.(ev, driver); },
      requestPermission: async () => ({ allow: false }),
    },
    profileId: 'kimi-code',
  });
  const said = async (text: string): Promise<string> => {
    const from = events.length;
    await driver.prompt(text);
    return events.slice(from).filter((e) => e.type === 'assistant_delta').map((e) => (e.payload as { text: string }).text).join('');
  };
  return {
    driver,
    events,
    said,
    switchTo: (model: string) => setModel({ stdin: child.stdin, stdout: child.stdout }, model),
    notices: () => events.filter((e) => e.type === 'model_not_applied').map((e) => e.payload as Record<string, unknown>),
    missionId: (spawn as { missionId: string }).missionId,
    lifecycle: definition.lifecycle,
    close: () => { driver.close(); child.kill('SIGKILL'); },
  };
}

test('the model changes between two turns, in the same session', async () => {
  const s = open();
  try {
    await s.driver.start();
    assert.equal(await s.said('state'), 'model:kimi-code/kimi-for-coding thinking:max');
    assert.equal(await s.switchTo('kimi-code/k3.1-pro'), true);
    assert.equal(await s.said('state'), 'model:kimi-code/k3.1-pro thinking:max');
    assert.deepEqual(s.notices(), []);
  } finally {
    s.close();
  }
});

test('a switch asked during a turn is refused there, and goes through when the runner applies it on the result', async () => {
  // The runner queues a switch asked mid-turn and applies it as the `result` arrives, inside `emit`.
  let queued: Promise<boolean> | null = null;
  const s = open({}, {}, (ev, driver) => {
    if (ev.type === 'result' && queued === null) queued = driver.setModel!('kimi-code/k3.1-pro');
  });
  try {
    await s.driver.start();
    const turn = s.driver.prompt('hello');
    assert.equal(await s.switchTo('kimi-code/kimi-for-coding-highspeed'), false, 'not during the turn');
    await turn;
    assert.ok(queued, 'the result reached the runner');
    assert.equal(await queued, true, 'the session is idle once its result is handed on');
    assert.equal(await s.said('state'), 'model:kimi-code/k3.1-pro thinking:max');
  } finally {
    s.close();
  }
});

test('nothing is switched for a session not opened, another process or a disposed mission', async () => {
  const s = open();
  try {
    assert.equal(await s.switchTo('kimi-code/k3.1-pro'), false, 'not started');
    await s.driver.start();
    const definition = defineProvider(services, { id: 'kimi-code', args: ['acp'], binary: { names: ['kimi'] } });
    assert.equal(await definition.session.setModel!({ stdin: new PassThrough(), stdout: new PassThrough() }, 'kimi-code/k3.1-pro'), false, 'pipes no session holds');
    s.lifecycle?.dispose?.(s.missionId);
    assert.equal(await s.switchTo('kimi-code/k3.1-pro'), false, 'disposed');
  } finally {
    s.close();
  }
});

test('a model the agent refuses keeps the one running, and the chat says why', async () => {
  const s = open({}, { FAKE_KIMI_RETIRED: '1' });
  try {
    await s.driver.start();
    assert.equal(await s.switchTo('kimi-code/k3'), false);
    const [notice, ...more] = s.notices();
    assert.deepEqual(more, []);
    assert.equal(notice!.requested_model, 'kimi-code/k3');
    assert.equal(notice!.active_model, 'kimi-code/kimi-for-coding');
    assert.match(String(notice!.model_reason), /Model "kimi-code\/k3" is not configured in config\.toml/);
    assert.equal(await s.said('state'), 'model:kimi-code/kimi-for-coding thinking:max');
  } finally {
    s.close();
  }
});

test('the mission\'s thinking level is selected again on the new model, and a level it lacks is said', async () => {
  const s = open({ reasoningEffort: 'high' });
  try {
    await s.driver.start();
    assert.equal(await s.switchTo('kimi-code/k3.1-pro'), true);
    assert.deepEqual(JSON.parse(await s.said('calls')), ['thinking=high', 'set_model kimi-code/k3.1-pro', 'thinking=high']);
    assert.deepEqual(s.notices(), []);
    // K2.7 Code Highspeed has only `on`: Kimi Code keeps `high` across the change, then refuses it.
    assert.equal(await s.switchTo('kimi-code/kimi-for-coding-highspeed'), true, 'the model switch stands');
    const [notice, ...more] = s.notices();
    assert.deepEqual(more, []);
    assert.equal(notice!.requested_effort, 'high');
    assert.match(String(notice!.effort_reason), /Unknown thinking value: high/);
    assert.equal(notice!.requested_model, undefined, 'the model itself was applied');
    assert.match(await s.said('state'), /^model:kimi-code\/kimi-for-coding-highspeed /);
  } finally {
    s.close();
  }
});
