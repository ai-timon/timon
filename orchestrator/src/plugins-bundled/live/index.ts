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
import type { Context } from '@deepseek-ai/cordis';
import type { ModuleManifest } from '../../kernel/registry.js';
import { canonicalAgentName, loadConfig } from '../../agent-config.js';
import { turnReply } from '../../agent-request-replies.js';
import { bus, type BusEvent } from '../../bus.js';
import { db, dbApi } from '../../db.js';
import { readOnlyBackendRefusal, readOnlySourceMeta } from '../../read-only-mission.js';
import { settingBool, settingStr } from '../../settings.js';
import { agentRegisteredProject } from '../../users/agent-access.js';
import { projectAccess, projectAllows } from '../../users/project-access.js';
import { inspectExecutor, type LiveExecutor } from './executor.js';
import { LiveLedger, type JobRow } from './ledger.js';
import { LIVE_JOB_META_KEY, missionsExecutor } from './missions.js';
import { LIVE_SETTING, registerRoutes } from './routes.js';
import { LiveService } from './service.js';

export const LIVE_EXECUTOR_SETTING = 'TIMON_LIVE_EXECUTOR';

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
  registerRoutes(ctx.http.router(), service, enabled, {
    mayLaunch: (userId, project) => projectAllows({ id: userId, isSuperadmin: false }, project, 'launch'),
  });
}
