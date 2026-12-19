/**
 * An ACP agent's questions reach the person on the question card, against the Kimi Code stand-in
 * (`__fixtures__/fake-kimi-code-agent.mjs`) over the real pipes of a child process: the form it sends
 * once Timon announces `elicitation.form`, and the permission request it falls back to. The answer is
 * the person's, or none: a card closed, a mission nobody may be asked on, a wait past the ceiling all
 * leave the question dismissed, and nothing is ever picked for them, an Allow-everything mode included.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn as nodeSpawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NormalizedEvent, PermissionRequest, SessionAskOutcome, SessionAskRequest } from '../types.js';

/* Throwaway TIMON_HOME, set BEFORE importing anything that reads paths.ts. */
const TMP_HOME = mkdtempSync(join(tmpdir(), 'timon-acp-elicitation-'));
process.env.TIMON_HOME = TMP_HOME;
process.env.PORT = '3010';
process.on('exit', () => rmSync(TMP_HOME, { recursive: true, force: true }));

const { AcpSessionDriver } = await import('./driver.js');
type DriverOptions = ConstructorParameters<typeof AcpSessionDriver>[0];

const FAKE_KIMI = join(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'fake-kimi-code-agent.mjs');
const DATABASE = 'Which database should the service use?';
const CHECKS = 'Which checks should run before each commit?';

type Ask = (req: SessionAskRequest, opts: { signal?: AbortSignal }) => Promise<SessionAskOutcome>;

type Rig = {
  driver: InstanceType<typeof AcpSessionDriver>;
  child: ChildProcess;
  events: NormalizedEvent[];
  /** Every Allow/Deny card asked. */
  permissions: PermissionRequest[];
  /** Every question card asked. */
  cards: SessionAskRequest[];
};

const rigs: Rig[] = [];

/** A host that allows every tool use on its own (as Bypass does) and, with `ask`, shows question cards. */
function launch(ask?: Ask, over: Partial<Omit<DriverOptions, 'io' | 'host'>> = {}): Rig {
  const child = nodeSpawn(process.execPath, [FAKE_KIMI], { stdio: ['pipe', 'pipe', 'pipe'] });
  child.stderr!.resume();
  const events: NormalizedEvent[] = [];
  const permissions: PermissionRequest[] = [];
  const cards: SessionAskRequest[] = [];
  const driver = new AcpSessionDriver({
    io: { stdin: child.stdin!, stdout: child.stdout! },
    host: {
      emit: (ev) => { events.push(ev); },
      requestPermission: async (req) => { permissions.push(req); return { allow: true }; },
      ...(ask ? { ask: (req: SessionAskRequest, opts: { signal?: AbortSignal }) => { cards.push(req); return ask(req, opts); } } : {}),
    },
    cwd: TMP_HOME,
    systemPrompt: 'You are a Timon agent.',
    model: null,
    resumeSession: null,
    mcpServers: async () => [],
    permissionsByAgent: false,
    profileId: 'kimi-code',
    ...over,
  });
  const rig = { driver, child, events, permissions, cards };
  rigs.push(rig);
  return rig;
}

test.afterEach(() => {
  for (const r of rigs.splice(0)) {
    r.driver.close();
    r.child.kill('SIGKILL');
  }
});

function said(events: NormalizedEvent[]): string {
  return events.filter((e) => e.type === 'assistant_delta').map((e) => (e.payload as { text: string }).text).join('');
}

/** The person picks these labels, per question text. */
function picks(choices: Record<string, string[]>): Ask {
  return async (req) => ({
    answered: true,
    answers: Object.fromEntries(req.questions.map((q) => [q.question, { picked: choices[q.question] ?? [], text: null }])),
  });
}

async function turn(rig: Rig, prompt: string): Promise<string> {
  await rig.driver.start();
  rig.events.length = 0;
  await rig.driver.prompt(prompt);
  return said(rig.events);
}

test('Timon announces form elicitation to the agent', async () => {
  const rig = launch(picks({}));
  const caps = JSON.parse(await turn(rig, 'capabilities')) as Record<string, unknown>;
  assert.deepEqual(caps.elicitation, { form: {} });
});

