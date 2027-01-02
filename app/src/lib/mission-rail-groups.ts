/**
 * Which conversation a mission belongs to, among missions already read: the
 * chat's list finds the line of the open mission with it, the Missions page
 * nests its runs. What a list shows is `mission-list.ts`.
 */

export type RailMission = { id: string; parent_mission_id?: string | null };

/**
 * Root of each mission: its highest listed ancestor, or itself. A cycle in the
 * parent chain (corrupt data) leaves every mission it reaches on its own.
 */
export function missionRoots<M extends RailMission>(missions: readonly M[]): Map<string, string> {
  const byId = new Map(missions.map((m) => [m.id, m]));
  const roots = new Map<string, string>();
  for (const m of missions) {
    const seen = new Set<string>([m.id]);
    let top = m;
    let cycle = false;
    for (let parentId = top.parent_mission_id; parentId && byId.has(parentId); parentId = top.parent_mission_id) {
      if (seen.has(parentId)) { cycle = true; break; }
      seen.add(parentId);
      top = byId.get(parentId)!;
    }
    roots.set(m.id, cycle ? m.id : top.id);
  }
  return roots;
}
