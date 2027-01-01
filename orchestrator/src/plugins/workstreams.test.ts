/** The workstreams of the distributed Jobs package, through the host's HTTP router. */
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { Context } from '@deepseek-ai/cordis';
import { createTestAccount, grantTestPermissions } from '../../tests/helpers/accounts.js';
import { bus, type BusEvent } from '../bus.js';
import { db, dbApi } from '../db.js';
import { createHttpPlugin } from '../kernel/http-service.js';
import { createBodyParser } from '../kernel/body-parser.js';
import { mcpRelayLaunchTarget } from '../mcp-relay.js';
import { createMcpRelayMiddleware } from '../mcp-relay-server.js';
import { PLUGINS_DIR } from '../paths.js';
import { issueMissionApiToken } from '../users/api-tokens.js';
import { expirePendingForMission, requestPermission } from '../permissions.js';
import { resolveMasterKey } from '../secrets/key.js';
import type { RequestAuth } from '../users/identity.js';
import { daemonHost } from './context.js';
import { PluginLoader } from './loader.js';
import { resolveBuiltins } from './builtin.js';

resolveMasterKey({ keyring: null });

function account(name: string, reads = ['missions:read', 'kanban:read']) {
  const user = createTestAccount(dbApi, { email: name + '@example.test', name, passwordHash: 'unused' });
  grantTestPermissions(dbApi, user.id, ['plugin:jobs', ...reads]);
  return user.id;
}
const ada = account('ada');
const bob = account('bob');
const limited = account('limited', ['missions:read']);

function mission(title: string, owner = ada) {
  const id = randomUUID();
  dbApi.createMission(id, 'pilot', 'Private prompt', undefined, owner);
  db.prepare('UPDATE missions SET title = ? WHERE id = ?').run(title, id);
  return id;
}
function task(title: string, creatorMissionId?: string, owner = ada) {
  const id = randomUUID();
  dbApi.createTask(id, title, 'coder', { ownerUserId: owner, project: 'web', creatorMissionId });
  return id;
}

const root = new Context();
const app = express();
app.use(createMcpRelayMiddleware({ attached: () => true }));
app.use((req, _res, next) => {
  const user = dbApi.getUserById(String(req.headers['x-test-user'] ?? ''));
  const missionId = req.headers['x-test-mission'];
  if (user) {
    req.auth = (typeof missionId === 'string'
      ? { kind: 'api-token', user, isSuperadmin: false, missionId } : { kind: 'session', user, isSuperadmin: false }) as RequestAuth;
  }
  next();
});
app.use(createBodyParser());
await root.plugin(createHttpPlugin(app));
// Left by a version that warned over a number of active workstreams.
daemonHost(root).kv.set('jobs', '@settings/activeLimit', '1');
const loader = new PluginLoader(root, {
  dir: PLUGINS_DIR, host: daemonHost(root), publicKeys: [],
  builtins: () => resolveBuiltins({ release: null }).filter(b => b.pkg === '@timon-ai/plugin-jobs'),
  plugins: () => ({ jobs: true }),
});
const [record] = await loader.update();
assert.equal(record?.state, 'active', record?.reason ?? undefined);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const port = (server.address() as AddressInfo).port;
const base = `http://127.0.0.1:${port}/api/plugins/jobs/workstreams`;
test.after(async () => {
  await new Promise(resolve => server.close(resolve));
  await loader.dispose();
  await root.fiber.dispose();
});

