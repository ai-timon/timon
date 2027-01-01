/**
 * The address the MCP page shows: the web app's tailnet name first, the
 * daemon's own next, nothing when neither is published and no public URL is
 * configured. Read off `tailscale serve` handlers, never guessed.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-remote-mcp-address-'));

const { config } = await import('../config/load.js');
const { consentAppOrigin, mcpAddress } = await import('./address.js');

const cfg = config();
const appPort = cfg.app.listen.port;
const daemonPort = cfg.daemon.listen.port;

test('nothing published: no address, but the local one for a client on this machine', () => {
  const out = mcpAddress({ serve: [], funnel: [] });
  assert.equal(out.url, null);
  assert.equal(out.source, null);
  assert.equal(out.localUrl, `http://127.0.0.1:${daemonPort}/mcp`);
});

test("the web app's tailnet address wins over the daemon's", () => {
  const out = mcpAddress({ funnel: [], serve: [
    { host: 'box.tail1.ts.net:8443', target: `http://127.0.0.1:${daemonPort}` },
    { host: 'box.tail1.ts.net:443', target: `http://127.0.0.1:${appPort}` },
  ] });
  assert.deepEqual([out.url, out.source], ['https://box.tail1.ts.net/mcp', 'tailnet']);
});

test("the daemon's tailnet address when only it is published", () => {
  const out = mcpAddress({ serve: [{ host: 'box.tail1.ts.net:8443', target: `http://127.0.0.1:${daemonPort}` }], funnel: [] });
  assert.equal(out.url, 'https://box.tail1.ts.net:8443/mcp');
});

test('a path handler or a handler to another port is not an address', () => {
  const out = mcpAddress({ funnel: [], serve: [
    { host: 'box.tail1.ts.net:8443/hook', target: `http://127.0.0.1:${daemonPort}` },
    { host: 'box.tail1.ts.net:443', target: 'http://127.0.0.1:1' },
  ] });
  assert.equal(out.url, null);
});

/** `URL.port` is empty for a scheme's default port, however the target spells it. */
const DEFAULT_PORT_CASES = [
  { port: 80, target: 'http://127.0.0.1:80', matches: true },
  { port: 80, target: 'http://127.0.0.1', matches: true },
  { port: 443, target: 'https://127.0.0.1:443', matches: true },
  { port: 443, target: 'https://127.0.0.1', matches: true },
  { port: 443, target: 'http://127.0.0.1:80', matches: false },
  { port: 80, target: 'https://127.0.0.1:443', matches: false },
];

function withPort(listen: { port: number }, port: number, check: () => void): void {
  const before = listen.port;
  listen.port = port;
  try { check(); } finally { listen.port = before; }
}

test("a target on its scheme's default port is matched, another scheme's default is not", () => {
  for (const { port, target, matches } of DEFAULT_PORT_CASES) {
    const serve = [{ host: 'box.tail1.ts.net:443', target }];
    for (const listen of [cfg.app.listen, cfg.daemon.listen]) {
      withPort(listen, port, () => {
        assert.equal(mcpAddress({ serve, funnel: [] }).url, matches ? 'https://box.tail1.ts.net/mcp' : null, `${target} for ${port}`);
      });
    }
  }
});

test("the consent page is found on an app listening on its scheme's default port", () => {
  const req = { headers: { host: 'box.tail1.ts.net:8443' } } as Request;
  for (const { port, target, matches } of DEFAULT_PORT_CASES) {
    withPort(cfg.app.listen, port, () => {
      const origin = consentAppOrigin(req, [{ host: 'box.tail1.ts.net:443', target }]);
      assert.equal(origin, matches ? 'https://box.tail1.ts.net' : null, `${target} for ${port}`);
    });
  }
});

test('open to the internet: the very same address, said so', () => {
  const serve = [
    { host: 'box.tail1.ts.net:8443', target: `http://127.0.0.1:${daemonPort}` },
    { host: 'box.tail1.ts.net:443', target: `http://127.0.0.1:${appPort}` },
  ];
  const closed = mcpAddress({ serve, funnel: [] });
  const open = mcpAddress({ serve, funnel: ['box.tail1.ts.net:443'] });
  assert.deepEqual([closed.source, open.source], ['tailnet', 'internet']);
  assert.equal(open.url, closed.url);
});

test('Funnel on another port, or on a port that is not Timon, opens nothing here', () => {
  const app = { host: 'box.tail1.ts.net:443', target: `http://127.0.0.1:${appPort}` };
  const daemon = { host: 'box.tail1.ts.net:8443', target: `http://127.0.0.1:${daemonPort}` };
  assert.equal(mcpAddress({ serve: [app, daemon], funnel: ['box.tail1.ts.net:8443'] }).source, 'tailnet');
  const other = { host: 'box.tail1.ts.net:443', target: 'http://127.0.0.1:1' };
  assert.equal(mcpAddress({ serve: [other, daemon], funnel: ['box.tail1.ts.net:443'] }).source, 'tailnet');
});
