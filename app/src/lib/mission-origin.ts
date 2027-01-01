/**
 * Who started a mission, as the daemon derives it (`orchestrator/src/mission-origin.ts`).
 * The two packages are independent: this is the client's copy of the vocabulary.
 */
export const MISSION_ORIGINS = ['user', 'task', 'routine', 'agent', 'system'] as const;
export type MissionOrigin = (typeof MISSION_ORIGINS)[number];

/** Values of `GET /api/missions?origin=`; `automated` = every origin but `user`. */
export type MissionOriginFilter = MissionOrigin | 'automated';
export const MISSION_ORIGIN_FILTERS: readonly MissionOriginFilter[] = ['user', 'automated', 'task', 'routine', 'agent', 'system'];

export function isMissionOrigin(v: unknown): v is MissionOrigin {
  return typeof v === 'string' && (MISSION_ORIGINS as readonly string[]).includes(v);
}
