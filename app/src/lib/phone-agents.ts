/**
 * The agents of a phone: those at hand and those of each project, in which
 * order, and their places on a ring of the wheel in the thumb's corner. Pure
 * module, painted by `components/phone-agents.tsx` and the library's wheel
 * (`components/kit/product/agent-wheel.tsx`).
 */

import type { ActiveAgent } from './agent-state';
import { compareText } from './intl';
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

/** The groups of the outer ring that are not a project: no slug starts with this sign. */
export const WHEEL_WAITING = '@waiting';
export const WHEEL_AT_HAND = '@hand';
export const WHEEL_NO_PROJECT = '@none';

/** One place of the outer ring. `id`: a project's slug, or one of the three above. */
export type WheelGroup = { id: string; agents: readonly ActiveAgent[] };

/**
 * What the outer ring holds: the agents that wait for the person, those at hand,
 * then every project, the ones at work first and by name after, then the agents
 * without a project. Only a project may be there without an agent.
 */
export function wheelGroups({ waiting, atHand, configured, active, projects, labelOf }: {
  /** The agents that wait for the person, those they hid left out. */
  waiting: readonly ActiveAgent[];
  /** The agents the wheel opens on, in their own order. */
  atHand: readonly ActiveAgent[];
  configured: readonly WorkingAgentSource[];
  active: readonly ActiveAgent[];
  /** The projects by slug. */
  projects: ReadonlyMap<string, { name: string | null }>;
  /** The name people read. */
  labelOf: (agent: string) => string;
}): WheelGroup[] {
  const live = new Map([...active, ...atHand].map((agent) => [agent.name, agent]));
  const busy = (agent: ActiveAgent) => RANK[agent.state] ?? 0;
  // An agent keeps the project it was given whatever the case of its letters, as on the daemon.
  const groups = new Map([...projects.keys()].map((slug) => [slug.toLowerCase(), { id: slug, agents: [] as ActiveAgent[] }]));
  const alone: ActiveAgent[] = [];
  const known = new Set<string>();
  for (const agent of [...configured, ...active]) {
    const row = live.get(agent.name);
    // One made for a mission is gone with it.
    if (known.has(agent.name) || (!row && 'ephemeral' in agent && agent.ephemeral)) continue;
    known.add(agent.name);
    const project = agent.project || null;
    const entry = row ?? { name: agent.name, state: 'idle' as const, mission_id: '', at: 0, pending_count: 0, project };
    if (!project) { alone.push(entry); continue; }
    const key = project.toLowerCase();
    const group = groups.get(key) ?? { id: project, agents: [] };
    groups.set(key, group);
    group.agents.push(entry);
  }
  const sorted = (agents: readonly ActiveAgent[]) => [...agents].sort((a, b) => busy(b) - busy(a) || compareText(labelOf(a.name), labelOf(b.name)));
  const nameOf = (slug: string) => projects.get(slug)?.name || slug;
  const byProject = [...groups.values()].map(({ id, agents }) => ({ id, agents: sorted(agents), works: agents.some((agent) => busy(agent) > 0) }))
    .sort((a, b) => Number(b.works) - Number(a.works) || compareText(nameOf(a.id), nameOf(b.id)));
  const some = (id: string, agents: readonly ActiveAgent[]): WheelGroup[] => (agents.length ? [{ id, agents }] : []);
  return [
    ...some(WHEEL_WAITING, waiting),
    ...some(WHEEL_AT_HAND, atHand),
    ...byProject.map(({ id, agents }) => ({ id, agents })),
    ...some(WHEEL_NO_PROJECT, sorted(alone)),
  ];
}

/** What was there `before` keeps its place, what comes later goes to the end, what left closes the gap. */
function inOrder<T>(now: readonly T[], before: readonly T[], keyOf: (item: T) => string): T[] {
  const keys = new Set(before.map(keyOf));
  const held = before.flatMap((item) => now.find((one) => keyOf(one) === keyOf(item)) ?? []);
  return [...held, ...now.filter((item) => !keys.has(keyOf(item)))];
}

/**
 * The groups of the open wheel, and the agents of each. `kept`: as it opened,
 * which holds their places while it is open: the feed moves on every few
 * seconds, and a face must not slide away from under the thumb.
 */
export function keptGroups(groups: readonly WheelGroup[], kept: readonly WheelGroup[]): WheelGroup[] {
  return inOrder(groups, kept, (group) => group.id).map(({ id, agents }) => ({
    id, agents: inOrder(agents, kept.find((group) => group.id === id)?.agents ?? [], (agent) => agent.name),
  }));
}

/**
 * How an agent is named on the wheel, where a name has two short lines: the main
 * agent of a project goes by its project, and a dotted identifier may be cut
 * after its dot (a zero-width space).
 */
export function wheelName(label: string): string {
  return label.replace(/(.)\.main$/i, '$1').replace(/([._])(?=.)/g, '$1\u200b');
}

/** Where a ring starts (degrees): straight above the button. */
const WHEEL_TOP = 90;

/** One ring of a wheel: how many it shows (up to that many, it does not turn), how far apart (degrees), how far from the centre (px). */
export type WheelRing = { shown: number; step: number; radius: number };

const mod = (value: number, by: number): number => ((value % by) + by) % by;

/**
 * Where an agent stands once the ring has turned by `turn` places: 0 to
 * `shown - 1` in sight from the top down, -1 and `shown` just out of it, where
 * all the others wait.
 */
export function wheelPlace(index: number, turn: number, count: number, shown: number): number {
  return count <= shown ? index : Math.min(mod(index - turn + 1, count) - 1, shown);
}

/** How many places to turn, the short way, for an agent to be in sight. */
export function wheelReach(index: number, turn: number, count: number, shown: number): number {
  if (count <= shown) return 0;
  const place = mod(index - turn, count);
  if (place < shown) return 0;
  const on = place - (shown - 1);
  const back = count - place;
  return on <= back ? on : -back;
}

/**
 * The turn that leaves the first agent in sight where it is when the list
 * changes; when that one left, the next that stayed takes its place.
 */
export function wheelTurnKept(before: readonly string[], after: readonly string[], turn: number, shown: number): number {
  if (after.length <= shown) return 0;
  if (before.length === 0) return turn;
  const front = Math.round(turn);
  for (let step = 0; step < before.length; step += 1) {
    const index = after.indexOf(before[mod(front + step, before.length)]!);
    if (index >= 0) return index + (turn - front);
  }
  return 0;
}

export type WheelSpot = { x: number; y: number; opacity: number };

/** A point of a ring from the centre of the button: 0° beside it, away from the hand, 90° straight above. */
export function wheelPoint(degrees: number, radius: number, hand: 'right' | 'left'): { x: number; y: number } {
  const angle = (degrees * Math.PI) / 180;
  return { x: (hand === 'left' ? 1 : -1) * radius * Math.cos(angle), y: -radius * Math.sin(angle) };
}

/** How much of a place is in sight: all of it, or what is left of it on its way out. */
export function wheelSight(place: number, shown: number): number {
  return Math.max(0, 1 - Math.max(0, -place, place - (shown - 1)));
}

/** The middle of the face at a place, from the centre of the button, away from the hand. Fewer than a full ring stay together, around the middle of its places. */
export function wheelSpot(place: number, count: number, hand: 'right' | 'left', { shown, step, radius }: WheelRing): WheelSpot {
  const middle = WHEEL_TOP - (step * (shown - 1)) / 2;
  const first = middle + (step * (Math.min(count, shown) - 1)) / 2;
  return { ...wheelPoint(first - step * place, radius, hand), opacity: wheelSight(place, shown) };
}
