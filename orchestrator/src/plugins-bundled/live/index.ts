/**
 * Module `@timon/live` — Timon Live, a spoken thread with Timon that follows
 * the person across every screen, while agents work on what it asked for.
 *
 * Separate from `@timon/gpt-live`, the voice of one chat: that one keeps its
 * button, its setting and its behaviour. Live is off by default
 * (`TIMON_LIVE_ENABLED`). Switching it off refuses new calls and new work at
 * once; work already accepted keeps being followed and its written results
 * stay readable. Nothing is erased.
 *
 * Who does the work (`TIMON_LIVE_EXECUTOR`, read at startup):
 *  - `inspect` (default): a read-only reading of one project file standing in
 *    for agents, with no model — the whole path works with no AI engine;
 *  - `missions`: one read-only mission per job on the agent the proposal
 *    named, for the account that asked (`missions.ts`).
 */
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Context } from '@deepseek-ai/cordis';
import type { ModuleManifest } from '../../kernel/registry.js';
import { canonicalAgentName, loadConfig, type AgentConfig } from '../../agent-config.js';
import { readAgentDisplayName } from '../../agent-display-name.js';
import { isValidAgentName } from '../../agent-name.js';
import { AGENTS_DIR } from '../../paths.js';
import type { DialogueTarget } from './dialogue.js';
import { chooseDialogueProvider, readDialogueEffort, type DialogueProvider } from './dialogue-provider.js';
import { WARM_UP, dialogueSessions, type HeldModel } from './held-dialogue.js';
import { turnReply } from '../../agent-request-replies.js';
import { bus, type BusEvent } from '../../bus.js';
import { db, dbApi } from '../../db.js';
import { backendBinaryAvailable } from '../../backends/binary-check.js';
import { activeProfiles } from '../../backends/registry.js';
import { getHost } from '../../host/index.js';
import { killProcessTree } from '../../host/kill-tree.js';
import { systemEnv } from '../../secrets/env.js';
import { readOnlyBackendRefusal, readOnlySourceMeta } from '../../read-only-mission.js';
import { settingBool, settingStr } from '../../settings.js';
import { agentRegisteredProject } from '../../users/agent-access.js';
import { projectAccess, projectAllows } from '../../users/project-access.js';
import { INSPECT_KINDS, inspectExecutor, type LiveExecutor } from './executor.js';
import { LiveLedger, type JobRow } from './ledger.js';
import { LIVE_JOB_META_KEY, missionsExecutor } from './missions.js';
import { APP_SERVER_ARGS, realtimeSessions, type AppServerProcess } from './realtime.js';
import { LIVE_SETTING, registerRoutes } from './routes.js';
import { LiveService } from './service.js';

export const LIVE_EXECUTOR_SETTING = 'TIMON_LIVE_EXECUTOR';
export const LIVE_DIALOGUE_PROVIDER_SETTING = 'TIMON_LIVE_DIALOGUE_PROVIDER';
export const LIVE_DIALOGUE_MODEL_SETTING = 'TIMON_LIVE_DIALOGUE_MODEL';
export const LIVE_DIALOGUE_EFFORT_SETTING = 'TIMON_LIVE_DIALOGUE_EFFORT';

export const manifest: ModuleManifest = {
  name: '@timon/live',
  tier: 'opt',
  inject: ['http'],
};

export const name = manifest.name;
export const inject = manifest.inject;

/** A project the account may see, and that exists: an open install grants
 *  every slug, including ones nobody created. */
export function accountSeesProject(userId: string, project: string): boolean {
  if (!dbApi.getProjectRow(project)) return false;
  return projectAccess({ id: userId, isSuperadmin: false }, project).role !== null;
}

function agentInProject(agent: string, project: string): boolean {
  try {
    return agentRegisteredProject(loadConfig(canonicalAgentName(agent))) === project;
  } catch {
    return false;
  }
}

/** The backend an agent without one runs on. Loaded on demand, like the
 *  plugin facade does: loading this module must not pull the backends' graph. */
let fallbackBackend: string | null = null;
function loadFallbackBackend(): void {
  void import('../../backends/index.js').then((m) => { try { fallbackBackend = m.defaultBackendName(); } catch { fallbackBackend = null; } });
}

