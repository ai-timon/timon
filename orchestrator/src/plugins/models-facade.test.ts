/**
 * `ctx.models.ask` (API 45): what a question may cost, and what happens when the
 * backend that should answer has no quota left. The one-shot itself is
 * `oneShotPrompt`'s, tested with it: here it is a stand-in, and what is protected
 * is the chain, the facts given back and the refusals made before any launch.
 */
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import { createTestAccount, grantTestPermissions } from '../../tests/helpers/accounts.js';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Context } from '@deepseek-ai/cordis';
import { z } from 'zod';
import type { Dialect } from '../backends/types.js';
import type { OneShotRun } from './models-facade.js';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
process.env.TIMON_FALLBACK_ENABLED = '1';

const { dbApi } = await import('../db.js');
const { AGENTS_DIR } = await import('../paths.js');
const { TimonConfigSchema } = await import('../config/schema.js');
const { setConfig, resetConfig } = await import('../config/load.js');
const { PluginPolicyError, resetPluginPolicyState } = await import('./policy.js');
const { readManifest, PLUGIN_API_VERSION } = await import('./manifest.js');
const { createPluginContext, daemonHost, PluginPermissionError } = await import('./context.js');
const { runPluginRequest } = await import('./als.js');
const { jsonOf, MAX_QUESTIONS_AT_ONCE, modelsFor, PluginModelError } = await import('./models-facade.js');
const { registerChatCommand, runChatCommand } = await import('../chat-commands.js');
const { setRedactionSource } = await import('../secrets/redact.js');
const { OneShotQuotaError } = await import('../session-one-shot.js');
const { clearBackendCooldown, isBackendCoolingDown, noteBackendRateLimit } = await import('../backend-fallback.js');
const { registerDialect, registerProfile } = await import('../backends/registry.js');
const { witnessCli } = await import('../../tests/helpers/witness-cli.js');

const CLI = witnessCli(tmpdir());
const dialect: Dialect = {
  defaultCmd: CLI, persistentProcess: false, finishMissionOnExit: false, sessionResumable: true, sessionStore: 'global',
  permissionModel: 'mcp-bridge', rateLimitReporting: 'none', hostedConnectors: false,
  async buildSpawn(opts) { return { cmd: CLI, args: [], cwd: opts.cfg.cwd, initialStdin: null, env: {} }; },
  writeUserInput() { /* never launched */ }, parseLine: () => [], extractSessionId: () => null,
};
const [FIRST, SECOND] = ['ask-first', 'ask-second'];
for (const id of [FIRST, SECOND]) {
  registerDialect('ask-test', id, dialect);
  registerProfile('ask-test', {
    id, dialect: id, label: id, vendor: 'Test', custom: true, defaultModel: `${id}-big`,
    models: [{ slug: `${id}-big`, label: 'Big', tier: 'flagship' }, { slug: `${id}-small`, label: 'Small', tier: 'small' }],
  });
}

const PLUGIN = 'judge';
const AGENT = 'ask-agent';
mkdirSync(join(AGENTS_DIR, AGENT), { recursive: true });
writeFileSync(join(AGENTS_DIR, AGENT, 'system-prompt.md'), 'You are a witness.');
writeFileSync(join(AGENTS_DIR, AGENT, 'config.json'), JSON.stringify({ backend: FIRST, cwd: tmpdir(), skills: [], mcp_servers: [] }));
const ada = createTestAccount(dbApi, { email: 'ask-ada@example.test', name: 'Ada', passwordHash: 'unused' });
const bob = createTestAccount(dbApi, { email: 'ask-bob@example.test', name: 'Bob', passwordHash: 'unused' });
for (const user of [ada, bob]) grantTestPermissions(dbApi, user.id, [`plugin:${PLUGIN}`, 'missions:spawn']);

function withPolicy(pluginPolicy: Record<string, unknown>): void {
  setConfig(TimonConfigSchema.parse({ pluginPolicy }));
  resetPluginPolicyState();
}
test.after(() => { resetConfig(); resetPluginPolicyState(); });
beforeEach(() => {
  withPolicy({ spawn: { approved: [PLUGIN] } });
  for (const id of [FIRST, SECOND]) clearBackendCooldown(id);
});

/** A mission of Ada's on the first backend, which goes to the second when it is dry. */
function mission(next: string | null = SECOND): string {
  const id = randomUUID();
  dbApi.createMission(id, AGENT, 'work', undefined, ada.id);
  dbApi.setMissionLlmOverrides(id, FIRST, `${FIRST}-big`);
  dbApi.setSeriesFallback(id, 'orchestrator', next, next ? `${next}-big` : null);
  return id;
}
const viewer = { id: ada.id, isSuperadmin: false, permissions: dbApi.listPermissionsForUser(ada.id) };
const REOPENS = Date.now() + 3_600_000;
const quota = (backend: string, model: string | null) => new OneShotQuotaError('usage limit reached', backend, model, {
  kind: 'rate_limit', window: 'five_hour', resetsAt: REOPENS, source: 'event', pending: false,
});

