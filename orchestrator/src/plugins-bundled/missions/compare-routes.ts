/**
 * Comparing models: one request sent from a conversation to two or three models,
 * each answering in a read-only mission of its own (`compare-missions.ts`), or
 * working in its own copy of the project.
 *
 *   POST /api/missions/:id/compare               send the request to each model
 *   GET  /api/missions/:id/compare               the backends that can answer, and the conversation's comparisons
 *   GET  /api/missions/:id/compare/:group        one comparison: each model, its state, the mission to follow
 *   POST /api/missions/:id/compare/:group/keep   one answer joins the conversation, which goes on with its model
 *   POST /api/missions/:id/compare/:group/discard   no work is kept: the models stop and their copies are removed
 *
 * Authentication: an identity (401 without), then the rule of `/fork`: a
 * conversation the caller does not own answers 404, one shared with them for
 * reading included, and launching needs `launch` on its agent's project.
 *
 * A comparison is not stored anywhere of its own: its group is the trace of its
 * missions, and each state is read from what the mission recorded. It therefore
 * reads the same after a restart. Nothing is written in the conversation until an
 * answer is kept. Stopping one model goes through the routes that stop any mission.
 *
 * With `mode: 'work'` the models do the work instead of answering, each in a copy
 * of the project of its own (`compare-copies.ts`). Keeping one puts its files in the
 * project first (`compare-apply.ts`), then its answer in the conversation: both or neither.
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { IRouter, Request, Response } from 'express';
import { z } from 'zod';
import {
  adoptExchange, isRunning, killAgent, killAgentAndWait, missionTurnActive, missionWriteScope, planSwitchContext,
  renderSwitchContext, spawnAgent, TurnInFlightError, turnPreparing, type SwitchContextMode,
} from '../../agent.js';
import { apiError, type ApiErrorBody } from '../../api-error.js';
import { resolveLaunchBackend } from '../../backends/account-launch.js';
import { catalogClaimsModel, defaultPermissionModeFor, promptlessPermissionMode } from '../../backends/catalog.js';
import { asBackendName, backendForModel, backendNames, getBackend, type BackendName } from '../../backends/index.js';
import { bus } from '../../bus.js';
import { applyWork, KeepRefusedError, oneAtATime, type AppliedWork } from '../../compare-apply.js';
import { copyChanges, copyDirective, copyFolder, copyRoot, copySource, createCopies, discardCopies, type CopySource } from '../../compare-copies.js';
import {
  COMPARE_CHANNEL, compareMarkOf, isCompareMission, type CompareMark, type CompareMode, type CompareWork,
} from '../../compare-missions.js';
import { db, dbApi, type MissionRow } from '../../db.js';
import { missionPermissionState } from '../../mission-permission-mode.js';
import { purgeMissionFiles, purgeMissionRows } from '../../mission-purge.js';
import { lastTurnStatus } from '../../mission-return.js';
import { missionBackend } from '../../mission-usage-limit.js';
import { missionInTurn } from '../../mission-wait.js';
import { comparedBackendRefusal, comparedWorkRefusal, readOnlySourceMeta } from '../../read-only-mission.js';
import { messageTextOf } from '../../reply-to.js';
import { launchErrorStatus, missionLaunchErrorBody } from '../../resources.js';
import { buildBackendSwitchKickoff } from '../../summary.js';
import { auditRequest } from '../../users/audit-actor.js';
import { requireAuth, viewerFromRequest } from '../../users/identity.js';
import { effectiveLevel, overrideAuthority, permissionModeRefusal, rejectOverride, RESTRICTED } from '../../users/privileged-overrides.js';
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
  mode: z.enum(['answer', 'work']).default('answer'),
}).strict();

const KeepBodySchema = z.object({ mission_id: z.string().trim().min(1).max(100) }).strict();

const DiscardBodySchema = z.object({}).strict();

/** `permissionMode`: the mode the model is launched in, and keeps. */
type Choice = { backend: BackendName; model: string; permissionMode: string };

