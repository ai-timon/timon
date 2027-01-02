/**
 * Comparing models: one request sent from a conversation to two or three models,
 * each answering in a read-only mission of its own (`compare-missions.ts`).
 *
 *   POST /api/missions/:id/compare               send the request to each model
 *   GET  /api/missions/:id/compare               the backends that can answer, and the conversation's comparisons
 *   GET  /api/missions/:id/compare/:group        one comparison: each model, its state, the mission to follow
 *   POST /api/missions/:id/compare/:group/keep   one answer joins the conversation, which goes on with its model
 *
 * Authentication: an identity (401 without), then the rule of `/fork`: a
 * conversation the caller does not own answers 404, one shared with them for
 * reading included, and launching needs `launch` on its agent's project.
 *
 * A comparison is not stored anywhere of its own: its group is the trace of its
 * missions, and each state is read from what the mission recorded. It therefore
 * reads the same after a restart. Nothing is written in the conversation until an
 * answer is kept. Stopping one model goes through the routes that stop any mission.
 */
import { randomUUID } from 'node:crypto';
import type { IRouter, Request, Response } from 'express';
import { z } from 'zod';
import {
  adoptExchange, isRunning, killAgent, killAgentAndWait, missionTurnActive, planSwitchContext, renderSwitchContext,
  spawnAgent, TurnInFlightError, turnPreparing, type SwitchContextMode,
} from '../../agent.js';
import { apiError, type ApiErrorBody } from '../../api-error.js';
import { resolveLaunchBackend } from '../../backends/account-launch.js';
import { catalogClaimsModel, promptlessPermissionMode } from '../../backends/catalog.js';
import { asBackendName, backendForModel, backendNames, getBackend, type BackendName } from '../../backends/index.js';
import { bus } from '../../bus.js';
import { COMPARE_CHANNEL, compareMarkOf, isCompareMission, type CompareMark } from '../../compare-missions.js';
import { db, dbApi, type MissionRow } from '../../db.js';
import { lastTurnStatus } from '../../mission-return.js';
import { missionBackend } from '../../mission-usage-limit.js';
import { missionInTurn } from '../../mission-wait.js';
import { comparedBackendRefusal, readOnlySourceMeta } from '../../read-only-mission.js';
import { messageTextOf } from '../../reply-to.js';
import { launchErrorStatus, missionLaunchErrorBody } from '../../resources.js';
import { buildBackendSwitchKickoff } from '../../summary.js';
import { auditRequest } from '../../users/audit-actor.js';
import { requireAuth, viewerFromRequest } from '../../users/identity.js';
import { scopedDb } from '../../users/scoped-db.js';
import { rejectIfAgentDenied } from '../../users/sharing-gate.js';

const MIN_MODELS = 2;
const MAX_MODELS = 3;

const MAX_MESSAGE = 20_000;

const CompareBodySchema = z.object({
  // Its length is refused apart (`MAX_MESSAGE`): the person who wrote it reads the limit.
  message: z.string().trim().min(1),
  models: z.array(z.object({
    backend: z.string().trim().min(1).max(100),
    // Never the name of an option: it would be read as one on the command line of the provider.
    model: z.string().trim().min(1).max(200).regex(/^[^-]/),
  }).strict()).max(20),
}).strict();

const KeepBodySchema = z.object({ mission_id: z.string().trim().min(1).max(100) }).strict();

type Choice = { backend: BackendName; model: string };

/** `waiting`: launched, nothing written yet. `quota`: its provider refused, it stays on its model. */
export type CandidateState = 'waiting' | 'writing' | 'done' | 'failed' | 'stopped' | 'quota';

/** Why no comparison of this account can run on `backend`, `null` when one can. */
function backendRefusal(backend: string, ownerUserId: string | null): string | null {
  if (!asBackendName(backend)) return `backend ${backend} is not available`;
  const refusal = comparedBackendRefusal(backend);
  if (refusal) return refusal;
  try {
    resolveLaunchBackend(backend, ownerUserId);
    return null;
  } catch (err) {
    return (err as Error).message;
  }
}

