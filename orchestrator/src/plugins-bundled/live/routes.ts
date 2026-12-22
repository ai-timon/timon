/**
 * `/api/live/*`: Timon Live, the spoken thread that follows the person from
 * screen to screen.
 *
 * Authentication: every route demands a signed-in person (a browser session,
 * or a paired machine acting for its owner). The daemon token, a mission's
 * token and a plugin's are refused: a call is a person speaking, and no agent
 * may open one, propose work through one or hear what it announces. Work
 * proposals also need `missions:spawn`, the right to start work at all, and
 * so does the dialogue: it runs a model of this installation, as a chat does.
 *
 * Nothing here logs what was said, and no route returns another account's
 * call, job or thread: those answer 404 like a missing one.
 */
import type { Request, Response, Router } from 'express';
import { z } from 'zod';
import { apiError } from '../../api-error.js';
import { rejectIfDenied, requestHasPermission, requireAuth } from '../../users/identity.js';
import { RealtimeFailure, realtimePrompt, type RealtimeSessions } from './realtime.js';
import { isLiveError, type JobRow, type LiveError } from './ledger.js';
import { engineParts, strictLocalBlockers, type LiveService } from './service.js';
import { DialogueUnavailable, dialogueSystemPrompt, dialogueUserMessage, earlySay, parseDialogueReply, type DialogueTarget } from './dialogue.js';

export const LIVE_SETTING = 'TIMON_LIVE_ENABLED';
/** The engine id of the real-time voice, as the window declares it. */
export const REALTIME_ENGINE = 'chatgpt-voice';

const Id = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
const Lang = z.string().regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,3}$/);
const PartName = z.string().regex(/^[a-z0-9-]{1,40}$/);

const OpenBody = z.object({
  deviceId: Id,
  engine: z.object({
    // Any registered engine: one Timon does not know is `unknown` to strict local mode.
    id: PartName,
    parts: z.object({ stt: PartName.optional(), dialogue: PartName.optional(), tts: PartName.optional() }).strict().optional(),
  }).strict(),
  /** Everything on this machine, or no call at all. */
  strictLocal: z.boolean().optional(),
}).strict();

const CloseBody = z.object({ mode: z.enum(['hangup', 'abandon']) }).strict();
const TurnBody = z.object({ turnId: Id, role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(4_000) }).strict();
const Policy = z.enum(['never', 'on_failure']);
const ProposalBody = z.object({
  proposalKey: Id,
  turnId: Id,
  project: z.string().min(1).max(200),
  jobs: z.array(z.object({
    key: Id,
    agent: z.string().min(1).max(200),
    kind: z.string().min(1).max(40),
    action: z.string().trim().min(1).max(1_000),
    source: z.string().min(1).max(500).nullable().optional(),
    announce: Policy,
  }).strict()).min(1).max(8),
}).strict();
const PolicyBody = z.object({ policy: Policy, announceHere: z.boolean() }).strict();
const StopBody = z.object({ jobIds: z.array(Id).min(1).max(8) }).strict();
const MomentBody = z.object({ userSpeaking: z.boolean(), playerBusy: z.boolean() }).strict();
const ThinkBody = z.object({
  turnId: Id,
  text: z.string().trim().min(1).max(4_000),
  /** The person's language setting (a BCP 47 tag), for words that do not show one. */
  lang: Lang.optional(),
  /** The person stopped talking after a turn Timon waited on: it answers now. */
  mustAnswer: z.boolean().optional(),
  /** The window reads a reply in two lines: its first sentence as soon as it is written, then the whole of it. */
  stream: z.boolean().optional(),
}).strict();

const RealtimeBody = z.object({ sdp: z.string().min(1).max(64_000), lang: Lang.optional() }).strict();
const RealtimeSayBody = z.object({ kind: z.enum(['speech', 'user']), text: z.string().trim().min(1).max(4_000) }).strict();

