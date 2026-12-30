/**
 * What a high-priority task changes for the tasks it waits for (#793).
 *
 * The queue was read by each task's own priority. An urgent task waiting on a
 * low-priority one was skipped at every tick, while the task it needed stayed
 * at the end of the queue behind work nobody was waiting for, and nothing told
 * the pilot. Here a task is ranked by the highest priority that depends on it,
 * and an urgent task that waits too long is reported once.
 *
 * Pure: the dispatcher hands over the rows, what holds each one, and the time.
 */
import type { TaskRow } from './db.js';

export type RankedTask = Pick<TaskRow, 'id' | 'priority' | 'created_at'>;

/**
 * The highest priority among each candidate and the candidates waiting for it,
 * directly or through others.
 *
 * Sources are walked from the highest priority down, so the first one to reach
 * a task gives it its final value: each task is visited once, whatever the
 * shape of the graph, and a cycle in `deps` ends the walk instead of looping.
 * `blockersOf` may name tasks that are not candidates (running, blocked,
 * scheduled for later): there is no launch of theirs to bring forward.
 */
export function computeEffectivePriorities<T extends RankedTask>(
  candidates: readonly T[],
  blockersOf: (task: T) => Iterable<string>,
): Map<string, number> {
  const byId = new Map(candidates.map((t) => [t.id, t]));
  const lowest = candidates.reduce((min, t) => Math.min(min, t.priority), Infinity);
  const effective = new Map<string, number>();
  for (const source of [...candidates].sort((a, b) => b.priority - a.priority)) {
    const stack: T[] = [source];
    for (let task = stack.pop(); task; task = stack.pop()) {
      if (effective.has(task.id)) continue;
      effective.set(task.id, source.priority);
      // Nothing ranks under the lowest priority: it has nobody to raise, and a
      // queue of equal priorities reads no dependency at all.
      if (source.priority === lowest) continue;
      for (const id of blockersOf(task)) {
        const blocker = byId.get(id);
        if (blocker && !effective.has(id)) stack.push(blocker);
      }
    }
  }
  return effective;
}

/** The candidates in the order the dispatcher takes them: effective priority,
 *  then own priority, then age. Equal on all three, they keep their order. */
export function sortByEffectivePriority<T extends RankedTask>(
  candidates: readonly T[],
  blockersOf: (task: T) => Iterable<string>,
): T[] {
  const effective = computeEffectivePriorities(candidates, blockersOf);
  const rank = (task: T): number => effective.get(task.id) ?? task.priority;
  return [...candidates].sort(
    (a, b) => rank(b) - rank(a) || b.priority - a.priority || a.created_at - b.created_at,
  );
}

/** From this priority up (4 high, 5 urgent), a long wait is reported. */
export const LONG_WAIT_MIN_PRIORITY = 4;

/**
 * Since when each task waits on its dependencies, and whether its pilot was
 * told. In memory, like the dispatcher's other wait records: a restart starts
 * the clock again, so a wait is reported at most once per run of the daemon.
 */
export class LongWaitTracker {
  private readonly waits = new Map<string, { since: number; told: boolean }>();

  /**
   * Records the tasks waiting at `now` and returns those past `thresholdMs`
   * that were not reported yet. A task no longer in the list stopped waiting:
   * it is forgotten, and a later wait counts from its own start.
   */
  observe(taskIds: Iterable<string>, now: number, thresholdMs: number): { taskId: string; waitedMs: number }[] {
    const waiting = new Set(taskIds);
    for (const id of this.waits.keys()) if (!waiting.has(id)) this.waits.delete(id);
    const due: { taskId: string; waitedMs: number }[] = [];
    for (const taskId of waiting) {
      const wait = this.waits.get(taskId);
      if (!wait) this.waits.set(taskId, { since: now, told: false });
      else if (!wait.told && now - wait.since >= thresholdMs) due.push({ taskId, waitedMs: now - wait.since });
    }
    return due;
  }

  /** Apart from `observe`, so a notice that could not be sent is tried again. */
  markTold(taskId: string): void {
    const wait = this.waits.get(taskId);
    if (wait) wait.told = true;
  }
}
