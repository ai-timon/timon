import type { LinkedWork, Milestone, WorkstreamActivity, WorkstreamProgress } from './types.js';

/** `runningSources` names what `running` counts: two links often cover the same task. */
export type ReadWork = LinkedWork & { runningSources: readonly string[] };

/**
 * Progress by weight of the validated milestones. Pure: no clock, no database.
 *
 * - `percent` is the validated weight over the total weight, rounded down, so
 *   100 means every milestone is validated. Without milestones it is 0.
 * - Finished work never validates a milestone. When a milestone has links and
 *   all of them are `done`, it is listed in `readyMilestoneIds`.
 * - Work linked to no milestone does not count.
 */
export function computeProgress(milestones: readonly Milestone[], work: readonly LinkedWork[]): WorkstreamProgress {
  const weigh = (list: readonly Milestone[]) => list.reduce((sum, milestone) => sum + milestone.weight, 0);
  const validated = milestones.filter(milestone => milestone.validatedAt !== null);
  const total = weigh(milestones);
  const ready = milestones.filter(milestone => {
    if (milestone.validatedAt !== null) return false;
    const linked = work.filter(({ link }) => link.milestoneId === milestone.id);
    return linked.length > 0 && linked.every(({ state }) => state === 'done');
  });
  return {
    percent: total ? Math.floor(weigh(validated) * 100 / total) : 0,
    validated: validated.length,
    total: milestones.length,
    readyMilestoneIds: ready.map(milestone => milestone.id),
  };
}

/** What the linked work of one workstream tells, taken together, each piece once. Pure too. */
export function computeActivity(work: readonly ReadWork[]): WorkstreamActivity {
  const running = new Set(work.flatMap(item => item.runningSources));
  const tasks = [...running].filter(source => source.startsWith('task:')).length;
  const waitingFor = new Map(work.flatMap(item => item.waitingFor)
    .map(item => [`${item.source} ${item.kind} ${item.id ?? ''}`, item]));
  const blockers = new Map(work.flatMap(item => item.blockers).map(item => [item.source, item]));
  const movements = work.flatMap(item => item.lastMovementAt ?? []);
  return {
    state: waitingFor.size ? 'waiting' : blockers.size ? 'blocked'
      : work.some(item => item.state === 'working') ? 'working' : 'idle',
    running: { tasks, missions: running.size - tasks },
    waitingFor: [...waitingFor.values()].sort((a, b) => a.at - b.at),
    blockers: [...blockers.values()].sort((a, b) => a.at - b.at),
    lastMovementAt: movements.length ? Math.max(...movements) : null,
  };
}
