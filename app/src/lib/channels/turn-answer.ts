/**
 * Which events of a mission answer a given channel message. Pure: a mission
 * holds the turns of several messages, of the app's own composer and of the
 * daemon (wakes, returns of delegated missions), and only one of them answers.
 */
import type { MissionDetails } from '../orchestrator';

type MissionEvent = MissionDetails['events'][number];
type ResultPayload = { result?: unknown; is_error?: boolean; subtype?: unknown; timon_steered?: unknown } | null;
export type AnsweredTurn = { events: MissionEvent[]; result: ResultPayload; cancelled: boolean };

/** Time for a message queued behind another turn to open its own, once that turn has ended. */
const QUIET_MS = 15_000;

/** A turn's input as the daemon stores it, unlike the tool results a CLI streams back as `user` events. */
function turnInput(event: MissionEvent): { text: string; typed: boolean } | undefined {
  if (event.type !== 'user') return;
  const payload = event.payload as { message?: { content?: unknown }; origin?: { kind?: unknown; turn_retry?: unknown } } | null;
  if (!payload || Object.keys(payload).some(key => !['type', 'message', 'origin'].includes(key))) return;
  // The daemon's replay of a dropped turn is that turn going on.
  if (payload.origin?.turn_retry !== undefined) return;
  const content = payload.message?.content;
  const blocks: { type?: unknown; text?: unknown }[] = typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : [];
  if (!blocks.length || blocks.some(block => block?.type !== 'text' && block?.type !== 'image')) return;
  // Only what the daemon or an agent wrote names its kind.
  return { text: blocks.flatMap(block => typeof block.text === 'string' ? [block.text] : []).join('\n'), typed: !payload.origin?.kind };
}

/** A `result` that ends its turn. After a steer, the turn goes on with the new instruction. */
const endsTurn = (event: MissionEvent): boolean =>
  event.type === 'result' && (event.payload as ResultPayload)?.timon_steered !== true;
const isCancelled = (event: MissionEvent): boolean => (event.payload as ResultPayload)?.subtype === 'cancelled';

/** A turn cut with no `result`, its process being gone. Stopping an idle process cuts none. */
function cutsTurn({ type, payload }: MissionEvent): boolean {
  if (type !== 'turn_interrupted') return type === 'spawn_failed';
  const cut = payload as { reason?: unknown; turn_active?: unknown } | null;
  return cut?.reason !== 'steered' && cut?.turn_active !== false;
}

/** Was another turn still open when this event was written? */
function turnOpenAt(events: MissionEvent[], id: number): boolean {
  let open = false;
  for (const event of events) {
    if (event.id >= id) break;
    if (event.type === 'user' || event.type === 'assistant') open = true;
    else if (endsTurn(event) || cutsTurn(event)) open = false;
  }
  return open;
}

/**
 * The finished turn that answers a message, or undefined while it is awaited.
 * `afterEvent`: the last event before the message was sent, 0 for the message
 * that opened the mission. `input`: its text, when it was recorded.
 */
export function answeredTurn(mission: MissionDetails, afterEvent: number, input: string | null, now: number): AnsweredTurn | undefined {
  const terminal = !['running', 'pending', 'waiting'].includes(mission.status);
  const nothingFollows = (end: MissionEvent) => terminal || (mission.turn_active === false && now - end.timestamp > QUIET_MS);
  let events = mission.events;
  if (afterEvent > 0) {
    events = events.filter(event => event.id > afterEvent);
    // Right after a follow-up, the status may still show the previous end: wait for the new turn's first event.
    if (!events.length) return;
    const typed = events.filter(event => turnInput(event)?.typed);
    // The daemon rewrites a slash command: its text then differs, and the first message typed is the one sent.
    const own = typed.find(event => turnInput(event)!.text.trim() === input?.trim()) ?? typed[0];
    if (own) {
      events = events.filter(event => event.id > own.id);
      if (turnOpenAt(mission.events, own.id)) {
        // The next result closes the other turn. The message's own turn follows,
        // unless the agent read the message within the turn under way.
        const other = events.findIndex(endsTurn);
        if (other >= 0) {
          const rest = events.slice(other + 1);
          const next = rest.findIndex(event => turnInput(event) !== undefined);
          const following = next < 0 ? rest : rest.slice(0, next);
          if (following.some(event => event.type === 'assistant' || event.type === 'result')) events = rest;
          else if (next < 0 && !nothingFollows(events[other]!)) return;
        }
      }
    } else if (events.some(event => turnInput(event))) {
      // Only the daemon's own turns so far.
      return terminal ? { events: [], result: null, cancelled: false } : undefined;
    }
  }

  let end = events.findIndex(endsTurn);
  // Cut, then somebody wrote again: the next result answers them. An input of the daemon may resume the turn instead.
  const cut = events.findIndex(cutsTurn);
  if (cut >= 0 && (end < 0 || cut < end)) {
    const next = events.slice(cut + 1).find(event => endsTurn(event) || turnInput(event) !== undefined);
    if (next && turnInput(next)?.typed) return { events: events.slice(0, cut), result: null, cancelled: true };
  }
  while (end >= 0 && isCancelled(events[end]!)) {
    const rest = events.slice(end + 1);
    const next = rest.findIndex(event => endsTurn(event) || turnInput(event) !== undefined);
    if (next >= 0 && endsTurn(rest[next]!)) { end += next + 1; continue; }
    // Stopped for good only once another input opened a turn, or nothing more happens.
    if (next < 0 && !nothingFollows(events[end]!)) return;
    return { events: events.slice(0, end + 1), result: events[end]!.payload as ResultPayload, cancelled: true };
  }
  if (end >= 0) return { events: events.slice(0, end + 1), result: events[end]!.payload as ResultPayload, cancelled: false };
  return terminal ? { events, result: null, cancelled: false } : undefined;
}