type Caller = { user?: string | null; mission?: string };
function request(path: string, body?: unknown, { user = ada, mission: missionId }: Caller = {}) {
  return fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'content-type': 'application/json',
      ...(user ? { 'x-test-user': user } : {}), ...(missionId ? { 'x-test-mission': missionId } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
type Detail = {
  id: string; title: string; state: string; rank: number; closedAt: number | null; deliveryNote: string | null;
  progress: { percent: number; validated: number; total: number; readyMilestoneIds: string[] };
  activity: {
    state: string; running: { tasks: number; missions: number }; lastMovementAt: number | null;
    runningWork: { source: string; title: string; agent: string; missionId: string | null; live: boolean }[];
    waitingFor: { kind: string; at: number }[]; blockers: { reason: string | null }[];
  };
  milestones: { id: string; title: string; validatedAt: number | null; proof: string | null }[];
  work: { title: string; state: string; link: { milestoneId: string | null } }[];
};
type Saved = { workstream: Detail };
type Overview = { workstreams: Detail[]; active: { count: number }; unlinked: { id: string }[] };
async function ok<T>(answer: Promise<Response>): Promise<T> {
  const res = await answer;
  assert.equal(res.status, 200, await res.clone().text());
  return await res.json() as T;
}
async function refused(answer: Promise<Response>, status: number, code: string) {
  const res = await answer;
  assert.equal(res.status, status);
  assert.equal((await res.json() as { code: string }).code, code);
}
const create = async (input: object = {}, caller?: Caller) =>
  (await ok<Saved>(request('', { title: 'Ship', doneWhen: 'It is online', ...input }, caller))).workstream;

const endpoint = base.replace(/workstreams$/, 'mcp/workstreams');
function callTool(name: string, args: object, caller: Caller = {}) {
  const { user = ada, mission: missionId } = caller;
  return fetch(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(user ? { 'x-test-user': user } : {}), ...(missionId ? { 'x-test-mission': missionId } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
}
async function tool(name: string, args: object, caller?: Caller) {
  const { result } = await ok<{ result: { isError: boolean; content: { text: string }[] } }>(callTool(name, args, caller));
  return { isError: result.isError, text: result.content[0]!.text };
}
type Closed = Detail & { closedBy: { agent: string; missionId: string; request: string | null } | null };

test('an agent closes a workstream the person asked to close, and it can be reopened', async () => {
  const agent = { mission: mission('Pilot') };
  const { id } = await create({ state: 'active', milestones: [{ title: 'Open one' }], delivery: 'Online' }, agent);
  const answer = await tool('workstream_close', { id, request: '  close it, we are done  ' }, agent);
  assert.equal(answer.isError, false, answer.text);
  const closed = JSON.parse(answer.text) as Closed;
  assert.equal(closed.state, 'delivered');
  assert.equal(closed.deliveryNote, 'Online');
  assert.ok(closed.closedAt);
  assert.deepEqual(closed.closedBy, { agent: 'pilot', missionId: agent.mission, request: 'close it, we are done' });
  assert.deepEqual((await ok<Closed>(request('/' + id))).closedBy, closed.closedBy);
  assert.match((await tool('workstream_close', { id, request: 'again' }, agent)).text, /already delivered/);
  // Changing it takes reopening it.
  await refused(request('', { id, title: 'Renamed' }, agent), 409, 'conflict');
  const reopened = (await ok<Saved>(request('', { id, state: 'active' }, agent))).workstream as Closed;
  assert.deepEqual([reopened.state, reopened.closedAt, reopened.closedBy, reopened.deliveryNote], ['active', null, null, null]);
});

test('without a request, only proven milestones let an agent close', async () => {
  const agent = { mission: mission('Pilot') };
  const bare = await create({}, agent);
  assert.equal((await tool('workstream_close', { id: bare.id }, agent)).isError, true);
  const { id, milestones } = await create({ milestones: [{ title: 'Data', proof: 'Merged' }, { title: 'Docs' }] }, agent);
  assert.match((await tool('workstream_close', { id }, agent)).text, /Not every milestone/);
  assert.equal((await ok<Detail>(request('/' + id))).state, 'queued');
  await ok(request('', { id, milestones: [{ id: milestones[1]!.id, proof: 'Published' }] }, agent));
  const closed = JSON.parse((await tool('workstream_close', { id, delivery: 'Both live' }, agent)).text) as Closed;
  assert.deepEqual([closed.state, closed.deliveryNote, closed.closedBy?.request], ['delivered', 'Both live', null]);
});

test('a delivery a person confirmed records no agent and stays theirs', async () => {
  const agent = { mission: mission('Pilot') };
  const { id } = await create({ delivery: 'Online' }, agent);
  const delivered = await ok<Closed>(request(`/${id}/delivery`, { confirm: true }));
  assert.equal(delivered.closedBy, null);
  await refused(request('', { id, state: 'active' }, agent), 403, 'forbidden');
  assert.equal((await tool('workstream_close', { id, request: 'close it' }, agent)).isError, true);
});

test('closing takes a mission of the owner with access to missions and tasks', async () => {
  const { id } = await create();
  const args = { id, request: 'close it' };
  assert.equal((await callTool('workstream_close', args, { user: null })).status, 401);
  assert.equal((await callTool('workstream_close', args, { user: limited, mission: mission('Limited', limited) })).status, 403);
  assert.match((await tool('workstream_close', args, { user: bob, mission: mission('Other', bob) })).text, /not found/);
  // A person confirms on screen, and no one closes under a conversation of someone else.
  assert.match((await tool('workstream_close', args)).text, /agent's mission/);
  assert.match((await tool('workstream_close', args, { mission: mission('Hidden', bob) })).text, /agent's mission/);
  // Who closed comes from the token, never from the agent.
  assert.match((await tool('workstream_close', { ...args, missionId: 'x' }, { mission: mission('Pilot') })).text, /Unknown field/);
  assert.equal((await ok<Detail>(request('/' + id))).state, 'queued');
});

test('through the MCP relay, the mission recorded is the one of the token', async () => {
  const { id } = await create();
  const caller = mission('Pilot');
  dbApi.openMissionTurn(caller);
  issueMissionApiToken(caller);
  const relay = mcpRelayLaunchTarget({ id: 'timon-workstreams', url: 'plugin:' + JSON.stringify(['jobs', '/mcp/workstreams']) },
    { agent: 'pilot', missionId: caller }, { port });
  assert.ok(relay);
  const res = await fetch(relay.url, {
    method: 'POST',
    headers: { ...relay.headers, 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'workstream_close', arguments: { id, request: 'close it' } } }),
  });
  assert.equal(res.status, 200);
  const { result } = await res.json() as { result: { isError: boolean; content: { text: string }[] } };
  assert.equal(result.isError, false, result.content[0]?.text);
  assert.deepEqual((await ok<Closed>(request('/' + id))).closedBy, { agent: 'pilot', missionId: caller, request: 'close it' });
});

test('every route refuses anonymous and underprivileged requests', async () => {
  const { id } = await create();
  for (const [path, body] of [
    ['', undefined], ['/' + id, undefined], ['', { id, title: 'Taken' }],
    ['/links', { workstreamId: id, kind: 'pull_request', ref: 'https://example.test/1' }], [`/${id}/delivery`, { confirm: true }],
  ] as const) {
    assert.equal((await request(path, body, { user: null })).status, 401);
    assert.equal((await request(path, body, { user: limited })).status, 403);
  }
});

test('another account neither reads nor writes a workstream', async () => {
  const { id } = await create({ delivery: 'Online' });
  for (const [path, body] of [
    ['/' + id, undefined], ['', { id, title: 'Taken' }],
    ['/links', { workstreamId: id, kind: 'pull_request', ref: 'https://example.test/1' }], [`/${id}/delivery`, { confirm: true }],
  ] as const) await refused(request(path, body, { user: bob }), 404, 'not_found');
  assert.deepEqual((await ok<Overview>(request('', undefined, { user: bob }))).workstreams, []);
  assert.equal((await ok<Detail>(request('/' + id))).title, 'Ship');
});

test('an agent proposes a delivery, only a person confirms it', async () => {
  const agent = { mission: mission('Pilot') };
  const { id } = await create({ state: 'active' }, agent);
  await refused(request(`/${id}/delivery`, { confirm: true }), 409, 'conflict');
  await refused(request('', { id, state: 'delivered' }, agent), 400, 'invalid');
  assert.equal((await ok<Saved>(request('', { id, delivery: 'Online' }, agent))).workstream.state, 'active');
  await refused(request(`/${id}/delivery`, { confirm: true }, agent), 403, 'forbidden');
  const delivered = await ok<Detail>(request(`/${id}/delivery`, { confirm: true }));
  assert.equal(delivered.state, 'delivered');
  assert.equal(delivered.deliveryNote, 'Online');
  assert.ok(delivered.closedAt);
  await refused(request('', { id, state: 'active' }, agent), 403, 'forbidden');
  const reopened = (await ok<Saved>(request('', { id, state: 'active' }))).workstream;
  assert.deepEqual([reopened.closedAt, reopened.deliveryNote], [null, null]);
});

test('milestones count by weight, and a proof validates them', async () => {
  const made = await create({ milestones: [{ title: 'Data', weight: 3 }, { title: 'Screen' }, { title: 'Docs', weight: 2 }] });
  const [data, screen] = made.milestones;
  assert.deepEqual(made.milestones.map(m => m.title), ['Data', 'Screen', 'Docs']);
  assert.deepEqual(made.progress, { percent: 0, validated: 0, total: 3, readyMilestoneIds: [] });
  const half = (await ok<Saved>(request('', { id: made.id, milestones: [{ id: data!.id, proof: 'Merged' }] }))).workstream;
  assert.deepEqual([half.progress.percent, half.progress.validated, half.progress.total], [50, 1, 3]);
  const undone = (await ok<Saved>(request('', { id: made.id, milestones: [{ id: data!.id, proof: null }, { id: screen!.id, remove: true }] }))).workstream;
  assert.equal(undone.milestones[0]!.validatedAt, null);
  assert.deepEqual([undone.progress.percent, undone.progress.total], [0, 2]);
  const other = await create();
  await refused(request('', { id: other.id, title: 'Changed', milestones: [{ id: data!.id, proof: 'Merged' }] }), 404, 'not_found');
  // Everything or nothing: the title of the refused write is not kept either.
  assert.equal((await ok<Detail>(request('/' + other.id))).title, 'Ship');
});

test('a link to one task follows that task, not the rest of the conversation', async () => {
  const pilot = mission('Pilot');
  const [card, other] = [task('Build', pilot), task('Something else', pilot)];
  const made = await create({ milestones: [{ title: 'Built' }] });
  const milestoneId = made.milestones[0]!.id;
  const link = { workstreamId: made.id, kind: 'task', ref: card };
  await refused(request('/links', { ...link, milestoneId: (await create({ milestones: [{ title: 'Elsewhere' }] })).milestones[0]!.id }), 404, 'not_found');
  assert.equal((await ok<Detail>(request('/links', { ...link, milestoneId }))).activity.state, 'working');

  dbApi.updateTaskStatus(card, 'BLOCKED', { blockedReason: 'Missing domain' });
  const blocked = await ok<Detail>(request('/' + made.id));
  assert.equal(blocked.activity.state, 'blocked');
  assert.equal(blocked.activity.blockers[0]?.reason, 'Missing domain');

  dbApi.updateTaskStatus(card, 'DONE', { doneComment: 'Delivered' });
  dbApi.updateTaskStatus(other, 'BLOCKED', { blockedReason: 'Unrelated' });
  const done = await ok<Detail>(request('/' + made.id));
  assert.equal(done.work[0]?.state, 'done');
  assert.equal(done.activity.state, 'idle');
  assert.ok(done.activity.lastMovementAt);
  assert.deepEqual(done.progress, { percent: 0, validated: 0, total: 1, readyMilestoneIds: [milestoneId] });

  dbApi.createChainApproval({ id: randomUUID(), rootTaskId: card, taskId: card, stepId: 'deploy', iteration: 1 });
  const waiting = await ok<Detail>(request('/' + made.id));
  assert.equal(waiting.activity.state, 'waiting');
  assert.equal(waiting.activity.waitingFor[0]?.kind, 'step');
  assert.ok(waiting.activity.waitingFor[0]!.at > 0);
});

test('the missions at work are named by their title, never by their brief, and say whether they really run', async () => {
  const made = await create({ state: 'active' });
  const start = async () => {
    const [id, runner] = [randomUUID(), mission('Runner')];
    dbApi.createTask(id, 'Build', 'coder', { ownerUserId: ada, project: 'web', description: 'Secret brief of the task' });
    db.prepare("UPDATE tasks SET status = 'IN_PROGRESS', mission_id = ? WHERE id = ?").run(runner, id);
    db.prepare('UPDATE missions SET task_id = ? WHERE id = ?').run(id, runner);
    dbApi.openMissionTurn(runner);
    await ok(request('/links', { workstreamId: made.id, kind: 'task', ref: id }));
    return { id, runner };
  };
  const work = async () => (await ok<Overview>(request(''))).workstreams.find(item => item.id === made.id)!.activity.runningWork;
  const first = await start();
  assert.deepEqual(await work(), [{ source: 'task:' + first.id, title: 'Build', agent: 'coder', missionId: first.runner, live: true }]);
  for (const path of ['', '/' + made.id]) assert.doesNotMatch(JSON.stringify(await ok(request(path))), /Secret brief|Private prompt/);

  // Between two turns the task is still in progress, and nothing runs.
  dbApi.insertEvent(first.runner, 'result', { type: 'result', subtype: 'success' });
  const second = await start();
  const [running, resting] = await work();
  assert.deepEqual([running?.missionId, running?.live], [second.runner, true]);
  assert.deepEqual([resting?.missionId, resting?.live], [first.runner, false]);

  // A question holds the turn open: it waits, it does not run.
  const talk = mission('Talk');
  dbApi.openMissionTurn(talk);
  await ok(request('/links', { workstreamId: made.id, kind: 'mission', ref: talk }));
  const talking = async () => (await work()).find(item => item.source === 'mission:' + talk);
  assert.deepEqual(await talking(), { source: 'mission:' + talk, title: 'Talk', agent: 'pilot', missionId: talk, live: true });
  const decision = requestPermission({ mission_id: talk, agent: 'pilot', tool_name: 'ask_user',
    input: { questions: [{ question: 'Which option?' }] }, tool_use_id: randomUUID() });
  try {
    assert.equal((await talking())?.live, false);
  } finally {
    expirePendingForMission(talk);
    await decision;
  }
});

test('only work the account can see is linked, and work that is gone can be unlinked', async () => {
  const { id } = await create();
  const hidden = task('Hidden', undefined, bob);
  await refused(request('/links', { workstreamId: id, kind: 'task', ref: hidden }), 404, 'not_found');
  await refused(request('/links', { workstreamId: id, kind: 'todo', ref: '999999' }), 404, 'not_found');
  const card = task('Short-lived');
  const link = { workstreamId: id, kind: 'task', ref: card, label: 'Kept name' };
  await ok(request('/links', link));
  db.prepare('DELETE FROM tasks WHERE id = ?').run(card);
  const gone = await ok<Detail>(request('/' + id));
  assert.deepEqual([gone.work[0]?.title, gone.work[0]?.state], ['Kept name', 'unknown']);
  assert.deepEqual((await ok<Detail>(request('/links', { ...link, remove: true }))).work, []);
  await refused(request('/links', { ...link, remove: true }), 404, 'not_found');
});

test('the list keeps unlinked work apart, sets no limit on active workstreams and tells the owner', async () => {
  const events: unknown[] = [];
  const hear = (event: BusEvent) => { if (event.kind === 'plugin_realtime') events.push([event.topic, event.ownerUserId]); };
  bus.on('event', hear);
  const owner = { user: account('eve') };
  const linked = task('Linked', undefined, owner.user);
  const loose = task('Loose', undefined, owner.user);
  const first = await create({ state: 'active' }, owner);
  await ok(request('/links', { workstreamId: first.id, kind: 'task', ref: linked }, owner));
  bus.off('event', hear);
  assert.deepEqual(events, [['workstream.changed', owner.user], ['workstream.changed', owner.user]]);
  let overview = await ok<Overview>(request('', undefined, owner));
  assert.deepEqual(overview.unlinked.map(work => work.id), ['task:' + loose]);

  for (let n = 0; n < 4; n++) await create({ state: 'active' }, owner);
  const sixth = await ok<Saved>(request('', { title: 'One more', doneWhen: 'Done', state: 'active' }, owner));
  assert.deepEqual(Object.keys(sixth), ['workstream']);
  await create({ title: 'Later' }, owner);
  overview = await ok<Overview>(request('?states=active', undefined, owner));
  assert.equal(overview.workstreams.length, 6);
  assert.deepEqual(overview.active, { count: 6 });
  assert.equal((await ok<Overview>(request('?states=queued&states=active', undefined, owner))).workstreams[0]?.title, 'Later');
  await refused(request('?states=lost', undefined, owner), 400, 'invalid');
});

test('the missions behind the linked work stand under their workstream in the Missions list', async () => {
  const { missionGroupsView } = await import('../mission-groups/view.js');
  const user = account('gus');
  const owner = { user };
  const pilot = mission('Pilot', user);
  const linked = task('Checkout', pilot, user);
  const run = mission('Checkout run', user);
  dbApi.setMissionLineage(run, { parentMissionId: pilot, taskId: linked });
  const heard: string[] = [];
  const hear = (event: BusEvent) => { if (event.kind === 'mission_groups_changed' && event.ownerUserId === user) heard.push(user); };
  bus.on('event', hear);
  const queued = await create({ title: 'Later' }, owner);
  const shipped = await create({
    title: 'New\ncheckout', state: 'active', project: 'web', nextAction: 'Test\nthe payment',
    milestones: [{ title: 'Design', weight: 1, proof: 'Seen' }, { title: 'Build', weight: 3 }],
  }, owner);
  await ok(request('/links', { workstreamId: shipped.id, kind: 'task', ref: linked }, owner));
  await ok(request('/links', { workstreamId: shipped.id, kind: 'pull_request', ref: 'https://github.com/acme/web/pull/1' }, owner));
  await new Promise(resolve => setTimeout(resolve, 350));
  bus.off('event', hear);
  assert.deepEqual(heard, [user], 'four writes, one signal');

  const viewer = { id: user, isSuperadmin: false, permissions: dbApi.listPermissionsForUser(user) };
  const { groups, memberships, failing } = await missionGroupsView(viewer, user, {});
  assert.deepEqual(failing, []);
  assert.deepEqual(groups.map(({ id, title, project, note, progress, missions }) => ({ id, title, project, note, progress, missions })), [
    { id: `jobs:${shipped.id}`, title: 'New checkout', project: 'web', note: 'Test the payment', progress: { done: 1, total: 2, percent: 25 }, missions: 1 },
    { id: `jobs:${queued.id}`, title: 'Later', project: null, note: null, progress: null, missions: 0 },
  ]);
  assert.deepEqual(memberships, {
    [run]: [{ group: `jobs:${shipped.id}`, via: 'task' }],
    [pilot]: [{ group: `jobs:${shipped.id}`, via: 'started' }],
  });
  await ok<Saved>(request('', { id: shipped.id, state: 'dropped' }, owner));
  const closed = (await missionGroupsView(viewer, user, { ids: [run] })).groups;
  assert.deepEqual(closed.map(group => [group.title, group.closed_at !== null]), [['Later', false], ['New checkout', true]]);
});

test('a person puts a conversation in a workstream from the list of missions, and takes it out', async () => {
  const { missionGroupsView } = await import('../mission-groups/view.js');
  const { assignMissionToGroup } = await import('../mission-groups/registry.js');
  const user = account('ivy');
  const viewer = { id: user, isSuperadmin: false, permissions: dbApi.listPermissionsForUser(user) };
  const talk = mission('Choose a carrier', user);
  const { id } = await create({ state: 'active' }, { user });
  const group = `jobs:${id}`;
  const place = (owner: string, remove = false) => assignMissionToGroup({ ...viewer, id: owner }, owner, { group, missionId: talk, remove });
  assert.equal(await place(user), 'done');
  assert.equal(await place(user), 'done', 'twice is once');
  const placed = await missionGroupsView(viewer, user, {});
  assert.deepEqual(placed.memberships, { [talk]: [{ group, via: 'mission' }] });
  assert.equal(placed.groups[0]?.assignable, true);
  assert.equal((await ok<Detail>(request(`/${id}`, undefined, { user }))).work.length, 1);
  assert.equal(await place(bob), 'not_found', 'another account does not reach it');
  assert.equal(await place(user, true), 'done');
  assert.deepEqual((await missionGroupsView(viewer, user, {})).memberships, {});
});

test('reading a long conversation goes through the events of its delegations once, whatever is written meanwhile', async () => {
  const owner = { user: account('zoe') };
  const pilot = mission('Pilot', owner.user);
  const [children, results] = [40, 10];
  for (let n = 0; n < children; n++) {
    const child = mission('Delegated', owner.user);
    // No debt on record: only its own events tell whom it worked for.
    db.prepare("UPDATE missions SET agent_name = 'coder', parent_mission_id = ?, parent_agent = 'pilot', status = 'terminated' WHERE id = ?").run(pilot, child);
    for (let e = 0; e < results; e++) {
      dbApi.insertEvent(child, 'user', { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'marker', content: 'Long output' }] } });
    }
  }
  const { id } = await create({ state: 'active' }, owner);
  await ok(request('/links', { workstreamId: id, kind: 'mission', ref: pilot }, owner));

  const parse = JSON.parse;
  let read = 0;
  JSON.parse = (text: string, reviver?: Parameters<typeof parse>[1]) => {
    // Another mission at work: each write makes the daemon look at the pilot again.
    if (typeof text === 'string' && text.includes('"marker"')) read++;
    return parse(text, reviver) as unknown;
  };
  const writing = setInterval(() => dbApi.insertEvent(pilot, 'system', { type: 'system' }), 1);
  try {
    await ok(request('', undefined, owner));
  } finally {
    clearInterval(writing);
    JSON.parse = parse;
  }
  assert.ok(read <= children * results, `${read} events read for ${children * results}`);
});