/** What kind of failure a dialogue step met, never its text: a timeout, a code, or the error's class. */
export function dialogueFailureKind(err: unknown): string {
  const e = (err ?? {}) as { name?: unknown; code?: unknown; message?: unknown };
  if (typeof e.message === 'string' && /timed? ?out/i.test(e.message)) return 'timeout';
  const word = /^[A-Za-z0-9_.-]{1,40}$/;
  if (typeof e.code === 'string' && word.test(e.code)) return e.code;
  if (typeof e.name === 'string' && word.test(e.name)) return e.name;
  return 'unknown';
}

/** The account a Live request acts for, or null after answering the refusal. */
function person(req: Request, res: Response): string | null {
  const auth = requireAuth(req, res);
  if (!auth) return null;
  if ((auth.kind !== 'session' && auth.kind !== 'device') || !auth.user) {
    res.status(403).json(apiError('live_person_only', 'Live is for a signed-in person, not for a token'));
    return null;
  }
  return auth.user.id;
}

/** One literal `apiError` per refusal of the ledger, so the interface finds
 *  a translated message for each. */
function refusal(e: LiveError) {
  const d = e.detail ?? {};
  switch (e.error) {
    case 'live_disabled': return apiError('live_disabled', 'Timon Live is off');
    case 'live_call_not_found': return apiError('live_call_not_found', 'call not found');
    case 'live_call_closed': return apiError('live_call_closed', 'this call is closed');
    case 'live_call_not_open': return apiError('live_call_not_open', 'this call no longer accepts work');
    case 'live_proposal_conflict': return apiError('live_proposal_conflict', 'this proposal was already made with another content');
    case 'live_project_not_found': return apiError('live_project_not_found', 'project not found');
    case 'live_turn_unknown': return apiError('live_turn_unknown', 'no finalized turn of this call matches the proposal');
    case 'live_turn_used': return apiError('live_turn_used', 'this turn already backs another request');
    case 'live_job_key_repeated': return apiError('live_job_key_repeated', 'two jobs share a key', { job: d.job ?? '' });
    case 'live_job_refused': return apiError('live_job_refused', 'a job cannot be accepted', { job: d.job ?? '', reason: d.reason ?? '' });
    case 'live_job_not_found': return apiError('live_job_not_found', 'job not found');
  }
}

function answer<T>(res: Response, value: T | LiveError, ok: (v: T) => unknown, status = 200): void {
  if (isLiveError(value)) {
    res.status(value.status).json(refusal(value));
    return;
  }
  res.status(status).json(ok(value));
}

/** A job as the browser sees it: the result parsed, the right to announce
 *  said for the call that asks. */
export function publicJob(job: JobRow, callId: string | null) {
  let result: unknown = null;
  try { result = job.result ? JSON.parse(job.result) : null; } catch { result = null; }
  return {
    id: job.id,
    requestId: job.request_id,
    project: job.project,
    agent: job.agent,
    kind: job.kind,
    action: job.action,
    state: job.state,
    verdict: job.verdict,
    result,
    policy: job.policy,
    announceState: job.announce_state,
    announceHere: callId !== null && job.announce_call === callId,
    createdAt: job.created_at,
    updatedAt: job.updated_at,
  };
}

