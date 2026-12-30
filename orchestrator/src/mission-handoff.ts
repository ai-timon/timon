/**
 * A follow-up one mission leaves for another under a key (`mission_send` with
 * `idempotency_key`, #146).
 *
 * It goes through the inbox rather than straight into the conversation: the
 * wake loop hands it over once the mission can open a turn, and a pinned
 * request never leaves for another mission. Sending the same key again reads
 * what became of it, so a caller that lost the answer can safely ask twice.
 */
import { createHash } from 'node:crypto';
import { sendAgentMessage, type SendMessageInput } from './agent-messages.js';
import { dbApi, type AgentMessageRow, type MissionRow } from './db.js';

/** The key already names another handoff: another mission, or another text. */
export class HandoffConflictError extends Error {}

/** The wake loop would never hand it over: queued, it would wait for ever. */
export class HandoffUndeliverableError extends Error {}

/** Per sending mission, so two senders that pick the same readable key never meet.
 *  Hashed: the id shows up in logs and URLs, the key is the caller's. */
function handoffId(fromMission: string, key: string): string {
  return `handoff:${createHash('sha256').update(JSON.stringify([fromMission, key])).digest('hex')}`;
}

/**
 * Queues `text` for `target`, once per `key`. `replayed`: the key was already
 * used for this very handoff, and nothing was queued. The row's `status` is
 * `pending` until a turn takes it, `picked` from then on.
 */
export function queueHandoff(
  { sender, target, text, key }: { sender: MissionRow; target: MissionRow; text: string; key: string },
  enqueue?: (m: SendMessageInput) => AgentMessageRow,
): { message: AgentMessageRow; replayed: boolean } {
  const id = handoffId(sender.id, key);
  // As a direct send stores it: the CLI and the MCP tool end theirs with a line break.
  const payload = text.replace(/\n+$/, '');
  const known = dbApi.getMessage(id);
  if (known) {
    if (known.to_mission !== target.id || known.payload !== payload) {
      throw new HandoffConflictError('this idempotency_key was already used for another message or another mission — pick a new one');
    }
    return { message: known, replayed: true };
  }
  // The two rules the wake loop delivers a pinned request by (`takesMessagesOf`, `routeToOwnerMissions`).
  if (!dbApi.missionWorksFor(target, dbApi.missionWorkOwnerId(sender))
      || dbApi.missionRemoteOrigin(sender.id)?.machine !== dbApi.missionRemoteOrigin(target.id)?.machine) {
    throw new HandoffUndeliverableError('that mission works for another account or another machine: a message cannot be queued for it');
  }
  sendAgentMessage({
    id, fromMission: sender.id, fromAgent: sender.agent_name,
    toAgent: target.agent_name, toMission: target.id, kind: 'request', payload,
  }, enqueue);
  // Read again: the agent-pair breaker may have held it as it was published.
  return { message: dbApi.getMessage(id)!, replayed: false };
}
