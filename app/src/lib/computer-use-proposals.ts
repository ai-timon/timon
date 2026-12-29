/**
 * What an agent asks for with `computer_use_propose`, read and worked out the
 * way the daemon does when the person allows it
 * (orchestrator/src/computer-use/proposals.ts): the app and the daemon are
 * separate packages, no import possible.
 */

import { isComputerUseLevel, type ComputerUseLevel } from './computer-use';

export const COMPUTER_USE_PROPOSAL_KIND = 'computer-use';

/** A target computer; `name` null = the machine the agent runs on. */
export type ProposalMachine = { id: string | null; name: string | null };

export type ComputerUseProposal = {
  agent: string;
  /** Absent: the level stays. */
  level?: ComputerUseLevel;
  /** The computer asked for, settled by the daemon. Absent: no change. */
  machine?: ProposalMachine;
  before: { level: ComputerUseLevel; machine: ProposalMachine };
  expiresAt: number;
};

function parseMachine(value: unknown): ProposalMachine | null {
  if (typeof value !== 'object' || value === null) return null;
  const m = value as Record<string, unknown>;
  return { id: typeof m.id === 'string' ? m.id : null, name: typeof m.name === 'string' ? m.name : null };
}

/** Null for anything else, a card that asked for applications one by one included: the daemon refuses to apply it. */
export function parseComputerUseProposal(payload: unknown): ComputerUseProposal | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const p = payload as Record<string, unknown>;
  const before = p.before as Record<string, unknown> | null | undefined;
  if (typeof p.agent !== 'string' || !before || !isComputerUseLevel(before.level)) return null;
  if (p.level !== undefined && !isComputerUseLevel(p.level)) return null;
  const machine = parseMachine(p.machine);
  return {
    agent: p.agent,
    ...(p.level !== undefined ? { level: p.level } : {}),
    ...(machine ? { machine } : {}),
    before: { level: before.level, machine: parseMachine(before.machine) ?? { id: null, name: null } },
    expiresAt: typeof p.expiresAt === 'number' ? p.expiresAt : 0,
  };
}

/** The level once applied: the asked one, else the unchanged one. */
export function levelAfter(proposal: ComputerUseProposal): ComputerUseLevel {
  return proposal.level ?? proposal.before.level;
}
