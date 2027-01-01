'use client';

/**
 * An agent asks for a computer-use level, for itself or another agent
 * (`computer_use_propose`). The shared proposal card shows what it changes — the
 * level now and after, and the computer when it changes — and the daemon writes
 * the agent's config inside the claim (`applyOnServer`): the browser writes
 * nothing. Only this click changes an agent's level, never the agent.
 */

import type { ReactElement } from 'react';
import { computerUseLevelLabel } from '@/components/agent-editor/computer-use-level';
import { t } from '@/lib/i18n';
import type { ComputerUseLevel } from '@/lib/computer-use';
import { COMPUTER_USE_PROPOSAL_KIND, levelAfter, parseComputerUseProposal, type ProposalMachine } from '@/lib/computer-use-proposals';
import type { ApplyResult, ProposalKindRenderer } from './layout-proposal-kinds';

export { COMPUTER_USE_PROPOSAL_KIND };

const TITLES: Record<ComputerUseLevel, string> = {
  off: 'computerProposal.titleOff', read: 'computerProposal.titleRead', write: 'computerProposal.titleWrite',
};
/** What the person is about to open, said under the levels; nothing to say when it closes the access. */
const REMINDERS: Record<ComputerUseLevel, string | null> = {
  off: null, read: 'computerProposal.reminderRead', write: 'computerProposal.reminderWrite',
};

const machineLabel = (machine: ProposalMachine): string => machine.name ?? t('computerProposal.machineOwn');

/** The change in one sentence: the level asked for, else the computer. */
export function computerUseTitle(payload: unknown): string | null {
  const p = parseComputerUseProposal(payload);
  if (!p) {
    const agent = typeof payload === 'object' && payload !== null ? (payload as { agent?: unknown }).agent : undefined;
    return typeof agent === 'string' ? t('computerProposal.titleChange', { target: agent }) : null;
  }
  if (p.level !== undefined && p.level !== p.before.level) return t(TITLES[p.level], { target: p.agent });
  if (p.machine) return t('computerProposal.titleMachine', { target: p.agent, machine: machineLabel(p.machine) });
  return t('computerProposal.titleChange', { target: p.agent });
}

function State({ label, level, machine }: { label: string; level: ComputerUseLevel; machine?: ProposalMachine }): ReactElement {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11.5px] font-medium text-muted-foreground">{label}</span>
      <span data-computer-proposal-level={level}>{computerUseLevelLabel(level)}</span>
      {machine && <span className="[overflow-wrap:anywhere]" data-computer-proposal-machine>{t('computerProposal.machine', { machine: machineLabel(machine) })}</span>}
    </div>
  );
}

function ComputerUsePreview({ payload }: { payload: unknown; titleOf: (id: string) => string }): ReactElement {
  const proposal = parseComputerUseProposal(payload);
  if (!proposal) return <p className="text-[12.5px] text-muted-foreground" data-computer-proposal-outdated>{t('computerProposal.outdated')}</p>;
  const after = levelAfter(proposal);
  const reminder = REMINDERS[after];
  const expired = proposal.expiresAt > 0 && Date.now() > proposal.expiresAt;
  return (
    <div className="flex flex-col gap-2 text-[13px]">
      <div className="grid gap-3 sm:grid-cols-2">
        <State label={t('computerProposal.now')} level={proposal.before.level} machine={proposal.machine ? proposal.before.machine : undefined} />
        <State label={t('computerProposal.after')} level={after} machine={proposal.machine} />
      </div>
      {reminder && <p className="text-[11.5px] text-muted-foreground">{t(reminder)}</p>}
      {expired && <p className="text-[11.5px] text-muted-foreground">{t('computerProposal.expired')}</p>}
    </div>
  );
}

/** The daemon wrote the config while claiming the proposal: nothing left to write. */
async function applyComputerUse(): Promise<ApplyResult> {
  return { ok: true, missing: [] };
}

export const COMPUTER_USE_PROPOSAL_RENDERER: ProposalKindRenderer = {
  Preview: ComputerUsePreview,
  apply: applyComputerUse,
  applyLabel: 'computerProposal.allow',
  titleOf: computerUseTitle,
  labels: {
    badge: 'computerProposal.badge',
    applied: 'computerProposal.applied',
    stateApplied: 'computerProposal.stateApplied',
    dismiss: 'computerProposal.refuse',
    stale: 'computerProposal.stale',
  },
};
