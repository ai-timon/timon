/**
 * The HTTP side of `agent-orchestration.ts`: who is calling, and the refusal
 * that goes with it. One place, so `POST /api/missions`, `/api/missions/delegate`
 * and the Kanban routes cannot each grow their own reading of the rule.
 */
import type { Request } from 'express';
import { listAgents } from './agent.js';
import { displayResolver, explainRefusal, mayDelegate, resolveOrchestrates, type EffectiveOrchestrates } from './agent-orchestration.js';
import { dbApi } from './db.js';
import { mainAgentName } from './main-agent.js';
import { auditRequest } from './users/audit-actor.js';
import { isPersonAuth } from './users/identity.js';

/** Stands for a caller whose mission no longer exists: never in the roster,
 *  so it fails closed instead of passing for an operator. */
export const UNKNOWN_CALLER = '\u0000unknown-mission';

/**
 * The agent a request delegates AS, or `null` for a human or an operator
 * (a session, a terminal without a mission): no list applies to them.
 *
 * A mission-bound api-token is the identity the daemon issued: its mission row
 * says which agent is calling, and no header or `source_meta` can override it.
 * That is the credential every mission holds (`missionEnv`), and the `timon`
 * CLI and MCP server refuse to fall back to the daemon-token inside a mission,
 * so "no mission header" is never an agent that forgot to say who it is.
 *
 * The daemon-token is the operator's credential and cannot prove who holds it.
 * A mission claim on it (`X-TIMON-Mission`, a terminal `timon spawn` from
 * inside a mission) can only RESTRICT that operator, never widen: the bearer
 * already has every right, so trusting the claim gives it nothing.
 */
export function delegatingAgent(req: Request, claimedMission?: string | null): string | null {
  const auth = req.auth;
  if (!auth || isPersonAuth(auth)) return null;
  const missionId = auth.kind === 'api-token'
    ? auth.missionId
    : req.header('X-TIMON-Mission') ?? claimedMission;
  if (!missionId) return null;
  const mission = dbApi.getMission(missionId);
  return mission?.agent_name ?? (auth.kind === 'api-token' ? UNKNOWN_CALLER : null);
}

/** The reason to refuse a delegation to `target`, or `null` when it may go
 *  ahead. Every refusal is audited: an agent probing beyond its list is the
 *  signal an operator wants to see. */
export function delegationRefusal(req: Request, target: string, claimedMission?: string | null): string | null {
  const caller = delegatingAgent(req, claimedMission);
  if (caller === null) return null;
  const reason = refusalFor(caller, target);
  if (reason) auditRequest(req, 'orchestration.denied', `${caller === UNKNOWN_CALLER ? 'unknown' : caller} → ${target}`);
  return reason;
}

/** `delegationRefusal` for a caller known by its mission, not by a request (a plugin facade). */
export function missionDelegationRefusal(missionId: string, target: string): string | null {
  return refusalFor(dbApi.getMission(missionId)?.agent_name ?? UNKNOWN_CALLER, target);
}

function refusalFor(caller: string, target: string): string | null {
  const roster = listAgents();
  const main = mainAgentName();
  if (mayDelegate(caller, target, roster, main)) return null;
  return caller === UNKNOWN_CALLER
    ? `this mission does not orchestrate "${target}"`
    : `agent "${caller}" does not orchestrate "${target}"${explainRefusal(caller, target, roster, main)}`;
}

/**
 * Why an agent may not give `wanted` as a role, or `null`. The orchestrator
 * role resolves to "everybody" (`agent-orchestration.ts`), so it is written
 * like `orchestrates`: by a person or an operator, whatever the permissions of
 * the mission. Sending back the role the agent already holds changes nothing.
 */
export function orchestratorRoleRefusal(req: Request, wanted: unknown, current: unknown): string | null {
  if (wanted !== 'orchestrator' || current === 'orchestrator' || delegatingAgent(req) === null) return null;
  return ORCHESTRATOR_ROLE_REFUSAL;
}

export const ORCHESTRATOR_ROLE_REFUSAL =
  'the orchestrator role lets an agent hand work to every other agent: only a person gives it, from the Agents page, never an agent';

/** Whether the calling agent may already hand work to everybody; true for a person or an operator. */
export function delegatesToEverybody(req: Request): boolean {
  const caller = delegatingAgent(req);
  return caller === null || resolveOrchestrates(caller, listAgents(), mainAgentName())?.orchestrates === '*';
}

/** Effective lists of every agent, from one roster read (list + detail routes). */
export function effectiveOrchestration(
  names?: readonly string[],
  snapshot?: { roster: ReturnType<typeof listAgents>; main: string | null },
): Map<string, EffectiveOrchestrates> {
  const roster = snapshot ? snapshot.roster : listAgents();
  const main = snapshot ? snapshot.main : mainAgentName();
  const out = new Map<string, EffectiveOrchestrates>();
  const lookup = displayResolver(roster, main);
  for (const a of roster) {
    if (names && !names.includes(a.name)) continue;
    const effective = lookup(a.name);
    if (effective) out.set(a.name, effective);
  }
  return out;
}