export type RouteDeps = {
  /** Whether the account may start work on the project (its `launch` right).
   *  Seeing a project is not enough to put agents to work on it. */
  mayLaunch: (userId: string, project: string) => boolean;
  /** The dialogue model of the chain: a system prompt and a user message in,
   *  its raw answer out. Absent when no provider can play it. */
  think?: (system: string, user: string, callId: string, onText?: (soFar: string) => void) => Promise<string>;
  /** Starts the call's dialogue model ahead of its first turn. */
  warmDialogue?: (callId: string, system: string) => void;
  /** The call ended: its dialogue model goes. */
  endDialogue?: (callId: string) => void;
  /** The call ended: its real-time voice goes. */
  endVoice?: (callId: string) => void;
  /** Whether `think` can answer right now (a provider able to run without
   *  tools is active). Wired is not ready: without it, `think` counts as absent. */
  dialogueReady?: () => Promise<boolean>;
  /** Which provider and model would hold the dialogue now (names only, for the engines screen). */
  dialogueChoice?: () => Promise<{ backend: string; model: string | undefined; note: string | null } | { unavailable: string }>;
  /** The real-time voice's sessions, and whether one can be opened here. Absent: that engine is not offered. */
  realtime?: Pick<RealtimeSessions, 'open' | 'say'> & { ready: () => boolean };
  /** The projects, with their agents, the account may start work on. */
  targets: (userId: string) => DialogueTarget[];
  /** The job kinds the executor accepts. */
  kinds: readonly string[];
  /** The names a person reads for a project slug and an agent id. */
  names?: { project: (slug: string) => string; agent: (name: string) => string };
  /** The engine rule: an engine id or `auto`, "local only", "only the voice near the microphone",
   *  and the chain's parts the settings name (empty: the default one). */
  engineRule?: () => { preferred: string; localOnly: boolean; nearVoice: boolean; parts?: { dictation: string; voice: string; voiceName: string } };
};

