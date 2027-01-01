import { randomUUID } from 'node:crypto';
import type { PluginContext, PluginMissionGroupAssignment } from '@timon-ai/sdk';
import { readLinkedWork, type LinkedWorkReader } from './linked.js';
import { computeActivity, computeProgress } from './progress.js';
import type { CloseInput, DeliveryInput, LinkInput, ListInput, SaveInput } from './schemas.js';
import {
  WORKSTREAM_CHANGED, WORKSTREAM_STATES, WorkstreamError,
  type LinkKind, type Milestone, type MilestoneWeight, type WorkLink, type Workstream, type WorkstreamDetail,
  type WorkstreamOverview, type WorkstreamSaved, type WorkstreamState,
} from './types.js';

/**
 * The only way to the workstreams, for the routes and the tools alike. It reads
 * the account from `ctx.user()`, never from its input, and every query filters
 * on it. Refusals are `WorkstreamError`s.
 *
 * Each write runs in one transaction, then publishes `WORKSTREAM_CHANGED` to the
 * owner.
 */
export type WorkstreamService = {
  list(input: ListInput): Promise<WorkstreamOverview>;
  get(id: string): Promise<WorkstreamDetail>;
  /**
   * Creates or changes a workstream. `delivery` only records a proposal. A
   * delivery a person confirmed is their decision: a caller that is not a
   * person changing it gets `forbidden`. What an agent closed, an agent may
   * reopen by giving another state.
   */
  save(input: SaveInput): Promise<WorkstreamSaved>;
  /**
   * Links, updates a link or unlinks. `milestoneId` must belong to the same
   * workstream, which the database does not check. Work the account cannot see
   * is `not_found`.
   */
  link(input: LinkInput): Promise<WorkstreamDetail>;
  /**
   * Links or unlinks a mission from the list of missions, for the account Timon
   * names: no request stands behind it, and Timon checked the mission.
   */
  placeMission(request: Omit<PluginMissionGroupAssignment, 'signal'>): void;
  /**
   * Confirms the proposed delivery, or clears the proposal. `forbidden` unless
   * `ctx.caller()?.kind` is `person`: an agent goes through `close`, which
   * records it, never through the screen's confirmation. `conflict` without a
   * proposal.
   */
  decideDelivery(id: string, input: DeliveryInput): Promise<WorkstreamDetail>;
  /**
   * Marks as delivered on behalf of an agent, and records who did it.
   * `missionId` is the one the daemon authenticated, never one the agent gave.
   * Without the person's `request`, every milestone has to be validated, else
   * `conflict`. That the person did ask cannot be checked: the quote and the
   * conversation are kept so they can see it, and it can be reopened.
   */
  close(input: CloseInput, missionId: string | undefined): Promise<WorkstreamDetail>;
};

/** How long a closed workstream stays in the default list. */
const RECENTLY_CLOSED_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_RANK = 100_000;

type WorkstreamRow = {
  id: string; owner_user_id: string; project: string | null; title: string; done_when: string;
  state: WorkstreamState; rank: number; next_action: string | null; waiting_on: string | null;
  pilot_agent: string | null; last_mission_id: string | null; delivery_proposed_at: number | null;
  delivery_note: string | null; created_at: number; updated_at: number; closed_at: number | null;
  closed_by_agent: string | null; closed_by_mission: string | null; closed_request: string | null;
};
type MilestoneRow = {
  id: string; workstream_id: string; title: string; weight: MilestoneWeight; position: number;
  validated_at: number | null; proof: string | null;
};
type LinkRow = {
  id: string; workstream_id: string; milestone_id: string | null; kind: LinkKind; ref: string;
  label: string | null; created_at: number;
};

const toWorkstream = (row: WorkstreamRow): Workstream => ({
  id: row.id, ownerUserId: row.owner_user_id, project: row.project, title: row.title, doneWhen: row.done_when,
  state: row.state, rank: row.rank, nextAction: row.next_action, waitingOn: row.waiting_on,
  pilotAgent: row.pilot_agent, lastMissionId: row.last_mission_id, deliveryProposedAt: row.delivery_proposed_at,
  deliveryNote: row.delivery_note, createdAt: row.created_at, updatedAt: row.updated_at, closedAt: row.closed_at,
  closedBy: row.closed_by_agent === null || row.closed_by_mission === null ? null
    : { agent: row.closed_by_agent, missionId: row.closed_by_mission, request: row.closed_request },
});
const toMilestone = (row: MilestoneRow): Milestone => ({
  id: row.id, workstreamId: row.workstream_id, title: row.title, weight: row.weight, position: row.position,
  validatedAt: row.validated_at, proof: row.proof,
});
const toLink = (row: LinkRow): WorkLink => ({
  id: row.id, workstreamId: row.workstream_id, milestoneId: row.milestone_id, kind: row.kind, ref: row.ref,
  label: row.label, createdAt: row.created_at,
});

