/**
 * The bench of the model comparisons: real launches (`spawnAgent`, the official
 * providers) behind a recording host, so that no CLI runs. Shared by
 * `plugins-bundled/missions/compare*.test.ts`, which import it after `test-home.js`.
 */
import { after, beforeEach } from 'node:test';
import { randomUUID } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import express from 'express';
import type { BuildSpawnOpts } from '../../src/backends/types.js';

await import('./paid-license.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
const { createTestAccount } = await import('./accounts.js');
const { mountOfficialProviders, stubCliBinaries, stubCodexSignIn } = await import('./official-providers.js');
process.env.GROK_AUTH_DIR = await stubCodexSignIn();
await stubCliBinaries('claude', 'codex', 'grok', 'copilot');
await mountOfficialProviders();

const { dbApi } = await import('../../src/db.js');
const { getHost } = await import('../../src/host/index.js');
const { getBackend, backendNames } = await import('../../src/backends/index.js');
const { clearBackendCooldown } = await import('../../src/backend-fallback.js');
const agent = await import('../../src/agent.js');
const { registerRoutes } = await import('../../src/plugins-bundled/missions/routes.js');
const { registerCompareRoutes } = await import('../../src/plugins-bundled/missions/compare-routes.js');
const { registerRoutes: registerHttpRoutes } = await import('../../src/plugins-bundled/http/routes.js');
const { jsonOption, launchSettings } = await import('./claude-settings.js');

export const PROJECT = mkdtempSync(join(tmpdir(), 'timon-compare-'));
export const owner = createTestAccount(dbApi, { email: 'alex@example.test', name: 'Alex', passwordHash: 'unused', isSuperadmin: true });
export const other = createTestAccount(dbApi, { email: 'sable@example.test', name: 'Sable', passwordHash: 'unused' });
export const AGENT = 'acme.main';
// What a compared mission must not inherit: a mode that asks nothing, and grants that write.
agent.upsertAgent({
  name: AGENT,
  system_prompt: 'Test agent.',
  config: {
    backend: 'claude', cwd: PROJECT, skills: [], mcp_servers: ['timon'], memory_scope: 'NONE',
    permission_mode: 'bypassPermissions', allowed_tools: ['Bash', 'Write', 'Edit'],
  },
});

type Child = ChildProcessWithoutNullStreams;
export type Launch = {
  opts: BuildSpawnOpts; args: string[]; child: Child; config: string; token: string | undefined;
  /** Read at the launch: the files go with the process. */
  settings: Record<string, unknown>; mcp: Record<string, unknown>;
};
export const launches: Launch[] = [];
const host = getHost();
const originalSpawn = host.spawn;
/** The options each backend was asked to launch with. */
export const pending: BuildSpawnOpts[] = [];
host.spawn = ((cmd: string, args: string[], options?: { env?: NodeJS.ProcessEnv }) => {
  // The copies of the project are made by the real git.
  if (cmd === 'git') return originalSpawn.call(host, cmd, args, options as never);
  const child = new EventEmitter() as Child;
  Object.assign(child, { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), pid: 4242, exitCode: null, signalCode: null });
  child.kill = (() => {
    if (child.exitCode !== null) return true;
    Object.assign(child, { exitCode: 0 });
    child.emit('exit', 0, null);
    child.emit('close', 0, null);
    return true;
  }) as Child['kill'];
  const opts = pending.findLast((one) => one.missionId === options?.env?.TIMON_MISSION_ID);
  // Where each CLI is told of its MCP servers when it is not on its command line.
  const env = options?.env ?? {};
  const files = [
    ...[env.CODEX_HOME, env.GROK_HOME].flatMap((dir) => dir ? [join(dir, 'config.toml')] : []),
    ...args.flatMap((arg) => arg.startsWith('@') ? [arg.slice(1)] : []),
  ].filter((file) => existsSync(file));
  const config = files.map((file) => `# ${file}\n${readFileSync(file, 'utf8')}`).join('\n');
  const mcp = args.includes('--mcp-config') ? jsonOption(args[args.indexOf('--mcp-config') + 1]!) : {};
  if (opts) launches.push({ opts, args: [...args], child, config, token: env.TIMON_API_TOKEN, settings: launchSettings(args), mcp });
  return child;
}) as typeof host.spawn;
for (const name of ['claude', 'codex', 'grok', 'copilot']) {
  const backend = getBackend(name);
  const build = backend.buildSpawn;
  backend.buildSpawn = (opts) => { pending.push(opts); return build(opts); };
}
after(() => {
  for (const { child } of launches) child.kill();
  host.spawn = originalSpawn;
  rmSync(PROJECT, { recursive: true, force: true });
});
beforeEach(() => {
  for (const { child } of launches) child.kill();
  launches.length = 0;
  pending.length = 0;
  for (const backend of backendNames()) clearBackendCooldown(backend);
});

