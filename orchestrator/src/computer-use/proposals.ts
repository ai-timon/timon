/**
 * `computer_use_propose`: an agent asks, a person grants.
 *
 * The computer-use level of an agent, and the computer it drives, are a person's
 * decision, never an agent's (`computerLevelDenied`). The
 * agent only PROPOSES: the proposal becomes a card in its mission's conversation,
 * the shared layout-proposal mechanism (`settings/layout-proposals.ts`, the one
 * `widgets_propose` and trigger approvals use). Applying it is a decision of a
 * person at the screen (the resolve route accepts a session or a paired device,
 * nothing else), and the daemon writes the target agent's config inside the
 * transaction that claims the card: a proposal applies once, and not after it
 * expired. The outcome reaches the mission as a message.
 *
 * No mission skips the card, one that runs in `bypassPermissions` included: the
 * level opens the whole computer, so only the person raises it.
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import type { Request } from 'express';
import { z } from 'zod';
import { canonicalAgentName, loadConfig, storedComputerUseMachine } from '../agent-config.js';
import { killRunningForAgent, patchAgentConfig } from '../agent.js';
import { agentDir } from '../paths.js';
import { computerMachineOwnerRefusal, machineDisplayName, resolveOwnMachine } from './hosts.js';
import { COMPUTER_USE_LEVELS, storedComputerUse, type ComputerUseLevel } from './level.js';
import { apiError } from '../api-error.js';
import { splitCardMessage } from '../chat-post.js';
import type { LayoutProposalRow, LayoutProposalStatus } from '../db.js';
import { isPersonAuth, requestHasPermission, viewerFromRequest } from '../users/identity.js';
import { scopedDb } from '../users/scoped-db.js';
import { auditRequest } from '../users/audit-actor.js';
import {
  createLayoutProposal, layoutProposalView, PROPOSAL_PENDING_REPLY, registerProposalKind,
} from '../plugins-bundled/settings/layout-proposals.js';

export const COMPUTER_USE_PROPOSAL_KIND = 'computer-use';
/** A card nobody answered for this long is no longer applied: the agent asks again. */
export const COMPUTER_USE_PROPOSAL_TTL_MS = 24 * 60 * 60 * 1000;

const Level = z.enum(COMPUTER_USE_LEVELS);
/** A target computer: `id` null = the agent's own machine. The card shows its name. */
const Machine = z.object({ id: z.string().nullable(), name: z.string().nullable() });

/** What the agent sends. Strict: nothing else rides along. */
const ProposalBody = z.object({
  agent: z.string().min(1).max(200),
  level: Level.optional(),
  /** The computer to drive: a machine's current name or its device id; null or "" for the agent's own machine. */
  machine: z.string().trim().max(200).nullable().optional(),
  note: z.string().max(300).optional(),
}).strict();

/** What is stored and shown: the request, the state it was made against, and when it stops being valid. */
const StoredProposal = z.object({
  agent: z.string(),
  level: Level.optional(),
  /** Settled when the card was drawn. */
  machine: Machine.optional(),
  before: z.object({ level: Level, machine: Machine }),
  expiresAt: z.number(),
}).strict();
export type ComputerUseProposal = z.infer<typeof StoredProposal>;

type Problem = { code: string; message: string };
type AgentState = ComputerUseProposal['before'];

const LEVEL_TEXT: Readonly<Record<ComputerUseLevel, string>> = { off: 'off', read: 'read only', write: 'read and write' };

function currentState(agent: string): AgentState | null {
  try {
    // `loadConfig` answers defaults for a folder that is not an agent: the agent's folder says whether it exists.
    if (!existsSync(agentDir(agent))) return null;
    const config = loadConfig(agent);
    const machine = storedComputerUseMachine(config);
    return { level: storedComputerUse(config), machine: { id: machine, name: machine ? machineDisplayName(machine) : null } };
  } catch {
    return null;
  }
}

function problem(code: string, message: string): { problems: Problem[] } {
  return { problems: [{ code, message }] };
}

/**
 * Valid today, whoever asks: the payload parses, the proposal has not expired, the agent still exists. A card
 * drawn before the levels asked for applications: it no longer parses, and cannot be applied.
 */
function stillValid(payload: unknown, now: number): { problems: Problem[] } | { proposal: ComputerUseProposal } {
  const parsed = StoredProposal.safeParse(payload);
  if (!parsed.success) return problem('invalid_payload', 'the proposal is malformed or was made by an older version: ask the agent to propose it again');
  const proposal = parsed.data;
  if (now > proposal.expiresAt) {
    return problem('expired', 'this proposal expired: ask the agent to propose it again');
  }
  if (!currentState(proposal.agent)) return problem('agent_gone', `the agent ${proposal.agent} no longer exists`);
  return { proposal };
}

const proposalReply = (status: LayoutProposalStatus, detail: string | null): string => {
  if (status === 'applied') {
    return `The user allowed it: ${detail ?? 'the change is in place'}. The agent's next turn runs with it; do not propose it again. `
      + 'If an action was refused for want of it, carry on with your task now: try it again.';
  }
  if (status === 'dismissed') return 'The user refused your computer-use proposal. Do not propose it again unless they ask for it.';
  return PROPOSAL_PENDING_REPLY;
};

