/**
 * Which mission of an orchestrator stands for it when a task names none. Kept
 * out of `dispatcher.ts` so the return paths (`wake.ts`, `mission-return.ts`)
 * can ask the same question without an import cycle.
 */
import { dbApi, type MissionRow, type TaskRow } from './db.js';

/**
 * The task a routine or a trigger opened, at the head of the chain `task`
 * belongs to (itself included), or null. The daemon's own follow-ups (review,
 * merge, doc, iteration) carry neither a creator nor the routine: they only
 * name the task they follow.
 */
function automationRoot(task: TaskRow): TaskRow | null {
  const seen = new Set<string>();
  let current: TaskRow | undefined = task;
  while (current && !seen.has(current.id)) {
    if (current.routine_id || current.trigger_id) return current;
    seen.add(current.id);
    current = current.parent_task_id ? dbApi.getTask(current.parent_task_id) : undefined;
  }
  return null;
}

/**
 * The mission that runs a task without a known creator is filed under this one.
 *
 * Nobody's mission asked for what a routine or a trigger opens: its mission is
 * a root, and the follow-ups of its task are filed under it. The orchestrator's
 * latest mission used to be the parent, so a routine showed up under whatever
 * its agent did last (01/01/2027). Any other task keeps that fallback.
 */
export function parentWithoutCreator(
  task: TaskRow, orchestratorName: string | null, linkedMissionId: string | null,
): string | null {
  const root = automationRoot(task);
  if (!root) return fallbackOrchestratorMission(orchestratorName, linkedMissionId);
  if (root.id === task.id || !root.mission_id || root.mission_id === linkedMissionId) return null;
  return dbApi.getMission(root.mission_id)?.id ?? null;
}

/**
 * The mission of `recipient` that the return of `task` is delivered into: the
 * one its mission is filed under, when it is the recipient's. The work of a
 * routine is filed under none, or under a worker's: without the orchestrator's
 * current mission instead, each run would wake a new one just to read it.
 */
export function returnMissionOf(task: TaskRow, mission: MissionRow | null | undefined, recipient: string): string | null {
  const filed = mission?.parent_mission_id ?? task.creator_mission_id ?? null;
  if (!automationRoot(task)) return filed;
  const agent = filed ? dbApi.getMission(filed)?.agent_name : undefined;
  return agent?.toLowerCase() === recipient.toLowerCase()
    ? filed
    : fallbackOrchestratorMission(recipient, mission?.id ?? null);
}

/**
 * Orchestrator mission to use as `parent_mission_id` when the task has no
 * known creator (no `creator_mission_id`, or one naming a mission that no
 * longer exists: legacy tasks, or created outside an orchestrator mission). Best-effort: the orchestrator's
 * running mission, otherwise its most recent one. Returns null if no
 * mission is known.
 *
 * `linkedMissionId` is the mission the lineage is being written for, and is
 * never a candidate. A task given to the orchestrator agent itself is spawned
 * BEFORE its lineage is set, so the orchestrator's most recent running mission
 * is that very mission: picking it made the mission its own parent, and every
 * delegation downstream was then refused as a cycle.
 */
export function fallbackOrchestratorMission(orchestratorName: string | null, linkedMissionId: string | null): string | null {
  if (!orchestratorName) return null;
  const missions = dbApi.listMissions(20, [orchestratorName]).filter((m) => m.id !== linkedMissionId);
  const running = missions.find((m) => m.status === 'running');
  return (running ?? missions[0])?.id ?? null;
}
