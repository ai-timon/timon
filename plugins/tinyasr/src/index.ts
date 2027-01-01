/**
 * TinyASR, a small speech recognizer that runs in the page. This half only
 * fetches its files when a person asks, checks them, and hands them to the page
 * from the app's own origin: the window may reach no other (its
 * Content-Security-Policy), and dictation then works offline.
 */
import { join } from 'node:path';
import { createModels } from './models.js';
import { registerRoutes } from './routes.js';
import type { Context } from './timon.js';

export function apply(ctx: Context): void {
  // Beside the desktop's speech models, out of what an export carries.
  const models = createModels(join(ctx.timon.host.homeFolder('speech'), 'tinyasr'));
  registerRoutes(ctx, models);
  ctx.effect(() => () => models.dispose());
}
