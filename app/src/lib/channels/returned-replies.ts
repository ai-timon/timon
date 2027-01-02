import type { MissionDetails } from '../orchestrator';
import { idleLimitMs } from './conversation';

export type ReturnWatch = { after: number; children: string[]; since: number };

/** Only a child started by the turn being answered can carry its answer back. */
export function watchChildren(mission: MissionDetails, after: number): ReturnWatch | null {
  const result = mission.events.find(e => e.id > after && e.type === 'result');
  if (!result || !mission.children?.length) return null;
  const start = after ? mission.events.find(e => e.id > after)?.timestamp : mission.started_at;
  if (start === undefined) return null;
  const children = mission.children.filter(c => c.started_at >= start && c.started_at <= result.timestamp);
  return children.length ? { after: result.id, children: children.map(c => c.id), since: Date.now() } : null;
}

// A digest takes its kind from the first message. Never forward a mixed digest or
// infer the sender from text that happens to start with "[wake]".
function returningChild(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return;
  const p = payload as {
    type?: unknown; message?: { role?: unknown };
    origin?: { kind?: unknown; from?: unknown; mission_id?: unknown; message_ids?: unknown };
  };
  if (p.type !== 'user' || p.message?.role !== 'user' ||
      Object.keys(p).some(key => !['type', 'message', 'origin'].includes(key))) return;
  const origin = p.origin;
  if (origin?.kind !== 'mission_return' || typeof origin.from !== 'string' || !origin.from ||
      origin.from === 'orchestrator-wake' || typeof origin.mission_id !== 'string') return;
  const ids = origin.message_ids;
  if (Array.isArray(ids) && ids.length === 1 && typeof ids[0] === 'string' && ids[0]) return origin.mission_id;
}

/** A local turn ends the watch. A tool response inside the return is still the same turn. */
export function returnedTurn(mission: MissionDetails, watch: ReturnWatch):
    'stop' | 'wait' | { input: number; next: ReturnWatch } {
  let child: string | undefined;
  let input = 0;
  for (const event of mission.events) {
    if (event.id <= watch.after) continue;
    if (event.type === 'turn_interrupted') return 'stop';
    if (event.type === 'user') {
      const content = (event.payload as { message?: { content?: unknown } } | null)?.message?.content;
      if (child && Array.isArray(content) && content.length && content.every(b => b?.type === 'tool_result')) continue;
      if (child) return 'stop';
      child = returningChild(event.payload);
      if (!child || !watch.children.includes(child)) return 'stop';
      input = event.id;
    }
    if (event.type === 'result') {
      const result = event.payload as { is_error?: boolean; subtype?: unknown } | null;
      if (!child || result?.is_error || (typeof result?.subtype === 'string' && result.subtype.startsWith('error'))) return 'stop';
      const children = watch.children.filter(id => id !== child);
      return { input, next: { after: event.id, children, since: Date.now() } };
    }
  }
  // An idle parent can resume in place. Its end only closes a return already in progress.
  if (child && ['failed', 'terminated', 'cancelled', 'completed'].includes(mission.status)) return 'stop';
  // An inline wait can consume the return. Stop polling a quiet conversation
  // after the usual idle window, but allow a long-running child to finish.
  const running = mission.children?.some(c => watch.children.includes(c.id) && ['running', 'queued'].includes(c.status));
  return child || running || Date.now() - watch.since < idleLimitMs(undefined) ? 'wait' : 'stop';
}
