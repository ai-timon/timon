/**
 * System area `proposals`: the cards an agent raises and a person decides, in
 * the conversation and in the settings. The kind that applies one is the
 * package's: its cards can no longer be applied once it unloads.
 */
import type { Request } from 'express';
import type { LayoutProposalStatus } from '../src/contract/layout.js';
import type { CardOriginKind, LayoutProposalRow, MissionRow, UserRow } from './rows.js';

/** Who raises a card when it is not the mission's agent: a third-party plugin (`ctx.layout`, `ctx.chat`). */
export type ProposalOrigin = {
  kind: 'plugin';
  id: string;
};

export type ProposalDecision = 'dismissed' | 'applied';

export type ProposalDecideOutcome = ProposalResolveOutcome | {
  ok: true;
  row: LayoutProposalRow;
  detail: string;
} | {
  ok: false;
  error: 'stale' | 'forbidden';
  problems: ProposalProblem[];
};

export type ProposalResolveOutcome = {
  ok: true;
  row: LayoutProposalRow;
} | {
  ok: false;
  error: 'not_found' | 'already_decided';
};

export type ProposalProblem = {
  code: string;
  message: string;
};

/** The proposal as the card and the agent see it, in the events and the routes alike. */
export type LayoutProposalView = {
  id: string;
  kind: string;
  missionId: string;
  agent: string;
  payload: unknown;
  note: string | null;
  project: string | null;
  missionTitle: string;
  taskId: string | null;
  /** `agent` unless a plugin raised it. */
  origin: {
    kind: CardOriginKind;
    id: string | null;
  };
  status: LayoutProposalStatus;
  createdAt: number;
  resolvedAt: number | null;
};

/** A kind of arrangement: what it is called, and how a stored payload is checked again. */
export type ProposalKind = {
  /** Shown in the notification: "Arrangement to review: …". */
  label: string;
  /** The MCP tool that raises it: names the message posted above its card. */
  tool: CardTool;
  /** The payload against what the owner may see NOW. */
  revalidate: (payload: unknown, owner: UserRow, req: Request) => ProposalProblem[];
  /**
   * Whether this caller may apply such a proposal at all (a right the person lacks, not a payload gone stale): a
   * problem answers 403 and the proposal stays pending.
   */
  authorize?: (req: Request) => ProposalProblem[];
  /** A kind the DAEMON applies (a trigger), not the browser. */
  applyOnServer?: (row: LayoutProposalRow, payload: unknown, req: Request) => {
    problems: ProposalProblem[];
  } | {
    detail: string;
    after?: () => void;
  };
  /** What the agent reads once decided; the screen wording otherwise. */
  reply?: (status: LayoutProposalStatus, detail: string | null) => string;
  /** Prefix of the delivered message; `[layout proposal]` otherwise. */
  prefix?: string;
};

export type CardTool = 'terminal_propose' | 'ui_render' | 'secret_request' | 'computer_use_propose' | 'widgets_propose' | 'islands_propose'
  | 'nav_propose' | 'ui_navigate' | 'workflow_propose' | 'trigger_create' | 'routine_create' | 'kanban_pipeline_propose'
  | 'kanban_step_propose';

/** What `timon.proposals` holds. */
export interface SystemProposals {
  /** Records the proposal, puts its card in the conversation and notifies the owner. */
  create: (input: {
    id: string;
    kind: string;
    mission: MissionRow;
    owner: UserRow;
    payload: unknown;
    note?: string | null;
    /** The agent's `message`, posted right above the card. */
    message?: string | null;
    /** Absent: the mission's agent raised it. */
    origin?: ProposalOrigin;
  }) => LayoutProposalRow;
  /** Settles a proposal for a caller already allowed to (the route checks who). */
  decide: (row: LayoutProposalRow, decision: ProposalDecision, req: Request, origin: string, deliver?: (missionId: string,
    text: string) => void) => ProposalDecideOutcome;
  view: (row: LayoutProposalRow) => LayoutProposalView;
  get: (id: string) => LayoutProposalRow | undefined;
  listByKind: (kind: string, filter?: {
    ownerUserId?: string;
    status?: LayoutProposalStatus;
    limit?: number;
  } | undefined) => LayoutProposalRow[];
  registerKind: (kind: string, handler: ProposalKind) => void;
  /** The `message` an agent posts above its card, apart from the rest of the body. */
  splitCardMessage: (raw: unknown) => {
    ok: true;
    message: string | null;
    rest: Record<string, unknown>;
  } | {
    ok: false;
    defect: string;
  };
}
