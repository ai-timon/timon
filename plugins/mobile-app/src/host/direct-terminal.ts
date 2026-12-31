/**
 * The remote terminal of a phone connected by address, without the relay.
 *
 * Such a client has a person's session and a random value from the phone's
 * secure storage. The approval is tied to both. The model it announces and the
 * six digits shown to recognise it grant no right.
 */
import { createHash, randomInt, randomUUID } from 'node:crypto';
import type { Request, Router } from 'express';
import type { Context } from '../timon.js';
import { sessionKey, type PresenceList, type PresentPhone } from './presence.js';
import { exact, isRecord, PREFIX, statusOf, type TerminalRequest, type Terminals } from './terminal.js';

const RECENT = 120_000;
const LIFETIME = 30 * 86_400_000;
const MAX_PHONES = 24;
const UUID4 = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const PROOF = new RegExp(`^${UUID4}${UUID4}$`);
const OPERATIONS = new Set(['status', 'forget', 'list', 'create', 'close', 'attach', 'detach', 'input', 'resize', 'poll']);

/** What is stored: approved phones only. */
interface SavedPhone {
  id: string;
  model: string;
  session: string;
  fingerprint: string;
  code: string;
  terminal: boolean;
  expires: number;
}
interface DirectPhone extends SavedPhone {
  seen: number;
  /** Changes with every approval or withdrawal: a call started before one never ends after it. */
  version: number;
}
interface Account {
  phones: Map<string, DirectPhone>;
  /** The changes of rights, one after the other. */
  pending: Promise<unknown>;
}
interface Identity {
  owner: string;
  cookie: string;
  session: string;
}
export interface DirectPhoneView {
  id: string;
  model: string;
  code: string;
  seen: number;
  terminal: boolean;
  online: boolean;
}
export interface DirectTerminals {
  list: (req: Request, presence?: PresenceList) => Promise<(DirectPhoneView | PresentPhone)[]>;
  stop: () => void;
}
export type DirectContext = Pick<Context, 'user' | 'caller'> & { storage: { kv: Pick<Context['storage']['kv'], 'get' | 'set'> } };

const hash = (...parts: string[]): string => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const refusal = (status: number, code?: string): Error & { status: number; code?: string } =>
  Object.assign(new Error(code ?? 'direct_terminal_refused'), { status, ...(code ? { code } : {}) });

function check(condition: unknown, status = 403): asserts condition {
  if (!condition) throw refusal(status);
}

