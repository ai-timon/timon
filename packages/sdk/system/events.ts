/** System area `events`: the daemon's own bus, whole. The SDK's `ctx.events` stays the filtered one. */
import type { BusEvent } from './shared.js';

/** What `timon.events` holds. */
export interface SystemEvents {
  /** Heard until the package unloads or the returned function is called. */
  on: (handler: (event: BusEvent) => void) => () => void;
  /** Told to every listener of the daemon, triggers included. */
  publish: (event: BusEvent) => void;
}
