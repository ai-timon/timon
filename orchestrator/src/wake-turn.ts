/**
 * Which inbox messages call for a turn of their recipient.
 *
 * Apart from `wake.ts` because `db.ts` counts a mission's owed messages with
 * the same rule the wake-loop delivers them by, and cannot import the loop: a
 * second copy of the rule in SQL would drift from the first.
 */
import { WAKE_SENDER } from './user-origin.js';
import { returnPayloadOf } from './wake-digest.js';

/** What the rule reads of an `agent_messages` row. */
export type TurnMessage = {
  kind: string;
  in_reply_to: string | null;
  from_agent: string;
  payload: string;
};

/** Does this message justify a turn for its recipient? A `request` (an answer
 *  is owed), a work return or wake recap, and a `response` correlated to a
 *  request (`in_reply_to`: a mission waits for it). A free `msg`, a
 *  `notification` and an uncorrelated `response` are informational: they stay
 *  in the inbox for the agent to read, and never spawn or resume a mission.
 *  Letting them wake their recipient is what made two agents ping each other
 *  into a loop (tester incident of 07/10/2026). */
export function callsForTurn(msg: TurnMessage): boolean {
  if (msg.kind === 'request') return true;
  if (msg.kind === 'response' && msg.in_reply_to) return true;
  return isWorkReturn(msg);
}

/** A task or mission return (`task_closed`, `mission_complete`), or a recap
 *  the wake-loop wrote about a task (`task_blocked`, end of group). */
export function isWorkReturn(msg: Pick<TurnMessage, 'from_agent' | 'payload'>): boolean {
  if (returnPayloadOf(msg)) return true;
  if (msg.from_agent !== WAKE_SENDER) return false;
  try {
    const p: unknown = JSON.parse(msg.payload);
    return typeof p === 'object' && p !== null && (p as { kind?: unknown }).kind === 'wake_recap';
  } catch {
    return false;
  }
}
