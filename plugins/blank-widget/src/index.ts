/**
 * Blank widgets: cards a person adds to their cockpit and an agent fills with a
 * self-contained HTML page. This half keeps them and says who may write one;
 * nothing here runs what an agent wrote, on a schedule or otherwise.
 */
import { registerRoutes } from './routes.js';
import { createStore } from './store.js';
import type { Context } from './timon.js';

export function apply(ctx: Context): void {
  const store = createStore(ctx.sql);
  const changed = (ownerUserId: string): void => {
    // The write is done: a page that could not be told reads the list again when it next opens.
    try { ctx.realtime.publish('changed', {}, { ownerUserId }); } catch { console.warn('[blank-widget] the page could not be told'); }
  };
  registerRoutes(ctx, store, changed);
  ctx.timon.events.on((event) => {
    if (event.kind !== 'agent_updated' || !event.previousName) return;
    for (const owner of store.renameAuthor(event.previousName, event.agent.name)) changed(owner);
  });
}
