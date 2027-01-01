/**
 * The team boundary, applied to every read and write that names an agent.
 *
 * Agents belong to no account: for a mission, the team is the one boundary
 * between agents (`agent_list`, `agent_send_message` and the trash already keep
 * it). A mission whose agent is in a team may reach the agents of that team,
 * its own pilot and the agent it reports to, nobody else. The routes that
 * serve an agent's identity docs, memory, learnings or skills used to answer
 * any name a mission typed: a teamed agent read a sibling team's SOUL.md.
 *
 * One rule, in one place (`team-scope.ts`): `missionTeamScope` is what `teamVisibleAgents` filters
 * the live list with, `createTeamGate` answers the routes keyed by an agent or a
 * mission in their path, and `teamPlaceVisibility` filters the lists whose rows name an
 * agent (rules, learnings, skill attachments).
 *
 * Only a mission token is bounded: a person, the CLI and the operator reach
 * every team, as the list they pick from shows them all.
 */
import type { NextFunction, Request, Response } from 'express';
import { apiError } from '../api-error.js';
import { canonicalAgentName, loadConfig } from '../agent-config.js';
import type { MissionRow } from '../db.js';
import { missionTeamScope, type TeamScope } from '../team-scope.js';
import type { SharedPlace } from './agent-access.js';
import { auditRequest } from './audit-actor.js';
import { viewerFromRequest } from './identity.js';
import { readMission } from './mission-shares.js';
import { scopedDb } from './scoped-db.js';
import { missionPathTargetOf, missionSendTargetOf, sharingTargetOf } from './sharing-gate.js';

/** The team boundary of the caller of `req`: set for a mission token in a team only. */
export function requestTeamScope(req: Request): TeamScope | null {
  return req.auth?.kind === 'api-token' ? missionTeamScope(req.auth.missionId) : null;
}

/**
 * Whether the team `scope` reaches agent `name`. An agent that does not exist
 * is in no team, so it is out of reach: a row or a mission left by a deleted
 * agent does not show to other teams. `undecided` answers for a name that is no
 * name and for a config that cannot be read: by default they pass, the route
 * answers them.
 */
export function teamReaches(scope: TeamScope, name: string, undecided = true): boolean {
  let canonical: string;
  try {
    canonical = canonicalAgentName(name);
  } catch {
    return undecided;
  }
  if (scope.keep.has(canonical)) return true;
  try {
    return (loadConfig(canonical).team ?? null) === scope.team;
  } catch {
    return undecided;
  }
}

/**
 * Lets a teamed mission through to `mission` when it could address that
 * mission's agent. A mission of another team, one the account may not read and
 * one that does not exist (`undefined`) get the same answer from here, before
 * the route looks at the body: a 400 on one and a 404 on the other would tell
 * them apart. An agent whose team cannot be read is refused: the route would
 * deliver. The caller's own mission always passes, its agent is in `keep`.
 */
function gateMission(req: Request, res: Response, next: NextFunction, scope: TeamScope, mission: MissionRow | undefined): void {
  if (mission && teamReaches(scope, mission.agent_name, false)) { next(); return; }
  if (mission) auditRequest(req, 'authz.denied', `mission:${mission.id}`);
  res.status(404).json(apiError('mission_not_found', 'mission not found'));
}

/**
 * The test a list applies to each row naming an agent for the caller of `req`,
 * or null when the caller is held to no team. A row about no agent (a global
 * rule, a project's) stays: a project belongs to no team.
 */
export function teamPlaceVisibility(req: Request): ((place: SharedPlace) => boolean) | null {
  const scope = requestTeamScope(req);
  if (scope === null) return null;
  const seen = new Map<string, boolean>();
  return (place) => {
    if (!place.agent) return true;
    let ok = seen.get(place.agent);
    if (ok === undefined) {
      ok = teamReaches(scope, place.agent);
      seen.set(place.agent, ok);
    }
    return ok;
  };
}

/**
 * Both boundaries a list row crosses: project sharing for the account, then the
 * team for a mission. Either may be null (nothing hidden).
 */
export function allOf(
  ...tests: readonly (((place: SharedPlace) => boolean) | null)[]
): ((place: SharedPlace) => boolean) | null {
  const active = tests.filter((t): t is (place: SharedPlace) => boolean => t !== null);
  if (active.length === 0) return null;
  return (place) => active.every((test) => test(place));
}

/**
 * The route answers a missing agent with a 404; so does the gate for an agent
 * of another team, with the same body: a mission learns nothing of a team it
 * is not in, not even that its agents exist. `POST /api/agents/:id/send` and
 * every `/api/missions/:id…` route name a mission, not an agent: the agent of
 * that mission decides. Those routes only check the account, which all the
 * agents of one person share.
 */
export function createTeamGate() {
  return function teamGate(req: Request, res: Response, next: NextFunction): void {
    // Cheap exit first: this runs on every request, and only a mission is bounded.
    if (req.auth?.kind !== 'api-token') { next(); return; }
    const sentTo = missionSendTargetOf(req.method, req.path);
    const missionId = sentTo ?? missionPathTargetOf(req.method, req.path);
    if (missionId !== null) {
      const scope = requestTeamScope(req);
      if (scope === null) { next(); return; }
      const viewer = viewerFromRequest(req);
      // Some mission routes also serve a conversation shared with the account:
      // it is looked up as they do, and each route still decides what a share opens.
      const mission = sentTo !== null ? scopedDb(viewer).getMission(missionId) : readMission(missionId, viewer);
      gateMission(req, res, next, scope, mission);
      return;
    }
    const target = sharingTargetOf(req.method, req.path);
    if (!target || target.kind !== 'agent') { next(); return; }
    const scope = requestTeamScope(req);
    if (scope === null || teamReaches(scope, target.key)) { next(); return; }
    auditRequest(req, 'authz.denied', `agent:${target.key}`);
    res.status(404).json(apiError('agent_not_found', 'agent not found'));
  };
}