function missionsBinding(): LiveExecutor & { close(): void } {
  return missionsExecutor({
    async spawn(job: JobRow, brief: string) {
      const { spawnAgent } = await import('../../agent.js');
      return spawnAgent(canonicalAgentName(job.agent), brief, {
        channel: 'live',
        meta: readOnlySourceMeta({ [LIVE_JOB_META_KEY]: job.id }),
      }, {
        ownerUserId: job.user_id,
        // Read-only, and a conversation of its own, as for a plugin's read-only spawn.
        permissionModeOverride: 'plan',
        explicitResume: null,
        title: `Live: ${job.action}`.slice(0, 200),
      });
    },
    findByJob(jobId) {
      const row = db.prepare(
        `SELECT id FROM missions WHERE CASE WHEN json_valid(source_meta) THEN json_extract(source_meta, '$.${LIVE_JOB_META_KEY}') END = ? LIMIT 1`,
      ).get(jobId) as { id: string } | undefined;
      return row?.id ?? null;
    },
    status: (missionId) => dbApi.getMission(missionId)?.status ?? null,
    reply: (missionId, terminal) => turnReply(dbApi.listEvents(missionId), terminal),
    watch(listener) {
      const onEvent = (ev: BusEvent): void => {
        if (ev.kind === 'turn_complete') listener(ev.missionId, null);
        else if (ev.kind === 'mission_complete') listener(ev.missionId, ev.status);
      };
      bus.on('event', onEvent);
      return () => void bus.off('event', onEvent);
    },
    readOnlyRefusal(agent) {
      try {
        const backend = loadConfig(canonicalAgentName(agent)).backend ?? fallbackBackend;
        return backend ? readOnlyBackendRefusal(backend) : 'no backend is available yet';
      } catch {
        return 'unknown agent';
      }
    },
    agentInProject,
  });
}

export function apply(ctx: Context): void {
  const enabled = () => settingBool(LIVE_SETTING);
  const ledger = new LiveLedger({ db, enabled, canAccess: accountSeesProject });
  let executor: LiveExecutor;
  if (settingStr(LIVE_EXECUTOR_SETTING) === 'missions') {
    loadFallbackBackend();
    const missions = missionsBinding();
    ctx.effect(() => () => missions.close());
    executor = missions;
  } else {
    executor = inspectExecutor({ projectDir: (project) => dbApi.getProjectRow(project)?.cwd ?? null, agentInProject });
  }
  const service = new LiveService(ledger, executor);
  const counts = service.recover();
  if (counts.uncertain > 0) console.warn(`[live] ${counts.uncertain} job(s) left to verify after a restart; none restarted`);
  const mayLaunch = (userId: string, project: string) => projectAllows({ id: userId, isSuperadmin: false }, project, 'launch');
  const dialogue = dialogueSessions({ hold: holdDialogue, once: toollessThink, timeoutMs: DIALOGUE_TIMEOUT_MS });
  ctx.effect(() => () => dialogue.closeAll());
  const realtime = realtimeSessions({ spawn: startAppServer });
  ctx.effect(() => () => realtime.closeAll());
  registerRoutes(ctx.http.router(), service, enabled, {
    mayLaunch,
    think: dialogue.think,
    warmDialogue: dialogue.warm,
    endDialogue: dialogue.end,
    endVoice: realtime.end,
    realtime: { open: realtime.open, say: realtime.say, ready: codexReady },
    dialogueReady,
    dialogueChoice,
    targets: (userId) => launchTargets(userId, mayLaunch),
    kinds: INSPECT_KINDS,
    names: {
      project: (slug) => dbApi.getProjectRow(slug)?.name || slug,
      agent: (agentName) => {
        try { return readAgentDisplayName(loadConfig(canonicalAgentName(agentName)).display_name) ?? agentName; } catch { return agentName; }
      },
    },
    engineRule: () => ({
      preferred: settingStr('TIMON_LIVE_ENGINE') || 'auto',
      localOnly: settingBool('TIMON_LIVE_LOCAL_ONLY'),
      nearVoice: settingBool('TIMON_LIVE_NEAR_VOICE'),
      parts: { dictation: settingStr('TIMON_LIVE_DICTATION'), voice: settingStr('TIMON_LIVE_VOICE'), voiceName: settingStr('TIMON_LIVE_VOICE_NAME') },
    }),
  });
}

/** Codex is set up in Timon and its CLI is installed; whether it is signed in shows when the voice opens. */
function codexReady(): boolean {
  return activeProfiles().some(({ profile }) => profile.id === 'codex') && backendBinaryAvailable('codex');
}

