/**
 * `GET /api/ui/standalone-apps`, the read of a standalone app's window, run
 * for real (handler + proxy + a stubbed daemon): the person's session goes to
 * the daemon, never the daemon token; an anonymous request gets the daemon's
 * 401; a daemon that does not answer is a JSON 502 the window reads as
 * "reconnecting", not an error page.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { AsyncLocalStorage } from 'node:async_hooks';
import { loadRequestScope } from './next-request-scope-test';

type Call = { url: string; init?: RequestInit };

async function withRoute(work: (
  get: (session?: string) => Promise<Response>,
  calls: Call[],
  setUpstream: (fn: () => Response | Promise<Response>) => void,
) => Promise<void>): Promise<void> {
  const oldAsync = Object.getOwnPropertyDescriptor(globalThis, 'AsyncLocalStorage');
  Object.defineProperty(globalThis, 'AsyncLocalStorage', { value: AsyncLocalStorage, configurable: true });
  const scope = await loadRequestScope();
  const { GET } = await import('../app/api/ui/standalone-apps/route');
  const previousFetch = globalThis.fetch;
  const oldToken = process.env.TIMON_DAEMON_TOKEN;
  process.env.TIMON_DAEMON_TOKEN = 'must-never-be-forwarded';
  const calls: Call[] = [];
  let upstream: () => Response | Promise<Response> = () => Response.json({ eligible: [], apps: [] });
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return upstream(); };
  const get = (session?: string): Promise<Response> => scope.run(
    { headers: new Headers(), cookies: { get: (name: string) => (name === 'timon_session' && session ? { value: session } : undefined) } },
    () => GET(),
  );
  try {
    await work(get, calls, (fn) => { upstream = fn; });
  } finally {
    globalThis.fetch = previousFetch;
    if (oldToken === undefined) delete process.env.TIMON_DAEMON_TOKEN; else process.env.TIMON_DAEMON_TOKEN = oldToken;
    if (oldAsync) Object.defineProperty(globalThis, 'AsyncLocalStorage', oldAsync);
    else delete (globalThis as Record<string, unknown>).AsyncLocalStorage;
  }
}

test('the person\'s session reaches the daemon\'s route, and nothing else does', async () => {
  await withRoute(async (get, calls) => {
    const response = await get('session-one');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { eligible: [], apps: [] });
    assert.equal(calls.length, 1);
    assert.ok(new URL(calls[0]!.url).pathname === '/api/standalone-apps', calls[0]!.url);
    assert.equal(calls[0]!.init?.method, 'GET');
    const headers = new Headers(calls[0]!.init?.headers);
    assert.equal(headers.get('cookie'), 'timon_session=session-one');
    assert.equal(headers.get('authorization'), null, 'the daemon token is never forwarded by the proxy');
  });
});

test('an anonymous request is refused by the daemon, and the refusal passes through', async () => {
  await withRoute(async (get, calls, setUpstream) => {
    setUpstream(() => Response.json({ error: 'unauthorized' }, { status: 401 }));
    const response = await get();
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'unauthorized' });
    assert.equal(new Headers(calls[0]!.init?.headers).get('cookie'), null);
  });
});

test('a daemon that does not answer is a JSON 502, never an error page', async () => {
  await withRoute(async (get, _calls, setUpstream) => {
    setUpstream(() => { throw new TypeError('fetch failed'); });
    const response = await get('session-one');
    assert.equal(response.status, 502);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { error: 'daemon_unreachable' });
  });
});
