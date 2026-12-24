/** System area `events`: the daemon's own bus, whole. The SDK's `ctx.events` stays the filtered one. */
import { bus, type BusEvent } from '../bus.js';
import type { SystemScope } from './index.js';

export function open({ ctx }: SystemScope) {
  return {
    /** Heard until the package unloads. */
    on(handler: (event: BusEvent) => void): void {
      ctx.effect(() => {
        bus.on('event', handler);
        return () => { bus.off('event', handler); };
      });
    },
  };
}
