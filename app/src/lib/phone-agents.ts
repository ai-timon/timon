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

/**
 * The agents of the open wheel, all of them. `kept`: those it opened with, which
 * keep their places while it is open: the feed moves on every few seconds, and
 * a face must not slide away from under the thumb. One that comes later goes to
 * the end, one that left (hidden) closes the gap.
 */
export function wheelAgents(group: readonly ActiveAgent[], kept: readonly string[]): ActiveAgent[] {
  const held = kept.flatMap((name) => group.find((agent) => agent.name === name) ?? []);
  return [...held, ...group.filter((agent) => !kept.includes(agent.name))];
}

/**
 * How an agent is named on the wheel, where a name has two short lines: the main
 * agent of a project goes by its project, and a dotted identifier may be cut
 * after its dot (a zero-width space).
 */
export function wheelName(label: string): string {
  return label.replace(/(.)\.main$/i, '$1').replace(/([._])(?=.)/g, '$1\u200b');
}

/** Agents in sight at once. Up to that many, the wheel does not turn. */
export const WHEEL_SHOWN = 4;
/**
 * From one agent to the next (degrees): the first stands straight above the button, the fourth a little above
 * its side, so that the name under it stays on screen.
 */
export const WHEEL_STEP = 25;
const WHEEL_TOP = 90;
/** From the button's centre to the middle of every face, and to the edge of the disc (px). */
export const WHEEL_RADIUS = 204;
export const WHEEL_EDGE = 244;
/** The widest a name may be under its face (px), the `max-w` of `SPOT_NAME`: wider, two names would touch. */
export const WHEEL_NAME_WIDTH = 68;

const mod = (value: number, by: number): number => ((value % by) + by) % by;

/**
 * Where an agent stands once the wheel has turned by `turn` places: 0 to 3 in
 * sight from the top down, -1 and 4 just out of it, where all the others wait.
 */
export function wheelPlace(index: number, turn: number, count: number): number {
  return count <= WHEEL_SHOWN ? index : Math.min(mod(index - turn + 1, count) - 1, WHEEL_SHOWN);
}

/** How many places to turn, the short way, for an agent to be in sight. */
export function wheelReach(index: number, turn: number, count: number): number {
  if (count <= WHEEL_SHOWN) return 0;
  const place = mod(index - turn, count);
  if (place < WHEEL_SHOWN) return 0;
  const on = place - (WHEEL_SHOWN - 1);
  const back = count - place;
  return on <= back ? on : -back;
}

/**
 * The turn that leaves the first agent in sight where it is when the list
 * changes; when that one left, the next that stayed takes its place.
 */
export function wheelTurnKept(before: readonly string[], after: readonly string[], turn: number): number {
  if (after.length <= WHEEL_SHOWN) return 0;
  if (before.length === 0) return turn;
  const front = Math.round(turn);
  for (let step = 0; step < before.length; step += 1) {
    const index = after.indexOf(before[mod(front + step, before.length)]!);
    if (index >= 0) return index + (turn - front);
  }
  return 0;
}

/** The middle of the face at a place, from the centre of the button, away from the hand. Fewer than four stay together, around the middle of the four places. */
export function wheelSpot(place: number, count: number, hand: 'right' | 'left'): { x: number; y: number; opacity: number } {
  const middle = WHEEL_TOP - (WHEEL_STEP * (WHEEL_SHOWN - 1)) / 2;
  const first = middle + (WHEEL_STEP * (Math.min(count, WHEEL_SHOWN) - 1)) / 2;
  const angle = ((first - WHEEL_STEP * place) * Math.PI) / 180;
  return {
    x: (hand === 'left' ? 1 : -1) * WHEEL_RADIUS * Math.cos(angle),
    y: -WHEEL_RADIUS * Math.sin(angle),
    opacity: Math.max(0, 1 - Math.max(0, -place, place - (WHEEL_SHOWN - 1))),
  };
}