/** The Codex CLI's app server, on the sign-in of this computer. */
function startAppServer(cwd: string): AppServerProcess {
  const child = getHost().spawn('codex', [...APP_SERVER_ARGS], { cwd, env: systemEnv(), stdio: ['pipe', 'pipe', 'pipe'] }) as ChildProcessWithoutNullStreams;
  return { stdin: child.stdin, stdout: child.stdout, stderr: child.stderr, on: (event, listener) => child.on(event, listener), kill: () => killProcessTree(child) };
}

/** The projects the account may start work on, each with its agents. Names only. */
export function launchTargets(userId: string, mayLaunch: (userId: string, project: string) => boolean): DialogueTarget[] {
  const projects = dbApi.listProjectRows().map((p) => p.slug).filter((slug) => accountSeesProject(userId, slug) && mayLaunch(userId, slug));
  if (projects.length === 0) return [];
  const agents = new Map<string, string[]>(projects.map((slug) => [slug, []]));
  const names = existsSync(AGENTS_DIR) ? readdirSync(AGENTS_DIR) : [];
  for (const name of names) {
    if (!isValidAgentName(name)) continue;
    try {
      const project = agentRegisteredProject(loadConfig(name));
      if (project) agents.get(project)?.push(name);
    } catch { /* an agent whose config cannot be read is not offered */ }
  }
  return projects.map((project) => ({ project, agents: agents.get(project) ?? [] }));
}

/**
 * The chain's dialogue model: a one-shot with no tool at all, in an empty
 * folder, the way a merge-conflict suggestion runs, on the provider and model
 * the settings name, else the default provider. A provider that cannot run
 * without tools is refused, never run with them.
 */
async function dialogueBackend(): Promise<DialogueProvider> {
  const [{ defaultBackendName, isBackendName }, { backendRunsReadOnlyTools }, { oneShotTarget }, { backendBinaryAvailable }] = await Promise.all([
    import('../../backends/index.js'), import('../../backends/registry.js'), import('../../summary.js'), import('../../backends/binary-check.js'),
  ]);
  return chooseDialogueProvider({
    preferred: settingStr(LIVE_DIALOGUE_PROVIDER_SETTING),
    model: settingStr(LIVE_DIALOGUE_MODEL_SETTING),
    defaultBackend: () => { try { return defaultBackendName(); } catch { return null; } },
    refusal: (name) => {
      if (!isBackendName(name)) return 'is not set up';
      let target: string;
      try { target = oneShotTarget(name, null).backend.name; } catch { return 'cannot run here'; }
      // A remote provider would move the one-shot to another one: not the provider asked for.
      if (target !== name) return 'runs remotely';
      if (!backendRunsReadOnlyTools(name)) return 'cannot run without tools';
      // A provider set up whose CLI is not installed would die at spawn.
      if (!backendBinaryAvailable(name)) return 'is not installed';
      return null;
    },
  });
}

/** Whether the dialogue step has a provider now: what the status tells the window before it picks an engine. */
async function dialogueReady(): Promise<boolean> {
  try { await dialogueBackend(); return true; } catch { return false; }
}

/** Which provider and model would hold the dialogue now, and why the one named was passed over. */
async function dialogueChoice(): Promise<DialogueProvider | { unavailable: string }> {
  try { return await dialogueBackend(); } catch (err) { return { unavailable: (err as Error).message }; }
}

async function toollessThink(system: string, user: string): Promise<string> {
  const { backend, model } = await dialogueBackend();
  const { oneShotPrompt } = await import('../../summary.js');
  const cwd = mkdtempSync(join(tmpdir(), 'timon-live-dialogue-'));
  try {
    const cfg: AgentConfig = { backend: backend as AgentConfig['backend'], model, cwd };
    return await oneShotPrompt('live-dialogue', cfg, user, system, undefined, DIALOGUE_TIMEOUT_MS, dialogueEffort());
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

async function holdDialogue(system: string, cwd: string): Promise<HeldModel | null> {
  const { backend, model } = await dialogueBackend();
  const { holdOneShot } = await import('../../summary.js');
  return holdOneShot('live-dialogue', { backend: backend as AgentConfig['backend'], model, cwd }, system, WARM_UP, dialogueEffort());
}

function dialogueEffort(): string | undefined {
  return readDialogueEffort(settingStr(LIVE_DIALOGUE_EFFORT_SETTING));
}

/** A spoken answer that takes longer than this is no longer a conversation. */
const DIALOGUE_TIMEOUT_MS = 45_000;