/** The choices as they will run, or the first reason to launch none of them. */
function readChoices(asked: readonly { backend: string; model: string }[], ownerUserId: string | null): Choice[] | ApiErrorBody {
  if (asked.length < MIN_MODELS || asked.length > MAX_MODELS) {
    return apiError('compare_model_count', `choose ${MIN_MODELS} or ${MAX_MODELS} models`);
  }
  if (new Set(asked.map((one) => JSON.stringify([one.backend, one.model]))).size < asked.length) {
    return apiError('compare_model_duplicate', 'each model can be chosen only once');
  }
  const choices: Choice[] = [];
  for (const { backend, model } of asked) {
    const refusal = backendRefusal(backend, ownerUserId);
    if (refusal) return apiError('compare_backend_refused', refusal, { detail: refusal });
    if (!catalogClaimsModel(backend, model) && backendForModel(model)) {
      return apiError('compare_model_refused', `model "${model}" does not belong to backend ${backend}`, { model, backend });
    }
    choices.push({ backend, model });
  }
  return choices;
}

/** What every model receives: one text, made once, sized for the model that accepts the least. */
async function sharedPrompt(origin: MissionRow, message: string, choices: readonly Choice[]): Promise<{ prompt: string; context: SwitchContextMode }> {
  const ceiling = (choice: Choice): number => getBackend(choice.backend).maxPromptBytes ?? Number.POSITIVE_INFINITY;
  const tightest = choices.reduce((least, choice) => (ceiling(choice) < ceiling(least) ? choice : least));
  const plan = await planSwitchContext(origin.id, tightest.backend, 'auto', undefined, Buffer.byteLength(message, 'utf8'));
  // Nothing was said yet: the request goes alone, with no notice announcing a loss.
  if (plan.mode === 'none') return { prompt: message, context: 'none' };
  const { context, mode } = await renderSwitchContext(origin.id, plan, tightest);
  const prompt = buildBackendSwitchKickoff({
    context, mode, missionId: origin.id, previousBackend: missionBackend(origin), continuation: message,
  });
  return { prompt, context: mode };
}

/** The last visible message of a conversation, 0 without one. A rewind and its undo move it like a new message does. */
function lastMessageId(missionId: string): number {
  const [last] = dbApi.scanMissionEvents(missionId, {
    where: `type IN ('user', 'assistant')`, order: 'DESC', limit: 1, columns: 'id',
  }) as { id: number }[];
  return last?.id ?? 0;
}

/** Launches every model at once. One that fails to start is a failed answer; the others go on. */
async function launchAll(origin: MissionRow, message: string, choices: readonly Choice[]): Promise<string> {
  // Before the context is made: a summary takes time, and a message sent meanwhile is not in it.
  const through = lastMessageId(origin.id);
  const { prompt, context } = await sharedPrompt(origin, message, choices);
  const group = randomUUID();
  const launched: Promise<unknown>[] = [];
  const ids: string[] = [];
  for (const [index, { backend, model }] of choices.entries()) {
    const missionId = randomUUID();
    const mark: CompareMark = { group, origin: origin.id, index, context, through };
    const launch = spawnAgent(origin.agent_name, prompt, { channel: COMPARE_CHANNEL, meta: readOnlySourceMeta({ compare: mark }) }, {
      missionId,
      explicitResume: null,
      // The mode every turn of it runs in, whatever this row says later (`spawnTurn`).
      permissionModeOverride: promptlessPermissionMode(getBackend(backend)),
      backendOverride: backend,
      modelOverride: model,
      cwdOverride: origin.cwd_override ?? undefined,
      ownerUserId: origin.owner_user_id ?? null,
      remoteOrigin: dbApi.missionRemoteOrigin(origin.id),
      traceId: group,
      logMessage: message,
      // Named here: no model is asked for the title of a mission no list shows.
      title: message,
    });
    if (!dbApi.readableMissionIds([missionId]).has(missionId)) {
      // Refused before it had a row (licence, account, live missions ceiling): the
      // comparison does not start with a model missing.
      for (const id of ids) killAgent(id, { source: 'a comparison that could not start' });
      await launch;
    }
    // The link an erased source is followed through, as for a fork.
    dbApi.setForkedFrom(missionId, origin.id);
    ids.push(missionId);
    launched.push(launch.catch((err: unknown) => {
      console.warn(`[compare] ${missionId.slice(0, 8)} on ${backend} did not start: ${(err as Error).message}`);
    }));
  }
  await Promise.all(launched);
  return group;
}

