/**
 * Timon's icon for outside MCP clients: the embedded images are real ones, the
 * favicon is the web app's own, and the daemon serves it to anyone — and
 * nothing else with it.
 */
import { mkdtempSync, readFileSync } from 'node:fs';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-remote-mcp-icon-'));

const { createDaemonAuthMiddleware } = await import('../plugins-bundled/http/auth.js');
const { refuseFunnelRequest } = await import('./funnel-filter.js');
const { FAVICON_ICO, SERVER_ICONS } = await import('./icon.js');
const { registerRemoteMcpRoutes } = await import('./routes.js');

const FUNNEL = { 'tailscale-funnel-request': '?1' };

let base = '';
let close: () => Promise<void> = async () => {};

before(async () => {
  const app = express();
  app.use((req, res, next) => { if (!refuseFunnelRequest(req, res)) next(); });
  app.use(createDaemonAuthMiddleware({ token: 'd'.repeat(64), required: true }));
  registerRemoteMcpRoutes(app);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => new Promise((resolve) => { server.close(() => resolve()); });
});
after(async () => { await close(); });

test('the declared icon is a 96x96 PNG carried in the answer itself', () => {
  const [icon] = SERVER_ICONS;
  const prefix = 'data:image/png;base64,';
  assert.ok(icon.src.startsWith(prefix));
  const png = Buffer.from(icon.src.slice(prefix.length), 'base64');
  assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [96, 96]);
  assert.deepEqual([icon.mimeType, ...icon.sizes], ['image/png', '96x96']);
});

test('the daemon and the web app publish the same favicon', () => {
  const file = readFileSync(join(import.meta.dirname, '..', '..', '..', 'app', 'public', 'favicon.ico'));
  assert.ok(file.equals(FAVICON_ICO));
});

test('the favicon is served to an anonymous reader, through Funnel too', async () => {
  for (const headers of [{}, FUNNEL]) {
    const res = await fetch(`${base}/favicon.ico`, { headers });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/x-icon');
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(FAVICON_ICO));
    assert.equal((await fetch(`${base}/favicon.ico`, { method: 'HEAD', headers })).status, 200);
  }
});

test('nothing else comes with it', async () => {
  // Writing is not reading: refused like any unknown path through Funnel, by the auth otherwise.
  assert.equal((await fetch(`${base}/favicon.ico`, { method: 'POST', headers: FUNNEL })).status, 404);
  assert.equal((await fetch(`${base}/favicon.ico`, { method: 'POST' })).status, 401);
  assert.equal((await fetch(`${base}/favicon.ico/x`, { headers: FUNNEL })).status, 404);
  assert.equal((await fetch(`${base}/favicon.ico/x`)).status, 401);
});
