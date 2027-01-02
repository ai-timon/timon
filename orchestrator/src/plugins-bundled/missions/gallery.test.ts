/**
 * The gallery of a conversation lists what its thread shows, by the thread's
 * own rules, and every entry it gives can be opened by the routes that serve
 * images and documents. Same readers as the conversation.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { postTestAccount } from '../../../tests/helpers/accounts.js';
import type { BusEvent } from '../../bus.js';
import type { GalleryDocument, GalleryImage, MissionGallery } from '../../mission-gallery.js';

const home = mkdtempSync(join(tmpdir(), 'timon-gallery-'));
process.env.TIMON_HOME = home;
await import('../../../tests/helpers/paid-license.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes: registerUserRoutes } = await import('../users/routes.js');
const { registerRoutes: registerMissionRoutes } = await import('./routes.js');
const { attachEventsArchive, db, dbApi } = await import('../../db.js');
const { bus } = await import('../../bus.js');
const { generatedMediaDir } = await import('../../chat-media.js');
const { purgeChatAttachments } = await import('../../chat-attachments.js');
const { eraseGoogleResultsIn } = await import('../../google-content.js');
const { GALLERY_MAX, readMissionGallery } = await import('../../mission-gallery.js');
const { purgeMissionRows } = await import('../../mission-purge.js');
const { createUiDocument } = await import('../../ui-documents/model.js');
const { SESSION_COOKIE } = await import('../../users/session.js');

const DAY = 86_400_000;
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const GIF = 'R0lGODlhAQABAAAAACwAAAAAAQABAAA=';

const app = express();
app.use(createDaemonAuthMiddleware({ token: 'gallery-daemon-token', required: true }));
app.use(express.json());
registerUserRoutes(app, { setupPolicy: 'free' });
registerMissionRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.close(); });

async function request(path: string, cookie?: string, body?: unknown): Promise<Response> {
  return fetch(`${base}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(cookie ? { cookie: `${SESSION_COOKIE}=${encodeURIComponent(cookie)}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function login(email: string, password: string): Promise<string> {
  const res = await request('/api/auth/login', undefined, { email, password });
  for (const line of res.headers.getSetCookie()) {
    const match = new RegExp(`(?:^|,\\s*)${SESSION_COOKIE}=([^;]+)`).exec(line);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return assert.fail(`no session for ${email}`);
}

const setup = await request('/api/auth/setup', undefined, { email: 'alex@example.com', name: 'Alex', password: 'alex-secret' });
const alexId = (await setup.json() as { user: { id: string } }).user.id;
const made = await postTestAccount(dbApi, { email: 'bea@example.com', name: 'Bea', password: 'bea-secret' });
const beaId = (made.json as { user: { id: string } }).user.id;
const alex = await login('alex@example.com', 'alex-secret');
const bea = await login('bea@example.com', 'bea-secret');

const image = (data = PNG) => ({ type: 'image', source: { type: 'base64', media_type: 'image/png', data } });
type Use = { id?: string; name?: string; input?: Record<string, unknown>; title?: string };

/** A conversation written as the daemon stores it. */
function conversation() {
  const id = randomUUID();
  dbApi.createMission(id, 'sable.main', 'shop', { channel: 'chat' }, alexId);
  const put = (type: string, payload: Record<string, unknown>) => dbApi.insertEvent(id, type, { type, ...payload }).id;
  const c = {
    id, put,
    say: (content: unknown) => put('user', { message: { role: 'user', content } }),
    use: (use: Use, extra: Record<string, unknown> = {}) => put('assistant', {
      message: { role: 'assistant', content: [{ type: 'tool_use', id: 'call', name: 'Read', input: {}, ...use }] }, ...extra,
    }),
    answer: (callId: string, content: unknown, block: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
      put('user', { message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: callId, content, ...block }] }, ...extra }),
    /** One image a call returned; the events of the call and of its result. */
    open: (use: Use, block: Record<string, unknown> = {}, data = PNG) => {
      const callId = use.id ?? randomUUID();
      return { call: c.use({ ...use, id: callId }), result: c.answer(callId, [image(data)], block) };
    },
    endTurn: (extra: Record<string, unknown> = {}) => put('result', { subtype: 'success', result: 'done', ...extra }),
    keep: (ext = 'png') => {
      const file = `${randomUUID()}.${ext}`;
      mkdirSync(generatedMediaDir(id), { recursive: true });
      writeFileSync(join(generatedMediaDir(id), file), Buffer.from(PNG, 'base64'));
      return file;
    },
    show: (file: string, extra: Record<string, unknown> = {}) => put('media', { file, kind: 'image', mime: 'image/png', source: 'file', ...extra }),
    card: (title: string) => {
      const made = createUiDocument({
        id: randomUUID(), mission: dbApi.getMission(id)!, origin: { kind: 'agent', id: 'sable.main' }, title, html: '<p>secret content</p>',
      });
      assert.ok(made.ok);
      return made.row.id;
    },
  };
  return c;
}