const turnMarks = db.prepare(
  `SELECT MAX(CASE WHEN type = 'result' THEN timestamp END) AS ended_at, MAX(type = 'assistant') AS wrote
     FROM events WHERE mission_id = ?`,
);

function candidateState(mission: MissionRow, wrote: boolean): CandidateState {
  if (missionTurnActive(mission.id)) return wrote ? 'writing' : 'waiting';
  const reason = mission.interrupted_reason;
  if (reason === 'rate_limit' || reason === 'exhausted') return 'quota';
  // Its process is being launched.
  if (missionInTurn(mission)) return 'waiting';
  const ended = lastTurnStatus(mission);
  return ended === 'completed' ? 'done' : ended === 'terminated' ? 'stopped' : 'failed';
}

function candidateView(mission: MissionRow) {
  const marks = turnMarks.get(mission.id) as { ended_at: number | null; wrote: number | null };
  const state = candidateState(mission, marks.wrote === 1 || bus.textBeingWritten(mission.id) !== '');
  const open = state === 'waiting' || state === 'writing';
  const endedAt = open ? null : marks.ended_at ?? mission.ended_at ?? mission.started_at;
  return {
    mission_id: mission.id,
    backend: mission.backend_override,
    model: mission.model_override,
    /** What the provider says answered, `null` until it has: a CLI may pick another model than the one asked. */
    answered_model: dbApi.getLastResultModel(mission.id),
    state,
    started_at: mission.started_at,
    ended_at: endedAt,
    duration_ms: Math.max(0, (endedAt ?? Date.now()) - mission.started_at),
  };
}

/** The missions of a comparison of `origin` the caller may read, in the order asked. */
function candidatesOf(req: Request, origin: string, group: string): { mission: MissionRow; mark: CompareMark }[] {
  return scopedDb(viewerFromRequest(req)).listMissionsByTrace(group).flatMap((mission) => {
    const mark = compareMarkOf(mission);
    return mark?.group === group && mark.origin === origin ? [{ mission, mark }] : [];
  }).sort((a, b) => a.mark.index - b.mark.index);
}

/** A comparison of `origin` the caller may read, or `null`. */
function comparisonView(req: Request, origin: string, group: string) {
  const candidates = candidatesOf(req, origin, group);
  const first = candidates[0];
  if (!first) return null;
  return {
    group,
    mission_id: origin,
    message: first.mission.mission,
    context: first.mark.context,
    started_at: first.mission.started_at,
    /** The mission whose answer joined the conversation, `null` while none did. */
    kept: candidates.find(({ mark }) => mark.kept)?.mission.id ?? null,
    candidates: candidates.map(({ mission }) => candidateView(mission)),
  };
}

/** What a model wrote in its last turn, every step of it, as its card showed it. */
function answerText(missionId: string): string {
  const rows = dbApi.scanMissionEvents(missionId, {
    where: `type = 'result' OR (type = 'assistant' AND json_extract(payload, '$.parent_tool_use_id') IS NULL)`, order: 'ASC',
  }) as { type: string; payload: string }[];
  let texts: string[] = [];
  let over = false;
  for (const { type, payload } of rows) {
    if (type === 'result') { over = true; continue; }
    // A turn that was played again leaves the error of the first try behind.
    if (over) { texts = []; over = false; }
    texts.push(messageTextOf(type, payload));
  }
  return texts.filter(Boolean).join('\n\n');
}

