/**
 * A person's step of a user pipeline (`human-step.ts`) under
 * `/api/kanban/human-steps`: the steps waiting for the caller, one step's
 * form, and its closing.
 *
 * Authentication, declared by every route: an identity first (401), then a
 * browser session of a signed-in person (403 otherwise). The daemon token, a
 * mission's token, a plugin's or a paired device are refused: a person's step
 * is a person's answer, and no MCP tool or CLI command reaches these routes.
 * Then the step must be one the person may close: its assignee, or a
 * superadmin; any other answers 404, as a step they cannot see. The body is
 * checked after the rights, so a refused caller learns nothing of its shape,
 * and against the step's output contract, each faulty field named, never its
 * value.
 *
 * A step is closed once: a second closing answers 409, whoever sends it, as
 * does one after the deadline closed it or after its task left PENDING.
 */
import type { Request, Response, Router } from 'express';
import { z } from 'zod';
import { apiError } from '../../api-error.js';
import { dbApi, type ChainHumanStepRow } from '../../db.js';
import { closeHumanStepWith, humanStepView, mayCloseHumanStep } from '../../human-step.js';
import { describeStepOutputIssues } from '../../pipeline-step-output.js';
import { person, type Person } from './approval-routes.js';

const Params = z.object({ id: z.uuid() });

const CloseBody = z.strictObject({
  /** What the person hands over: checked against the step's contract next. */
  output: z.record(z.string(), z.unknown()).optional(),
});

const WHAT = 'a person\'s step is closed';

/** The step `:id` names when this person may close it; answers 404 itself. */
function stepFor(req: Request, res: Response, auth: Person): ChainHumanStepRow | null {
  const params = Params.safeParse(req.params);
  const row = params.success ? dbApi.getHumanStep(params.data.id) : undefined;
  if (!row || !mayCloseHumanStep({ id: auth.user.id, isSuperadmin: auth.isSuperadmin }, row)) {
    res.status(404).json(apiError('not_found', 'no such step'));
    return null;
  }
  return row;
}

export function registerHumanStepRoutes(app: Router): void {
  // Auth: a signed-in browser session; the steps waiting for it, every
  // waiting one for a superadmin.
  app.get('/api/kanban/human-steps', (req, res) => {
    const auth = person(req, res, WHAT);
    if (!auth) return;
    const user = { id: auth.user.id, isSuperadmin: auth.isSuperadmin };
    const steps = dbApi.listPendingHumanSteps()
      .filter((row) => mayCloseHumanStep(user, row))
      .map((row) => humanStepView(row))
      .filter((view) => view !== null);
    res.json({ steps });
  });

  // Auth: a signed-in browser session, the step's assignee or a superadmin.
  app.get('/api/kanban/human-steps/:id', (req, res) => {
    const auth = person(req, res, WHAT);
    if (!auth) return;
    const row = stepFor(req, res, auth);
    if (!row) return;
    const view = humanStepView(row);
    if (!view) { res.status(404).json(apiError('not_found', 'no such step')); return; }
    res.json({ step: view });
  });

  // Auth: same as the read; the body is the step's output, checked against
  // its contract, then its proofs decide the transition the chain takes.
  app.post('/api/kanban/human-steps/:id/close', (req, res) => {
    const auth = person(req, res, WHAT);
    if (!auth) return;
    const row = stepFor(req, res, auth);
    if (!row) return;
    const body = CloseBody.safeParse(req.body ?? {});
    if (!body.success) {
      // The issues name their field; no value the caller sent is repeated.
      const detail = body.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');
      res.status(400).json(apiError('human_step_body_invalid', detail, { detail }));
      return;
    }
    const closed = closeHumanStepWith(row, auth.user.id, body.data.output);
    if (!closed.ok && closed.reason === 'invalid') {
      const detail = describeStepOutputIssues(closed.issues);
      res.status(400).json({ ...apiError('human_step_output_invalid', `the form does not meet the step's contract: ${detail}`, { detail }), issues: closed.issues });
      return;
    }
    if (!closed.ok) {
      res.status(409).json(apiError('human_step_closed', 'this step no longer waits: it was closed, its deadline passed, or its task was moved'));
      return;
    }
    const after = dbApi.getHumanStep(row.id) ?? row;
    res.json({ step: humanStepView(after) });
  });
}
