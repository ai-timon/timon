import type { PluginContext } from '@timon-ai/sdk';
import type { DeliveryInput, LinkInput, ListInput, SaveInput } from './schemas.js';
import { WorkstreamError, type WorkstreamDetail, type WorkstreamOverview, type WorkstreamSaved } from './types.js';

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
   * delivered workstream is a person's decision: a caller that is not a person
   * changing it gets `forbidden`.
   */
  save(input: SaveInput): Promise<WorkstreamSaved>;
  /**
   * Links, updates a link or unlinks. `milestoneId` must belong to the same
   * workstream, which the database does not check. Work the account cannot see
   * is `not_found`.
   */
  link(input: LinkInput): Promise<WorkstreamDetail>;
  /**
   * Confirms the proposed delivery, or clears the proposal. `forbidden` unless
   * `ctx.caller()?.kind` is `person`: an agent never delivers on its own, even
   * by calling the route. `conflict` without a proposal.
   */
  decideDelivery(id: string, input: DeliveryInput): Promise<WorkstreamDetail>;
};

export function createWorkstreamService(_ctx: PluginContext): WorkstreamService {
  const missing = async (): Promise<never> => {
    throw new WorkstreamError('not_implemented', 'Workstreams are not available yet.');
  };
  return { list: missing, get: missing, save: missing, link: missing, decideDelivery: missing };
}
