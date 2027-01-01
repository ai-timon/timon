/**
 * `ctx.models.ask` (API 45): one question to a model, no tool, no conversation.
 *
 * It runs as the daemon's own one-shots do (`oneShotPrompt`: titles, summaries),
 * so on every backend that runs here, CLI or protocol. No Timon server is
 * declared, the folder it starts in is empty, and the built-in tools are removed
 * where the CLI allows it, refused otherwise.
 *
 * A backend out of quota does not end the question: the next one of the fallback
 * chain answers, and `skipped` says which were passed over. The chain is the
 * conversation's own (`fallbackFor`), so a question about a mission lands where the
 * mission itself would go.
 *
 * The daemon modules are imported on demand, like `missions-facade.ts`.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, type AgentConfig } from '../agent-config.js';
import type { FallbackTarget } from '../backend-fallback.js';
import { dbApi, type DbViewer } from '../db.js';
import { redactDeep, redactText } from '../secrets/redact.js';
import { scopedDb } from '../users/scoped-db.js';
import { pluginCallForWaitingPerson } from './als.js';
import { assertMaySpawn, PluginMissionError } from './missions-facade.js';
import { assertModelAskAllowed } from './policy.js';
import type {
  PluginModelAnswer, PluginModelErrorCode, PluginModelFailure, PluginModelQuestion, PluginModels, PluginSkippedBackend,
} from './sdk-contract/models.js';

export class PluginModelError extends Error implements PluginModelFailure {
  constructor(
    readonly code: PluginModelErrorCode,
    message: string,
    readonly skipped: readonly PluginSkippedBackend[] = [],
    readonly resetsAt: number | null = null,
  ) {
    super(message);
    this.name = 'PluginModelError';
  }
}

export const MAX_QUESTIONS_AT_ONCE = 4;
const MAX_SYSTEM_CHARS = 20_000;
const MAX_PROMPT_CHARS = 200_000;
const DEFAULT_TIMEOUT_MS = 60_000;
/** A chain longer than this is a loop in the configuration. */
const MAX_BACKENDS = 8;
/** Less than this left, a CLI does not even start. */
const MIN_ATTEMPT_MS = 500;

const JSON_ONLY = '\n\nAnswer with one JSON value and nothing else: no sentence around it, no code fence.';

export type ModelCallerScope = {
  pluginId: string;
  viewer: DbViewer | null;
  /** Whose subscriptions a question about no mission runs on. */
  ownerUserId: string | null;
};

export type OneShotRun = (input: {
  agent: string; cfg: AgentConfig; prompt: string; system: string; timeoutMs: number;
}) => Promise<string>;

const runOneShot: OneShotRun = async ({ agent, cfg, prompt, system, timeoutMs }) => {
  const { oneShotPrompt } = await import('../summary.js');
  return oneShotPrompt(agent, cfg, prompt, system, undefined, timeoutMs, { userContext: false });
};

const running = new Map<string, number>();

function bounded(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new PluginModelError('invalid', `\`${field}\` must be a non-empty string of at most ${max} characters`);
  }
  return value;
}

function named(value: unknown, field: string): string | null {
  return value === undefined ? null : bounded(value, field, 200).trim();
}

