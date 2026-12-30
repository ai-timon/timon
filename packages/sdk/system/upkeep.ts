/** System area `upkeep`: the rules the daemon's reconciler runs, and the operator's settings they read. */
import type { ReconcileRule } from './shared.js';

/** What `timon.upkeep` holds. */
export interface SystemUpkeep {
  /** Runs at its cadence until the package unloads. */
  rule: (rule: ReconcileRule) => void;
  settingInt: (key: string) => number;
}