async function gallery(id: string, cookie = alex): Promise<MissionGallery> {
  const res = await request(`/api/missions/${id}/gallery`, cookie);
  assert.equal(res.status, 200);
  return await res.json() as MissionGallery;
}
const names = (list: (GalleryImage | GalleryDocument)[]) => list.map((entry) => entry.name);
const imageUrl = (id: string, entry: GalleryImage) => `/api/missions/${id}/${entry.source === 'tool' ? entry.file : `media/${entry.file}`}`;
const EMPTY = { created: [], viewed: [], documents: [], limit: GALLERY_MAX, truncated: false };

test('an empty conversation has an empty gallery', async () => {
  const c = conversation();
  assert.deepEqual(await gallery(c.id), { mission_id: c.id, agent_name: 'sable.main', ...EMPTY });
  c.say('Hello');
  c.answer(randomUUID(), 'text only');
  c.endTurn();
  assert.deepEqual(await gallery(c.id), { mission_id: c.id, agent_name: 'sable.main', ...EMPTY });
});

test('every source is listed in the order of the conversation, and every image opens', async () => {
  const c = conversation();
  c.say([{ type: 'text', text: 'Like this one' }, image()]);
  const photo = c.open({ input: { file_path: 'C:\\Users\\alex\\shop\\vase.png' } });
  const shot = c.open({ name: 'mcp__browser__take_screenshot', title: 'Take a screenshot' }, {}, GIF);
  const made = c.open({ input: { file_path: '/home/alex/shop/home.png' } }, { timon_produced: true });
  const shown = c.keep();
  const showEvent = c.show(shown, { caption: 'The cart' });
  const card = c.card('Delivery costs');
  const fetched = c.keep('gif');
  c.show(fetched, { source: 'url', host: 'images.example.com', mime: 'image/gif' });
  const clip = c.keep('mp4');
  c.show(clip, { kind: 'video', mime: 'video/mp4' });
  const drawn = c.keep();
  const end = c.endTurn({ generated_media: [{ file: drawn, kind: 'image', mime: 'image/png', name: 'ig_1.png' }] });

  const list = await gallery(c.id);
  assert.deepEqual(list.viewed.map(({ timestamp, ...entry }) => entry), [
    { event_id: photo.call, name: 'vase.png', kind: 'image', mime: 'image/png', file: `tool-images/${photo.result}/0/0`, source: 'tool', tool: 'Read' },
    {
      event_id: shot.call, name: null, kind: 'image', mime: 'image/gif', file: `tool-images/${shot.result}/0/0`, source: 'tool',
      tool: 'mcp__browser__take_screenshot', title: 'Take a screenshot',
    },
  ]);
  assert.deepEqual(list.created.map((entry) => [entry.event_id, entry.name, entry.kind, entry.source, entry.file]), [
    [made.call, 'home.png', 'image', 'tool', `tool-images/${made.result}/0/0`],
    [showEvent, 'The cart', 'image', 'file', shown],
    [showEvent + 2, null, 'image', 'url', fetched],
    [showEvent + 3, null, 'video', 'file', clip],
    [end, null, 'image', 'generated', drawn],
  ]);
  assert.equal(list.created[2]!.host, 'images.example.com');
  assert.deepEqual(list.documents.map(({ timestamp, ...entry }) => entry), [
    { event_id: showEvent + 1, name: 'Delivery costs', mime: 'text/html', id: card, status: 'shown' },
  ]);
  assert.ok([...list.created, ...list.viewed, ...list.documents].every((entry) => entry.timestamp > 0));

  for (const entry of [...list.created, ...list.viewed]) {
    assert.equal((await request(imageUrl(c.id, entry), alex)).status, 200, entry.file);
  }
  const text = JSON.stringify(list);
  for (const secret of ['alex', 'shop', PNG.slice(0, 20), 'secret content']) assert.ok(!text.includes(secret), secret);
});

