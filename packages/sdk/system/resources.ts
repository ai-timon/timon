/** System area `resources`: the ceilings of the missions' memory and CPU, and the watch over them. */
import type { DaemonMessage } from './shared.js';

/** Injected by the `resources-guard` package, to avoid an import cycle with notifications.ts. */
export type AlertFn = (opts: {
  title: string;
  body: string;
  urgent: boolean;
  message?: DaemonMessage;
}) => void;

/** Injected by the plugin: delivers the notice to the mission still alive (import cycle otherwise, agent.ts depends on this module). */
export type MissionNoticeFn = (missionPrefix: string, text: string) => void;

/** What `timon.resources` holds. */
export interface SystemResources {
  /** Applies the ceilings and watches them. */
  startGuard: () => () => void;
  /** Who is told of a memory kill or of a pressure that lasts. */
  onAlert: (fn: AlertFn) => () => void;
  /** What a mission whose process was just killed is told. */
  onMissionKill: (fn: MissionNoticeFn) => () => void;
}
