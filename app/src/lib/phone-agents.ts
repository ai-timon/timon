/**
 * The agents at hand on a phone: which ones, in which order, and their places
 * on the wheel in the thumb's corner. Pure module, painted by
 * `components/phone-agents.tsx` and `components/phone-wheel.tsx`.
 */

import type { ActiveAgent } from './agent-state';
import type { ClosedTabs } from './strip-closed';
import { DEFAULT_WORKING_AGENTS_OPTIONS, workingAgentTabs, type WorkingAgentSource } from './working-agents';

/**
 * In a conversation with the person, right now. A question waiting for them
 * counts, whoever started the mission that asks it.
 */
function withPerson(agent: ActiveAgent): boolean {
  return agent.state === 'needs_action' || (agent.attended ?? agent.state !== 'done');
}

const RANK: Partial<Record<ActiveAgent['state'], number>> = { needs_action: 2, thinking: 1 };

/**
 * The pinned agents and those in a conversation with the person: the tabs of
 * the Working agents widget (`workingAgentTabs`: its pins, its hidden agents,
 * the open chat's agent) without the tasks, the routines and what just ended,
 * which a wide bar has room for and a phone does not. The widget's options are
 * its own: "every agent" would fill the bar again.
 *
 * The ones waiting for the person come first, then those at work, then the
 * pins in the person's order, then the conversations at rest.
 */
export function phoneAgents({ configured, active, closed, pins, current, now }: {
  /** Every configured agent; empty until it is read. */
  configured: readonly WorkingAgentSource[];
  /** The active-agents feed. */
  active: readonly ActiveAgent[];
  closed: ClosedTabs;
  pins: readonly string[];
  /** The agent on screen. */
  current: string | null;
  now: number;
}): ActiveAgent[] {
  // A pin outlives its agent: only the ones that still exist have a face here.
  const known = new Set([...configured, ...active].map((agent) => agent.name));
  const kept = pins.filter((name) => known.has(name));
  return workingAgentTabs({
    active: active.filter((agent) => withPerson(agent) || agent.name === current || kept.includes(agent.name)),
    configured,
    pins: kept,
    closed,
    currentAgent: current ?? undefined,
    options: DEFAULT_WORKING_AGENTS_OPTIONS,
    now,
  // Stable: agents of the same rank keep the order of the tabs.
  }).sort((a, b) => (RANK[b.state] ?? 0) - (RANK[a.state] ?? 0));
}

/** Agents on the wheel at most; the rest is one tap further, in the panel. */
export const WHEEL_AGENTS = 4;

/**
 * The agents of the open wheel. `kept`: those it opened with, which keep their
 * places while it is open: the feed moves on every few seconds, and a face must
 * not slide away from under the thumb. One that left (hidden) gives its place
 * to the next.
 */
export function wheelAgents(others: readonly ActiveAgent[], kept: readonly string[]): ActiveAgent[] {
  const held = kept.flatMap((name) => others.find((agent) => agent.name === name) ?? []);
  return [...held, ...others.filter((agent) => !kept.includes(agent.name))].slice(0, WHEEL_AGENTS);
}

/** From the button's centre to the middle of a place, and to the edge of the disc (px): any closer, a name would cover the next face. */
export const WHEEL_RADIUS = 164;
export const WHEEL_EDGE = 216;
/** First and last places, from the horizontal (degrees): past the top, a name would leave the screen. */
const WHEEL_ARC = { from: 92, to: 4 };

/**
 * Where the places of the wheel are, from the centre of its button: a quarter
 * of a circle from straight above it down to beside it, away from the hand.
 */
export function wheelSpots(count: number, hand: 'right' | 'left'): { x: number; y: number }[] {
  const away = hand === 'left' ? 1 : -1;
  return Array.from({ length: count }, (_, index) => {
    const degrees = WHEEL_ARC.from - (count > 1 ? (index * (WHEEL_ARC.from - WHEEL_ARC.to)) / (count - 1) : 0);
    const angle = (degrees * Math.PI) / 180;
    return { x: Math.round(away * WHEEL_RADIUS * Math.cos(angle)), y: Math.round(-WHEEL_RADIUS * Math.sin(angle)) };
  });
}
