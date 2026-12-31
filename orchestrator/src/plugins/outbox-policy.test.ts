/**
 * The outbox under the operator's REAL network policy (TODO #599): a host
 * opened to one plugin in `pluginPolicy.http.byPlugin` carries that plugin's
 * queued calls and nobody else's, at the post and again at delivery.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-outbox-policy-'));

const { createPluginOutbox, PluginOutboxError } = await import('./outbox.js');
const { assertFetchAllowed } = await import('./policy.js');
const { TimonConfigSchema } = await import('../config/schema.js');
const { setConfig, resetConfig } = await import('../config/load.js');

const URL_A = 'https://hooks.a.example/in';

function outboxUnderPolicy() {
  const sent: string[] = [];
  const outbox = createPluginOutbox({
    fetch: (async (input: Parameters<typeof fetch>[0]) => { sent.push(String(input)); return new Response('ok'); }) as typeof fetch,
    secret: () => undefined,
    allow: (pluginId, url) => assertFetchAllowed(pluginId, url),
    now: () => 1_000_000,
    schedule: false,
  });
  return { outbox, sent };
}

test.after(() => resetConfig());

test('a byPlugin host takes the calls of its plugin, and refuses another plugin at the post', async () => {
  setConfig(TimonConfigSchema.parse({ pluginPolicy: { http: { byPlugin: { 'outbox-a': ['hooks.a.example'] } } } }));
  const { outbox, sent } = outboxUnderPolicy();
  assert.throws(() => outbox.enqueue('outbox-b', URL_A, { n: 1 }, {}),
    (err: unknown) => err instanceof PluginOutboxError && err.code === 'not_allowed');
  const id = outbox.enqueue('outbox-a', URL_A, { n: 1 }, {});
  const detach = outbox.attach('outbox-a');
  try {
    assert.equal(await outbox.deliverDue(), 1);
    assert.deepEqual(sent, [URL_A]);
    assert.equal(outbox.get('outbox-a', id)?.state, 'delivered');
  } finally {
    detach();
  }
});

test('a call queued while the host was opened fails, unsent, once the entry is gone', async () => {
  setConfig(TimonConfigSchema.parse({ pluginPolicy: { http: { byPlugin: { 'outbox-c': ['hooks.a.example'] } } } }));
  const { outbox, sent } = outboxUnderPolicy();
  const id = outbox.enqueue('outbox-c', URL_A, { n: 1 }, {});
  // The plugin was removed (or the operator closed the host) before delivery.
  setConfig(TimonConfigSchema.parse({ pluginPolicy: { http: { byPlugin: {} } } }));
  const detach = outbox.attach('outbox-c');
  try {
    assert.equal(await outbox.deliverDue(), 0);
    assert.deepEqual(sent, []);
    const entry = outbox.get('outbox-c', id);
    assert.deepEqual([entry?.state, entry?.last_error], ['failed', 'host not allowed by pluginPolicy.http']);
  } finally {
    detach();
  }
});

/** An outbox whose receiver answers the given statuses in turn, then 200. */
function outboxAnswering(...statuses: number[]) {
  const sent: { body: unknown; headers: Record<string, string> }[] = [];
  const outbox = createPluginOutbox({
    fetch: (async (_input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      sent.push({ body: JSON.parse(String(init?.body)), headers: init?.headers as Record<string, string> });
      return new Response('answer', { status: statuses.shift() ?? 200 });
    }) as typeof fetch,
    secret: (_pluginId, name) => (name === 'api-key' ? 'value-from-vault' : undefined),
    allow: () => undefined,
    now: () => 1_000_000,
    schedule: false,
  });
  return { outbox, sent };
}

test('a call refused for good frees the next one of its key in the same run', async () => {
  const { outbox, sent } = outboxAnswering(400);
  const first = outbox.enqueue('outbox-final', URL_A, { n: 1 }, { key: 'thread' });
  const second = outbox.enqueue('outbox-final', URL_A, { n: 2 }, { key: 'thread' });
  const detach = outbox.attach('outbox-final');
  try {
    // Only the delivered call is counted, not the one given up on.
    assert.equal(await outbox.deliverDue(), 1);
    assert.deepEqual(sent.map((s) => s.body), [{ n: 1 }, { n: 2 }]);
    const refused = outbox.get('outbox-final', first);
    assert.deepEqual([refused?.state, refused?.attempts, refused?.last_error], ['failed', 1, 'HTTP 400']);
    assert.equal(outbox.get('outbox-final', second)?.state, 'delivered');
  } finally {
    detach();
  }
});

test('a call to be retried still holds back the next one of its key', async () => {
  for (const status of [429, 503]) {
    const plugin = `outbox-retry-${status}`;
    const { outbox, sent } = outboxAnswering(status);
    const first = outbox.enqueue(plugin, URL_A, { n: 1 }, { key: 'thread' });
    const second = outbox.enqueue(plugin, URL_A, { n: 2 }, { key: 'thread' });
    const detach = outbox.attach(plugin);
    try {
      assert.equal(await outbox.deliverDue(), 0);
      assert.deepEqual(sent.map((s) => s.body), [{ n: 1 }]);
      assert.deepEqual([outbox.get(plugin, first)?.state, outbox.get(plugin, first)?.attempts], ['pending', 1]);
      assert.deepEqual([outbox.get(plugin, second)?.state, outbox.get(plugin, second)?.attempts], ['pending', 0]);
    } finally {
      detach();
    }
  }
});

test('the auth header replaces a plain header of the same name, whatever its case', async () => {
  const { outbox, sent } = outboxAnswering();
  outbox.enqueue('outbox-auth', URL_A, { n: 1 }, {
    headers: { 'X-Api-Key': 'from-plugin', 'X-Other': 'kept' },
    auth: { secret: 'api-key', header: 'X-Api-Key' },
  });
  const detach = outbox.attach('outbox-auth');
  try {
    assert.equal(await outbox.deliverDue(), 1);
    const headers = sent[0]!.headers;
    assert.deepEqual(Object.keys(headers).filter((n) => n.toLowerCase() === 'x-api-key'), ['x-api-key']);
    // What the receiver reads: `Headers` joins two spellings of one name.
    assert.equal(new Headers(headers).get('x-api-key'), 'value-from-vault');
    assert.equal(headers['X-Other'], 'kept');
  } finally {
    detach();
  }
});