test('a single choice: the card shows the question and its answers, the person\'s pick goes back', async () => {
  const rig = launch(picks({ [DATABASE]: ['SQLite'] }));
  assert.equal(await turn(rig, 'ask single'), `answers:${JSON.stringify({ [DATABASE]: 'SQLite' })}`);
  assert.equal(rig.cards.length, 1);
  assert.deepEqual(rig.cards[0], {
    id: 'tool-ask-1',
    questions: [{
      question: DATABASE,
      header: 'Database',
      options: [{ label: 'Postgres', description: 'A server, for several writers' }, { label: 'SQLite', description: 'One file' }],
    }],
  });
  assert.equal(rig.permissions.length, 0, 'no Allow/Deny card');
});

test('a multiple choice goes back as every answer picked', async () => {
  const rig = launch(picks({ [CHECKS]: ['Lint', 'Types'] }));
  assert.equal(await turn(rig, 'ask multi'), `answers:${JSON.stringify({ [CHECKS]: 'Lint, Types' })}`);
  assert.equal(rig.cards[0]!.questions[0]!.multiSelect, true);
});

test('several questions share one card, and each gets its own answer', async () => {
  const rig = launch(picks({ [DATABASE]: ['Postgres'], [CHECKS]: ['Tests'] }));
  assert.equal(await turn(rig, 'ask several'), `answers:${JSON.stringify({ [DATABASE]: 'Postgres', [CHECKS]: 'Tests' })}`);
  assert.equal(rig.cards.length, 1);
  assert.deepEqual(rig.cards[0]!.questions.map((q) => q.question), [DATABASE, CHECKS]);
});

test('a card closed without an answer declines: the question is dismissed, and not asked a second way', async () => {
  const rig = launch(async () => ({ answered: false, reason: 'the person closed the card' }));
  assert.equal(await turn(rig, 'ask single'), 'dismissed');
  assert.equal(rig.cards.length, 1);
  assert.equal(rig.permissions.length, 0, 'a decline, not an error the agent would fall back from');
});

test('a mission nobody may be asked on declines, whatever the permission mode allows', async () => {
  const rig = launch(async () => ({ answered: false, reason: 'this mission runs unattended: ask the agent that started it' }));
  assert.equal(await turn(rig, 'ask several'), 'dismissed');
  assert.equal(rig.permissions.length, 0);
});

test('a host with no question card declines', async () => {
  const rig = launch();
  assert.equal(await turn(rig, 'ask single'), 'dismissed');
  assert.equal(rig.permissions.length, 0);
});

test('nobody answering before the ceiling ends the wait: dismissed, never answered for them', async () => {
  const rig = launch((_req, opts) => new Promise((resolve) => {
    opts.signal?.addEventListener('abort', () => resolve({ answered: false, reason: 'the wait ended' }), { once: true });
  }), { permissionWaitMs: 80 });
  const started = Date.now();
  assert.equal(await turn(rig, 'ask single'), 'dismissed');
  assert.equal(rig.cards.length, 1);
  assert.ok(Date.now() - started < 10_000);
});

test('the permission fallback is a question too: the card shows the answers, the pick selects its option', async () => {
  const rig = launch(picks({ [DATABASE]: ['SQLite'] }));
  assert.equal(await turn(rig, 'fallback single'), `answers:${JSON.stringify({ [DATABASE]: 'SQLite' })}`);
  assert.equal(rig.permissions.length, 0, 'never the Allow/Deny card, whose Allow would pick an answer');
  assert.deepEqual(rig.cards[0], {
    id: 'tool-ask-1',
    questions: [{ question: DATABASE, options: [{ label: 'Postgres' }, { label: 'SQLite' }] }],
  });
});

test('the permission fallback never picks an answer without a card, a host that allows everything included', async () => {
  for (const ask of [undefined, async (): Promise<SessionAskOutcome> => ({ answered: false, reason: 'the person closed the card' })]) {
    const rig = launch(ask);
    assert.equal(await turn(rig, 'fallback multi'), 'dismissed', 'the agent\'s own Skip');
    assert.equal(rig.permissions.length, 0);
  }
});
