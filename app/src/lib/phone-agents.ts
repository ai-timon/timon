/**
 * The agents of a phone's top bar, in the order of its stack and of the panel
 * it opens: the ones waiting for the person, the ones at work, then the others
 * where the person put them. Pure module, painted by `components/phone-agents.tsx`.
 */

import type { ActiveAgent, ActiveState } from './agent-state';
import { isAgentWorking, URGENCY } from './working-agents';

export type PhoneAgentEntry = {
  name: string;
  state: ActiveState;
  failed: boolean;
  /** Its running mission, for the link to its chat; '' at rest. */
  mission: string;
};

export function phoneAgents({ configured, active, card = [], pins, current }: {
  /** Every configured agent; empty until it is read. */
  configured: readonly { name: string; ephemeral?: boolean }[];
  /** The active-agents feed. */
  active: readonly ActiveAgent[];
  /** The agents of the chat card on screen, in its order. */
  card?: readonly string[];
  pins: readonly string[];
  /** The agent on screen, first among those at rest. */
  current: string | null;
}): PhoneAgentEntry[] {
  const feed = new Map(active.map((agent) => [agent.name, agent] as const));
  // A pin outlives its agent: only the ones that still exist have a face here.
  const known = new Set([...configured.map((agent) => agent.name), ...feed.keys()]);
  const names = new Set([
    ...(current ? [current] : []),
    ...card,
    ...pins.filter((name) => known.has(name)),
    ...configured.filter((agent) => agent.ephemeral !== true).map((agent) => agent.name),
    ...active.filter(isAgentWorking).map((agent) => agent.name),
  ]);
  return [...names]
    .map((name): PhoneAgentEntry => {
      const live = feed.get(name);
      return { name, state: live?.state ?? 'idle', failed: live?.state === 'done' && live.failed === true, mission: live?.mission_id ?? '' };
    })
    // Stable: agents in the same state keep the order above.
    .sort((a, b) => URGENCY[b.state] - URGENCY[a.state]);
}