/** The JSON value of an answer: alone, in a code fence, or with a sentence around it, which models add all the same. */
export function jsonOf(text: string): unknown {
  const bare = text.trim().replace(/^```[a-z]*\s*\n([\s\S]*?)\n?```$/i, '$1').trim();
  try { return JSON.parse(bare); } catch { /* looked for inside, below */ }
  const start = bare.search(/[{[]/);
  const end = Math.max(bare.lastIndexOf('}'), bare.lastIndexOf(']'));
  if (start < 0 || end <= start) throw new Error('no JSON value');
  return JSON.parse(bare.slice(start, end + 1));
}

function answered<T>(text: string, schema: PluginModelQuestion<T>['schema'], skipped: PluginSkippedBackend[]): T {
  if (!schema) return undefined as T;
  let value: unknown;
  try { value = jsonOf(text); } catch { throw new PluginModelError('bad_answer', 'the model did not answer with JSON', skipped); }
  // The schema is the plugin's own: it reads the value masked, and what it throws goes back to it.
  try { return schema.parse(redactDeep(value)); } catch (err) {
    throw new PluginModelError('bad_answer', `the schema refused the answer: ${(err as Error).message}`, skipped);
  }
}

const earliest = (skipped: readonly PluginSkippedBackend[]): number | null => {
  const times = skipped.flatMap(({ resetsAt }) => (resetsAt === null ? [] : [resetsAt]));
  return times.length ? Math.min(...times) : null;
};

export function modelsFor(scope: ModelCallerScope, run: OneShotRun = runOneShot): PluginModels {
  const { pluginId, viewer } = scope;
  return {
    async ask<T = undefined>(question: PluginModelQuestion<T>): Promise<PluginModelAnswer<T>> {
      const system = bounded(question?.system, 'system', MAX_SYSTEM_CHARS);
      const prompt = bounded(question.prompt, 'prompt', MAX_PROMPT_CHARS);
      const { schema, missionId, timeoutMs = DEFAULT_TIMEOUT_MS, fallback = 'auto' } = question;
      const asked = { backend: named(question.backend, 'backend'), model: named(question.model, 'model') };
      if (schema !== undefined && typeof schema?.parse !== 'function') throw new PluginModelError('invalid', '`schema` must have a `parse` function');
      if (!Number.isInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 300_000) {
        throw new PluginModelError('invalid', '`timeoutMs` must be between 1000 and 300000');
      }
      if (fallback !== 'auto' && fallback !== 'none') throw new PluginModelError('invalid', '`fallback` must be `auto` or `none`');

      try { assertMaySpawn(pluginId, viewer); } catch (err) {
        if (err instanceof PluginMissionError) throw new PluginModelError('forbidden', err.message);
        throw err;
      }
      const mission = missionId === undefined ? undefined : scopedDb(viewer).getMission(bounded(missionId, 'missionId', 200));
      if (missionId !== undefined && !mission) throw new PluginModelError('not_found', 'mission not found');
      const busy = running.get(pluginId) ?? 0;
      if (busy >= MAX_QUESTIONS_AT_ONCE) throw new PluginModelError('busy', `${MAX_QUESTIONS_AT_ONCE} questions are already running for this plugin`);
      assertModelAskAllowed(pluginId, pluginCallForWaitingPerson());

      running.set(pluginId, busy + 1);
      let folder: string | null = null;
      try {
        const deadline = Date.now() + timeoutMs;
        folder = await mkdtemp(join(tmpdir(), 'timon-ask-'));
        const [backends, launch, cooldowns, recheck, titles, signIn, oneShots, welcome, mainAgent] = await Promise.all([
          import('../backends/index.js'), import('../backends/account-launch.js'), import('../backend-fallback.js'),
          import('../backend-recheck.js'), import('../mission-title-model.js'), import('../backends/sign-in-state.js'),
          import('../session-one-shot.js'), import('../onboarding-ai-choice.js'), import('../main-agent.js'),
        ]);
        const agent = mission?.agent_name ?? mainAgent.mainAgentNameOrSeed();
        let config: AgentConfig = {};
        try { config = loadConfig(agent); } catch { /* an agent that cannot be read: the defaults */ }
        const owner = mission ? mission.owner_user_id ?? null : scope.ownerUserId;
        const moves = fallback === 'auto' && !(mission && welcome.keepsChosenAi(mission));

        if (asked.backend && !backends.asBackendName(asked.backend)) {
          throw new PluginModelError('invalid', `unknown backend "${asked.backend}"`);
        }
        let first = asked.backend ?? mission?.backend_override ?? (mission ? config.backend : null) ?? backends.tryDefaultBackendName();
        // An agent served from elsewhere has no process here to ask: the question is no part of its conversation.
        if (first && !asked.backend && !titles.titleBackendEligibility(first).eligible) first = titles.anyEligibleBackend();
        if (!first || !titles.titleBackendEligibility(first).eligible) {
          throw new PluginModelError('unavailable', first ? `backend ${first} runs no process on this machine` : 'no backend is available on this machine');
        }
        let backend: string = first;
        if (asked.model && !backends.catalogClaimsModel(backend, asked.model) && backends.backendForModel(asked.model)) {
          throw new PluginModelError('invalid', `model "${asked.model}" does not belong to backend ${backend}`);
        }
        const lightest = (name: string): string | null => titles.lightestModel(name)?.model ?? null;
        let model = asked.model ?? lightest(backend);

        const skipped: PluginSkippedBackend[] = [];
        const tried = new Set<string>();
        for (;;) {
          tried.add(`${backend}\n${model ?? ''}`);
          let reason: PluginSkippedBackend['reason'] | null = null;
          if (launch.launchObstacle(backend, owner) || signIn.providerSignedOut(backend)) reason = 'unavailable';
          else if (await recheck.backendStillDry(backend, { claimTrial: false }, model)) {
            reason = cooldowns.cooldownCause(backend) === 'quota' ? 'quota' : 'unavailable';
          } else {
            const left = deadline - Date.now();
            if (left < MIN_ATTEMPT_MS) throw new PluginModelError('timeout', `no answer within ${timeoutMs} ms`, skipped);
            try {
              const text = await run({
                agent,
                cfg: {
                  backend: launch.resolveLaunchBackend(backend, owner).backend,
                  model: model ?? undefined,
                  cwd: folder,
                  ...(config.project ? { project: config.project } : {}),
                },
                prompt,
                system: schema ? system + JSON_ONLY : system,
                timeoutMs: left,
              });
              return { text: redactText(text), data: answered(text, schema, skipped), backend, model, skipped };
            } catch (err) {
              if (err instanceof PluginModelError) throw err;
              if (err instanceof oneShots.OneShotQuotaError) {
                // Recorded for everyone: the next mission must not walk into the same wall.
                cooldowns.noteBackendRateLimit(err.backend, err.hit, err.model);
                reason = 'quota';
              } else if (deadline - Date.now() < MIN_ATTEMPT_MS) {
                throw new PluginModelError('timeout', `no answer within ${timeoutMs} ms`, skipped);
              } else {
                throw new PluginModelError('failed', redactText((err as Error).message).slice(0, 300), skipped);
              }
            }
          }
          skipped.push({ backend, model, reason, resetsAt: reason === 'quota' ? cooldowns.exactReopening(backend, model) : null });

          const next: FallbackTarget | null = moves && skipped.length < MAX_BACKENDS ? cooldowns.fallbackFor(backend, {
            seriesId: mission ? dbApi.seriesIdForMission(mission.id) ?? mission.id : null,
            scope: 'orchestrator',
            fromModel: model,
            missionOwnerUserId: owner,
            quiet: true,
          }) : null;
          // The question needs no more than the lightest model there, unless the plugin chose one itself.
          const light: string | null = next && !asked.model ? lightest(next.backend) : null;
          const nextModel: string | null = light && !cooldowns.isBackendCoolingDownFor(next!.backend, light) ? light : next?.model ?? null;
          if (!next || tried.has(`${next.backend}\n${nextModel ?? ''}`) || !titles.titleBackendEligibility(next.backend).eligible) {
            const dry = skipped.some((entry) => entry.reason === 'quota');
            const names = skipped.map((entry) => entry.backend).join(', ');
            throw dry
              ? new PluginModelError('backend_exhausted', `no quota left (tried: ${names})`, skipped, earliest(skipped))
              : new PluginModelError('unavailable', `no backend can answer (tried: ${names})`, skipped);
          }
          backend = next.backend;
          model = nextModel;
        }
      } finally {
        const left = (running.get(pluginId) ?? 1) - 1;
        if (left > 0) running.set(pluginId, left); else running.delete(pluginId);
        if (folder) await rm(folder, { recursive: true, force: true }).catch(() => undefined);
      }
    },
  };
}