/** `waiting`: launched, nothing written yet. `quota`: its provider refused, it stays on its model. */
export type CandidateState = 'waiting' | 'writing' | 'done' | 'failed' | 'stopped' | 'quota';

/** Why no comparison of this account can run on `backend`, `null` when one can. */
function backendRefusal(backend: string, ownerUserId: string | null, mode: CompareMode): string | null {
  if (!asBackendName(backend)) return `backend ${backend} is not available`;
  const refusal = mode === 'work' ? comparedWorkRefusal(backend) : comparedBackendRefusal(backend);
  if (refusal) return refusal;
  try {
    resolveLaunchBackend(backend, ownerUserId);
    return null;
  } catch (err) {
    return (err as Error).message;
  }
}

/**
 * The mode a model at work runs in on `backend`: the conversation's, at the level that backend has for it.
 * `plan` and `dontAsk` could write nothing, and the person just asked for work: the backend's default then.
 */
function workPermissionMode(origin: MissionRow, backend: BackendName): string {
  const mode = missionPermissionState(origin.id, RESTRICTED)?.configured ?? 'default';
  return mode === 'plan' || mode === 'dontAsk' ? defaultPermissionModeFor(backend) : effectiveLevel(mode, backend);
}

/** The choices as they will run, or the first reason to launch none of them. */
function readChoices(
  asked: readonly { backend: string; model: string }[], origin: MissionRow, mode: CompareMode,
): Choice[] | ApiErrorBody {
  if (asked.length < MIN_MODELS || asked.length > MAX_MODELS) {
    return apiError('compare_model_count', `choose ${MIN_MODELS} or ${MAX_MODELS} models`);
  }
  if (new Set(asked.map((one) => JSON.stringify([one.backend, one.model]))).size < asked.length) {
    return apiError('compare_model_duplicate', 'each model can be chosen only once');
  }
  const choices: Choice[] = [];
  for (const { backend, model } of asked) {
    const refusal = backendRefusal(backend, origin.owner_user_id ?? null, mode);
    if (refusal && mode === 'work') return apiError('compare_work_backend_refused', refusal, { detail: refusal });
    if (refusal) return apiError('compare_backend_refused', refusal, { detail: refusal });
    if (!catalogClaimsModel(backend, model) && backendForModel(model)) {
      return apiError('compare_model_refused', `model "${model}" does not belong to backend ${backend}`, { model, backend });
    }
    const permissionMode = mode === 'work' ? workPermissionMode(origin, backend) : promptlessPermissionMode(getBackend(backend));
    choices.push({ backend, model, permissionMode });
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

/** The copies could not be made: none is left, and no model was launched. */
class CopiesFailedError extends Error {}

/** One copy of the project per model, then the models in them. Whatever stops it, nothing of it stays. */
async function launchInCopies(origin: MissionRow, message: string, choices: readonly Choice[], source: CopySource): Promise<string> {
  const ids = choices.map(() => randomUUID());
  const launched: Promise<unknown>[] = [];
  try {
    return await launchAll(origin, message, choices, { source, ids, launched });
  } catch (err) {
    for (const id of ids) await killAgentAndWait(id, { source: 'a comparison that could not start' });
    // A launch still on its way would write its row again, or start in a folder being removed.
    await Promise.all(launched);
    for (const id of ids) {
      await killAgentAndWait(id, { source: 'a comparison that could not start' });
      if (purgeMissionRows(id)) purgeMissionFiles(id, origin.agent_name);
    }
    await discardCopies(source, ids);
    throw err;
  }
}

/**
 * Launches every model at once. One that fails to start is a failed answer; the others go on.
 * `work`: in a copy of the project each, `launched` being filled for the caller that cleans up.
 */
async function launchAll(
  origin: MissionRow, message: string, choices: readonly Choice[],
  work?: { source: CopySource; ids: readonly string[]; launched: Promise<unknown>[] },
): Promise<string> {
  // Before the context is made: a summary takes time, and a message sent meanwhile is not in it.
  const through = lastMessageId(origin.id);
  const { prompt, context } = await sharedPrompt(origin, work ? message + copyDirective(work.source) : message, choices);
  if (work) await createCopies(work.source, work.ids).catch((err: Error) => { throw new CopiesFailedError(err.message); });
  const group = randomUUID();
  const launched: Promise<unknown>[] = work?.launched ?? [];
  const ids: string[] = [];
  for (const [index, { backend, model, permissionMode }] of choices.entries()) {
    const missionId = work?.ids[index] ?? randomUUID();
    const mark: CompareMark = {
      group, origin: origin.id, index, context, through,
      ...(work ? { work: { root: work.source.root, repo: work.source.repo, base: work.source.base } } : {}),
    };
    const meta = work ? { compare: mark } : readOnlySourceMeta({ compare: mark });
    const launch = spawnAgent(origin.agent_name, prompt, { channel: COMPARE_CHANNEL, meta }, {
      missionId,
      explicitResume: null,
      permissionModeOverride: permissionMode,
      backendOverride: backend,
      modelOverride: model,
      cwdOverride: work ? copyFolder(work.source, missionId) : origin.cwd_override ?? undefined,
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
    mode: (first.mark.work ? 'work' : 'answer') satisfies CompareMode,
    started_at: first.mission.started_at,
    /** The mission whose answer joined the conversation, `null` while none did. */
    kept: candidates.find(({ mark }) => mark.kept)?.mission.id ?? null,
    candidates: candidates.map(({ mission }) => candidateView(mission)),
  };
}

/** `comparisonView`, with what became of the copies, and what each model changed in its own (`null`: it cannot be read). */
async function comparisonDetail(req: Request, origin: string, group: string) {
  const view = comparisonView(req, origin, group);
  if (!view || view.mode === 'answer') return view;
  const marks = new Map(candidatesOf(req, origin, group).map(({ mission, mark }) => [mission.id, mark]));
  const discarded = [...marks.values()].some((mark) => mark.discarded);
  return {
    ...view,
    /** How many files of the kept result arrived in the project, `null` while none was kept. */
    applied: view.kept ? marks.get(view.kept)?.applied ?? 0 : null,
    /** The copies are given up: no result can be kept any more, even if one is still there. */
    discarded,
    candidates: await Promise.all(view.candidates.map(async (candidate) => {
      const work = marks.get(candidate.mission_id)?.work;
      return {
        ...candidate,
        copy: existsSync(copyRoot(candidate.mission_id)),
        // One being removed has lost files already: they would read as deleted by the model.
        changes: work && !discarded ? await copyChanges(candidate.mission_id, work) : null,
      };
    })),
  };
}

/** Whether the models can do the work here: the backends that could, and why none of them may. */
async function workAvailability(origin: MissionRow) {
  const backends = backendNames().filter((name) => backendRefusal(name, origin.owner_user_id ?? null, 'work') === null);
  if (backends.length === 0) {
    const none = 'no backend of this account can be kept in a copy of the project on this machine';
    return { available: false, reason: apiError('compare_work_backend_refused', none, { detail: none }), backends };
  }
  const source = await copySource(missionWriteScope(origin.id)?.cwd ?? null);
  const reason = 'code' in source ? source : null;
  return { available: reason === null, reason, backends };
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

/** The answer to keep, or a `KeepRefusedError`. */
function answerToKeep(req: Request, origin: string, group: string, missionId: string) {
  const candidates = candidatesOf(req, origin, group);
  const chosen = candidates.find(({ mission }) => mission.id === missionId);
  if (!chosen) throw new KeepRefusedError(404, apiError('compare_not_found', 'no such answer in a comparison of this conversation'));
  if (candidates.some(({ mark }) => mark.kept)) {
    throw new KeepRefusedError(409, apiError('compare_already_kept', 'an answer of this comparison was already kept'));
  }
  if (chosen.mark.discarded) {
    throw new KeepRefusedError(409, apiError('compare_work_copy_gone', 'the copies of this comparison were thrown away'));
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
  return { message: chosen.mission.mission, text, view, work: chosen.mark.work };
}

const markKept = db.prepare(`UPDATE missions SET source_meta = json_set(source_meta, '$.compare.kept', json('true')) WHERE id = ?`);
const markApplied = db.prepare(`UPDATE missions SET source_meta = json_set(source_meta, '$.compare.applied', ?) WHERE id = ?`);
const markDiscarded = db.prepare(`UPDATE missions SET source_meta = json_set(source_meta, '$.compare.discarded', json('true')) WHERE id = ?`);

const stillOpen = (mission: MissionRow): boolean => ['waiting', 'writing'].includes(candidateView(mission).state);

/**
 * Stops the models and removes their copies, already marked as given up. One that
 * cannot go, a file of it being open somewhere, is left to the cleanup of the worktrees.
 */
async function removeCopies(candidates: readonly { mission: MissionRow }[], work: CompareWork, source: string): Promise<void> {
  // An idle process too: it stands in its copy.
  await Promise.all(candidates
    .filter(({ mission }) => isRunning(mission.id) || stillOpen(mission))
    .map(({ mission }) => killAgentAndWait(mission.id, { source })));
  await discardCopies(work, candidates.map(({ mission }) => mission.id));
}

/** The files of a model at work arrive in the project, its answer joins the conversation, then every copy goes. */
async function keepWork(req: Request, origin: string, group: string, missionId: string, work: CompareWork): Promise<void> {
  await oneAtATime(work.repo, async () => {
    let applied: AppliedWork | null = null;
    await adoptAnswer(req, origin, group, missionId, {
      before: async () => {
        applied = await applyWork(missionId, work);
        return applied.undo;
      },
      marked: () => {
        markApplied.run(applied?.files ?? 0, missionId);
        for (const { mission } of candidatesOf(req, origin, group)) markDiscarded.run(mission.id);
      },
    });
    // The result is kept: nothing from here on may say otherwise.
    try {
      await (applied as AppliedWork | null)?.finish();
      await removeCopies(candidatesOf(req, origin, group), work, 'another result of the comparison was kept');
    } catch (err) {
      console.warn(`[compare] ${group.slice(0, 8)} was kept, its copies are still there: ${(err as Error).message}`);
    }
  });
}

/** No result is wanted: the models stop and every copy goes. What they wrote stays readable. */
async function discardWork(req: Request, origin: string, group: string): Promise<void> {
  const work = candidatesOf(req, origin, group).find(({ mark }) => mark.work)?.mark.work;
  if (!work) throw new KeepRefusedError(409, apiError('compare_no_copies', 'the models of this comparison only answered: there is no copy to throw away'));
  await oneAtATime(work.repo, async () => {
    const candidates = candidatesOf(req, origin, group);
    for (const { mission } of candidates) markDiscarded.run(mission.id);
    await removeCopies(candidates, work, 'the work of the comparison was thrown away');
  });
}

/** The request and the chosen answer join the conversation, and the models still writing are stopped. */
async function keepAnswer(req: Request, origin: string, group: string, missionId: string): Promise<void> {
  const { work } = answerToKeep(req, origin, group, missionId);
  if (work) return keepWork(req, origin, group, missionId, work);
  await adoptAnswer(req, origin, group, missionId);
  await Promise.all(candidatesOf(req, origin, group)
    .filter(({ mission }) => stillOpen(mission))
    .map(({ mission }) => killAgentAndWait(mission.id, { source: 'another answer of the comparison was kept' })));
}

/** Writes the exchange. `marked` runs in the transaction that does; `before` as `adoptExchange` says. */
async function adoptAnswer(
  req: Request, origin: string, group: string, missionId: string,
  work?: { before: () => Promise<() => Promise<void>>; marked: () => void },
): Promise<void> {
  const { message, text, view } = answerToKeep(req, origin, group, missionId);
  await adoptExchange(origin, {
    ...(work ? { before: work.before } : {}),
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
      work?.marked();
    },
  });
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
      res.status(400).json(apiError('invalid_body', 'expected { message, models: [{ backend, model }], mode?: "answer" | "work" }'));
      return;
    }
    if (parsed.data.message.length > MAX_MESSAGE) {
      res.status(400).json(apiError('compare_message_too_long', `the request is longer than ${MAX_MESSAGE} characters`, { max: MAX_MESSAGE }));
      return;
    }
    if (rejectIfAgentDenied(req, res, origin.agent_name, 'launch')) return;
    const { message, mode } = parsed.data;
    const choices = readChoices(parsed.data.models, origin, mode);
    if (!Array.isArray(choices)) {
      res.status(400).json(choices);
      return;
    }
    // Written on a mission, a mode is a choice of the caller: the rights of changing it on a conversation.
    for (const { backend, permissionMode } of mode === 'work' ? choices : []) {
      const refusal = permissionModeRefusal(permissionMode, overrideAuthority(req), backend);
      if (refusal) {
        rejectOverride(req, res, 'mission.permission_mode_denied', `mission:${origin.id}`, refusal);
        return;
      }
    }
    // The answer being written would be missing from the context, or cut in the middle.
    if (missionTurnActive(origin.id) || turnPreparing(origin.id)) {
      res.status(409).json(apiError('turn_in_progress', 'a turn is in progress: wait for its end, or stop it, before comparing'));
      return;
    }
    const source = mode === 'work' ? await copySource(missionWriteScope(origin.id)?.cwd ?? null) : null;
    if (source && 'code' in source) {
      res.status(409).json(source);
      return;
    }
    try {
      const group = source
        ? await launchInCopies(origin, message, choices, source)
        : await launchAll(origin, message, choices);
      auditRequest(req, 'mission.compare', origin.id);
      res.status(201).json(await comparisonDetail(req, origin.id, group));
    } catch (err) {
      if (err instanceof CopiesFailedError) {
        // Git's words name folders of this machine, and what to do with a Kanban task: for the log only.
        console.error(`[compare] the copies of ${origin.id.slice(0, 8)} could not be made: ${err.message}`);
        res.status(500).json(apiError('compare_work_failed', 'the copies of the project could not be made, and no model was started'));
        return;
      }
      res.status(launchErrorStatus(err, 500)).json(missionLaunchErrorBody(err));
    }
  });

  app.get('/api/missions/:id/compare', async (req, res) => {
    const origin = conversation(req, res);
    if (!origin) return;
    const groups = new Map<string, number>();
    for (const { trace_id, started_at } of comparedMissions(origin)) groups.set(trace_id, started_at);
    res.json({
      backends: backendNames().filter((name) => backendRefusal(name, origin.owner_user_id ?? null, 'answer') === null),
      groups: [...groups].map(([group, started_at]) => ({ group, started_at })),
      // Asked for by who offers the choice: git reads the whole project for it, and every opened conversation comes here.
      ...(req.query.work === '1' ? { work: await workAvailability(origin) } : {}),
    });
  });

  app.get('/api/missions/:id/compare/:group', async (req, res) => {
    const origin = conversation(req, res);
    if (!origin) return;
    const view = await comparisonDetail(req, origin.id, String(req.params.group ?? ''));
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
      res.json(await comparisonDetail(req, origin.id, group));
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

  app.post('/api/missions/:id/compare/:group/discard', async (req, res) => {
    // Scoped by `conversation`: `scopedDb(viewer).getMission`.
    const origin = conversation(req, res);
    if (!origin) return;
    if (!DiscardBodySchema.safeParse(req.body ?? {}).success) {
      res.status(400).json(apiError('invalid_body', 'expected an empty body'));
      return;
    }
    if (rejectIfAgentDenied(req, res, origin.agent_name, 'launch')) return;
    const group = String(req.params.group ?? '');
    if (candidatesOf(req, origin.id, group).length === 0) {
      res.status(404).json(apiError('compare_not_found', 'no such comparison of this conversation'));
      return;
    }
    try {
      await discardWork(req, origin.id, group);
      auditRequest(req, 'mission.compare.discard', origin.id);
      res.json(await comparisonDetail(req, origin.id, group));
    } catch (err) {
      if (err instanceof KeepRefusedError) res.status(err.status).json(err.body);
      else res.status(launchErrorStatus(err, 500)).json(missionLaunchErrorBody(err));
    }
  });
}