/**
 * Inside the claim: only a person (the resolve route already refuses anyone
 * else, this is the second lock), holding `agents:manage`, writes the target
 * agent's config through the usual update path, then its running missions are
 * killed so the next turn spawns with it.
 */
function applyProposal(row: LayoutProposalRow, payload: unknown, req: Request) {
  if (!isPersonAuth(req.auth)) return problem('forbidden', 'only a person can allow computer use');
  if (!requestHasPermission(req, 'agents:manage')) return problem('forbidden', 'allowing computer use needs the agents:manage permission');
  const valid = stillValid(payload, Date.now());
  if ('problems' in valid) return valid;
  const { proposal } = valid;
  // The target must still be one of the allowing person's own devices, checked when they click, not when the card was drawn.
  if (proposal.machine?.id) {
    const owned = computerMachineOwnerRefusal(req.auth, proposal.machine.id);
    if (owned) return problem('computer_machine_not_yours', owned.message);
  }
  const next = patchAgentConfig(proposal.agent, {
    ...(proposal.level ? { computer_use: proposal.level } : {}),
    ...(proposal.machine ? { computer_use_machine: proposal.machine.id } : {}),
  });
  killRunningForAgent(proposal.agent);
  const target = proposal.machine ? `, computer driven: ${proposal.machine.name ?? 'its own machine'}` : '';
  return {
    detail: `${proposal.agent}: computer use ${LEVEL_TEXT[next.computer_use]}${target}`,
    after: () => auditRequest(req, 'computer.proposal.applied', row.id),
  };
}

export function registerComputerUseProposalKind(): void {
  registerProposalKind(COMPUTER_USE_PROPOSAL_KIND, {
    label: 'computer-use request',
    tool: 'computer_use_propose',
    revalidate: (payload) => {
      const valid = stillValid(payload, Date.now());
      return 'problems' in valid ? valid.problems : [];
    },
    applyOnServer: applyProposal,
    reply: proposalReply,
    prefix: '[computer-use proposal]',
  });
}

/** `POST /api/computer/proposals`: a mission's token only. Answers `{ status, body }` like the other proposal routes. */
export function proposeComputerUse(req: Request, raw: unknown): { status: number; body: unknown } {
  const missionId = req.auth?.kind === 'api-token' ? req.auth.missionId : undefined;
  if (!missionId) {
    return { status: 403, body: apiError('computer_proposal_mission_required', 'Only an agent mission can propose computer-use access: a person edits the agent directly.') };
  }
  const mission = scopedDb(viewerFromRequest(req)).getMission(missionId);
  const owner = req.auth?.user ?? null;
  if (!mission || !owner) return { status: 403, body: apiError('computer_proposal_mission_unknown', 'This mission is unknown.') };
  const card = splitCardMessage(raw);
  if (!card.ok) return { status: 400, body: apiError('computer_proposal_invalid', card.defect) };
  const parsed = ProposalBody.safeParse(card.rest);
  if (!parsed.success) {
    return { status: 400, body: apiError('computer_proposal_invalid', 'Expected { agent, level?: "off" | "read" | "write", machine?: string | null, note?: string }. Applications are no longer allowed one by one: the level covers the whole computer.') };
  }
  const { agent: asked, level, machine: askedMachine, note } = parsed.data;
  if (level === undefined && askedMachine === undefined) {
    return { status: 400, body: apiError('computer_proposal_empty', 'Nothing to change: give level or machine.') };
  }
  let agent: string;
  try { agent = canonicalAgentName(asked); } catch { return { status: 404, body: apiError('agent_not_found', 'agent not found') }; }
  const before = currentState(agent);
  if (!before) return { status: 404, body: apiError('agent_not_found', 'agent not found') };
  // The target is settled now, so the card shows a name. Another person's device and an unknown one are refused alike.
  let machine: AgentState['machine'] | undefined;
  if (askedMachine !== undefined) {
    if (askedMachine === null || askedMachine === '') machine = { id: null, name: null };
    else {
      const found = resolveOwnMachine(owner.id, askedMachine);
      if (!found) {
        return { status: 403, body: apiError('computer_machine_not_yours', 'This computer is not one of your paired devices: pick a machine of your own account.') };
      }
      machine = found;
    }
  }
  // Nothing to ask the person: a card that changes nothing is one prompt too many.
  if ((level === undefined || level === before.level) && (machine === undefined || machine.id === before.machine.id)) {
    return { status: 400, body: apiError('computer_proposal_empty', `Nothing to change: ${agent} already has this (computer use ${LEVEL_TEXT[before.level]}).`) };
  }
  const payload: ComputerUseProposal = {
    agent, ...(level !== undefined ? { level } : {}), ...(machine ? { machine } : {}), before, expiresAt: Date.now() + COMPUTER_USE_PROPOSAL_TTL_MS,
  };
  const row = createLayoutProposal({
    id: randomUUID(), kind: COMPUTER_USE_PROPOSAL_KIND, mission, owner, payload, note: note ?? null, message: card.message,
  });
  auditRequest(req, 'computer.proposal.created', row.id);
  return {
    status: 202,
    body: {
      id: row.id,
      status: 'pending',
      message: 'Nothing changed yet: the request is a card in this conversation that the user allows or refuses, and it expires after 24 hours. '
        + 'Their decision comes back to you as a message; do not propose it again. Carry on, or end your turn.',
      proposal: layoutProposalView(row).payload,
    },
  };
}
