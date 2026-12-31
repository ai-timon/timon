/**
 * Private adapter of the encrypted bridge to Timon's own web terminal. No public
 * HTTP route, and no address or token given to the phone's WebView.
 *
 * Every call goes back to the daemon over the loopback with the caller's own
 * credential: the daemon, not this package, decides who may open a shell.
 */
import { randomUUID } from 'node:crypto';
// The same class as the global `WebSocket`, typed with the `headers` option Node adds to it.
import { WebSocket } from 'node:http';

export const PREFIX = '/api/phone-terminal/';
const STATUS = '/api/terminal/web';
const SESSIONS = '/api/terminal/web/sessions';
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const HANDSHAKE_MS = 6_000;
/** A phone that no longer asks for anything lets go of the shell. */
const IDLE_MS = 30_000;
/** Shorter than the relay's own limit, so an empty read is an answer and not a cut. */
const LONG_READ_MS = 3_500;
const MAX_REQUEST = 32_768;
const MAX_WAITING = 512_000;
const MAX_READ = 48_000;
const MAX_UNSENT = 65_536;

export interface TerminalRequest {
  method: string;
  path: string;
  /** The device token of the phone, or the session cookie of a direct client. */
  token: string;
  body?: Uint8Array | null;
}

/** Calls the daemon with the caller's credential; rejects with `status` when it refuses. */
export type LocalCall = (method: string, path: string, token: string, content?: Record<string, unknown>) => Promise<unknown>;

export interface Terminals {
  /** `phone` is a key, compared by identity. `allowed` is asked again after each wait. */
  run: (phone: object, request: TerminalRequest, allowed: () => boolean) => Promise<Record<string, unknown>>;
  drop: (phone: object) => void;
  stop: () => void;
}

