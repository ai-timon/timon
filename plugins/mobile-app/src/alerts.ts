/** Turns what waits for a person, and a finished reply, into a notification on that person's phones. */
import type { createPushBroker } from './host/push.js';
import { timon, type Context } from './timon.js';

type Push = ReturnType<typeof createPushBroker>;
type Happened = { mission: string | null | undefined; agent: string | null | undefined; kind: 'question' | 'reply' };

/** Sends under way at once: a long outage must not pile up attempts that will all fail. */
const SENDING_MAX = 20;

/**
 * A question always waits for a person. A reply does when a person writes there or started it, or when a
 * schedule or a trigger of theirs did: not for a task, for what an agent handed to another, nor for upkeep.
 */
function isAwaited(kind: Happened['kind'], engaged: number | boolean | null | undefined, origin: string | null): boolean {
  return kind === 'question' || Number(engaged) === 1 || origin === 'user' || origin === 'routine';
}

export function relayEvents(ctx: Context, push: Push, isOn: () => boolean): () => void {
  let sending = 0;
  const notify = async ({ mission, agent, kind }: Happened): Promise<void> => {
    const owner = ctx.user()?.id;
    if (!isOn() || !owner || !mission || !agent) return;
    const row = await ctx.missions.get(mission).catch(() => undefined) as { user_engaged?: number | boolean | null } | null | undefined;
    // No row: out of this account's sight, so never told to it.
    if (!row || !isAwaited(kind, row.user_engaged, timon.missions.originOf(mission))) return;
    if (sending >= SENDING_MAX) { ctx.log.warn('[push] notification dropped: too many under way'); return; }
    sending += 1;
    // Not awaited: the daemon hands events over one by one, and an outage would hold those of every account.
    void push.event(owner, { kind, mission, agent })
      .catch((error: unknown) => { ctx.log.warn(`[push] notification not sent: ${error instanceof Error ? error.message : 'failed'}`); })
      .finally(() => { sending -= 1; });
  };
  const stops = [
    ctx.events.on('question_pending', (event) => notify({ kind: 'question', mission: event.question.missionId, agent: event.question.agent })),
    ctx.events.on('turn_complete', (event) => (event.outcome === 'cancelled' ? undefined : notify({ kind: 'reply', mission: event.missionId, agent: event.agent }))),
  ];
  return () => { for (const stop of stops) stop(); };
}