export function registerDirect(
  router: Pick<Router, 'post'>,
  ctx: DirectContext,
  terminal: Terminals,
  now: () => number = Date.now,
): DirectTerminals {
  const accounts = new Map<string, Promise<Account>>();
  let stopped = false;
  const storeKey = (owner: string): string => `terminal.direct.v1.${encodeURIComponent(owner)}`;

  function identify(req: Request): Identity {
    const owner = ctx.user()?.id;
    const cookies = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).filter((c) => /^timon_session=[^;\s]+$/.test(c));
    const site = req.headers['sec-fetch-site'];
    const cookie = cookies[0];
    check(
      !stopped && owner && ctx.caller()?.kind === 'person' && req.auth?.kind === 'session' && !req.headers.authorization
      // Two session cookies: nothing says which one the daemon would follow.
      && cookies.length === 1 && cookie && (!site || site === 'same-origin' || site === 'none'),
    );
    return { owner, cookie, session: sessionKey(owner, cookie) };
  }

  async function load(owner: string): Promise<Account> {
    const saved = await ctx.storage.kv.get<SavedPhone[]>(storeKey(owner));
    const rows = (Array.isArray(saved) ? saved : []).filter((p) => p.expires > now() && p.terminal === true);
    return { phones: new Map(rows.map((p) => [p.id, { ...p, seen: 0, version: 0 }])), pending: Promise.resolve() };
  }

  /** The terminal's long reads do not take the lock for right changes. */
  async function account(owner: string): Promise<Account> {
    let ready = accounts.get(owner);
    if (!ready) {
      ready = load(owner);
      accounts.set(owner, ready);
      ready.catch(() => accounts.delete(owner));
    }
    const a = await ready;
    check(!stopped);
    for (const [id, p] of a.phones) {
      if (p.expires <= now() || (!p.terminal && p.seen < now() - 5 * RECENT)) {
        terminal.drop(p);
        a.phones.delete(id);
      }
    }
    return a;
  }

  function change<T>(a: Account, fn: () => T | Promise<T>): Promise<T> {
    const work = a.pending.then(() => {
      check(!stopped);
      return fn();
    });
    a.pending = work.catch(() => {});
    return work;
  }

  function save(owner: string, a: Account): Promise<void> {
    const saved: SavedPhone[] = [...a.phones.values()].filter((p) => p.terminal)
      .map(({ seen: _seen, version: _version, ...row }) => row);
    return ctx.storage.kv.set(storeKey(owner), saved);
  }

  const online = (p: DirectPhone): boolean => p.seen > 0 && now() - p.seen < RECENT;
  const view = (p: DirectPhone): DirectPhoneView => ({
    id: p.id, model: p.model, code: p.code, seen: p.seen, terminal: p.terminal, online: online(p),
  });
  const isPhoneSession = (a: Account, session: string): boolean => [...a.phones.values()].some((p) => p.session === session);

  async function list(req: Request, presence: PresenceList = () => []): Promise<(DirectPhoneView | PresentPhone)[]> {
    let identity: Identity;
    try {
      identity = identify(req);
    } catch {
      return presence();
    }
    const a = await account(identity.owner);
    // A session can also announce its presence through the protocol without a terminal. The
    // fingerprints stay in the plugin, even for two identical models.
    const visible = [...a.phones.values()].filter((p) => p.terminal || online(p));
    const represented = new Set(visible.map((p) => p.session));
    return [...visible.map(view), ...presence(represented)];
  }

  function route(path: string, run: (req: Request, a: Account, identity: Identity) => Promise<Record<string, unknown>>): void {
    router.post(path, async (req, res) => {
      res.setHeader('cache-control', 'no-store');
      try {
        const identity = identify(req);
        check(/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? ''));
        const a = await account(identity.owner);
        res.json(await run(req, a, identity));
      } catch (error) {
        const given = statusOf(error) ?? 502;
        const status = [400, 403, 404, 409, 429].includes(given) ? given : 502;
        const disabled = isRecord(error) && error.code === 'terminal_disabled';
        res.status(status).json({
          error: disabled ? 'terminal_disabled' : status === 403 ? 'terminal_refused' : 'terminal_unavailable',
        });
      }
    });
  }

  async function revoke(owner: string, a: Account, p: DirectPhone, forget: boolean): Promise<void> {
    p.version++;
    p.terminal = false;
    terminal.drop(p);
    if (forget) a.phones.delete(p.id);
    await save(owner, a);
  }

  const statusRequest = (cookie: string): TerminalRequest => ({ method: 'GET', path: `${PREFIX}status`, token: cookie });

  route('/direct-phones/:id/terminal', async (req, a, { owner, cookie, session }) => {
    const id = String(req.params.id);
    const body: unknown = req.body;
    check(req.url === `/direct-phones/${id}/terminal` && exact(body, 'on') && typeof body.on === 'boolean', 400);
    // A session declared as a phone cannot approve its own access nor a neighbour's.
    check(!isPhoneSession(a, session));
    const p = a.phones.get(id);
    check(p);
    if (!body.on) {
      return change(a, async () => {
        check(a.phones.get(id) === p);
        await revoke(owner, a, p, false);
        return { enabled: false };
      });
    }
    const before = p.version;
    check(online(p));
    // Approving never gives more than the person has: the web terminal must open for them.
    const web = await terminal.run({}, statusRequest(cookie), () => !stopped).catch((error: unknown) => {
      if (statusOf(error) === 403) return { enabled: false };
      throw error;
    });
    if (web.enabled !== true) throw refusal(403, 'terminal_disabled');
    return change(a, async () => {
      check(p.version === before && a.phones.get(id) === p && online(p) && !isPhoneSession(a, session));
      if (!p.terminal) {
        p.version++;
        p.terminal = true;
        try {
          await save(owner, a);
        } catch (error) {
          p.terminal = false;
          terminal.drop(p);
          throw error;
        }
      }
      return { enabled: true };
    });
  });

  route('/direct-terminal/:op', async (req, a, { owner, cookie, session }) => {
    const op = String(req.params.op);
    const status = op === 'status';
    const body: unknown = req.body;
    check(OPERATIONS.has(op) && req.url === `/direct-terminal/${op}` && exact(body, 'phone', status ? 'model' : 'params'), 400);
    const { phone: secret, model: announced, params }: Record<string, unknown> = body;
    check(typeof secret === 'string' && PROOF.test(secret), 400);
    const fingerprint = hash(session, secret);
    let model = '';
    if (status) {
      check(typeof announced === 'string' && announced.trim() && announced.length <= 64 && !/[\p{Cc}\p{Cf}]/u.test(announced), 400);
      model = announced.trim();
    }
    if (op === 'list' || op === 'forget') check(exact(params), 400);
    const p = await change(a, async () => {
      let phone = [...a.phones.values()].find((x) => x.fingerprint === fingerprint);
      if (op === 'forget') {
        if (phone) await revoke(owner, a, phone, true);
        return undefined;
      }
      if (!phone) {
        check(status);
        check(a.phones.size < MAX_PHONES, 429);
        let code: string;
        do code = String(randomInt(100_000, 1_000_000));
        while ([...a.phones.values()].some((x) => x.code === code));
        phone = {
          id: randomUUID(), model, session, fingerprint, code, seen: now(), terminal: false, expires: now() + LIFETIME, version: 0,
        };
        a.phones.set(phone.id, phone);
      }
      if (status) phone.seen = now();
      return phone;
    });
    if (!p) return { ok: true };
    const { version } = p;
    const allowed = (): boolean =>
      !stopped && a.phones.get(p.id) === p && p.version === version && p.terminal && p.expires > now();
    const result = (enabled: boolean): Record<string, unknown> => ({ enabled, authorized: allowed(), code: p.code });
    if (status && !allowed()) return result(false);
    check(allowed());
    try {
      const request = status ? statusRequest(cookie) : {
        method: op === 'list' ? 'GET' : 'POST',
        path: PREFIX + op,
        token: cookie,
        body: Buffer.from(JSON.stringify(params)),
      };
      const data = await terminal.run(p, request, allowed);
      check(allowed());
      return status ? result(data.enabled === true) : data;
    } catch (error) {
      const code = statusOf(error);
      if (p.version === version && (status || code === 401 || code === 403)) terminal.drop(p);
      if (code === 401) check(false);
      throw error;
    }
  });

  return {
    list,
    stop() {
      stopped = true;
      terminal.stop();
      accounts.clear();
    },
  };
}