interface Link {
  id: string;
  ws: InstanceType<typeof WebSocket>;
  handle: string;
  offset: number;
  data: string;
  done: boolean;
  exit: unknown;
  timer: NodeJS.Timeout | undefined;
  wake: (() => void) | null;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Exactly these fields: an unknown one is a client this version does not understand. */
export function exact<K extends string>(value: unknown, ...keys: K[]): value is Record<K, unknown> {
  return isRecord(value) && Object.keys(value).length === keys.length && keys.every((k) => Object.hasOwn(value, k));
}

/** The HTTP status an error carries, when it carries one. */
export function statusOf(error: unknown): number | undefined {
  return isRecord(error) && typeof error.status === 'number' ? error.status : undefined;
}

function fail(status: number): never {
  throw Object.assign(new Error('terminal_unavailable'), { status });
}

function check(ok: boolean): asserts ok {
  if (!ok) fail(400);
}

function validScope(scope: unknown): scope is Record<string, unknown> | null {
  if (scope === null) return true;
  if (exact(scope, 'kind', 'slug')) {
    return scope.kind === 'project' && typeof scope.slug === 'string'
      && /^[a-z0-9_-][a-z0-9._-]{0,63}$/i.test(scope.slug) && !scope.slug.includes('..');
  }
  return exact(scope, 'kind', 'name') && scope.kind === 'agent' && typeof scope.name === 'string'
    && /^[^\x00-\x1f]{1,128}$/.test(scope.name);
}

const validSize = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 2 && n <= 500;

/** A single attached tab per phone. Closing the transport never kills the shell. */
export function terminals(
  port: number,
  local: LocalCall,
  headers: (token: string) => Record<string, string> = (token) => ({ authorization: `Bearer ${token}` }),
): Terminals {
  const links = new Map<object, Link>();

  function drop(phone: object): void {
    const link = links.get(phone);
    if (!link) return;
    links.delete(phone);
    clearTimeout(link.timer);
    link.done = true;
    link.wake?.();
    link.ws.close();
  }

  function renew(phone: object, link: Link): void {
    clearTimeout(link.timer);
    link.timer = setTimeout(() => drop(phone), IDLE_MS);
    link.timer.unref();
  }

  function receive(phone: object, link: Link, raw: unknown): void {
    if (links.get(phone) !== link) return;
    let message: unknown;
    try {
      message = typeof raw === 'string' ? JSON.parse(raw) : null;
    } catch {
      message = null;
    }
    if (!isRecord(message)) {
      drop(phone);
      return;
    }
    if (message.type === 'output' && typeof message.data === 'string') {
      link.data += message.data;
      // A phone that stopped reading must not grow the daemon's memory.
      if (link.data.length > MAX_WAITING) drop(phone);
    }
    if (message.type === 'exit') {
      link.done = true;
      link.exit = message.code;
    }
    link.wake?.();
  }

  async function attach(phone: object, id: string, token: string): Promise<Record<string, unknown>> {
    drop(phone);
    // The terminal refuses an upgrade whose origin is not the host it was asked on.
    const ws = new WebSocket(`ws://127.0.0.1:${port}${SESSIONS}/${id}/ws`, {
      headers: { ...headers(token), origin: `http://127.0.0.1:${port}` },
    });
    const link: Link = {
      id, ws, handle: randomUUID(), offset: 0, data: '', done: false, exit: null, timer: undefined, wake: null,
    };
    links.set(phone, link);
    renew(phone, link);
    const ended = (): void => {
      link.done = true;
      link.wake?.();
    };
    ws.addEventListener('error', ended);
    ws.addEventListener('close', ended);
    ws.addEventListener('message', (event) => receive(phone, link, event.data));
    await new Promise<void>((resolve, reject) => {
      const refuse = (): void => {
        clearTimeout(late);
        reject(new Error('terminal_closed'));
      };
      // This client has no handshake limit of its own.
      const late = setTimeout(() => {
        refuse();
        ws.close();
      }, HANDSHAKE_MS);
      ws.addEventListener('open', () => {
        clearTimeout(late);
        resolve();
      });
      ws.addEventListener('close', refuse);
      ws.addEventListener('error', refuse);
    });
    if (links.get(phone) !== link) fail(409);
    return { handle: link.handle };
  }

  async function run(phone: object, request: TerminalRequest, allowed: () => boolean): Promise<Record<string, unknown>> {
    const { method, token, path } = request;
    const action = path.slice(PREFIX.length);
    // The right can be withdrawn while the daemon answers or a read waits.
    const assertLive = (): void => {
      if (!allowed()) fail(403);
    };
    const call = async (verb: string, target: string, content?: Record<string, unknown>): Promise<Record<string, unknown>> => {
      const answer = await local(verb, target, token, content);
      return isRecord(answer) ? answer : fail(502);
    };
    const status = action === 'status' && method === 'GET';
    if (status && !allowed()) return { enabled: false };
    assertLive();
    const info = await call('GET', STATUS);
    assertLive();
    if (info.enabled !== true) {
      drop(phone);
      if (status) return { enabled: false };
      fail(403);
    }
    if (status) return { enabled: true };
    if (method === 'GET' && action === 'list') return { sessions: info.sessions };
    check(method === 'POST' && !!request.body && request.body.length <= MAX_REQUEST);
    let body: unknown;
    try {
      body = JSON.parse(Buffer.from(request.body).toString());
    } catch {
      fail(400);
    }
    if (action === 'create') {
      check(exact(body, 'scope'));
      const { scope } = body;
      check(validScope(scope));
      return call('POST', SESSIONS, scope ? { scope } : {});
    }
    if (action === 'close' || action === 'attach') {
      check(exact(body, 'id'));
      const { id } = body;
      check(typeof id === 'string' && UUID.test(id));
      if (!Array.isArray(info.sessions)) fail(502);
      if (!info.sessions.some((session: unknown) => isRecord(session) && session.id === id)) fail(404);
      if (action === 'attach') return attach(phone, id, token);
      if (links.get(phone)?.id === id) drop(phone);
      return call('DELETE', `${SESSIONS}/${id}`);
    }
    const link = links.get(phone);
    if (!link || !isRecord(body) || link.handle !== body.handle) fail(409);
    renew(phone, link);
    if (action === 'detach' && exact(body, 'handle')) {
      drop(phone);
      return { ok: true };
    }
    if (action === 'poll') {
      check(exact(body, 'handle', 'offset'));
      const { offset } = body;
      check(typeof offset === 'number' && Number.isSafeInteger(offset));
      const count = offset - link.offset;
      if (link.wake || count < 0 || count > link.data.length) fail(409);
      // The phone's offset acknowledges what it received: only then is it forgotten.
      link.data = link.data.slice(count);
      link.offset = offset;
      if (!link.data && !link.done) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(() => link.wake?.(), LONG_READ_MS);
          link.wake = () => {
            clearTimeout(timer);
            link.wake = null;
            resolve();
          };
        });
      }
      assertLive();
      if (links.get(phone) !== link) fail(409);
      // Never cut a character in two: its second half would be lost on the phone.
      const data = link.data.slice(0, MAX_READ).replace(/[\uD800-\uDBFF]$/, '');
      return { data, done: link.done && data.length === link.data.length, exit: link.exit };
    }
    if (link.done || link.ws.readyState !== WebSocket.OPEN) fail(409);
    if (action === 'input') {
      check(exact(body, 'handle', 'data'));
      const { data } = body;
      check(typeof data === 'string' && data.length > 0 && data.length <= 8_192);
      if (link.ws.bufferedAmount > MAX_UNSENT) fail(429);
      link.ws.send(JSON.stringify({ type: 'input', data }));
    } else if (action === 'resize') {
      check(exact(body, 'handle', 'cols', 'rows'));
      const { cols, rows } = body;
      check(validSize(cols) && validSize(rows));
      link.ws.send(JSON.stringify({ type: 'resize', cols, rows }));
    } else fail(400);
    return { ok: true };
  }

  return {
    run,
    drop,
    stop() {
      for (const phone of [...links.keys()]) drop(phone);
    },
  };
}