/** Why an answer cannot be kept. */
class KeepRefusedError extends Error {
  constructor(readonly status: number, readonly body: ApiErrorBody) { super(body.error); }
}

/** The answer to keep, or a `KeepRefusedError`. */
function answerToKeep(req: Request, origin: string, group: string, missionId: string) {
  const candidates = candidatesOf(req, origin, group);
  const chosen = candidates.find(({ mission }) => mission.id === missionId);
  if (!chosen) throw new KeepRefusedError(404, apiError('compare_not_found', 'no such answer in a comparison of this conversation'));
  if (candidates.some(({ mark }) => mark.kept)) {
    throw new KeepRefusedError(409, apiError('compare_already_kept', 'an answer of this comparison was already kept'));
  }
  if (lastMessageId(origin) !== chosen.mark.through) {
    throw new KeepRefusedError(409, apiError('compare_conversation_moved', 'the conversation changed since this comparison'));
  }
  const view = candidateView(chosen.mission);
  if (view.state === 'waiting' || view.state === 'writing') {
    throw new KeepRefusedError(409, apiError('compare_answer_unfinished', 'this answer is not finished'));
  }
  const text = view.state === 'done' ? answerText(missionId) : '';
  if (!text) throw new KeepRefusedError(409, apiError('compare_answer_unusable', 'this model gave no complete answer'));
  return { message: chosen.mission.mission, text, view };
}

const markKept = db.prepare(`UPDATE missions SET source_meta = json_set(source_meta, '$.compare.kept', json('true')) WHERE id = ?`);

/** The request and the chosen answer join the conversation, and the models still writing are stopped. */
async function keepAnswer(req: Request, origin: string, group: string, missionId: string): Promise<void> {
  const { message, text, view } = answerToKeep(req, origin, group, missionId);
  await adoptExchange(origin, {
    backend: view.backend as BackendName,
    model: view.model,
    events: [
      { type: 'user', payload: { type: 'user', message: { role: 'user', content: message } } },
      { type: 'assistant', payload: {
        type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] },
        timon_compare: { group, mission_id: missionId },
      } },
      // Closes the turn, or the thread would wait for an answer. Its cost stays on
      // the compared mission. No `subtype`: a success with no session would pass the
      // backend off as one that keeps none, and the thread would not be replayed.
      { type: 'result', payload: { type: 'result', is_error: false, ...(view.answered_model ? { model: view.answered_model } : {}) } },
    ],
    claim: () => {
      answerToKeep(req, origin, group, missionId);
      markKept.run(missionId);
    },
  });
  await Promise.all(candidatesOf(req, origin, group)
    .filter(({ mission }) => ['waiting', 'writing'].includes(candidateView(mission).state))
    .map(({ mission }) => killAgentAndWait(mission.id, { source: 'another answer of the comparison was kept' })));
}

const comparedOf = db.prepare(
  `SELECT id, agent_name, trace_id, started_at FROM missions
    WHERE owner_user_id IS ? AND source_channel = '${COMPARE_CHANNEL}' AND forked_from = ? ORDER BY started_at DESC`,
);
type ComparedRow = { id: string; agent_name: string; trace_id: string; started_at: number };

const comparedMissions = (origin: MissionRow): ComparedRow[] =>
  comparedOf.all(origin.owner_user_id, origin.id) as ComparedRow[];

/**
 * The missions compared from a conversation about to be deleted for good: they
 * hold its text and no list shows them. Stopped first, `null` when one would not.
 */
export async function stopComparedMissions(origin: MissionRow): Promise<ComparedRow[] | null> {
  const compared = comparedMissions(origin);
  const live = compared.filter(({ id }) => isRunning(id));
  for (const { id } of live) killAgent(id, { source: 'the deletion of the compared conversation' });
  for (let waited = 0; live.some(({ id }) => isRunning(id)); waited += 50) {
    if (waited >= 10_000) return null;
    await new Promise((done) => setTimeout(done, 50));
  }
  return compared;
}

