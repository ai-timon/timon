/**
 * Opt-in limit on the turns one agent runs at once
 * (`TIMON_MAX_ACTIVE_TURNS_PER_AGENT`, #146).
 *
 * What counts is a TURN, not a mission: a conversation at rest between two turns
 * holds no slot. A turn shows as active only once its process is registered,
 * which can take seconds of awaited work (quota re-test, CLI launch). It is
 * therefore reserved here first, in the same synchronous step as the check, or
 * two launches could both read the last slot as free.
 *
 * In memory on purpose: a restarted daemon has no turn on its way.
 */

/** Refused before anything was created: no mission, no process, nothing to clean up. */
export class TurnCapacityError extends Error {
  readonly agent: string;
  readonly active: number;
  readonly max: number;
  constructor(agent: string, active: number, max: number) {
    super(`${agent} already runs ${active} of the ${max} turns it may run at once (TIMON_MAX_ACTIVE_TURNS_PER_AGENT) — try again when one of them ends`);
    this.name = 'TurnCapacityError';
    this.agent = agent;
    this.active = active;
    this.max = max;
  }
}

/** Turns on their way, per mission. `holds`: a steer keeps its own around the send it makes. */
const reservations = new Map<string, { agent: string; holds: number }>();

/**
 * Why `agent` cannot open one more turn now, or null when it can. `busy`: its
 * missions already inside a turn. A mission that holds a slot keeps it, so an
 * input for its running turn is never refused here.
 */
export function turnRefusal(agent: string, busy: Iterable<string>, max: number, missionId?: string): TurnCapacityError | null {
  const holding = new Set(busy);
  for (const [id, reserved] of reservations) if (reserved.agent === agent) holding.add(id);
  if (missionId !== undefined && holding.has(missionId)) return null;
  return holding.size < max ? null : new TurnCapacityError(agent, holding.size, max);
}

/** Holds a slot until the returned function is called; releasing twice is harmless. */
export function reserveTurn(agent: string, missionId: string): () => void {
  const entry = reservations.get(missionId) ?? { agent, holds: 0 };
  entry.holds += 1;
  reservations.set(missionId, entry);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    entry.holds -= 1;
    if (entry.holds === 0) reservations.delete(missionId);
  };
}
