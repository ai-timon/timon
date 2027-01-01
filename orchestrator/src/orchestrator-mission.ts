/**
 * Which mission of an orchestrator stands for it when a task names none. Kept
 * out of `dispatcher.ts` so the return paths (`wake.ts`, `mission-return.ts`)
 * can ask the same question without an import cycle.
 */
import { dbApi } from './db.js';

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
