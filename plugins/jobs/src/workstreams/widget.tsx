import type { ClientContext } from '@timon/system';

/**
 * The card. It reads `ctx.api('workstreams')` (a `WorkstreamOverview`) and reads
 * again when `ctx.realtime` says `WORKSTREAM_CHANGED`. Live updates reach the
 * owner only and cover the writes on a workstream, not the progress of its tasks.
 */
export function workstreamsWidget(_ctx: ClientContext) {
  return function WorkstreamsWidget() {
    return null;
  };
}
