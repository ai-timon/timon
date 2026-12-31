/**
 * Views of other plugins on the phone. The phone never reaches a plugin by itself: these routes check
 * who asks, what the plugin declared and what the account allows, then read the view over the
 * loopback with the identity of that very request.
 */
import { randomUUID } from 'node:crypto';
import http, { type IncomingMessage } from 'node:http';
import type { Request, Router } from 'express';
import type { Context } from '../timon.js';
import {
  checkCatalog,
  checkPage,
  checkAction,
  checkResult,
  checkIcon,
  pageMarker,
  maxPageBytes,
  maxIconBytes,
  parseView,
  maxViewBytes,
  mobileMarker,
  pluginId,
  ViewFault,
  type PluginEntry,
  type PluginPage,
} from '../protocol/view.js';

const TICKETS_MAX = 256;
const TICKET_LIFE = 15 * 60_000;
const TICKET_USES = 64;

type Credentials = { authorization?: string; cookie?: string };
/** A plugin that shows something on the phone. `version`: changes with anything that replaces its code. */
type Item = { entry: PluginEntry; blocks: boolean; page: boolean; version: string; pkg: string; enabled: boolean };
type Ticket = {
  owner: string;
  id: string;
  version: string;
  actions: string[];
  lang: string;
  theme: string;
  expires: number;
  used: Set<string>;
};
/** What a route works with, for one request. */
type Scope = {
  req: Request;
  owner: string;
  get(path: string, limit: number): Promise<string>;
  post(path: string, body: unknown): Promise<string>;
  list(): Promise<Item[]>;
  target(id: unknown): Promise<Item>;
  activePage(id: unknown, version?: string): Promise<Item>;
  key(id: string): string;
};

/**
 * No choice opens the declared views to the account's devices. null is an explicit removal,
 * including in previous versions.
 */
const visibleOnPhone = (choice: unknown, pkg: string) => choice === undefined || choice === pkg;

const v2 = '/api/plugins/timon-remote-phone/mobile/v2/';
const prefix = '/api/plugins/timon-remote-phone/mobile/v1/';
const query = /^views\/([a-z0-9-]+)\/home\?lang=(fr|en)&theme=(light|dark)$/;
const icon = /^views\/([a-z0-9-]+)\/icon$/;

export function mobileWrite(path: string): boolean {
  return path.startsWith(v2) && pluginId(/^views\/([a-z0-9-]+)\/action$/.exec(path.slice(v2.length))?.[1]);
}
export function mobileRead(path: string): boolean {
  if (path.startsWith(v2)) {
    const rest = path.slice(v2.length);
    return rest === 'catalog' || pluginId((query.exec(rest) ?? icon.exec(rest))?.[1]);
  }
  if (!path.startsWith(prefix)) return false;
  const rest = path.slice(prefix.length);
  if (rest === 'catalog') return true;
  return pluginId(/^views\/([a-z0-9-]+)\/home\?lang=(fr|en)$/.exec(rest)?.[1]);
}

class Refusal extends Error {
  constructor(
    readonly status: number,
    code: string,
  ) {
    super(code);
  }
}

/** Only this request's identity is passed on. `web`: configuration, reserved for the web session. */
export function credentials(req: Pick<Request, 'auth' | 'headers'>, web: boolean): Credentials {
  if (web && (req.auth?.kind !== 'session' || req.headers['sec-fetch-site'] === 'cross-site'))
    throw new Refusal(403, 'session_required');
  const bearer = req.headers.authorization;
  if (bearer !== undefined) {
    if (!web && /^Bearer tdev_[a-zA-Z0-9_-]{20,128}$/.test(bearer)) return { authorization: bearer };
    throw new Refusal(403, 'session_required');
  }
  const [cookie, ...others] = (req.headers.cookie ?? '')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => /^timon_session=[^;\s]+$/.test(s));
  if (!cookie || others.length) throw new Refusal(403, 'session_required');
  return { cookie };
}

/** Fixed destination. No redirect, and no forwarding of another plugin's headers or errors. */
async function localRequest(
  port: number,
  headers: Credentials,
  path: string,
  limit: number,
  signal: AbortSignal,
  body?: string,
): Promise<string> {
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    http
      .request(
        {
          host: '127.0.0.1',
          port,
          path,
          signal,
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            ...headers,
            ...(body !== undefined && {
              'content-type': 'application/json',
              'content-length': Buffer.byteLength(body),
            }),
          },
        },
        resolve,
      )
      .on('error', reject)
      .end(body);
  });
  const status = response.statusCode;
  if (status !== 200 || !/^application\/json(?:\s*;|$)/i.test(response.headers['content-type'] ?? '')) {
    response.destroy();
    if (status === 403 || status === 404) throw new Refusal(status, 'view_unavailable');
    // A 401 from the target plugin must not disconnect the phone.
    throw new Refusal(502, 'view_failed');
  }
  const data: Buffer[] = [];
  let length = 0;
  for await (const chunk of response) {
    length += chunk.length;
    if (length > limit) throw new Refusal(502, 'view_size');
    data.push(chunk);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(data));
}

