/**
 * System area `missions`: the conversations, as the chat itself reads, feeds
 * and starts them. A read goes through a viewer: a package never sees a mission
 * the person or the token behind the request could not.
 */
import { BackendExhaustedError, notifyMissionResourceKill, spawnAgent } from '../agent.js';
import { bus } from '../bus.js';
import { dbApi } from '../db.js';
import { sendMissionTurn } from '../plugins-bundled/missions/routes.js';
import { scopedDb } from '../users/scoped-db.js';

type Viewer = Parameters<typeof scopedDb>[0];

export function open() {
  return {
    get: (viewer: Viewer, id: string) => scopedDb(viewer).getMission(id) ?? null,
    /** Its history, or `null` for a mission this viewer may not read. */
    events: (viewer: Viewer, id: string) => (scopedDb(viewer).getMission(id) ? dbApi.listEvents(id) : null),
    exists: (id: string): boolean => !!dbApi.getMission(id),
    sendTurn: sendMissionTurn,
    spawn: spawnAgent,
    BackendExhaustedError,
    /** Tells the live missions of a scope why one of their processes was killed. */
    notifyResourceKill: notifyMissionResourceKill,
    /** Keeps an event in the mission's thread and shows it live. */
    record(missionId: string, type: string, payload: Record<string, unknown>): { id: number; timestamp: number } {
      const row = dbApi.insertEvent(missionId, type, payload);
      bus.publish({ kind: 'event', missionId, type, timestamp: row.timestamp, payload });
      return { id: row.id, timestamp: row.timestamp };
    },
  };
}
