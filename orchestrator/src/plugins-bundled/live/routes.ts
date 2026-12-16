/**
 * `/api/live/*`: Timon Live, the spoken thread that follows the person from
 * screen to screen.
 *
 * Authentication: every route demands a signed-in person (a browser session,
 * or a paired machine acting for its owner). The daemon token, a mission's
 * token and a plugin's are refused: a call is a person speaking, and no agent
 * may open one, propose work through one or hear what it announces. Work
 * proposals also need `missions:spawn`, the right to start work at all.
 *
 * Nothing here logs what was said, and no route returns another account's
 * call, job or thread: those answer 404 like a missing one.
 */
import type { Request, Response, Router } from 'express';
import { z } from 'zod';
import { apiError } from '../../api-error.js';
import { rejectIfDenied, requireAuth } from '../../users/identity.js';
import { isLiveError, type JobRow, type LiveError } from './ledger.js';
import { engineParts, strictLocalBlockers, type LiveService } from './service.js';

export const LIVE_SETTING = 'TIMON_LIVE_ENABLED';

const Id = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
const PartName = z.string().regex(/^[a-z0-9-]{1,40}$/);

const OpenBody = z.object({
  deviceId: Id,
  engine: z.object({
    id: z.enum(['simulation', 'gpt-live', 'chain']),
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
};

export function registerRoutes(router: Router, service: LiveService, enabled: () => boolean, deps: RouteDeps): void {
  const { ledger } = service;

  router.get('/api/live/status', (req, res) => {
    if (!person(req, res)) return;
    res.json({
      enabled: enabled(),
      executor: { id: service.executor.id, local: service.executor.local, simulated: service.executor.id === 'inspect' },
    });
  });

  router.get('/api/live/thread', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    res.json({ messages: ledger.messages(user), jobs: ledger.jobs(user).map((j) => publicJob(j, null)) });
  });

  router.delete('/api/live/thread', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    ledger.purgeThread(user);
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
    answer(res, ledger.openCall(user, deviceId, engineName), (call) => ({ call }), 201);
  });

  router.get('/api/live/calls/:id', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const call = ledger.call(String(req.params.id));
    if (!call || call.user_id !== user) { res.status(404).json(apiError('live_call_not_found', 'call not found')); return; }
    res.json({ call, enabled: enabled(), jobs: ledger.jobs(user).map((j) => publicJob(j, call.id)) });
  });

  router.post('/api/live/calls/:id/close', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = CloseBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_close_invalid', 'mode is hangup or abandon')); return; }
    answer(res, ledger.closeCall(String(req.params.id), user, parsed.data.mode), (call) => ({ call }));
  });

  router.post('/api/live/calls/:id/finish', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    answer(res, ledger.finishCall(String(req.params.id), user), (call) => ({ call }));
  });

  router.post('/api/live/calls/:id/turns', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = TurnBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_turn_invalid', 'a turn id, a role and a text (4000 characters max) are required')); return; }
    answer(res, ledger.addTurn(String(req.params.id), user, parsed.data), (v) => v, 201);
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
    answer(res, result, (v) => ({ requestId: v.requestId, replayed: v.replayed, jobs: v.jobs.map((j) => publicJob(j, String(req.params.id))) }), 201);
  });

  router.post('/api/live/calls/:id/jobs/:jobId/policy', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = PolicyBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_policy_invalid', 'policy is never or on_failure, announceHere a boolean')); return; }
    const callId = String(req.params.id);
    answer(res, ledger.setPolicy(callId, user, String(req.params.jobId), parsed.data.policy, parsed.data.announceHere), (job) => ({ job: publicJob(job, callId) }));
  });

  router.post('/api/live/jobs/stop', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = StopBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_stop_invalid', 'name the jobs to stop')); return; }
    answer(res, ledger.stop(user, parsed.data.jobIds), (jobs) => ({ jobs: jobs.map((j) => publicJob(j, null)) }));
  });

  router.post('/api/live/calls/:id/announcements/next', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    const parsed = MomentBody.safeParse(req.body ?? {});
    if (!parsed.success) { res.status(400).json(apiError('live_moment_invalid', 'userSpeaking and playerBusy are required')); return; }
    answer(res, ledger.nextAnnouncement(String(req.params.id), user, parsed.data), (announcement) => ({ announcement }));
  });

  router.post('/api/live/calls/:id/announcements/:annId/confirm', (req, res) => {
    const user = person(req, res);
    if (!user) return;
    answer(res, ledger.confirmAnnouncement(String(req.params.id), user, String(req.params.annId)), (confirmed) => ({ confirmed }));
  });
}