test('an image or a document sent live names the event the gallery lists it by', async () => {
  const c = conversation();
  const live: (number | undefined)[] = [];
  const listen = (event: BusEvent) => { if (event.kind === 'event' && event.missionId === c.id) live.push(event.id); };
  bus.on('event', listen);
  try {
    const shown = await request(`/api/missions/${c.id}/media`, alex, { src: `data:image/png;base64,${PNG}` });
    assert.equal(shown.status, 201);
    c.card('Delivery costs');
  } finally { bus.off('event', listen); }
  const { created, documents } = await gallery(c.id);
  assert.deepEqual(live, [created[0]!.event_id, documents[0]!.event_id]);
});

test('a title that holds a path is left out, and a call is named by its file first', async () => {
  const c = conversation();
  c.open({ name: 'view', title: 'Read /home/alex/shop/a.png' });
  c.open({ name: 'view', title: 'Read', input: { path: '/home/alex/shop/b.png' } });
  assert.deepEqual((await gallery(c.id)).viewed.map((entry) => [entry.name, entry.tool, entry.title]), [[null, 'view', undefined], ['b.png', 'view', 'Read']]);
});

test('an image opened again in a turn counts once, as in the thread', async () => {
  const c = conversation();
  const file = (path: string) => ({ input: { file_path: path } });
  c.open(file('C:\\shop\\a.png'));
  c.open(file('c:/SHOP/a.png'));
  c.open(file('C:\\shop\\a.png'), {}, GIF);
  c.open({ name: 'mcp__browser__take_screenshot' });
  c.open({ name: 'mcp__browser__take_screenshot' });
  assert.equal((await gallery(c.id)).viewed.length, 4, 'one file, its new version, two screenshots');
  // A message that steers the turn does not end it.
  c.endTurn({ timon_steered: true });
  c.open(file('C:\\shop\\a.png'));
  assert.equal((await gallery(c.id)).viewed.length, 4);
  c.endTurn();
  c.open(file('C:\\shop\\a.png'));
  assert.equal((await gallery(c.id)).viewed.length, 5, 'another turn');
});

test('a turn Timon replays after its provider failed is still the same one', async () => {
  const c = conversation();
  const vase = { input: { file_path: '/shop/vase.png' } };
  const failure = { cause: 'provider unreachable', provider_retries: 5, provider_max: 5, timon_retries: 0, timon_max: 3 };
  const fails = (extra: Record<string, unknown>) =>
    c.endTurn({ subtype: 'error_during_execution', is_error: true, transient_failure: failure, ...extra });
  const viewed = async () => (await gallery(c.id)).viewed.length;
  const replay = { timon_retry: { attempt: 1, max: 3, delay_ms: 10 } };
  c.open(vase);
  fails(replay);
  c.put('user', { message: { role: 'user', content: 'Resume.' }, origin: { turn_retry: 1 } });
  c.open(vase);
  assert.equal(await viewed(), 1, 'replayed: opened again in the same turn');
  // No replay left: the failure ends the turn.
  fails({});
  c.open(vase);
  assert.equal(await viewed(), 2);
  // The replay never ran: the turn ends there.
  fails(replay);
  c.put('turn_retry_abandoned', { reason: 'stopped by the user' });
  c.open(vase);
  assert.equal(await viewed(), 3);
});

