/**
 * `GET /api/missions/conversations` and `GET /api/missions/:id/works`: the
 * missions as a person counts them. A page is cut on the conversations, never
 * on the runs; a task, its review and its merge are one work; what waits for a
 * person is told on the head of its conversation, however deep it is and
 * wherever the conversation stands. An anonymous request is refused.
 *
 * `npm test -- src/plugins-bundled/missions/conversations.test.ts`
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createTestAccount } from '../../../tests/helpers/accounts.js';

process.env.TIMON_HOME = mkdtempSync(join(tmpdir(), 'timon-conversations-'));
await import('../../../tests/helpers/paid-license.js');
await import('../../../tests/helpers/claude-provider.js');
process.env.TIMON_RESOURCE_GUARD_ENABLED = '0';

const { createDaemonAuthMiddleware } = await import('../http/auth.js');
const { registerRoutes: registerUserRoutes } = await import('../users/routes.js');
const { registerConversationRoutes } = await import('./conversation-routes.js');
const { registerRoutes: registerMissionRoutes } = await import('./routes.js');
const { db, dbApi } = await import('../../db.js');
const { upsertAgent } = await import('../../agent.js');
const { expirePendingForMission, requestPermission } = await import('../../permissions.js');
const { cancelMissionElicitations, openElicitation } = await import('../../elicitations.js');
const { HOST_REQUEST } = await import('../../backends/types.js');
const { registerMissionGroupSource } = await import('../../mission-groups/registry.js');
const { missionsByActivitySql } = await import('../../mission-conversations.js');
// Installs what tells the project of a mission from its agent.
await import('../../users/agent-access.js');
const { hashPassword } = await import('../../users/password.js');
const { SESSION_COOKIE } = await import('../../users/session.js');
type TaskType = import('../../db.js').TaskType;
type TaskStatus = import('../../db.js').TaskStatus;

const app = express();
app.use(createDaemonAuthMiddleware({ token: 'witness-daemon-token', required: true }));
app.use(express.json());
registerUserRoutes(app, { setupPolicy: 'free' });
registerConversationRoutes(app);
registerMissionRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.close(); });

for (const slug of ['shop', 'blog']) dbApi.upsertProject(slug, { name: slug });
for (const [name, project, role] of [
  ['shop.main', 'shop', 'orchestrator'], ['shop.coder', 'shop', 'coder'], ['blog.coder', 'blog', 'coder'], ['blog.main', 'blog', 'orchestrator'],
] as const) {
  upsertAgent({ name, system_prompt: 'Test agent.', config: {
    cwd: process.env.TIMON_HOME, skills: [], mcp_servers: [], memory_scope: 'NONE', role, project,
  } });
}

async function account(email: string, isSuperadmin: boolean): Promise<{ id: string; cookie: string }> {
  const { id } = createTestAccount(dbApi, { email, name: email, passwordHash: await hashPassword('a-secret'), isSuperadmin });
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'a-secret' }),
  });
  assert.equal(res.status, 200);
  const cookie = new RegExp(`${SESSION_COOKIE}=([^;]+)`).exec(res.headers.getSetCookie().join(','))![1]!;
  return { id, cookie: `${SESSION_COOKIE}=${cookie}` };
}
const nora = await account('nora@example.com', true);
const basile = await account('basile@example.com', false);

type Wait = { mission_id: string | null; task_id: string | null; kind: string; since: number; action_id: string | null };
type Conversation = {
  id: string; title: string | null; project: string | null; archived: boolean; pinned: boolean; origin: string;
  conversation: {
    last_activity_at: number; state: string; work_projects: string[]; waiting: Wait[];
    works: { total: number; waiting: number; working: number; failed: number };
  };
};
type Page = {
  conversations: Conversation[]; has_more: boolean; next_cursor: string | null;
  waiting_conversations?: Conversation[]; pinned_conversations?: Conversation[];
};
type Work = {
  id: string; kind: string; title: string | null; project: string | null; state: string; waiting: Wait[]; last_activity_at: number;
  step: { type: string; iteration: number } | null; mission: { id: string } | null; missions: { id: string; task_type: string | null }[];
};
type Works = { works: Work[]; total: number; has_more: boolean; next_cursor: string | null };

async function get<T>(path: string, cookie: string | null = nora.cookie): Promise<{ status: number; json: T }> {
  const res = await fetch(`${base}${path}`, { headers: cookie ? { cookie } : {} });
  return { status: res.status, json: await res.json() as T };
}
const list = async (query = '', cookie?: string): Promise<Page> => {
  const r = await get<Page>(`/api/missions/conversations${query}`, cookie);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json;
};
const worksOf = async (id: string, query = ''): Promise<Works> => {
  const r = await get<Works>(`/api/missions/${id}/works${query}`);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json;
};

type Made = { agent?: string; parent?: string; at: number; title?: string; task?: string; status?: string; channel?: string; owner?: string };
/** A mission that last moved at `at`. */
function mission({ agent = 'shop.main', parent, at, title, task, status = 'terminated', channel = 'web', owner = nora.id }: Made): string {
  const id = randomUUID();
  dbApi.createMission(id, agent, 'brief', { channel }, owner);
  if (title) dbApi.setMissionTitle(id, title);
  db.prepare('UPDATE missions SET started_at = ?, parent_mission_id = ?, task_id = ?, status = ? WHERE id = ?').run(at, parent ?? null, task ?? null, status, id);
  db.prepare('UPDATE mission_stats SET last_event_at = ? WHERE mission_id = ?').run(at, id);
  if (task) db.prepare('UPDATE tasks SET mission_id = ? WHERE id = ?').run(id, task);
  return id;
}
function task(title: string, type: TaskType, status: TaskStatus, follows?: string): string {
  const id = randomUUID();
  dbApi.createTask(id, title, 'shop.coder', { type, project: 'shop', parentTaskId: follows ?? null, ownerUserId: nora.id });
  db.prepare('UPDATE tasks SET status = ? WHERE id = ?').run(status, id);
  return id;
}
/**
 * Runs `body` while a card only a person can answer waits in each mission. The
 * card is an event, which would bring its conversation to the top: the missions
 * keep the place they had, as they would once newer ones moved.
 */