export function registerRoutes(router: Router, service: LiveService, enabled: () => boolean, deps: RouteDeps): void {
  const { ledger } = service;
  /** A call that ended takes its held dialogue model and its real-time voice with it. */
  const endOf = (callId: string): void => { deps.endDialogue?.(callId); deps.endVoice?.(callId); };
  const names = deps.names ?? { project: (slug: string) => slug, agent: (name: string) => name };
  const view = (job: JobRow, callId: string | null) => ({ ...publicJob(job, callId), projectName: names.project(job.project), agentName: names.agent(job.agent) });

  router.get('/api/live/status', async (req, res) => {
    if (!person(req, res)) return;
    // Whether the chain's dialogue part can run now: a wired step with no provider behind it cannot.
    let dialogue = false;
    if (deps.think && deps.dialogueReady) {
      try { dialogue = await deps.dialogueReady(); } catch { dialogue = false; }
    }
    let dialogueProvider: unknown = null;
    if (deps.think && deps.dialogueChoice) {
      try { dialogueProvider = await deps.dialogueChoice(); } catch { dialogueProvider = null; }
    }
    res.json({
      enabled: enabled(),
      executor: { id: service.executor.id, local: service.executor.local, simulated: service.executor.id === 'inspect' },
      dialogue,
      dialogueProvider,
      realtime: deps.realtime?.ready() ?? false,
      engine: deps.engineRule?.() ?? { preferred: 'auto', localOnly: false, nearVoice: true },
    });
  });

  router.get('/api/live/thread', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    res.json({ messages: ledger.messages(user), jobs: ledger.jobs(user).map((j) => view(j, null)) });
  });

  router.delete('/api/live/thread', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    // The held dialogue models of the erased calls go too: they still have the words in mind.
    const erased = ledger.openCallIds(user);
    ledger.purgeThread(user);
    for (const id of erased) endOf(id);
    res.status(204).end();
  });

  router.post('/api/live/calls', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = OpenBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_call_invalid', 'a device id and an engine are required')); return; }
    const { deviceId, engine, strictLocal } = parsed.data;
    if (strictLocal) {
      const blockers = strictLocalBlockers(engine, service.executor);
      if (blockers.length > 0) {
        res.status(409).json(apiError('live_not_local', 'strict local mode: a part would leave this machine', { blockers: blockers.join(', ') }));
        return;
      }
    }
    const engineName = engine.id === 'chain' ? `chain:${engineParts(engine).map((p) => p.part).join('+')}` : engine.id;
    // The calls a new one supersedes (this device's, the oldest past the limit) take their held dialogue model with them.
    const before = ledger.openCallIds(user);
    const opened = ledger.openCall(user, deviceId, engineName);
    const still = new Set(ledger.openCallIds(user));
    for (const id of before) if (!still.has(id)) endOf(id);
    // The model warms up only for someone allowed to run it (`/think` asks the same).
    if (!isLiveError(opened) && engine.id === 'chain' && deps.think && requestHasPermission(req, 'missions:spawn')) deps.warmDialogue?.(opened.id, dialogueSystemPrompt(deps.kinds));
    answer(res, opened, (call) => ({ call }), 201);
  });

  router.get('/api/live/calls/:id', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const call = ledger.call(String(req.params.id));
    if (!call || call.user_id !== user) { res.status(404).json(apiError('live_call_not_found', 'call not found')); return; }
    res.json({ call, enabled: enabled(), jobs: ledger.jobs(user).map((j) => view(j, call.id)) });
  });

  router.post('/api/live/calls/:id/close', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = CloseBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_close_invalid', 'mode is hangup or abandon')); return; }
    const closed = ledger.closeCall(String(req.params.id), user, parsed.data.mode);
    if (!isLiveError(closed)) endOf(closed.id);
    answer(res, closed, (call) => ({ call }));
  });

  router.post('/api/live/calls/:id/finish', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const finished = ledger.finishCall(String(req.params.id), user);
    if (!isLiveError(finished)) endOf(finished.id);
    answer(res, finished, (call) => ({ call }));
  });

  router.post('/api/live/calls/:id/turns', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = TurnBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_turn_invalid', 'a turn id, a role and a text (4000 characters max) are required')); return; }
    answer(res, ledger.addTurn(String(req.params.id), user, parsed.data), (v) => v, 201);
  });

  // Words Timon went on standby over: the person's, not meant for it, erased.
  router.delete('/api/live/calls/:id/turns/:turnId', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const turnId = Id.safeParse(req.params.turnId);
    if (!turnId.success) { res.status(400).json(apiError('live_turn_id_invalid', 'the turn id is not valid')); return; }
    const forgotten = ledger.forgetTurn(String(req.params.id), user, turnId.data);
    // A held dialogue model still has the erased words in mind: it is replaced by a fresh one,
    // warmed now, so the turn that wakes Timon does not wait for its start.
    if (!isLiveError(forgotten) && forgotten.forgotten && deps.endDialogue) {
      const callId = String(req.params.id);
      deps.endDialogue(callId);
      // Only an open call warms a model again: a closed one would hold it with nobody to end it.
      if (deps.think && ledger.call(callId)?.status === 'open' && requestHasPermission(req, 'missions:spawn')) deps.warmDialogue?.(callId, dialogueSystemPrompt(deps.kinds));
    }
    answer(res, forgotten, (v) => v);
  });

  router.post('/api/live/calls/:id/proposals', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    if (rejectIfDenied(req, res, 'missions:spawn')) return;
    const parsed = ProposalBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_proposal_invalid', 'a proposal key, its turn, a project and one to eight jobs are required')); return; }
    // A project the account cannot see answers 404 from the ledger; one it sees without the right to launch, 403.
    if (ledger.canSee(user, parsed.data.project) && !deps.mayLaunch(user, parsed.data.project)) {
      res.status(403).json(apiError('live_launch_denied', 'this account may not start work on this project'));
      return;
    }
    const result = ledger.propose(String(req.params.id), user, parsed.data, (job, project) => service.executor.validate(job, project));
    if (!isLiveError(result) && !result.replayed) service.dispatchAll(result.jobs);
    answer(res, result, (v) => ({ requestId: v.requestId, replayed: v.replayed, jobs: v.jobs.map((j) => view(j, String(req.params.id))) }), 201);
  });

  router.post('/api/live/calls/:id/jobs/:jobId/policy', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = PolicyBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_policy_invalid', 'policy is never or on_failure, announceHere a boolean')); return; }
    const callId = String(req.params.id);
    answer(res, ledger.setPolicy(callId, user, String(req.params.jobId), parsed.data.policy, parsed.data.announceHere), (job) => ({ job: view(job, callId) }));
  });

  router.post('/api/live/jobs/stop', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = StopBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_stop_invalid', 'name the jobs to stop')); return; }
    answer(res, ledger.stop(user, parsed.data.jobIds), (jobs) => ({ jobs: jobs.map((j) => view(j, null)) }));
  });

  router.post('/api/live/calls/:id/announcements/next', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = MomentBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_moment_invalid', 'userSpeaking and playerBusy are required')); return; }
    answer(res, ledger.nextAnnouncement(String(req.params.id), user, parsed.data), (announcement) => ({ announcement: announcement && { ...announcement, projectName: names.project(announcement.project), agentName: names.agent(announcement.agent) } }));
  });

  /** The person's own open call, or null after answering the refusal. */
  const ownOpenCall = (req: Request, res: Response): { id: string; user: string } | null => {
    const user = person(req, res);
    if (!user) return null;
    // It uses a provider of this installation: the same right as a chat's.
    if (rejectIfDenied(req, res, 'missions:spawn')) return null;
    if (!enabled()) { res.status(409).json(apiError('live_disabled', 'Timon Live is off')); return null; }
    const id = String(req.params.id);
    const call = ledger.call(id);
    if (!call || call.user_id !== user) { res.status(404).json(apiError('live_call_not_found', 'call not found')); return null; }
    if (call.status !== 'open') { res.status(409).json(apiError('live_call_not_open', 'this call no longer accepts work')); return null; }
    return { id, user };
  };

  // The real-time voice: the window's session offer in, the provider's answer out. The sound never passes here.
  router.post('/api/live/calls/:id/realtime', async (req, res) => {
    const own = ownOpenCall(req, res);
    if (!own) return;
    const parsed = RealtimeBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_realtime_invalid', 'a session offer is required')); return; }
    if (!deps.realtime?.ready()) { res.status(409).json(apiError('live_realtime_unavailable', 'no real-time voice is available here')); return; }
    // Read again here: the window's word is not enough to let a voice leave this computer.
    const rule = deps.engineRule?.();
    if (rule?.localOnly) { res.status(409).json(apiError('live_not_local', 'strict local mode: a part would leave this machine', { blockers: REALTIME_ENGINE })); return; }
    if (rule?.preferred !== REALTIME_ENGINE) { res.status(409).json(apiError('live_realtime_unavailable', 'the settings do not name this voice')); return; }
    // The call was opened for another engine (one that may have promised to stay on this machine): it does not change on the way.
    if (ledger.call(own.id)?.engine !== REALTIME_ENGINE) { res.status(409).json(apiError('live_realtime_unavailable', 'this call was opened with another engine')); return; }
    try {
      res.json({ sdp: await deps.realtime.open(own.id, parsed.data.sdp, realtimePrompt(deps.targets(own.user), parsed.data.lang)) });
    } catch (err) {
      const kind = err instanceof RealtimeFailure ? err.kind : 'refused';
      console.warn(`[live] real-time voice failed (${kind})`);
      res.status(502).json(apiError('live_realtime_failed', 'the real-time voice did not start', { reason: kind }));
    }
  });

  router.post('/api/live/calls/:id/realtime/say', async (req, res) => {
    const own = ownOpenCall(req, res);
    if (!own) return;
    const parsed = RealtimeSayBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_realtime_say_invalid', 'a kind and a text (4000 characters max) are required')); return; }
    let said = false;
    try { said = await deps.realtime?.say(own.id, parsed.data.kind, parsed.data.text) ?? false; } catch { said = false; }
    if (!said) { res.status(409).json(apiError('live_realtime_unavailable', 'this call has no real-time voice')); return; }
    res.status(204).end();
  });

  // The chain's dialogue step: Timon's spoken answer to a finalized turn, and
  // the work it proposes. Nothing is started here: the browser posts the
  // proposal like any other, and the ledger checks it.
  const thinking = new Set<string>();
  router.post('/api/live/calls/:id/think', async (req, res) => {
    const user = person(req, res);
    if (!user) return;
    // The dialogue runs a model of this installation: the same right as a chat's.
    if (rejectIfDenied(req, res, 'missions:spawn')) return;
    const parsed = ThinkBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_think_invalid', 'a turn id and a text (4000 characters max) are required')); return; }
    if (!enabled()) { res.status(409).json(apiError('live_disabled', 'Timon Live is off')); return; }
    const callId = String(req.params.id);
    const call = ledger.call(callId);
    if (!call || call.user_id !== user) { res.status(404).json(apiError('live_call_not_found', 'call not found')); return; }
    if (call.status !== 'open') { res.status(409).json(apiError('live_call_not_open', 'this call no longer accepts work')); return; }
    if (!deps.think) { res.status(409).json(apiError('live_dialogue_unavailable', 'no provider can hold the dialogue')); return; }
    if (thinking.has(callId)) { res.status(409).json(apiError('live_dialogue_busy', 'Timon is still answering the previous turn')); return; }
    thinking.add(callId);
    const began = Date.now();
    // Once the first sentence is sent, the status is too: what follows is a last line, the reply or its failure.
    let early = false;
    const onText = parsed.data.stream ? (soFar: string): void => {
      if (early || res.destroyed) return;
      const say = earlySay(soFar);
      if (!say) return;
      early = true;
      console.info(`[live] dialogue began its answer in ${Date.now() - began} ms`);
      res.status(200).set({ 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
      res.write(`${JSON.stringify({ early: say })}\n`);
    } : undefined;
    const finish = (status: number, body: object): void => {
      if (early) res.end(`${JSON.stringify(status === 200 ? { reply: body } : { failed: body })}\n`);
      else res.status(status).json(body);
    };
    try {
      const history = ledger.messages(user, 50)
        .filter((m) => !m.journalOnly && m.turnId !== parsed.data.turnId && (m.role === 'user' || m.role === 'assistant'))
        .map((m) => ({ role: m.role as 'user' | 'assistant', text: m.text }));
      const system = dialogueSystemPrompt(deps.kinds);
      const ask = (mustAnswer: boolean | undefined): Promise<string> => deps.think!(system, dialogueUserMessage(deps.targets(user), history, parsed.data.text, { lang: parsed.data.lang, mustAnswer }), callId, onText);
      let reply = parseDialogueReply(await ask(parsed.data.mustAnswer));
      // An unreadable answer (often an empty one that says neither "wait" nor "standby"), or a wait while the
      // person has stopped talking, would leave them unanswered: asked once more, told to answer. Never once
      // its first sentence is out, which a second answer would contradict.
      if (!early && (!reply || (reply.wait && parsed.data.mustAnswer))) {
        console.info(`[live] dialogue asked again (${reply ? 'wait' : 'unreadable'})`);
        reply = parseDialogueReply(await ask(true));
      }
      if (!reply || (reply.wait && parsed.data.mustAnswer)) {
        console.warn('[live] dialogue failed (unreadable)');
        finish(502, apiError('live_dialogue_unreadable', 'the dialogue model gave no readable answer'));
        return;
      }
      // How long the model took, never what was said: where a spoken answer's wait goes.
      console.info(`[live] dialogue answered in ${Date.now() - began} ms (${reply.standby ? 'standby' : reply.wait ? 'wait' : reply.work ? 'with work' : 'words'})`);
      finish(200, reply);
    } catch (err) {
      if (err instanceof DialogueUnavailable) { finish(409, apiError('live_dialogue_unavailable', 'no provider can hold the dialogue')); return; }
      // Neither the turn nor the model's answer is logged, nor any text of the failure (it can
      // repeat the person's words): only its kind, so that a timeout or a refusal still shows.
      console.warn(`[live] dialogue failed (${dialogueFailureKind(err)})`);
      finish(502, apiError('live_dialogue_failed', 'the dialogue model did not answer'));
    } finally {
      thinking.delete(callId);
    }
  });

  router.post('/api/live/calls/:id/announcements/:annId/confirm', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    answer(res, ledger.confirmAnnouncement(String(req.params.id), user, String(req.params.annId)), (confirmed) => ({ confirmed }));
  });
}
