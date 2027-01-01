/**
 * Which mission of an orchestrator stands for it when a task names none. Kept
 * out of `dispatcher.ts` so the return paths (`wake.ts`, `mission-return.ts`)
 * can ask the same question without an import cycle.
 */
import { dbApi, type MissionRow, type TaskRow } from './db.js';

/**
 * The first task of the chain `task` belongs to (itself, when nothing precedes
 * it), or the one a routine or a trigger opened. The daemon's own follow-ups
 * (review, merge, doc, iteration) of a task without a creator carry none
 * either: they only name the task they follow.
 */
function chainHead(task: TaskRow): TaskRow {
  const seen = new Set<string>();
  let current = task;
  while (!current.routine_id && !current.trigger_id && current.parent_task_id && !seen.has(current.id)) {
    seen.add(current.id);
    const followed = dbApi.getTask(current.parent_task_id);
    if (!followed) break;
    current = followed;
  }
  return current;
}

/**
 * The mission that runs a task without a known creator is filed under this one.
 *
 * Nobody's mission asked for such a task (a routine, a trigger, the board, the
 * CLI): its mission is a root, and the follow-ups of the task are filed under
 * it. The orchestrator's latest mission used to be the parent, so the work
 * showed up under whatever that agent did last (01/01/2027).
 */
export function parentWithoutCreator(task: TaskRow, linkedMissionId: string | null): string | null {
  const head = chainHead(task);
  if (head.id === task.id || !head.mission_id || head.mission_id === linkedMissionId) return null;
  return dbApi.getMission(head.mission_id)?.id ?? null;
}

/**
 * The mission of `recipient` that the return of `task` is delivered into: the
 * one its mission is filed under, when it is the recipient's. Work nobody's
 * mission asked for is filed under none, or under a worker's: without the
 * orchestrator's current mission instead, each return would wake a new one just
 * to read it.
 */
export function returnMissionOf(task: TaskRow, mission: MissionRow | null | undefined, recipient: string): string | null {
  const filed = mission?.parent_mission_id ?? task.creator_mission_id ?? null;
  const creator = task.creator_mission_id;
  if (creator && creator !== mission?.id && dbApi.getMission(creator)) return filed;
  const agent = filed ? dbApi.getMission(filed)?.agent_name : undefined;
  return agent?.toLowerCase() === recipient.toLowerCase()
    ? filed
    : currentOrchestratorMission(recipient, mission?.id ?? null);
}

/**
 * The mission of an orchestrator that hears about work none of its missions
 * asked for: its running one, otherwise its most recent one, null when it has
 * none. A place to deliver a return, never a parent: nothing says this mission
 * has anything to do with that work.
 *
 * `ownMissionId` is the mission whose return is delivered, never a candidate:
 * a task given to the orchestrator itself would otherwise report to itself.
 */
function currentOrchestratorMission(orchestratorName: string, ownMissionId: string | null): string | null {
  const missions = dbApi.listMissions(20, [orchestratorName]).filter((m) => m.id !== ownMissionId);
  const running = missions.find((m) => m.status === 'running');
  return (running ?? missions[0])?.id ?? null;
}
