/**
 * Blank widgets: cards a person adds to their cockpit and an agent fills with a
 * self-contained HTML page. This half keeps them, says who may write one, and
 * hands a page the live figures it was filled with; nothing here runs what an
 * agent wrote, on a schedule or otherwise.
 */
import { createLive } from './live.js';
import { registerRoutes } from './routes.js';
import { createStore } from './store.js';
import type { Context } from './timon.js';

export function apply(ctx: Context): void {
  const store = createStore(ctx.sql);
  const tell = (topic: string, payload: object, ownerUserId: string): void => {
    // The write is done: a page that could not be told reads again when it next opens.
    try { ctx.realtime.publish(topic, payload, { ownerUserId }); } catch { console.warn('[blank-widget] the page could not be told'); }
  };
  registerRoutes(ctx, store, createLive(ctx, store), {
    changed: (owner) => tell('changed', {}, owner),
    figures: (owner, id) => tell('data', { widget: id }, owner),
  });
  // Told to every account that shows the source: a card off screen lets it pass.
  ctx.timon['data-sources'].onChange((source, owner) => {
    for (const one of store.ownersOf(source)) if (owner === null || one === owner) tell('data', { source }, one);
  });
  ctx.timon.events.on((event) => {
    if (event.kind !== 'agent_updated' || !event.previousName) return;
    for (const owner of store.renameAuthor(event.previousName, event.agent.name)) tell('changed', {}, owner);
  });
}