async function whileAsking(missions: string[], body: () => Promise<void>): Promise<void> {
  const moved = missions.map((id) => [id, db.prepare('SELECT last_event_at FROM mission_stats WHERE mission_id = ?').pluck().get(id)] as const);
  const keepPlace = (): void => { for (const [id, at] of moved) db.prepare('UPDATE mission_stats SET last_event_at = ? WHERE mission_id = ?').run(at, id); };
  const last = db.prepare('SELECT COALESCE(MAX(id), 0) FROM events').pluck().get();
  for (const id of missions) {
    void requestPermission({ mission_id: id, agent: 'shop.coder', tool_name: 'Bash', input: { command: 'ls' }, tool_use_id: randomUUID() });
  }
  // A card writes a second event once its deadline is settled, off this tick.
  const written = db.prepare(`SELECT COUNT(DISTINCT mission_id) FROM events WHERE type = 'permission_timeout_adapted' AND id > ?`).pluck();
  while (written.get(last) !== missions.length) await new Promise((resolve) => setTimeout(resolve, 5));
  keepPlace();
  try {
    await body();
  } finally {
    for (const id of missions) expirePendingForMission(id);
    keepPlace();
  }
}

// A conversation with one of everything, whose own last message is old.
const launch = mission({ at: 1_000, title: 'Launch the new shop' });
const cart = task('Keep the cart after sign-in', 'code', 'DONE');
const cartReview = task('review: cart', 'review', 'DONE', cart);
const cartMerge = task('merge: cart', 'merge', 'IN_PROGRESS', cartReview);
const cartCode = mission({ agent: 'shop.coder', parent: launch, at: 2_000, task: cart, channel: 'dispatcher', status: 'failed' });
mission({ agent: 'shop.coder', parent: launch, at: 2_500, task: cartReview, channel: 'dispatcher' });
const cartMerging = mission({ agent: 'shop.coder', parent: launch, at: 9_000, task: cartMerge, channel: 'dispatcher' });
const shipping = task('Shipping costs', 'code', 'DONE');
mission({ agent: 'shop.coder', parent: launch, at: 3_000, task: shipping, channel: 'dispatcher' });
const page = task('Landing page', 'code', 'BLOCKED');
mission({ agent: 'shop.coder', parent: launch, at: 3_100, task: page, channel: 'dispatcher' });
// The same agent woken to read a result, which then delegates to another project.
const woken = mission({ parent: launch, at: 4_000, channel: 'wake' });
const article = mission({ agent: 'blog.coder', parent: woken, at: 4_500, title: 'Launch article', channel: 'agent' });
const articleHelp = mission({ agent: 'blog.main', parent: article, at: 4_600, channel: 'agent' });
// Newer conversations, one run each.
const plain = Array.from({ length: 5 }, (_, i) => mission({ at: 10_000 + i, title: `Plain ${i}` }));

