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
 * This first version runs its jobs with a read-only inspector (`executor.ts`)
 * standing in for agents: no model, no tool, no write.
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ModuleManifest } from '../../kernel/registry.js';
import { canonicalAgentName, loadConfig } from '../../agent-config.js';
import { db, dbApi } from '../../db.js';
import { settingBool } from '../../settings.js';
import { agentRegisteredProject } from '../../users/agent-access.js';
import { projectAccess } from '../../users/project-access.js';
import { inspectExecutor } from './executor.js';
import { LiveLedger } from './ledger.js';
import { LIVE_SETTING, registerRoutes } from './routes.js';
import { LiveService } from './service.js';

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

export function apply(ctx: Context): void {
  const enabled = () => settingBool(LIVE_SETTING);
  const ledger = new LiveLedger({ db, enabled, canAccess: accountSeesProject });
  const service = new LiveService(ledger, inspectExecutor({
    projectDir: (project) => dbApi.getProjectRow(project)?.cwd ?? null,
    agentInProject,
  }));
  const counts = service.recover();
  if (counts.uncertain > 0) console.warn(`[live] ${counts.uncertain} job(s) left to verify after a restart; none restarted`);
  registerRoutes(ctx.http.router(), service, enabled);
}
