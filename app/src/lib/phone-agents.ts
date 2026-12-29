/**
 * The agents of a phone's top bar: which ones, in which order, and how many
 * faces fit beside the name of the one on screen. Pure module, painted by
 * `components/phone-agents.tsx`.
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

/** Faces of the stack at most; the number says the rest. */
export const STACK_FACES = 3;

/**
 * What the classes of `phone-pill.tsx` and of the stack add up to (px), and one
 * more for the name: its measure is rounded, and half a pixel short cuts a word.
 */
const PILL_AROUND_NAME = 71;
const GAPS = 8;
const FACE = 24;
const OVERLAP = 6;
const STACK_PADDING = 12;
const DIGIT = 8;

type BarRoom = { room: number; name: number; count: number };

const stackWidth = (faces: number, count: number): number => (
  STACK_PADDING + faces * FACE - (faces - 1) * OVERLAP
  + (count > faces ? OVERLAP + 2 + DIGIT * `+${count - faces}`.length : 0)
);

/** What is left to the stack beside the whole name. */
const leftOf = ({ room, name }: BarRoom): number => room - (name > 0 ? PILL_AROUND_NAME + name + GAPS : GAPS);

/**
 * One face is still too much beside the whole name: the pill gives up its
 * chevron and the stack its margins, before the name loses a letter.
 */
export function tightBar(bar: BarRoom): boolean {
  return bar.room > 0 && bar.name > 0 && (bar.count > 0 ? stackWidth(1, bar.count) : 0) > leftOf(bar);
}

/**
 * How many faces the stack shows: the name of the agent on screen has its room
 * first, and the stack gives way down to one face. `room` is 0 until measured.
 */
export function stackFaces(bar: BarRoom): number {
  const { room, count } = bar;
  const most = Math.min(STACK_FACES, count);
  if (room <= 0) return most;
  const left = leftOf(bar);
  for (let faces = most; faces > 1; faces -= 1) if (stackWidth(faces, count) <= left) return faces;
  return Math.min(1, count);
}