/** The entry shown on the phone; a label the contract refuses gives way to the id. */
function catalogEntry(id: string, label: unknown): PluginEntry {
  const entry: PluginEntry = { id, label: typeof label === 'string' && label ? label : id, schema: 1 };
  try {
    checkCatalog({ plugins: [entry] });
    return entry;
  } catch {
    return { ...entry, label: id };
  }
}

export function registerMobile(
  router: Router,
  ctx: Pick<Context, 'user' | 'caller'> & {
    plugins: Pick<Context['plugins'], 'list'>;
    storage: { kv: Pick<Context['storage']['kv'], 'get' | 'set'> };
  },
  port: number,
): void {
  const store = ctx.storage.kv;
  // A ticket belongs to a single viewing. It never enters the HTML page.
  const tickets = new Map<string, Ticket>();
  function issue(owner: string, current: Item, page: PluginPage, lang: string, theme: string): string {
    const ticket = randomUUID();
    if (page.actions.length) {
      for (const oldest of tickets.keys()) {
        if (tickets.size < TICKETS_MAX) break;
        tickets.delete(oldest);
      }
      tickets.set(ticket, {
        owner,
        id: current.entry.id,
        version: current.version,
        actions: page.actions.map((a) => a.id),
        lang,
        theme,
        expires: Date.now() + TICKET_LIFE,
        used: new Set(),
      });
    }
    return ticket;
  }

  function scope(req: Request, owner: string, headers: Credentials): Scope {
    const signal = AbortSignal.timeout(12_000);
    const get: Scope['get'] = (path, limit) => localRequest(port, headers, path, limit, signal);
    const key: Scope['key'] = (id) => 'mobile.v1.' + encodeURIComponent(owner) + '.' + id;

    // ctx.plugins.list controls the permission. The gallery also provides the marker and the
    // package name.
    async function list(): Promise<Item[]> {
      const visible = new Set((await ctx.plugins.list()).filter((p) => p.state === 'active').map((p) => p.id));
      const { plugins } = JSON.parse(await get('/api/plugins', 4 * 1024 * 1024)) as {
        plugins: Record<string, unknown>[];
      };
      const items: Item[] = [];
      for (const { id, label, source, state, modifies, pkg, version, rev } of plugins) {
        if (!pluginId(id) || !visible.has(id) || source !== 'third-party' || state !== 'active') continue;
        if (!Array.isArray(modifies) || !pkg || typeof pkg !== 'string') continue;
        const blocks = modifies.includes(mobileMarker);
        const page = modifies.includes(pageMarker);
        if (!blocks && !page) continue;
        items.push({
          entry: catalogEntry(id, label),
          blocks,
          page,
          version: JSON.stringify([pkg, version, rev]),
          pkg,
          enabled: visibleOnPhone(await store.get(key(id)), pkg),
        });
      }
      return items;
    }

    const target: Scope['target'] = async (id) => {
      if (!pluginId(id)) throw new Refusal(400, 'view_invalid');
      const match = (await list()).find((p) => p.entry.id === id);
      if (!match) throw new Refusal(404, 'view_unavailable');
      return match;
    };
    return {
      req,
      owner,
      get,
      post: (path, body) => localRequest(port, headers, path, maxViewBytes, signal, JSON.stringify(body)),
      list,
      target,
      async activePage(id, version) {
        const item = await target(id);
        if (!item.enabled || !item.page || (version && item.version !== version))
          throw new Refusal(404, 'view_unavailable');
        return item;
      },
      key,
    };
  }

  function route(method: 'get' | 'post' | 'put', path: string, web: boolean, run: (scope: Scope) => Promise<unknown>) {
    router[method](path, async (req: Request, res) => {
      res.setHeader('cache-control', 'no-store');
      try {
        const owner = ctx.user()?.id;
        if (!owner || ctx.caller()?.kind !== 'person') throw new Refusal(403, 'person_required');
        res.json(await run(scope(req, owner, credentials(req, web))));
      } catch (e) {
        if (e instanceof Refusal) return res.status(e.status).json({ error: e.message });
        res.status(502).json({ error: e instanceof ViewFault ? 'view_invalid' : 'view_failed' });
      }
    });
  }

  route('get', '/mobile/v1/catalog', false, async ({ req, list }) => {
    if (req.url.includes('?')) throw new Refusal(400, 'view_invalid');
    const plugins = (await list()).filter((p) => p.enabled && p.blocks).map((p) => p.entry);
    if (plugins.length > 100) throw new Refusal(502, 'view_size');
    return { plugins };
  });
  route('get', '/mobile/v1/views/:id/home', false, async ({ req, target, get }) => {
    const id = req.params.id;
    if (!mobileRead('/api/plugins/timon-remote-phone' + req.url)) throw new Refusal(400, 'view_invalid');
    const { enabled, pkg, blocks } = await target(id);
    if (!enabled || !blocks) throw new Refusal(404, 'view_unavailable');
    const lang = req.url.endsWith('=en') ? 'en' : 'fr';
    const raw = await get('/api/plugins/' + id + '/mobile/v1/home?lang=' + lang, maxViewBytes);
    // The plugin, its package or the setting can change while loading.
    const current = await target(id);
    if (!current.enabled || !current.blocks || current.pkg !== pkg) throw new Refusal(404, 'view_unavailable');
    return parseView(raw);
  });
  route('get', '/mobile/v2/catalog', false, async ({ req, list }) => {
    if (req.url !== '/mobile/v2/catalog') throw new Refusal(400, 'view_invalid');
    const plugins = (await list()).filter((p) => p.enabled).map((p) => ({ ...p.entry, schema: p.page ? 2 : 1 }));
    return { plugins: checkCatalog({ plugins }, 2) };
  });
  route('get', '/mobile/v2/views/:id/icon', false, async ({ req, activePage, get }) => {
    const id = req.params.id;
    if (req.url !== '/mobile/v2/views/' + id + '/icon') throw new Refusal(400, 'view_invalid');
    const current = await activePage(id);
    const raw = await get('/api/plugins/' + id + '/mobile/v2/icon', maxIconBytes);
    await activePage(id, current.version);
    return checkIcon(JSON.parse(raw));
  });
  route('get', '/mobile/v2/views/:id/home', false, async ({ req, activePage, get, owner }) => {
    const id = req.params.id;
    const match = req.url.startsWith('/mobile/v2/') && query.exec(req.url.slice('/mobile/v2/'.length));
    if (!match || match[1] !== id) throw new Refusal(400, 'view_invalid');
    const [, , lang = '', theme = ''] = match;
    const current = await activePage(id);
    const raw = await get('/api/plugins/' + id + '/mobile/v2/home?lang=' + lang + '&theme=' + theme, maxPageBytes);
    const page = checkPage(JSON.parse(raw));
    await activePage(id, current.version);
    return { page, ticket: issue(owner, current, page, lang, theme) };
  });
  route('post', '/mobile/v2/views/:id/action', false, async ({ req, activePage, owner, post }) => {
    const id = req.params.id;
    if (
      !mobileWrite('/api/plugins/timon-remote-phone' + req.url) ||
      req.url !== '/mobile/v2/views/' + id + '/action' ||
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      throw new Refusal(403, 'action_denied');
    const { ticket, action, params, requestId } = checkAction(req.body);
    const grant = tickets.get(ticket);
    if (!grant || grant.owner !== owner || grant.id !== id || !grant.actions.includes(action))
      throw new Refusal(403, 'action_denied');
    await activePage(id, grant.version);
    if (
      tickets.get(ticket) !== grant ||
      grant.expires <= Date.now() ||
      grant.used.size >= TICKET_USES ||
      grant.used.has(requestId)
    )
      throw new Refusal(409, 'action_expired');
    grant.used.add(requestId);
    const { lang, theme } = grant;
    const raw = await post('/api/plugins/' + id + '/mobile/v2/action', { action, params, requestId, lang, theme });
    await activePage(id, grant.version);
    return checkResult(JSON.parse(raw));
  });
  route('get', '/mobile/settings', true, async ({ list }) => ({
    plugins: (await list()).map(({ entry, enabled }) => ({ ...entry, enabled })),
  }));
  route('put', '/mobile/settings/:id', true, async ({ req, target, key, owner }) => {
    const { enabled } = req.body ?? {};
    if (typeof enabled !== 'boolean' || Object.keys(req.body).length !== 1) throw new Refusal(400, 'view_invalid');
    const { pkg, entry } = await target(req.params.id);
    await store.set(key(entry.id), enabled ? pkg : null);
    if (!enabled) for (const [k, v] of tickets) if (v.owner === owner && v.id === entry.id) tickets.delete(k);
    return { enabled };
  });
}
