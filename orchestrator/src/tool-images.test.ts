/**
 * Images inside the stored tool results: served one by one to the readers of
 * the conversation only, never once Google's deadline has passed, and marked
 * as produced when the file behind them was made during the turn.
 */
import './test-home.js';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { PassThrough } from 'node:stream';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import express from 'express';

process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';
const { getHost } = await import('./host/index.js');
await import('../tests/helpers/claude-provider.js');
const { spawnAgent, upsertAgent, sendToAgent, killAgent } = await import('./agent.js');
const { db, dbApi } = await import('./db.js');
const { eraseGoogleResultsIn } = await import('./google-content.js');
const { markProducedImages } = await import('./tool-images.js');
const { registerRoutes } = await import('./plugins-bundled/missions/routes.js');
const { createDaemonAuthMiddleware } = await import('./plugins-bundled/http/auth.js');

const DAY = 86_400_000;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const GIF = Buffer.from('R0lGODlhAQABAAAAACwAAAAAAQABAAA=', 'base64');

const root = mkdtempSync(join(tmpdir(), 'timon-tool-images-'));
after(() => rmSync(root, { recursive: true, force: true }));

const owner = randomUUID();
const stranger = randomUUID();

function mission(): string {
  const id = randomUUID();
  dbApi.createMission(id, 'image-witness', 'work', undefined, owner);
  return id;
}

const image = (data: Buffer | string, mediaType = 'image/png') => ({
  type: 'image', source: { type: 'base64', media_type: mediaType, data: typeof data === 'string' ? data : data.toString('base64') },
});
const toolResult = (id: string, content: unknown, extra: Record<string, unknown> = {}) => ({ type: 'tool_result', tool_use_id: id, content, ...extra });
const userEvent = (...content: unknown[]) => ({ type: 'user', message: { role: 'user', content } });

/* ── The route ─────────────────────────────────────────────────────────── */

const app = express();
app.use((req, _res, next) => {
  req.auth = { kind: 'api-token', user: null, isSuperadmin: false, actorId: req.header('x-test-who') ?? owner, permissions: ['missions:read'] };
  next();
});
registerRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
after(() => { server.close(); });
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

async function get(missionId: string, ref: string, who = owner) {
  const r = await fetch(`${base}/api/missions/${missionId}/tool-images/${ref}`, { headers: { 'x-test-who': who } });
  return { status: r.status, headers: r.headers, bytes: Buffer.from(await r.arrayBuffer()) };
}

test('an image is served from its event and positions, its type read from its bytes', async () => {
  const id = mission();
  const event = dbApi.insertEvent(id, 'user', userEvent(
    toolResult('a', 'plain text'),
    // The declared type lies: the bytes are those of a GIF.
    toolResult('b', [{ type: 'text', text: 'two' }, image(PNG), image(GIF, 'text/html')]),
  )).id;
  const png = await get(id, `${event}/1/1`);
  assert.equal(png.status, 200);
  assert.deepEqual(png.bytes, PNG);
  assert.equal(png.headers.get('content-type'), 'image/png');
  assert.equal(png.headers.get('x-content-type-options'), 'nosniff');
  assert.match(png.headers.get('content-security-policy') ?? '', /sandbox/);
  assert.equal(png.headers.get('cache-control'), 'private, max-age=31536000, immutable');
  const gif = await get(id, `${event}/1/2`);
  assert.equal(gif.headers.get('content-type'), 'image/gif');
  const download = await get(id, `${event}/1/1?download=1`);
  assert.match(download.headers.get('content-disposition') ?? '', /^attachment; filename="image\.png"/);
});

test('nobody outside the conversation reads it, and a hidden mission answers like an absent one', async () => {
  const id = mission();
  const event = dbApi.insertEvent(id, 'user', userEvent(toolResult('a', [image(PNG)]))).id;
  const refused = await get(id, `${event}/0/0`, stranger);
  const absent = await get(randomUUID(), `${event}/0/0`, stranger);
  assert.equal(refused.status, 404);
  assert.equal(absent.status, 404);
  assert.deepEqual(refused.bytes, absent.bytes);
});

