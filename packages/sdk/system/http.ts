/**
 * System area `http`: routes at Timon's own paths. A plugin's routes live under
 * `/api/plugins/<id>`; a feature that became a package keeps the paths its
 * screens, the MCP servers and the desktop already call.
 *
 * Same rule as everywhere: each route declares its authentication. This only
 * mounts them, and refuses a path another module holds.
 */
import type { Router } from 'express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import type { WebSocketServer } from 'ws';
import type { RequestAuth } from './shared.js';

/**
 * A WebSocket route. Express never sees upgrades (they bypass the request pipeline, auth middleware included),
 * so a module that speaks WebSocket registers here and DECLARES its authentication, like every other route: —
 * `required`: the kernel refuses an anonymous upgrade with 401 before `handle` runs, and hands it the resolved
 * identity; — `public`: the module accepts anonymous peers on purpose, and checks whatever it needs itself.
 */
export interface UpgradeRoute {
  /** Whether this route serves the request (its path, usually). */
  match: (req: IncomingMessage) => boolean;
  auth: 'required' | 'public';
  /** Takes the socket: answer it, upgrade it, or end it. */
  handle: (req: IncomingMessage, socket: Duplex, head: Buffer, auth: RequestAuth | undefined) => void;
}

/** A middleware that reads a body. It says nothing of the route, whose parameters stay typed by its path. */
export type BodyReader = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void;

/** What `timon.http` holds. */
export interface SystemHttp {
  /** A router mounted under `prefix`, removed with the package. */
  router: (prefix?: string) => Router;
  /** A WebSocket route, removed with the package. */
  upgrade: (route: UpgradeRoute) => void;
  /** Runs once the daemon answers requests, at once when it already does. */
  whenListening: (fn: () => void) => () => void;
  /** Reads a body as text, whatever type it claims, up to `limit`. */
  textBody: (limit: string | number) => BodyReader;
  /** Reads a body as bytes, whatever type it claims, up to `limit`; a compressed one is refused. */
  rawBody: (limit: string | number) => BodyReader;
  WebSocketServer: typeof WebSocketServer;
}
