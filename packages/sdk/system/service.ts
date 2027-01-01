/** System area `service`: the daemon's own service, its state and the two gestures that end this process. */

export type OrchestratorStatus = {
  /** `active` | `inactive` | `failed` | `activating` | `unknown` (no systemd --user) */
  active: string;
  /** `running` | `dead` |... — systemd sub-state, informative */
  sub: string | null;
  /** epoch ms of the last start, null if unavailable */
  since: number | null;
  memoryCurrentBytes: number | null;
  /** `npm run build` en vol */
  building: boolean;
  /** last build error, cleared after a few polls */
  buildError: string | null;
};

/** What `timon.service` holds. */
export interface SystemService {
  status: () => OrchestratorStatus;
  /** Restarts the orchestrator — kills this process. */
  restart: () => void;
  /**
   * `npm run build` in the background (async spawn, never spawnSync — a tsc build takes 10-30 s and would block
   * the whole event loop, hence every running mission, if it were awaited synchronously).
   */
  rebuild: () => void;
}