type Run = Parameters<OneShotRun>[0];
function judge(answer: (input: Run) => string | Promise<string>) {
  const runs: Run[] = [];
  const models = modelsFor({ pluginId: PLUGIN, viewer, ownerUserId: ada.id }, async (input) => {
    runs.push(input);
    return answer(input);
  });
  return { models, runs };
}
const QUESTION = { system: 'You judge.', prompt: 'Is it done?' };
const failure = (code: string, check: (err: InstanceType<typeof PluginModelError>) => boolean = () => true) =>
  (err: unknown) => err instanceof PluginModelError && err.code === code && check(err);

test('a question about a mission runs on its backend, on the lightest model, in an empty folder', async () => {
  const { models, runs } = judge(() => 'yes');
  assert.deepEqual(await models.ask({ ...QUESTION, missionId: mission() }), {
    text: 'yes', data: undefined, backend: FIRST, model: `${FIRST}-small`, skipped: [],
  });
  const { agent, cfg, prompt, system } = runs[0]!;
  assert.deepEqual([agent, prompt, system], [AGENT, 'Is it done?', 'You judge.']);
  assert.notEqual(cfg.cwd, tmpdir());
  assert.equal(existsSync(cfg.cwd!), false, 'the folder goes with the question');
});

test('a schema types the answer, and what it refuses is a bad answer', async () => {
  const schema = z.object({ done: z.boolean() });
  const good = judge(() => 'Here:\n```json\n{"done": true}\n```');
  const answer = await good.models.ask({ ...QUESTION, missionId: mission(), schema });
  assert.equal(answer.data.done, true);
  assert.match(good.runs[0]!.system, /^You judge\.[\s\S]*JSON/);
  await assert.rejects(judge(() => '{"done": "maybe"}').models.ask({ ...QUESTION, missionId: mission(), schema }), failure('bad_answer'));
  await assert.rejects(judge(() => 'I cannot say.').models.ask({ ...QUESTION, missionId: mission(), schema }), failure('bad_answer'));
});

test('a secret of the vault never reaches the schema, nor what it returns', async () => {
  const secret = 'vault-secret-0123456789';
  const previous = setRedactionSource(() => [secret]);
  try {
    const seen: unknown[] = [];
    const schema = { parse: (value: unknown) => { seen.push(value); return value; } };
    const masked = { reason: 'the key is ***', list: [{ '***': true }] };
    const answer = await judge(() => JSON.stringify({ reason: `the key is ${secret}`, list: [{ [secret]: true }] }))
      .models.ask({ ...QUESTION, missionId: mission(), schema });
    assert.deepEqual(seen, [masked]);
    assert.deepEqual(answer.data, masked);
    assert.equal(answer.text.includes(secret), false);
  } finally { setRedactionSource(previous); }
});

test('a quota met while asking is recorded, and the next backend answers', async () => {
  const { models, runs } = judge(({ cfg }) => {
    if (cfg.backend === FIRST) throw quota(FIRST, cfg.model ?? null);
    return 'yes';
  });
  const id = mission();
  const answer = await models.ask({ ...QUESTION, missionId: id });
  assert.equal(answer.backend, SECOND);
  assert.equal(answer.model, `${SECOND}-small`);
  assert.equal(answer.skipped.length, 1);
  assert.deepEqual([answer.skipped[0]!.backend, answer.skipped[0]!.reason], [FIRST, 'quota']);
  assert.ok(Math.abs(answer.skipped[0]!.resetsAt! - REOPENS) < 1_000);
  assert.ok(isBackendCoolingDown(FIRST), 'the next mission does not walk into the same wall');
  assert.equal(dbApi.getMission(id)?.backend_override, FIRST, 'the conversation itself does not move');

  await models.ask({ ...QUESTION, missionId: id });
  assert.deepEqual(runs.map(({ cfg }) => cfg.backend), [FIRST, SECOND, SECOND], 'a backend known to be dry is not asked again');
});

test('the whole chain dry is `backend_exhausted`, with the first reopening', async () => {
  const { models } = judge(({ cfg }) => { throw quota(cfg.backend!, cfg.model ?? null); });
  await assert.rejects(models.ask({ ...QUESTION, missionId: mission() }), failure('backend_exhausted', (err) =>
    err.skipped.map(({ backend }) => backend).join() === `${FIRST},${SECOND}` && Math.abs(err.resetsAt! - REOPENS) < 1_000));
});

test('`fallback: none` stays on the backend, and a rule of no fallback is respected', async () => {
  noteBackendRateLimit(FIRST, { kind: 'rate_limit', window: 'five_hour', resetsAt: REOPENS, source: 'event', pending: false });
  const { models, runs } = judge(() => 'yes');
  await assert.rejects(models.ask({ ...QUESTION, missionId: mission(), fallback: 'none' }), failure('backend_exhausted'));
  await assert.rejects(models.ask({ ...QUESTION, missionId: mission(null) }), failure('backend_exhausted'));
  assert.equal(runs.length, 0);
});