test('an anonymous request is refused on both routes', async () => {
  for (const path of ['/api/missions/conversations', `/api/missions/${launch}/works`]) {
    const r = await get(path, null);
    assert.equal(r.status, 401, path);
    assert.ok(!JSON.stringify(r.json).includes('Launch'));
  }
});

test('a bad query is a 400, an unknown mission a 404', async () => {
  for (const bad of ['limit=0', 'limit=101', 'before=x', 'origin=nobody', 'archived=maybe']) {
    assert.equal((await get(`/api/missions/conversations?${bad}`)).status, 400, bad);
  }
  for (const bad of ['limit=201', 'before=soon,1,x']) assert.equal((await get(`/api/missions/${launch}/works?${bad}`)).status, 400, bad);
  assert.equal((await get(`/api/missions/${randomUUID()}/works`)).status, 404);
});

test('a page is cut on the conversations, and the next one goes on where it stopped', async () => {
  const seen: string[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 10; i += 1) {
    const body: Page = await list(`?limit=2${cursor ? `&before=${cursor}` : ''}`);
    assert.ok(body.conversations.length <= 2);
    seen.push(...body.conversations.map((c) => c.id));
    assert.equal('waiting_conversations' in body, !cursor, 'only the first page brings them');
    cursor = body.next_cursor;
    assert.equal(body.has_more, cursor !== null);
    if (!cursor) break;
  }
  assert.deepEqual(seen, [...plain].reverse().concat(launch));
});

test('the head carries the latest movement of its group, its works counted by what became of them', async () => {
  const head = (await list()).conversations.find((c) => c.id === launch)!;
  assert.equal(head.title, 'Launch the new shop');
  assert.equal(head.project, 'shop');
  assert.equal(head.conversation.last_activity_at, 9_000, 'its merge moved last, not the conversation itself');
  assert.equal(head.conversation.state, 'idle');
  // Cart (three tasks), shipping, page, article (two missions). Neither the wake nor a follow-up is a work.
  assert.deepEqual(head.conversation.works, { total: 4, waiting: 0, working: 1, failed: 1 });
  assert.deepEqual(head.conversation.work_projects, ['blog', 'shop']);
  assert.deepEqual(head.conversation.waiting, []);
});

test('a task and its follow-ups are one work, named after the task, each with its project', async () => {
  const body = await worksOf(launch);
  assert.equal(body.total, 4);
  assert.deepEqual(body.works.map((w) => [w.title, w.state, w.project]), [
    ['Keep the cart after sign-in', 'working', 'shop'],
    ['Landing page', 'failed', 'shop'],
    ['Launch article', 'done', 'blog'],
    ['Shipping costs', 'done', 'shop'],
  ]);
  const [cartWork, , articleWork] = body.works;
  assert.equal(cartWork!.id, cart);
  assert.deepEqual(cartWork!.missions.map((m) => m.task_type), ['code', 'review', 'merge'], 'a first run that failed does not fail the work');
  assert.equal(cartWork!.missions[0]!.id, cartCode);
  assert.equal(cartWork!.mission!.id, cartMerging, 'the latest run is the one to open');
  assert.equal(cartWork!.step!.type, 'merge');
  assert.deepEqual(articleWork!.missions.map((m) => m.id), [article, articleHelp], 'what a delegation delegates stays its work');
});

test('the works are paged in their own order', async () => {
  const first = await worksOf(launch, '?limit=3');
  assert.equal(first.has_more, true);
  const rest = await worksOf(launch, `?limit=3&before=${first.next_cursor}`);
  assert.deepEqual(rest.works.map((w) => w.title), ['Shipping costs']);
  assert.deepEqual([rest.has_more, rest.next_cursor, rest.total], [false, null, 4]);
});

test('what waits for a person is told on the head, however deep it is', async () => {
  await whileAsking([articleHelp, woken], async () => {
    const head = (await list()).conversations.find((c) => c.id === launch)!;
    assert.deepEqual(head.conversation.waiting.map((w) => [w.mission_id, w.kind]).sort(), [[articleHelp, 'permission'], [woken, 'permission']].sort());
    assert.ok(head.conversation.waiting.every((w) => w.action_id && w.since > 0));
    assert.equal(head.conversation.works.waiting, 1);
    assert.equal(head.conversation.state, 'waiting', 'the conversation carried on in the woken mission');
    const [work] = (await worksOf(launch)).works;
    assert.deepEqual([work!.title, work!.state, work!.mission!.id], ['Launch article', 'waiting', articleHelp], 'it comes first, on the mission that asks');
  });
});