test('an anonymous request is refused by the real middleware', async () => {
  const id = mission();
  const event = dbApi.insertEvent(id, 'user', userEvent(toolResult('a', [image(PNG)]))).id;
  const guarded = express();
  guarded.use(createDaemonAuthMiddleware({ token: 'daemon-secret-for-test', required: true }));
  registerRoutes(guarded);
  const s = guarded.listen(0, '127.0.0.1');
  await once(s, 'listening');
  try {
    const r = await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/api/missions/${id}/tool-images/${event}/0/0`);
    assert.equal(r.status, 401);
  } finally {
    s.close();
  }
});

test('an event of another mission, a hidden event, a wrong position: the same 404', async () => {
  const id = mission();
  const other = mission();
  const event = dbApi.insertEvent(id, 'user', userEvent(toolResult('a', [{ type: 'text', text: 'x' }, image(PNG)]))).id;
  const assistant = dbApi.insertEvent(id, 'assistant', userEvent(toolResult('a', [image(PNG)]))).id;
  const pasted = dbApi.insertEvent(id, 'user', userEvent(image(PNG))).id;
  const hidden = dbApi.insertEvent(id, 'user', userEvent(toolResult('a', [image(PNG)]))).id;
  db.prepare('UPDATE events SET rewound_by = ? WHERE id = ?').run(hidden, hidden);
  assert.equal((await get(id, `${event}/0/1`)).status, 200);
  assert.equal((await get(other, `${event}/0/1`)).status, 404, 'the owner of both still cannot cross them');
  for (const ref of [
    `${event}/0/0`, `${event}/0/2`, `${event}/1/0`, `${event}/0/-1`, `${event}/0/1.5`, `${event}/0/length`, `${event}/x/0`,
    `0/0/0`, `${hidden + 1000}/0/0`, `${assistant}/0/0`, `${pasted}/0/0`, `${hidden}/0/0`,
  ]) assert.equal((await get(id, ref)).status, 404, ref);
});

test('only valid base64 of a raster image leaves', async () => {
  const id = mission();
  const refused = [
    image(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'), 'image/svg+xml'),
    image(Buffer.from('<!doctype html><script>1</script>')),
    image(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0])), // a video container
    image(''),
    image(`${PNG.toString('base64')}!!`),
    image(`data:image/png;base64,${PNG.toString('base64')}`),
    { type: 'image', source: { type: 'url', url: 'https://example.com/a.png' } },
    { type: 'image' },
  ];
  const event = dbApi.insertEvent(id, 'user', userEvent(toolResult('a', refused))).id;
  for (let i = 0; i < refused.length; i++) assert.equal((await get(id, `${event}/0/${i}`)).status, 404, `image ${i}`);
});

test('Google content leaves before its deadline only, and no browser keeps it', async () => {
  const id = mission();
  const mark = (expiresAt: number) => ({ timon_google: { source: 'google', account: '1a2b3c4d5e6f7081', service: 'drive', expires_at: expiresAt } });
  const live = userEvent(toolResult('a', [image(PNG)], mark(Date.now() + DAY)), toolResult('b', [image(GIF)]));
  const event = dbApi.insertEvent(id, 'user', live).id;
  const served = await get(id, `${event}/0/0`);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('cache-control'), 'private, no-store');

  // Due, the daily sweep not yet run: the bytes are still in the database.
  const due = dbApi.insertEvent(id, 'user', userEvent(toolResult('a', [image(PNG)], mark(Date.now() - 1)))).id;
  assert.equal((await get(id, `${due}/0/0`)).status, 404);
  const unreadable = dbApi.insertEvent(id, 'user', userEvent(toolResult('a', [image(PNG)], { timon_google: {} }))).id;
  assert.equal((await get(id, `${unreadable}/0/0`)).status, 404);

  // Erased: its neighbour keeps its address.
  const erased = eraseGoogleResultsIn(live, { reason: 'disconnected', now: Date.now() });
  const after = dbApi.insertEvent(id, 'user', erased?.payload).id;
  assert.equal((await get(id, `${after}/0/0`)).status, 404);
  assert.deepEqual((await get(id, `${after}/1/0`)).bytes, GIF);
});

test('a Google result stored without its mark is known by its call', async () => {
  const id = mission();
  const callId = randomUUID();
  span(id, callId, 'mcp__google-drive-1a2b3c4d__read_file_content', {});
  const event = dbApi.insertEvent(id, 'user', userEvent(toolResult(callId, [image(PNG)]))).id;
  assert.equal((await get(id, `${event}/0/0`)).headers.get('cache-control'), 'private, no-store');
  db.prepare('UPDATE events SET timestamp = ? WHERE id = ?').run(Date.now() - 31 * DAY, event);
  assert.equal((await get(id, `${event}/0/0`)).status, 404);
});

/* ── The mark ──────────────────────────────────────────────────────────── */

function span(missionId: string, id: string, name: string, input: unknown): void {
  db.prepare(
    `INSERT INTO trace_spans (id, trace_id, mission_id, seq, kind, name, status, started_at, input) VALUES (?, ?, ?, 1, 'tool', ?, 'running', ?, ?)`,
  ).run(id, missionId, missionId, name, Date.now(), typeof input === 'string' ? input : JSON.stringify(input));
}

/** Whether the image a `name` call returned is marked as produced. */
function produced(input: unknown, turnStartedAt: number | null, { name = 'Read', extra = {} } = {}): boolean {
  const id = mission();
  const callId = randomUUID();
  span(id, callId, name, input);
  const payload = userEvent(toolResult(callId, [image(PNG)], extra));
  const stored = markProducedImages(id, payload, turnStartedAt) as typeof payload;
  const block = stored.message.content[0] as Record<string, unknown>;
  if (!('timon_produced' in block)) assert.equal(stored, payload, 'unmarked: the same object');
  else assert.deepEqual(stored, userEvent({ ...payload.message.content[0] as object, timon_produced: true }), 'nothing but the mark');
  return block.timon_produced === true;
}

test('a file made or changed since the turn opened is produced, an older one is not', () => {
  const file = join(root, 'chart.png');
  writeFileSync(file, PNG);
  assert.equal(produced({ file_path: file }, Date.now() - 60_000), true);
  assert.equal(produced({ file_path: file }, Date.now() + 60_000), false);
  assert.equal(produced({ file_path: file }, null), false, 'outside a turn');
  // Changed during the turn, whenever it was created.
  const future = new Date(Date.now() + 120_000);
  utimesSync(file, future, future);
  assert.equal(produced({ file_path: file }, Date.now() + 60_000), true);
});

test('both separators of a Windows path name the file; a path of another system marks nothing', () => {
  const folder = join(root, 'with space');
  mkdirSync(folder);
  const file = join(folder, 'chart.png');
  copyFileSync(writeSample(), file);
  const since = Date.now() - 60_000;
  assert.equal(produced({ file_path: file }, since), true);
  if (process.platform === 'win32') assert.equal(produced({ file_path: file.replace(/\\/g, '/') }, since), true);
  const foreign = process.platform === 'win32' ? '/home/sample/chart.png' : 'C:\\Users\\sample\\chart.png';
  assert.equal(produced({ file_path: foreign }, since), false);
});

function writeSample(): string {
  const file = join(root, 'sample.png');
  writeFileSync(file, PNG);
  return file;
}

test('any doubt leaves the image as consulted, without an exception', () => {
  const file = writeSample();
  const since = Date.now() - 60_000;
  assert.equal(produced({ file_path: join(root, 'gone.png') }, since), false, 'the file is gone');
  assert.equal(produced({ file_path: root }, since), false, 'a folder');
  assert.equal(produced({ file_path: 'chart.png' }, since), false, 'a relative path');
  assert.equal(produced({ file_path: '\\\\server\\share\\chart.png' }, since), false, 'a network path');
  assert.equal(produced({ file_path: 3 }, since), false);
  assert.equal(produced('{"file_path":"/cut…[truncated]', since), false, 'an input the trace cut');
  assert.equal(produced({ file_path: file }, since, { extra: { is_error: true } }), false, 'a failed read');
  assert.equal(produced({ file_path: file }, since, { name: 'mcp__browser__take_screenshot' }), false, 'a screenshot');

  const id = mission();
  for (const payload of [null, 'text', {}, userEvent(), userEvent('x', null), userEvent(toolResult('unknown', [null, image(PNG)])), userEvent(toolResult('t', 'text'))]) {
    assert.equal(markProducedImages(id, payload, since), payload);
  }
});

/* ── The whole path: a CLI line, stored by the daemon ──────────────────── */

test('the turn counts from its opening, a message that joins it included', async () => {
  const agent = 'tool-images.agent';
  upsertAgent({
    name: agent, system_prompt: 'W.',
    config: { backend: 'claude', model: 'opus', cwd: root, skills: [], mcp_servers: [], memory_scope: 'NONE' },
  });
  const child = new EventEmitter() as ChildProcessWithoutNullStreams;
  const stdout = new PassThrough();
  Object.assign(child, {
    pid: process.pid, exitCode: null, signalCode: null, killed: false, stdin: new PassThrough(), stdout, stderr: new PassThrough(),
    kill: () => {
      setImmediate(() => { child.emit('exit', null, 'SIGTERM'); child.emit('close', null, 'SIGTERM'); });
      return true;
    },
  });
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const emit = (obj: unknown) => stdout.write(`${JSON.stringify(obj)}\n`);
  const before = join(root, 'before.png');
  const during = join(root, 'during.png');
  writeFileSync(before, PNG);
  await pause(50);

  const host = getHost();
  const originalSpawn = host.spawn;
  host.spawn = (() => child) as typeof host.spawn;
  let missionId = '';
  try {
    missionId = await spawnAgent(agent, 'draw');
    emit({ type: 'system', subtype: 'init', session_id: 's', tools: [], mcp_servers: [] });
    await pause(50);
    writeFileSync(during, PNG);
    await pause(50);
    assert.equal(await sendToAgent(missionId, 'and in blue'), 'delivered');
    const ids = [before, during].map((file) => ({ id: randomUUID(), file }));
    emit({ type: 'assistant', message: { role: 'assistant', content: ids.map(({ id, file }) => ({ type: 'tool_use', id, name: 'Read', input: { file_path: file } })) } });
    emit(userEvent(...ids.map(({ id }) => toolResult(id, [image(PNG)]))));
    const results = () => dbApi.listEvents(missionId)
      .filter((e) => e.type === 'user' && e.payload.includes(ids[0]!.id));
    for (let i = 0; i < 200 && results().length === 0; i++) await pause(10);
    const stored = JSON.parse(results()[0]!.payload) as { message: { content: Array<Record<string, unknown>> } };
    assert.deepEqual(stored.message.content.map((b) => b.timon_produced), [undefined, true]);
  } finally {
    if (missionId) killAgent(missionId, { source: 'test' });
    await pause(50);
    host.spawn = originalSpawn;
  }
});