test('another failure is not a quota: the question ends there', async () => {
  const { models, runs } = judge(() => { throw new Error('the CLI crashed'); });
  await assert.rejects(models.ask({ ...QUESTION, missionId: mission() }), failure('failed', (err) => err.message.includes('crashed')));
  assert.equal(runs.length, 1);
  const slow = judge(async ({ timeoutMs }) => { await new Promise((r) => setTimeout(r, timeoutMs)); throw new Error('timeout'); });
  await assert.rejects(slow.models.ask({ ...QUESTION, missionId: mission(), timeoutMs: 1_000 }), failure('timeout'));
});

test('a question is checked before anything runs', async () => {
  const { models, runs } = judge(() => 'yes');
  for (const wrong of [
    { system: ' ' }, { prompt: '' }, { prompt: 'x'.repeat(200_001) }, { timeoutMs: 10 }, { fallback: 'maybe' as never },
    { backend: 'nobody' }, { backend: FIRST, model: `${SECOND}-big` }, { schema: {} as never },
  ]) await assert.rejects(models.ask({ ...QUESTION, missionId: mission(), ...wrong }), failure('invalid'), JSON.stringify(wrong).slice(0, 80));
  await assert.rejects(models.ask({ ...QUESTION, missionId: 'nowhere' }), failure('not_found'));
  const foreign = randomUUID();
  dbApi.createMission(foreign, AGENT, 'work', undefined, bob.id);
  await assert.rejects(models.ask({ ...QUESTION, missionId: foreign }), failure('not_found'), 'another account\'s mission does not exist');
  assert.equal(runs.length, 0);
});

test('questions are bounded: so many at once, so many an hour', async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const { models } = judge(async () => { await gate; return 'yes'; });
  const id = mission();
  const open = Array.from({ length: MAX_QUESTIONS_AT_ONCE }, () => models.ask({ ...QUESTION, missionId: id }));
  await assert.rejects(models.ask({ ...QUESTION, missionId: id }), failure('busy'));
  release();
  await Promise.all(open);
  withPolicy({ spawn: { approved: [PLUGIN] }, models: { max: 1 } });
  await models.ask({ ...QUESTION, missionId: id });
  await assert.rejects(models.ask({ ...QUESTION, missionId: id }), PluginPolicyError);
});

test('a chat command asks for the person while it runs, and on the plugin\'s own limit once it answered', async () => {
  withPolicy({ spawn: { approved: [PLUGIN] }, models: { max: 1 } });
  const { models } = judge(() => 'yes');
  const id = mission();
  const ask = () => models.ask({ ...QUESTION, missionId: id });
  let answered!: () => void;
  const after = new Promise<void>((resolve) => { answered = resolve; });
  let detached!: Promise<unknown>;
  const command = registerChatCommand(PLUGIN, {
    name: 'judge', description: 'Judges.',
    async run() {
      detached = after.then(ask);
      await ask();
      await ask();
      return { kind: 'done' };
    },
  });
  try {
    const caller = { viewer, user: { id: ada.id, email: ada.email, name: ada.name, is_superadmin: false }, ownerUserId: ada.id, person: true as const };
    await runChatCommand('/judge', caller, { missionId: id, agent: AGENT, newConversation: false });
    answered();
    await detached;
    await assert.rejects(ask(), PluginPolicyError, 'the detached question took the only one allowed');
  } finally { command.dispose(); }
});

test('ctx.models.ask needs its permission, the operator\'s approval and an account behind the request', async () => {
  const root = new Context();
  const plugin = (permissions: string[]) => {
    const res = readManifest({ timon: { id: PLUGIN, apiVersion: PLUGIN_API_VERSION, permissions } });
    if (!res.ok) throw new Error(res.message);
    return createPluginContext(root, { manifest: res.manifest, version: '1.0.0' }, daemonHost(root));
  };
  const as = (user: typeof ada | null) => user
    ? { viewer: { id: user.id, isSuperadmin: false, permissions: dbApi.listPermissionsForUser(user.id) }, user: { id: user.id, email: user.email, name: user.name, is_superadmin: false }, ownerUserId: user.id }
    : { viewer: null, user: undefined, ownerUserId: null };
  const ask = (permissions: string[], user: typeof ada | null) =>
    runPluginRequest(as(user), () => plugin(permissions).models.ask({ ...QUESTION, missionId: mission() }));
  await assert.rejects(ask(['missions:spawn'], ada), PluginPermissionError);
  await assert.rejects(ask(['models:ask'], null), failure('forbidden'));
  withPolicy({ spawn: { approved: [] } });
  await assert.rejects(ask(['models:ask'], ada), PluginPolicyError);
  await root.fiber.dispose();
});

test('the JSON of an answer is found alone, fenced or inside a sentence', () => {
  assert.deepEqual(jsonOf(' {"a":1} '), { a: 1 });
  assert.deepEqual(jsonOf('```json\n[1, 2]\n```'), [1, 2]);
  assert.deepEqual(jsonOf('Sure: {"a":{"b":2}} — done.'), { a: { b: 2 } });
  assert.throws(() => jsonOf('nothing here'));
});