test('a conversation that waits comes with the first page wherever it stands, even archived, and once', async () => {
  await whileAsking([articleHelp], async () => {
    const top = await list('?limit=2');
    assert.ok(!top.conversations.some((c) => c.id === launch));
    assert.deepEqual(top.waiting_conversations!.map((c) => c.id), [launch]);
    dbApi.setMissionPinned(nora.id, launch, true);
    const pinned = await list('?limit=2');
    assert.deepEqual([pinned.waiting_conversations!.length, pinned.pinned_conversations!.length], [1, 0]);
    assert.deepEqual((await list()).waiting_conversations, [], 'already on the page');
    dbApi.setMissionArchived(nora.id, launch, true);
    const archived = await list();
    assert.deepEqual(archived.waiting_conversations!.map((c) => [c.id, c.archived]), [[launch, true]]);
  });
  dbApi.setMissionArchived(nora.id, launch, false);
});

test('a person\'s approval of a step waits too, under the work it stops', async () => {
  db.prepare(`INSERT INTO chain_approvals (id, root_task_id, task_id, step_id, iteration, status, requested_at) VALUES (?, ?, ?, 's', 1, 'pending', 5)`)
    .run(randomUUID(), shipping, shipping);
  try {
    const top = await list('?limit=1');
    assert.deepEqual(top.waiting_conversations!.map((c) => c.id), [launch]);
    assert.deepEqual(top.waiting_conversations![0]!.conversation.waiting.map((w) => [w.kind, w.task_id, w.since]), [['approval', shipping, 5]]);
    assert.equal((await worksOf(launch)).works[0]!.title, 'Shipping costs');
  } finally {
    db.prepare('DELETE FROM chain_approvals').run();
  }
});

test('the archive and the pins are the person\'s, read on the head', async () => {
  const target = plain[0]!;
  dbApi.setMissionPinned(nora.id, target, true);
  assert.deepEqual((await list('?limit=1')).pinned_conversations!.map((c) => c.id), [target]);
  dbApi.setMissionArchived(nora.id, target, true);
  assert.ok(!(await list()).conversations.some((c) => c.id === target));
  const only = await list('?archived=only');
  assert.deepEqual(only.conversations.map((c) => c.id), [target]);
  assert.equal('waiting_conversations' in only, false);
  assert.ok((await list('?archived=include')).conversations.some((c) => c.id === target));
  dbApi.setMissionArchived(nora.id, target, false);
});

test('a project lists the conversations that work in it, whoever heads them, whole', async () => {
  const blog = await list('?project=blog');
  assert.deepEqual(blog.conversations.map((c) => [c.id, c.project]), [[launch, 'shop']]);
  assert.equal(blog.conversations[0]!.conversation.works.total, 4);
  assert.deepEqual((await list('?agent=blog.main')).conversations.map((c) => c.id), [launch]);
  assert.deepEqual((await list('?agent=nobody')).conversations, []);
});

test('the origin is the head\'s: a routine\'s work is told apart from a conversation', async () => {
  const nightly = task('Nightly check', 'chore', 'DONE');
  dbApi.setTaskRoutine(nightly, randomUUID());
  const run = mission({ agent: 'shop.coder', at: 500, task: nightly, channel: 'dispatcher' });
  const review = task('review: nightly', 'review', 'DONE', nightly);
  mission({ agent: 'shop.coder', parent: run, at: 600, task: review, channel: 'dispatcher' });
  const routines = await list('?origin=routine');
  assert.deepEqual(routines.conversations.map((c) => c.id), [run]);
  assert.equal(routines.conversations[0]!.conversation.works.total, 0, 'the review of its own task is not a work it started');
  assert.equal(routines.conversations[0]!.conversation.last_activity_at, 600);
  assert.ok(!(await list('?origin=user')).conversations.some((c) => c.id === run));
});

test('a conversation whose process died at rest did not fail, one cut in the middle of a turn did', async () => {
  const died = (at: number, events: [string, object][]): string => {
    const id = mission({ agent: 'blog.main', at, status: 'failed' });
    for (const [type, payload] of events) dbApi.insertEvent(id, type, payload);
    db.prepare(`UPDATE missions SET interrupted_reason = 'crash' WHERE id = ?`).run(id);
    db.prepare('UPDATE mission_stats SET last_event_at = ? WHERE mission_id = ?').run(at, id);
    return id;
  };
  const made = [
    died(25_000, [['user', {}], ['result', { subtype: 'success', is_error: false }]]),
    died(25_001, [['user', {}], ['result', { subtype: 'success', is_error: false }], ['user', {}]]),
    died(25_002, [['user', {}], ['result', { subtype: 'error_during_execution', is_error: true }]]),
  ];
  const states = new Map((await list()).conversations.map((c) => [c.id, c.conversation.state]));
  assert.deepEqual(made.map((id) => states.get(id)), ['idle', 'failed', 'failed']);
});

