/**
 * System area `http`: routes at Timon's own paths. A plugin's routes live under
 * `/api/plugins/<id>`; a feature that became a package keeps the paths its
 * screens, the MCP servers and the desktop already call.
 *
 * Same rule as everywhere: each route declares its authentication. This only
 * mounts them, and refuses a path another module holds.
 */
import type { Router } from 'express';
import type { SystemScope } from './index.js';

export function open({ root, ctx, pluginId }: SystemScope) {
  return {
    /** A router mounted under `prefix`, removed with the package. */
    router(prefix = '/'): Router {
      const http = root.get('http');
      if (!http) throw new Error('service `http` unavailable: the kernel is not mounted');
      return http.routerFor(ctx, `plugin:${pluginId}`, prefix);
    },
  };
}
