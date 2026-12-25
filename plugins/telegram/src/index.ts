/**
 * The two inbound-channel workers, launched as child processes of the daemon
 * rather than by Docker.
 *
 * These are exactly the two Compose services `telegram-poll` and
 * `reply-worker`: the first long-polls the Telegram API and pushes each
 * message to the app's `/api/channels/<name>/inbound`, the second processes
 * the durable inbox, polls finished mission turns and retries replies to the
 * originating channel.
 *
 * **Name mismatch to know about**: the Compose service is called
 * `reply-worker` but runs `app/src/workers/mission-watcher.ts`. No
 * `reply-worker.ts` exists on disk.
 *
 * **Shipped switched off** (`enabledByDefault` in `builtin-plugins.json`). Two
 * Telegram pollers on the same bot steal each other's updates (the API only
 * delivers each update once), and an install may still run them in Compose. An
 * explicit gesture is therefore required, after stopping those services.
 */
import { useTimon, type Timon } from './timon.js';
import { startWorkers } from './workers.js';

export function apply(ctx: { timon: Timon; effect(setup: () => () => void): unknown }): void {
  useTimon(ctx.timon);
  const stop = startWorkers();
  if (stop) ctx.effect(() => stop);
}
