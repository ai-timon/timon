/**
 * Mobile app: lets the phones a person paired reach this Timon, and holds what
 * they need beyond the daemon's own routes (relay, notifications, calls, files,
 * views of the plugins).
 *
 * A request from a phone is replayed on the loopback with the token of THAT
 * phone: the daemon's own checks decide, this package lends it no right.
 *
 * The id, older than the name, is the address installed phones call.
 */
import { relayEvents } from './alerts.js';
import { createConnection } from './connection.js';
import { terminalAdapter } from './host/bridge.js';
import { registerCalls } from './host/calls.js';
import { registerDirect } from './host/direct-terminal.js';
import { registerFiles } from './host/files.js';
import { registerKanban } from './host/kanban.js';
import { registerMachine } from './host/machine.js';
import { registerMobile } from './host/mobile.js';
import { registerPresence } from './host/presence.js';
import { createPushBroker } from './host/push.js';
import { daemon } from './host/bridge.js';
import { registerPhoneRoutes } from './phone-routes.js';
import { registerScreenRoutes } from './screen-routes.js';
import { timon, useTimon, type Context } from './timon.js';

export async function apply(ctx: Context): Promise<void> {
  useTimon(ctx.timon);
  const { port } = timon.workers.config().daemon.listen;
  const log = { info: (message: string) => ctx.log.info(message), warn: (message: string) => ctx.log.warn(message) };
  const { kv, secrets } = ctx.storage;

  const push = createPushBroker({
    store: { get: (key: string) => kv.get(key), set: (key: string, value: unknown) => kv.set(key, value) },
    secrets,
    fetch: (url, init) => ctx.fetch(url, init),
  });
  const silence = (owner: string, device: string): Promise<void> => push.forget(owner, device)
    .catch((error: unknown) => { log.warn(`[push] registration not removed: ${error instanceof Error ? error.message : 'failed'}`); });
  const connection = await createConnection(ctx, port, { onForget: (owner, device) => void silence(owner, device) });

  const router = ctx.router();
  registerKanban(router, ctx, port);
  registerFiles(router, ctx, port, daemon);
  const presence = registerPresence(router, ctx);
  registerMobile(router, ctx, port);
  registerMachine(router, ctx);
  const direct = registerDirect(router, ctx, terminalAdapter(port, true));
  registerScreenRoutes(router, ctx, { connection, silence, directPhones: (req) => direct.list(req, presence) });
  registerPhoneRoutes(router, ctx, push);
  const calls = registerCalls(router, ctx, port, log);
  const stopEvents = relayEvents(ctx, push, () => connection.view().on);

  ctx.effect(() => () => { stopEvents(); calls.close(); direct.stop(); connection.close(); });
}