/** The conversation the caller may compare from. Answers the 401 / 404 itself and returns `null` then. */
function conversation(req: Request, res: Response): MissionRow | null {
  if (!requireAuth(req, res)) return null;
  const mission = scopedDb(viewerFromRequest(req)).getMission(String(req.params.id ?? ''));
  if (mission && !isCompareMission(mission)) return mission;
  res.status(404).json(apiError('mission_not_found', 'mission not found'));
  return null;
}

export function registerCompareRoutes(app: IRouter): void {
  app.post('/api/missions/:id/compare', async (req, res) => {
    // Scoped by `conversation`: `scopedDb(viewer).getMission`.
    const origin = conversation(req, res);
    if (!origin) return;
    const parsed = CompareBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(apiError('invalid_body', 'expected { message, models: [{ backend, model }] }'));
      return;
    }
    if (parsed.data.message.length > MAX_MESSAGE) {
      res.status(400).json(apiError('compare_message_too_long', `the request is longer than ${MAX_MESSAGE} characters`, { max: MAX_MESSAGE }));
      return;
    }
    if (rejectIfAgentDenied(req, res, origin.agent_name, 'launch')) return;
    const choices = readChoices(parsed.data.models, origin.owner_user_id ?? null);
    if (!Array.isArray(choices)) {
      res.status(400).json(choices);
      return;
    }
    // The answer being written would be missing from the context, or cut in the middle.
    if (missionTurnActive(origin.id) || turnPreparing(origin.id)) {
      res.status(409).json(apiError('turn_in_progress', 'a turn is in progress: wait for its end, or stop it, before comparing'));
      return;
    }
    try {
      const group = await launchAll(origin, parsed.data.message, choices);
      auditRequest(req, 'mission.compare', origin.id);
      res.status(201).json(comparisonView(req, origin.id, group));
    } catch (err) {
      res.status(launchErrorStatus(err, 500)).json(missionLaunchErrorBody(err));
    }
  });

  app.get('/api/missions/:id/compare', (req, res) => {
    const origin = conversation(req, res);
    if (!origin) return;
    const groups = new Map<string, number>();
    for (const { trace_id, started_at } of comparedMissions(origin)) groups.set(trace_id, started_at);
    res.json({
      backends: backendNames().filter((name) => backendRefusal(name, origin.owner_user_id ?? null) === null),
      groups: [...groups].map(([group, started_at]) => ({ group, started_at })),
    });
  });

  app.get('/api/missions/:id/compare/:group', (req, res) => {
    const origin = conversation(req, res);
    if (!origin) return;
    const view = comparisonView(req, origin.id, String(req.params.group ?? ''));
    if (!view) {
      res.status(404).json(apiError('compare_not_found', 'no such comparison of this conversation'));
      return;
    }
    res.json(view);
  });

  app.post('/api/missions/:id/compare/:group/keep', async (req, res) => {
    // Scoped by `conversation`: `scopedDb(viewer).getMission`.
    const origin = conversation(req, res);
    if (!origin) return;
    const parsed = KeepBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(apiError('invalid_body', 'expected { mission_id }'));
      return;
    }
    if (rejectIfAgentDenied(req, res, origin.agent_name, 'launch')) return;
    const group = String(req.params.group ?? '');
    try {
      await keepAnswer(req, origin.id, group, parsed.data.mission_id);
      auditRequest(req, 'mission.compare.keep', origin.id);
      res.json(comparisonView(req, origin.id, group));
    } catch (err) {
      if (err instanceof KeepRefusedError) {
        res.status(err.status).json(err.body);
      } else if (err instanceof TurnInFlightError) {
        res.status(409).json(apiError('turn_in_progress', err.message));
      } else {
        res.status(launchErrorStatus(err, 500)).json(missionLaunchErrorBody(err));
      }
    }
  });
}