test('an account reads its own missions only: a parent it may not read does not exist for it', async () => {
  const mine = mission({ agent: 'shop.coder', parent: launch, at: 20_000, title: 'Mine', owner: basile.id });
  const body = await list('', basile.cookie);
  assert.deepEqual(body.conversations.map((c) => c.id), [mine], 'it heads its own conversation');
  assert.deepEqual(body.conversations[0]!.conversation.works, { total: 0, waiting: 0, working: 0, failed: 0 });
  await whileAsking([articleHelp], async () => {
    assert.deepEqual((await list('?limit=1', basile.cookie)).waiting_conversations, [], 'nor does it learn what waits elsewhere');
  });
  assert.equal((await get(`/api/missions/${launch}/works`, basile.cookie)).status, 404);
  db.prepare('DELETE FROM missions WHERE id = ?').run(mine);
});

/** A follow-up made by hand: it names what it waits for in its deps alone. */
function waitsFor(title: string, type: TaskType, deps: string[]): string {
  const id = task(title, type, 'PENDING');
  db.prepare('UPDATE tasks SET deps = ? WHERE id = ?').run(JSON.stringify(deps), id);
  return id;
}
const stateByTitle = async (head: string): Promise<Record<string, string>> =>
  Object.fromEntries((await worksOf(head)).works.map((w) => [w.title, w.state]));

test('the one merge of a group hides neither the failure nor the end of the first code task', async () => {
  const head = mission({ agent: 'blog.main', at: 26_000 });
  const code = (title: string, status: TaskStatus, at: number): string => {
    const id = task(title, 'code', status);
    mission({ agent: 'shop.coder', parent: head, at, task: id, channel: 'dispatcher' });
    return id;
  };
  const first = code('First', 'BLOCKED', 26_001);
  const second = code('Second', 'IN_PROGRESS', 26_002);
  const merge = waitsFor('Merge the group', 'merge', [first, second]);
  const counts = async () => (await list()).conversations.find((c) => c.id === head)!.conversation.works;
  assert.deepEqual(await stateByTitle(head), { First: 'failed', Second: 'working' });
  assert.deepEqual(await counts(), { total: 2, waiting: 0, working: 1, failed: 1 });

  db.prepare(`UPDATE tasks SET status = 'DONE' WHERE id = ?`).run(first);
  assert.deepEqual(await stateByTitle(head), { First: 'done', Second: 'working' });

  db.prepare(`UPDATE tasks SET status = 'DONE' WHERE id = ?`).run(second);
  db.prepare(`UPDATE tasks SET status = 'IN_PROGRESS' WHERE id = ?`).run(merge);
  mission({ agent: 'shop.coder', parent: head, at: 26_003, task: merge, channel: 'dispatcher' });
  assert.deepEqual(await stateByTitle(head), { First: 'done', Second: 'done', 'Merge the group': 'working' }, 'once it runs, it is a work of its own');
});

test('a follow-up waiting behind a blocked task does not make its work look busy', async () => {
  const head = mission({ agent: 'blog.main', at: 27_000 });
  const code = task('Alone', 'code', 'BLOCKED');
  mission({ agent: 'shop.coder', parent: head, at: 27_001, task: code, channel: 'dispatcher' });
  waitsFor('review: alone', 'review', [code]);
  assert.deepEqual(await stateByTitle(head), { Alone: 'failed' });
  db.prepare(`UPDATE tasks SET status = 'DONE' WHERE id = ?`).run(code);
  assert.deepEqual(await stateByTitle(head), { Alone: 'working' }, 'its review is next');
});