test('an image the agent made then showed is only the one shown, unless showing it failed', async () => {
  const c = conversation();
  const made = { input: { file_path: '/shop/home.png' } };
  const show = (error: boolean) => {
    const id = randomUUID();
    c.use({ id, name: 'mcp__timon__chat_show_media', input: { src: '/shop/home.png' } });
    c.answer(id, 'ok', error ? { is_error: true } : {});
  };
  c.open(made, { timon_produced: true });
  show(false);
  const shown = c.keep();
  c.show(shown);
  c.endTurn();
  assert.deepEqual((await gallery(c.id)).created.map((entry) => entry.file), [shown]);
  const again = c.open(made, { timon_produced: true });
  show(true);
  assert.deepEqual((await gallery(c.id)).created.map((entry) => entry.file), [shown, `tool-images/${again.result}/0/0`]);
});

test('what the thread leaves out is not listed', async () => {
  const c = conversation();
  const sub = { parent_tool_use_id: 'task' };
  c.use({ id: 'sub' }, sub);
  c.answer('sub', [image()], {}, sub);
  c.open({ name: 'mcp__timon-computer__computer_screenshot' });
  c.answer('nobody-asked', [image()]);
  c.use({ id: 'cli' });
  c.answer('cli', [image()], {}, { isSynthetic: true });
  c.use({ id: 'bad' });
  const mixed = c.answer('bad', [
    { type: 'text', text: 'x' }, null, 'text', image(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')),
    { type: 'image' }, { type: 'image', source: { type: 'url', url: 'https://example.com/a.png' } }, image(),
  ]);
  c.show('../../timon.db');
  c.show(c.keep(), { kind: 'page' });
  const list = await gallery(c.id);
  assert.deepEqual(list.viewed.map((entry) => entry.file), [`tool-images/${mixed}/0/6`]);
  assert.deepEqual(list.created, []);
});

test('a call id used again in a later turn names the later call', async () => {
  const c = conversation();
  c.open({ id: 'item_1', input: { path: '/shop/a.png' } });
  c.endTurn();
  c.open({ id: 'item_1', input: { path: '/shop/b.png' } });
  assert.deepEqual(names((await gallery(c.id)).viewed), ['a.png', 'b.png']);
});

test('a Google image says when it ends, and leaves the list then', async () => {
  const c = conversation();
  const ends = Date.now() + DAY;
  const mark = (expiresAt: number) => ({ timon_google: { source: 'google', account: '1a2b3c4d5e6f7081', service: 'drive', expires_at: expiresAt } });
  const live = c.open({ name: 'mcp__google-drive-1a2b3c4d__read_file_content' }, mark(ends));
  c.open({ name: 'mcp__google-drive-1a2b3c4d__read_file_content' }, mark(Date.now() - 1));
  c.open({ name: 'mcp__google-drive-1a2b3c4d__read_file_content' }, { timon_google: {} });
  const { viewed } = await gallery(c.id);
  assert.deepEqual(viewed.map((entry) => [entry.file, entry.expires_at]), [[`tool-images/${live.result}/0/0`, ends]]);
  assert.deepEqual((await readMissionGallery(c.id, GALLERY_MAX, ends)).viewed, []);

  const stored = db.prepare('SELECT payload FROM events WHERE id = ?').get(live.result) as { payload: string };
  const erased = eraseGoogleResultsIn(JSON.parse(stored.payload), { reason: 'disconnected', now: Date.now() });
  db.prepare('UPDATE events SET payload = ? WHERE id = ?').run(JSON.stringify(erased!.payload), live.result);
  assert.deepEqual((await gallery(c.id)).viewed, []);

  // Stored without its mark: known by the trace of its call.
  const unmarked = c.open({ id: 'google-call', name: 'mcp__google-drive-1a2b3c4d__read_file_content' });
  db.prepare(`INSERT INTO trace_spans (id, trace_id, mission_id, seq, kind, name, status, started_at) VALUES ('google-call', ?, ?, 1, 'tool', 'mcp__google-drive-1a2b3c4d__read_file_content', 'ok', 1)`).run(c.id, c.id);
  assert.ok((await gallery(c.id)).viewed[0]!.expires_at! > Date.now());
  db.prepare('UPDATE events SET timestamp = ? WHERE id = ?').run(Date.now() - 31 * DAY, unmarked.result);
  assert.deepEqual((await gallery(c.id)).viewed, []);
});

test('the gallery opens to the readers of the conversation only', async () => {
  const c = conversation();
  c.open({ input: { file_path: '/shop/a.png' } });
  c.show(c.keep());
  c.card('Costs');
  assert.equal((await request(`/api/missions/${c.id}/gallery`)).status, 401);
  const refused = await request(`/api/missions/${c.id}/gallery`, bea);
  const absent = await request(`/api/missions/${randomUUID()}/gallery`, bea);
  assert.equal(refused.status, 404);
  assert.deepEqual(await refused.json(), await absent.json());

  dbApi.addMissionShare(c.id, beaId, alexId);
  const shared = await gallery(c.id, bea);
  assert.deepEqual(shared, await gallery(c.id));
  for (const entry of [...shared.created, ...shared.viewed]) assert.equal((await request(imageUrl(c.id, entry), bea)).status, 200);
  dbApi.removeMissionShare(c.id, beaId);
  assert.equal((await request(`/api/missions/${c.id}/gallery`, bea)).status, 404);
});

test('what an edit removes leaves the list, and comes back when the edit is undone', async () => {
  const c = conversation();
  c.open({ input: { file_path: '/shop/a.png' } });
  c.endTurn();
  const second = c.say('Another one');
  c.open({ input: { file_path: '/shop/b.png' } });
  c.show(c.keep());
  c.card('Costs');
  const before = await gallery(c.id);
  dbApi.setPendingRewind(c.id, null, dbApi.rewindMission(c.id, second));
  const cut = await gallery(c.id);
  assert.deepEqual([names(cut.viewed), cut.created, cut.documents], [['a.png'], [], []]);
  assert.notEqual(dbApi.undoRewind(c.id), null);
  assert.deepEqual(await gallery(c.id), before);
});

test('nothing is listed once its content is gone', async () => {
  const c = conversation();
  c.open({ input: { file_path: '/shop/a.png' } });
  c.show(c.keep());
  c.card('Costs');
  c.endTurn({ generated_media: [{ file: c.keep(), kind: 'image', mime: 'image/png', name: 'a.png' }] });
  dbApi.finishMission(c.id, 'completed', 0);
  purgeChatAttachments((id) => (id === c.id ? { live: false, endedAt: 1 } : { live: true, endedAt: null }), DAY);
  dbApi.purgeUiDocuments((id) => id === c.id);
  const kept = await gallery(c.id);
  assert.deepEqual([kept.created, names(kept.viewed), kept.documents], [[], ['a.png'], []]);

  assert.ok(dbApi.pruneMissionEventsBatch('events', c.id, Date.now() + DAY, false, 100, 30) > 0);
  assert.deepEqual(await gallery(c.id), { mission_id: c.id, agent_name: 'sable.main', ...EMPTY });
  purgeMissionRows(c.id);
  assert.equal((await request(`/api/missions/${c.id}/gallery`, alex)).status, 404);
});

test('past the limit the newest entries stay, and the answer says so', async () => {
  const c = conversation();
  for (let i = 0; i < 4; i++) c.open({ input: { file_path: `/shop/${i}.png` } });
  const all = await readMissionGallery(c.id, 4);
  assert.deepEqual([names(all.viewed), all.truncated], [['0.png', '1.png', '2.png', '3.png'], false]);
  const cut = await readMissionGallery(c.id, 3);
  assert.deepEqual([names(cut.viewed), cut.limit, cut.truncated], [['1.png', '2.png', '3.png'], 3, true]);
  // Several images in one result count one by one.
  c.use({ id: 'many' });
  c.answer('many', [image(), image(), image()]);
  const many = await readMissionGallery(c.id, 2);
  assert.deepEqual([many.viewed.map((entry) => entry.file.split('/').pop()), many.truncated], [['1', '2'], true]);
});

test('images the gallery leaves out do not push the others past the limit', async () => {
  const c = conversation();
  c.show(c.keep(), { caption: 'The cart' });
  c.open({ input: { file_path: '/shop/vase.png' } });
  // More than one page of rows, and as many of the same image.
  for (let i = 0; i < 45; i++) c.open({ name: 'mcp__timon-computer__computer_screenshot' });
  const again = Array.from({ length: 45 }, () => c.open({ input: { file_path: '/shop/vase.png' } }));
  const list = await readMissionGallery(c.id, 2);
  assert.deepEqual([names(list.created), names(list.viewed), list.truncated], [['The cart'], ['vase.png'], false]);
  assert.ok(list.viewed[0]!.event_id < again[0]!.call, 'the first time it was opened');
  const cut = await readMissionGallery(c.id, 1);
  assert.deepEqual([cut.created, names(cut.viewed), cut.truncated], [[], ['vase.png'], true]);
});

/** 6,000 events, 300 of them images of 300 KB each. */
test('a long conversation is listed without holding the daemon', async (t) => {
  const c = conversation();
  const heavy = PNG + 'A'.repeat(300_000);
  db.transaction(() => {
    for (let i = 0; i < 300; i++) {
      for (let j = 0; j < 8; j++) {
        c.use({ id: `t${i}-${j}`, name: 'Bash', input: { command: 'x'.repeat(500) } });
        c.answer(`t${i}-${j}`, 'y'.repeat(2000));
      }
      c.open({ input: { file_path: `/shop/${i}.png` } }, {}, `${heavy}${String(i).padStart(4, '0')}`);
      c.put('assistant', { message: { content: [{ type: 'text', text: 'Done.' }] } });
      c.endTurn();
    }
  })();
  await readMissionGallery(c.id);
  const started = performance.now();
  let longest = 0;
  let last = started;
  const ticks = setInterval(() => {
    longest = Math.max(longest, performance.now() - last);
    last = performance.now();
  }, 1);
  const list = await readMissionGallery(c.id);
  const elapsed = performance.now() - started;
  clearInterval(ticks);
  assert.equal(list.viewed.length, 300);
  t.diagnostic(`300 images of 300 KB among 6,000 events: ${Math.round(elapsed)} ms, held ${Math.round(longest)} ms at most, ${JSON.stringify(list).length} bytes`);
  // Ten times what was measured: a guard against reading it all, not a stopwatch.
  assert.ok(elapsed < 10_000, `${elapsed} ms`);
});

// Last: once attached, every read of this process covers the archive.
test('archived messages are listed with the others', async () => {
  const c = conversation();
  const old = c.open({ input: { file_path: '/shop/a.png' } });
  c.endTurn();
  c.open({ input: { file_path: '/shop/b.png' } });
  const before = await gallery(c.id);
  attachEventsArchive(join(home, 'archive-events.db'));
  db.prepare('INSERT INTO archive.events (id, mission_id, type, timestamp, payload) SELECT id, mission_id, type, timestamp, payload FROM events WHERE mission_id = ? AND id <= ?').run(c.id, old.result);
  db.prepare('DELETE FROM events WHERE mission_id = ? AND id <= ?').run(c.id, old.result);
  assert.deepEqual(await gallery(c.id), before);
});
