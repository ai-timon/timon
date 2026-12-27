import { WorkstreamError, type LinkedWork, type Milestone, type WorkstreamActivity, type WorkstreamProgress } from './types.js';

/**
 * Progress by weight of the validated milestones. Pure: no clock, no database.
 *
 * - `percent` is the validated weight over the total weight, rounded down, so
 *   100 means every milestone is validated. Without milestones it is 0.
 * - Finished work never validates a milestone. When a milestone has links and
 *   all of them are `done`, it is listed in `readyMilestoneIds`.
 * - Work linked to no milestone does not count.
 */
export function computeProgress(_milestones: readonly Milestone[], _work: readonly LinkedWork[]): WorkstreamProgress {
  throw new WorkstreamError('not_implemented', 'Progress is not available yet.');
}

/** What the linked work of one workstream tells, taken together. Pure too. */
export function computeActivity(_work: readonly LinkedWork[]): WorkstreamActivity {
  throw new WorkstreamError('not_implemented', 'Activity is not available yet.');
}