test('a chain of wakes twenty deep, and a cycle, each make one conversation', async () => {
  const top = mission({ agent: 'blog.main', at: 30_000, title: 'Deep' });
  let parent = top;
  for (let i = 1; i <= 20; i += 1) parent = mission({ agent: i % 2 ? 'blog.coder' : 'blog.main', parent, at: 30_000 + i, channel: 'wake' });
  const a = mission({ agent: 'blog.main', at: 31_000 });
  const b = mission({ agent: 'blog.main', parent: a, at: 31_001 });
  db.prepare('UPDATE missions SET parent_mission_id = ? WHERE id = ?').run(b, a);
  const body = await list('?limit=2');
  assert.deepEqual(body.conversations.map((c) => c.id), [[a, b].sort()[0], top]);
  assert.equal(body.conversations[1]!.conversation.last_activity_at, 30_020);
  await whileAsking([parent], async () => {
    assert.equal((await list('?limit=2')).conversations[1]!.conversation.waiting[0]!.mission_id, parent);
  });
});

test('the card to open is the one the wait describes, none when an MCP server asked first', async () => {
  const head = mission({ agent: 'blog.main', at: 42_000, channel: 'agent' });
  const asked = openElicitation({
    missionId: head, agent: 'blog.main', unattended: false, answer: () => {},
    request: {
      type: HOST_REQUEST, kind: 'elicitation', requestId: 'r1', serverName: 'files', message: 'Which folder?', mode: 'form',
      requestedSchema: { type: 'object', properties: { folder: { type: 'string' } } },
    },
  });
  assert.equal(asked.status, 'pending');
  // The two cards are told apart by the time they were raised.
  await new Promise((resolve) => setTimeout(resolve, 5));
  try {
    await whileAsking([head], async () => {
      const [wait] = (await list()).conversations.find((c) => c.id === head)!.conversation.waiting;
      assert.deepEqual([wait!.kind, wait!.action_id], ['question', null]);
    });
  } finally {
    cancelMissionElicitations(head, 'mission_end');
  }
});

test('the walk is led by the activity index, never by a sort of every mission', () => {
  const plan = (db.prepare(`EXPLAIN QUERY PLAN ${missionsByActivitySql('1=1')}`).all() as { detail: string }[]).map((p) => p.detail);
  assert.ok(plan.some((d) => /SEARCH st USING .*idx_mission_stats_activity/.test(d)), plan.join('\n'));
  assert.ok(!plan.some((d) => /SCAN (m|missions)\b/.test(d)), plan.join('\n'));
});

type GroupWorks = { conversations: Conversation[]; works: (Work & { conversation_id: string; conversation_title: string | null })[]; truncated: boolean };

test('a group gives its own conversations whole, and the works of it that another conversation started', async () => {
  const own = mission({ at: 500, title: 'Choose a payment provider' });
  const archived = mission({ at: 400, title: 'Compare carriers' });
  const helper = mission({ agent: 'blog.coder', parent: archived, at: 410, channel: 'agent' });
  dbApi.setMissionArchived(nora.id, archived, true);
  const read = (group: string, cookie?: string | null) => get<GroupWorks>(`/api/missions/groups/works?group=${group}`, cookie);
  const source = registerMissionGroupSource('goals', { read: () => [
    { id: 'shop', title: 'Shop', work: [{ kind: 'task', ref: cart }, { kind: 'mission', ref: own }, { kind: 'mission', ref: archived }] },
    { id: 'empty', title: 'Empty', work: [] },
  ] });
  try {
    const { status, json } = await read('goals:shop');
    assert.equal(status, 200, JSON.stringify(json));
    assert.deepEqual(json.conversations.map((c) => c.id), [own], 'an archived conversation stays out of it');
    assert.equal(json.conversations[0]!.conversation.works.total, 0);
    assert.deepEqual(json.works.map((w) => [w.title, w.state, w.mission!.id, w.missions.length, w.conversation_id, w.conversation_title]),
      [['Keep the cart after sign-in', 'working', cartMerging, 3, launch, 'Launch the new shop']],
      'a task and its follow-ups are one row, the other works of the conversation are not in it');
    assert.equal(json.truncated, false);
    // A card of a conversation a person leads has no deadline, so no second event: its helper asks.
    await whileAsking([helper], async () => {
      assert.deepEqual((await read('goals:shop')).json.conversations.map((c) => c.id).sort(), [own, archived].sort(), 'one that waits is never hidden');
    });

    assert.deepEqual((await read('goals:empty')).json, { conversations: [], works: [], truncated: false });
    assert.equal((await read('goals:gone')).status, 404);
    assert.equal((await read('goals')).status, 400);
    assert.equal((await read('goals:shop', null)).status, 401);
    const other = await read('goals:shop', basile.cookie);
    assert.equal(other.status, 404, 'an account that may not use the plugin has none of its groups');
  } finally {
    source.dispose();
  }
});