export const PAIRS = [{ backend: 'claude', model: 'sonnet' }, { backend: 'codex', model: 'gpt-6.1-sol' }];

type Candidate = {
  mission_id: string; backend: string; model: string; answered_model: string | null; state: string;
  started_at: number; ended_at: number | null; duration_ms: number;
};
export type Comparison = {
  group: string; mission_id: string; message: string; context: string; kept: string | null; candidates: Candidate[];
};
type Reply<T = Record<string, unknown>> = { status: number; json: T & { code?: string } };

let person = false;
/** Runs `run` as a signed-in person rather than a token: deleting for good and rewinding are theirs alone. */
export async function asThePerson<T>(run: () => Promise<T>): Promise<T> {
  person = true;
  try { return await run(); } finally { person = false; }
}

let privileged = false;
/** Runs `run` with the right to choose any permission mode, `bypassPermissions` included. */
export async function asPrivileged<T>(run: () => Promise<T>): Promise<T> {
  privileged = true;
  try { return await run(); } finally { privileged = false; }
}

export async function call<T = Record<string, unknown>>(
  method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, as: string | null = owner.id,
): Promise<Reply<T>> {
  const app = express();
  app.use(express.json());
  if (as) {
    app.use((req, _res, next) => {
      req.auth = {
        kind: person ? 'session' : 'api-token', user: person ? dbApi.getUserById(as) : null, isSuperadmin: false, actorId: as, missionId: null,
        permissions: ['missions:read', 'missions:spawn', ...(privileged ? ['agents:privileged-config'] : [])],
      } as never;
      next();
    });
  }
  registerCompareRoutes(app);
  registerRoutes(app);
  registerHttpRoutes(app);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const { port } = server.address() as AddressInfo;
    const r = await fetch(`http://127.0.0.1:${port}${path}`, {
      method, headers: { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: r.status, json: (await r.json()) as T & { code?: string } };
  } finally { server.close(); }
}

/** A conversation that already talked, at rest. */
export function conversation(texts: string[] = ['Plan the release.', 'The plan is ready.']): string {
  const id = randomUUID();
  dbApi.createMission(id, AGENT, texts[0]!, { channel: 'chat' }, owner.id);
  if (texts[1]) {
    dbApi.insertEvent(id, 'assistant', { type: 'assistant', message: { content: [{ type: 'text', text: texts[1] }] } });
    dbApi.insertEvent(id, 'result', { type: 'result', subtype: 'success', is_error: false, result: texts[1] });
  }
  dbApi.setMissionSession(id, `session-${id}`);
  dbApi.finishMission(id, 'completed', 0);
  return id;
}

export const compare = (id: string, models: unknown = PAIRS, message = 'Which risk matters most?') =>
  call<Comparison>('POST', `/api/missions/${id}/compare`, { message, models });
export const read = async (c: Comparison) =>
  (await call<Comparison>('GET', `/api/missions/${c.mission_id}/compare/${c.group}`)).json.candidates;
export const launchOf = (missionId: string) => launches.find((one) => one.opts.missionId === missionId)!;
export const emit = (missionId: string, event: unknown) =>
  launchOf(missionId).child.stdout.emit('data', Buffer.from(`${JSON.stringify(event)}\n`));
/** A whole answer, as Claude Code prints it. */
export const answer = (missionId: string, text = 'The migration.') => {
  emit(missionId, { type: 'system', subtype: 'init', session_id: `s-${missionId}` });
  emit(missionId, { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } });
  emit(missionId, { type: 'result', subtype: 'success', is_error: false, result: text, total_cost_usd: 0.25, usage: { input_tokens: 10, output_tokens: 5 } });
};