const isClosed = (state: WorkstreamState) => state === 'delivered' || state === 'dropped';

/** `onChange` hears of every write, with the account it was made for. */
export function createWorkstreamService(ctx: PluginContext, onChange: (ownerUserId: string) => void): WorkstreamService {
  const { sql } = ctx;

  function owner(): string {
    const user = ctx.user();
    if (!user) throw new WorkstreamError('forbidden', 'Workstreams belong to an account.');
    return user.id;
  }
  const byPerson = () => ctx.caller()?.kind === 'person';

  function find(account: string, id: string): Workstream {
    const row = sql.prepare('SELECT * FROM workstream WHERE id = ? AND owner_user_id = ?').get(id, account);
    if (!row) throw new WorkstreamError('not_found', 'Workstream not found.');
    return toWorkstream(row as WorkstreamRow);
  }
  const milestonesOf = (id: string) =>
    (sql.prepare('SELECT * FROM milestone WHERE workstream_id = ? ORDER BY position, rowid').all(id) as MilestoneRow[]).map(toMilestone);
  const linksOf = (id: string) =>
    (sql.prepare('SELECT * FROM link WHERE workstream_id = ? ORDER BY created_at, rowid').all(id) as LinkRow[]).map(toLink);

  async function detail(workstream: Workstream, reader: LinkedWorkReader): Promise<WorkstreamDetail> {
    const milestones = milestonesOf(workstream.id);
    const read = [];
    for (const link of linksOf(workstream.id)) read.push(await reader.work(link));
    return {
      ...workstream,
      progress: computeProgress(milestones, read),
      activity: computeActivity(read),
      milestones,
      work: read.map(({ runningWork: _, ...work }) => work),
    };
  }
  const reread = async (account: string, id: string) => detail(find(account, id), await readLinkedWork(ctx));
  const publish = (account: string, id: string) => {
    ctx.realtime.publish(WORKSTREAM_CHANGED, { id }, { ownerUserId: account });
    onChange(account);
  };

  function saveMilestones(workstreamId: string, inputs: NonNullable<SaveInput['milestones']>, now: number): void {
    for (const input of inputs) {
      const milestones = milestonesOf(workstreamId);
      const known = milestones.find(milestone => milestone.id === input.id);
      if (input.id !== undefined && !known) throw new WorkstreamError('not_found', `Milestone ${input.id} is not in this workstream.`);
      if (known && input.remove) {
        sql.prepare('DELETE FROM milestone WHERE id = ?').run(known.id);
        continue;
      }
      const title = input.title ?? known?.title;
      if (title === undefined) throw new WorkstreamError('invalid', 'A new milestone needs a title.');
      const proof = input.proof === undefined ? known?.proof ?? null : input.proof;
      sql.prepare(`INSERT INTO milestone (id, workstream_id, title, weight, position, validated_at, proof) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET title = excluded.title, weight = excluded.weight, position = excluded.position,
          validated_at = excluded.validated_at, proof = excluded.proof`).run(
        known?.id ?? randomUUID(), workstreamId, title, input.weight ?? known?.weight ?? 1,
        input.position ?? known?.position ?? (milestones.at(-1)?.position ?? -1) + 1,
        // A better proof does not move the date.
        proof === null ? null : known?.validatedAt ?? now, proof,
      );
    }
  }

  return {
    async list({ states, project }) {
      const account = owner();
      const since = Date.now() - RECENTLY_CLOSED_MS;
      const all = (sql.prepare('SELECT * FROM workstream WHERE owner_user_id = ? ORDER BY rank, created_at, rowid').all(account) as WorkstreamRow[])
        .map(toWorkstream);
      const shown = all
        .filter(item => (!project || item.project === project)
          && (states ? states.includes(item.state) : item.closedAt === null || item.closedAt >= since))
        .sort((a, b) => WORKSTREAM_STATES.indexOf(a.state) - WORKSTREAM_STATES.indexOf(b.state)
          || (b.closedAt ?? 0) - (a.closedAt ?? 0));
      const links = (sql.prepare('SELECT link.* FROM link JOIN workstream ON workstream.id = link.workstream_id WHERE owner_user_id = ?')
        .all(account) as LinkRow[]).map(toLink);
      const reader = await readLinkedWork(ctx);
      const workstreams = [];
      for (const item of shown) {
        const { milestones: _, work: __, ...summary } = await detail(item, reader);
        workstreams.push(summary);
      }
      return {
        workstreams,
        active: { count: all.filter(item => item.state === 'active').length },
        unlinked: await reader.unlinked(links, project),
      };
    },

    async get(id) {
      return reread(owner(), id);
    },

    async save(input) {
      const account = owner();
      const now = Date.now();
      const saved = sql.transaction(() => {
        const known = input.id === undefined ? undefined : find(account, input.id);
        if (known?.state === 'delivered' && !byPerson()) {
          if (!known.closedBy) {
            throw new WorkstreamError('forbidden', 'A person confirmed this delivery: only a person changes this workstream.');
          }
          // `saveInput` has no `delivered`, so a state here always reopens.
          if (input.state === undefined) {
            throw new WorkstreamError('conflict', 'This workstream is closed: make it active before changing it.');
          }
        }
        const title = input.title ?? known?.title;
        const doneWhen = input.doneWhen ?? known?.doneWhen;
        if (title === undefined || doneWhen === undefined) throw new WorkstreamError('invalid', 'A new workstream needs title and doneWhen.');
        const state = input.state ?? known?.state ?? 'queued';
        if (input.delivery && isClosed(state)) {
          throw new WorkstreamError('conflict', 'This workstream is closed: make it active before proposing a delivery.');
        }
        let proposedAt = known?.deliveryProposedAt ?? null;
        let note = known?.deliveryNote ?? null;
        // Once delivered, they are the record of what the person confirmed.
        if (state === 'dropped' || (state !== 'delivered' && (known?.state === 'delivered' || input.delivery === null))) {
          proposedAt = null;
          note = null;
        }
        if (input.delivery) {
          proposedAt = now;
          note = input.delivery;
        }
        const last = sql.prepare('SELECT MAX(rank) AS rank FROM workstream WHERE owner_user_id = ?').get(account)?.rank;
        const rank = input.rank ?? known?.rank ?? Math.min(typeof last === 'number' ? last + 1 : 0, MAX_RANK);
        const pick = <T>(next: T | undefined, before: T | undefined): T | null => (next === undefined ? before : next) ?? null;
        const id = known?.id ?? randomUUID();
        sql.prepare(`INSERT INTO workstream (id, owner_user_id, project, title, done_when, state, rank, next_action, waiting_on,
            pilot_agent, last_mission_id, delivery_proposed_at, delivery_note, created_at, updated_at, closed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (id) DO UPDATE SET project = excluded.project, title = excluded.title, done_when = excluded.done_when,
            state = excluded.state, rank = excluded.rank, next_action = excluded.next_action, waiting_on = excluded.waiting_on,
            pilot_agent = excluded.pilot_agent, last_mission_id = excluded.last_mission_id,
            delivery_proposed_at = excluded.delivery_proposed_at, delivery_note = excluded.delivery_note,
            updated_at = excluded.updated_at, closed_at = excluded.closed_at,
            closed_by_agent = CASE WHEN excluded.state = 'delivered' THEN closed_by_agent END,
            closed_by_mission = CASE WHEN excluded.state = 'delivered' THEN closed_by_mission END,
            closed_request = CASE WHEN excluded.state = 'delivered' THEN closed_request END`).run(
          id, account, pick(input.project, known?.project), title, doneWhen, state, rank,
          pick(input.nextAction, known?.nextAction), pick(input.waitingOn, known?.waitingOn),
          pick(input.pilotAgent, known?.pilotAgent), pick(input.lastMissionId, known?.lastMissionId),
          proposedAt, note, known?.createdAt ?? now, now,
          !isClosed(state) ? null : known?.state === state ? known.closedAt : now,
        );
        saveMilestones(id, input.milestones ?? [], now);
        return id;
      });
      publish(account, saved);
      return { workstream: await reread(account, saved) };
    },

    async link({ workstreamId, kind, ref, milestoneId, label, remove }) {
      const account = owner();
      find(account, workstreamId);
      const current = () => linksOf(workstreamId).find(link => link.kind === kind && link.ref === ref);
      // Work that is gone can still be moved or unlinked, never linked.
      if (!remove && !current() && !await (await readLinkedWork(ctx)).exists({ kind, ref })) {
        throw new WorkstreamError('not_found', 'This work does not exist, or you cannot see it.');
      }
      const now = Date.now();
      sql.transaction(() => {
        // Read again: the check above let other writes through.
        find(account, workstreamId);
        const known = current();
        if (remove) {
          if (!known) throw new WorkstreamError('not_found', 'This work is not linked to this workstream.');
          sql.prepare('DELETE FROM link WHERE id = ?').run(known.id);
        } else {
          if (milestoneId && !milestonesOf(workstreamId).some(milestone => milestone.id === milestoneId)) {
            throw new WorkstreamError('not_found', `Milestone ${milestoneId} is not in this workstream.`);
          }
          sql.prepare(`INSERT INTO link (id, workstream_id, milestone_id, kind, ref, label, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET milestone_id = excluded.milestone_id, label = excluded.label`).run(
            known?.id ?? randomUUID(), workstreamId, milestoneId === undefined ? known?.milestoneId ?? null : milestoneId,
            kind, ref, label === undefined ? known?.label ?? null : label, known?.createdAt ?? now,
          );
        }
        sql.prepare('UPDATE workstream SET updated_at = ? WHERE id = ?').run(now, workstreamId);
      });
      publish(account, workstreamId);
      return reread(account, workstreamId);
    },

    placeMission({ ownerUserId, groupId, missionId, remove }) {
      const now = Date.now();
      sql.transaction(() => {
        find(ownerUserId, groupId);
        if (remove) sql.prepare("DELETE FROM link WHERE workstream_id = ? AND kind = 'mission' AND ref = ?").run(groupId, missionId);
        else if (!linksOf(groupId).some(link => link.kind === 'mission' && link.ref === missionId)) {
          sql.prepare("INSERT INTO link (id, workstream_id, milestone_id, kind, ref, label, created_at) VALUES (?, ?, NULL, 'mission', ?, NULL, ?)")
            .run(randomUUID(), groupId, missionId, now);
        }
        sql.prepare('UPDATE workstream SET updated_at = ? WHERE id = ?').run(now, groupId);
      });
      publish(ownerUserId, groupId);
    },

    async decideDelivery(id, { confirm }) {
      const account = owner();
      const now = Date.now();
      sql.transaction(() => {
        const known = find(account, id);
        if (!byPerson()) throw new WorkstreamError('forbidden', 'Only a person confirms a delivery.');
        if (known.deliveryProposedAt === null || isClosed(known.state)) {
          throw new WorkstreamError('conflict', 'No delivery is waiting for an answer.');
        }
        if (confirm) sql.prepare("UPDATE workstream SET state = 'delivered', closed_at = ?, updated_at = ? WHERE id = ?").run(now, now, id);
        else sql.prepare('UPDATE workstream SET delivery_proposed_at = NULL, delivery_note = NULL, updated_at = ? WHERE id = ?').run(now, id);
      });
      publish(account, id);
      return reread(account, id);
    },

    async close({ id, request, delivery }, missionId) {
      const account = owner();
      const agent = ctx.caller()?.kind === 'mission' && missionId
        ? (await ctx.missions.lineage(missionId, { limit: 1 }))?.mission.agent : undefined;
      if (!agent) throw new WorkstreamError('forbidden', 'Only an agent\'s mission closes a workstream this way.');
      const now = Date.now();
      sql.transaction(() => {
        const known = find(account, id);
        if (isClosed(known.state)) throw new WorkstreamError('conflict', `This workstream is already ${known.state}.`);
        const milestones = milestonesOf(id);
        if (!request && (!milestones.length || milestones.some(milestone => milestone.validatedAt === null))) {
          throw new WorkstreamError('conflict',
            'Not every milestone is validated with a proof: close it only if the person asked, and quote them in request.');
        }
        const note = delivery ?? known.deliveryNote;
        sql.prepare(`UPDATE workstream SET state = 'delivered', closed_at = ?, updated_at = ?, delivery_proposed_at = ?, delivery_note = ?,
          closed_by_agent = ?, closed_by_mission = ?, closed_request = ? WHERE id = ?`).run(
          now, now, note === null ? null : known.deliveryProposedAt ?? now, note, agent, missionId, request ?? null, id);
      });
      publish(account, id);
      return reread(account, id);
    },
  };
}
