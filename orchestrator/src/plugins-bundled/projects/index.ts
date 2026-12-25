/**
 * Module `@timon/projects` — what happens on the projects: their activity and
 * what they consumed. The registry itself belongs to `@timon/agents`.
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ModuleManifest } from '../../kernel/registry.js';
import { registerProjectActivityRoutes } from './activity-routes.js';
import { registerProjectUsageRoutes } from './usage-routes.js';

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Ordering token. */
    '@timon/projects': Record<string, never>;
  }
}

export const manifest: ModuleManifest = {
  name: '@timon/projects',
  tier: 'core',
  inject: ['http', 'db'],
};

export const name = manifest.name;
export const inject = manifest.inject;

export function apply(ctx: Context): void {
  // Mounted at the root: the routes already carry their public prefix,
  // moving them would break the front proxy, the CLI and the agents.
  registerProjectActivityRoutes(ctx.http.router());
  registerProjectUsageRoutes(ctx.http.router());

  ctx.provide('@timon/projects', {});
}
