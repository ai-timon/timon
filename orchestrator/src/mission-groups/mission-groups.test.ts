/**
 * `GET /api/missions/groups` and the `group` filter of the search: which
 * missions stand behind the work a plugin names, for whom, and what a source
 * that misbehaves may break.
 */
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import express from 'express';
import { createTestAccount, grantTestPermissions } from '../../tests/helpers/accounts.js';
import { bus, type BusEvent } from '../bus.js';
import { db, dbApi } from '../db.js';
import { expirePendingForMission, requestPermission } from '../permissions.js';
import { currentPluginUser } from '../plugins/als.js';
import type { PluginMissionGroup, PluginMissionGroupSource } from '../plugins/sdk-contract/mission-groups.js';
import { registerRoutes } from '../plugins-bundled/missions/routes.js';
import type { RequestAuth } from '../users/identity.js';
import type { MissionGroupsView } from './view.js';
import { registerMissionGroupSource } from './registry.js';

function account(name: string, grants = ['missions:read', 'kanban:read', 'plugin:goals', 'plugin:other']) {
  const user = createTestAccount(dbApi, { email: `${name}@example.test`, name, passwordHash: 'unused' });
  grantTestPermissions(dbApi, user.id, grants);
  return user.id;
}
const ada = account('ada');
const bob = account('bob');
const without = account('without', ['missions:read', 'kanban:read']);

const app = express();
app.use((req, _res, next) => {
  const user = dbApi.getUserById(String(req.headers['x-test-user'] ?? ''));
  if (user) req.auth = { kind: req.headers['x-test-auth'] ?? 'session', user, isSuperadmin: false } as RequestAuth;
  next();
});
app.use(express.json());
registerRoutes(app);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
test.after(() => { server.close(); });
async function get<T>(path: string, user: string | null = ada): Promise<{ status: number; body: T }> {
  const { port } = server.address() as AddressInfo;
  const r = await fetch(`http://127.0.0.1:${port}/api/missions/${path}`, { headers: user ? { 'x-test-user': user } : {} });
  return { status: r.status, body: await r.json() as T };
}
const view = async (query = '', user = ada) => (await get<MissionGroupsView>(`groups${query}`, user)).body;
/** `{ mission: 'via group group' }` */
const placed = ({ memberships }: MissionGroupsView) => Object.fromEntries(Object.entries(memberships)
  .map(([id, found]) => [id, [found[0]?.via, ...found.map(({ group }) => group.replace('goals:', ''))].join(' ')]));

let cleanups: (() => void)[] = [];
afterEach(() => { for (const clean of cleanups) clean(); cleanups = []; });
function source(read: PluginMissionGroupSource['read'], plugin = 'goals') {
  const handle = registerMissionGroupSource(plugin, { read });
  cleanups.push(handle.dispose);
  return handle;
}
type Work = PluginMissionGroup['work'];
const group = (id: string, work: Work = [], more: Partial<PluginMissionGroup> = {}): PluginMissionGroup => ({ id, title: `Goal ${id}`, work, ...more });

let clock = Date.UTC(2026, 0, 1);
function mission(id: string, { parent, task, owner = ada }: { parent?: string; task?: string; owner?: string } = {}) {
  dbApi.createMission(id, 'acme.coder', 'a brief', undefined, owner);
  dbApi.setMissionLineage(id, { parentMissionId: parent, taskId: task });
  db.prepare('UPDATE missions SET started_at = ? WHERE id = ?').run(clock += 1_000, id);
  db.prepare('UPDATE mission_search SET ts = ? WHERE mission_id = ?').run(clock, id);
  return id;
}
function task(id: string, columns: Record<string, string | number> = {}, owner = ada) {
  dbApi.createTask(id, id, 'acme.coder', { ownerUserId: owner });
  for (const [column, value] of Object.entries(columns)) db.prepare(`UPDATE tasks SET ${column} = ? WHERE id = ?`).run(value, id);
  return id;
}

test('an anonymous caller is refused, and so is a bad query', async () => {
  assert.equal((await get('groups', null)).status, 401);
  assert.equal((await get('find?group=goals:a', null)).status, 401);
  for (const query of ['groups?all=2', 'groups?ids=', 'groups?token=x', 'find?group=a', `groups?ids=${Array.from({ length: 201 }, (_, i) => i).join()}`]) {
    assert.equal((await get(query)).status, 400, query);
  }
});

test('without a plugin that keeps groups, the answer is empty', async () => {
  assert.deepEqual(await view(), { groups: [], memberships: {}, truncated: false, failing: [] });
});

test('a mission is found through what it was launched for, the nearest group first', async () => {
  mission('pilot');
  task('t-linked', { creator_mission_id: 'pilot', series_id: 'pilot' });
  task('t-review', { parent_task_id: 't-linked', type: 'review', series_id: 'pilot' });
  task('t-merge', { verification_root_id: 't-review', type: 'merge' });
  task('t-old-doc', { deps: '["t-merge"]', type: 'doc' });
  task('t-same-series', { series_id: 'pilot' });
  task('t-own-group', { parent_task_id: 't-linked', series_id: 'pilot' });
  const idea = Number(db.prepare("INSERT INTO project_todo (text, created_at, updated_at, owner_user_id) VALUES ('idea', 1, 1, ?)").run(ada).lastInsertRowid);
  task('t-idea', { todo_id: idea });
  task('t-promoted');
  db.prepare("UPDATE project_todo SET promoted_task_id = 't-promoted' WHERE id = ?").run(idea);
  for (const id of ['linked', 'review', 'merge', 'old-doc', 'same-series', 'own-group', 'idea', 'promoted']) mission(`m-${id}`, { parent: 'pilot', task: `t-${id}` });
  mission('m-helper', { parent: 'm-review' });
  mission('m-helper-of-helper', { parent: 'm-helper' });
  mission('m-named', { parent: 'm-helper' });
  mission('m-aside', { parent: 'pilot' });
  mission('m-card-only');
  task('t-card-only', { mission_id: 'm-card-only' });

  source(() => [
    group('a', [{ kind: 'task', ref: 't-linked' }, { kind: 'task', ref: 't-card-only' }]),
    group('b', [{ kind: 'task', ref: 't-own-group' }, { kind: 'mission', ref: 'm-named' }]),
    group('c', [{ kind: 'series', ref: 'pilot' }, { kind: 'todo', ref: String(idea) }, { kind: 'todo', ref: 'gone' }, { kind: 'task', ref: 'gone' }]),
  ]);
  const all = await view();
  assert.deepEqual(placed(all), {
    'm-linked': 'task a', 'm-review': 'task a', 'm-merge': 'task a', 'm-old-doc': 'task a', 'm-card-only': 'task a',
    'm-helper': 'parent a', 'm-helper-of-helper': 'parent a',
    'm-own-group': 'task b', 'm-named': 'mission b',
    'm-same-series': 'series c', 'm-idea': 'todo c', 'm-promoted': 'todo c',
    pilot: 'started a b c',
  });
  assert.deepEqual(all.groups.map(({ id, missions }) => [id, missions]), [['goals:a', 7], ['goals:b', 2], ['goals:c', 3]], 'what only started the work is not counted');

  assert.deepEqual(placed(await view('?ids=m-review,pilot,m-aside,nobody')), { 'm-review': 'task a', pilot: 'started a b c' });

  const found = await get<{ results: { mission_id: string; match: string }[]; next: string | null }>('find?group=goals:a&limit=5');
  assert.deepEqual(found.body.results.map((r) => r.mission_id), ['m-card-only', 'm-helper-of-helper', 'm-helper', 'm-old-doc', 'm-merge']);
  const rest = await get<{ results: { mission_id: string }[]; next: string | null }>(`find?group=goals:a&limit=5&before=${found.body.next}`);
  assert.deepEqual([rest.body.results.map((r) => r.mission_id), rest.body.next], [['m-review', 'm-linked'], null]);
  const named = await get<{ results: { mission_id: string }[] }>('find?group=goals:a&q=merge');
  assert.deepEqual(named.body.results.map((r) => r.mission_id), ['m-merge'], 'words search inside the group');
  assert.equal((await get('find?group=goals:gone')).status, 404);
});

test('work that serves two goals belongs to both, and a loop of links ends', async () => {
  mission('x');
  mission('y', { parent: 'x' });
  dbApi.setMissionLineage('x', { parentMissionId: 'y' });
  task('loop-1');
  task('loop-2', { parent_task_id: 'loop-1' });
  db.prepare("UPDATE tasks SET parent_task_id = 'loop-2' WHERE id = 'loop-1'").run();
  mission('z', { parent: 'x', task: 'loop-2' });
  source(() => [group('one', [{ kind: 'task', ref: 'loop-1' }]), group('two', [{ kind: 'task', ref: 'loop-1' }])]);
  assert.deepEqual(placed(await view()), { z: 'task one two', x: 'started one two', y: 'started one two' });
});

test('nothing of another account is found, and it ends the walk', async () => {
  mission('ada-top');
  mission('bob-between', { parent: 'ada-top', owner: bob });
  mission('ada-below', { parent: 'bob-between' });
  task('bob-task', {}, bob);
  mission('bob-run', { task: 'bob-task', owner: bob });
  const owners: string[] = [];
  source(({ ownerUserId }) => {
    owners.push(ownerUserId);
    assert.equal(currentPluginUser(), undefined, 'read as nobody\'s request');
    return ownerUserId === ada ? [group('mine', [{ kind: 'mission', ref: 'ada-top' }, { kind: 'task', ref: 'bob-task' }])] : [];
  });
  assert.deepEqual(placed(await view()), { 'ada-top': 'mission mine' });
  assert.deepEqual(await view('', bob), { groups: [], memberships: {}, truncated: false, failing: [] });
  assert.equal((await get('find?group=goals:mine', bob)).status, 404);
  assert.deepEqual((await view('', without)).groups, [], 'an account without the plugin');
  assert.deepEqual(owners, [ada, bob, bob], 'the source is not even asked for it');
});

test('a group says what it is, when it moved and who waits for a person', async () => {
  mission('asking');
  mission('quiet', { parent: 'asking' });
  const last = clock;
  source(() => [
    group('late', [], { rank: 2 }),
    group('first', [{ kind: 'mission', ref: 'asking' }], { rank: 1, project: 'web', note: 'Write the tests', progress: { done: 2, total: 5, percent: 30 } }),
    group('recent', [], { closedAt: Date.now() - 1_000 }),
    group('old', [{ kind: 'mission', ref: 'pilot' }], { closedAt: 1 }),
  ]);
  void requestPermission({ mission_id: 'asking', agent_name: 'acme.coder', tool_name: 'Bash', input: { command: 'ls' }, tool_use_id: 'ask' });
  const now = await view();
  assert.deepEqual(now.groups.map((g) => g.id), ['goals:first', 'goals:late', 'goals:recent'], 'open first, by rank; an old one left the list');
  const { working: _, ...first } = now.groups[0]!;
  assert.deepEqual(first, {
    id: 'goals:first', plugin: 'goals', title: 'Goal first', project: 'web', note: 'Write the tests', closed_at: null, assignable: false,
    progress: { done: 2, total: 5, percent: 30 }, missions: 2, waiting: ['asking'], last_activity_at: last,
  });
  expirePendingForMission('asking', 'done');
  assert.deepEqual((await view()).groups[0]!.waiting, []);
  assert.ok((await view('?all=1')).groups.some((g) => g.id === 'goals:old'));
  const named = await view('?ids=pilot');
  assert.ok(named.groups.some((g) => g.id === 'goals:old'), 'a mission asked for never points at a group that is missing');
});

test('a source that fails takes only its own groups with it', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  source(() => [group('ok')], 'other');
  const bad: unknown[] = [
    () => { throw new Error('boom'); }, () => null, () => [group('a'), group('a')], () => [{ ...group('a'), title: 'two\nlines' }],
    () => [group('a', [{ kind: 'pull_request', ref: '1' } as never])], () => [group('a', [], { progress: { done: 3, total: 2 } })],
  ];
  for (const read of bad) {
    const handle = registerMissionGroupSource('goals', { read: read as PluginMissionGroupSource['read'] });
    const answer = await view();
    assert.deepEqual([answer.groups.map((g) => g.id), answer.failing], [['other:ok'], ['goals']]);
    handle.dispose();
  }
  assert.equal(warn.mock.callCount(), bad.length);
  assert.deepEqual((await view()).failing, [], 'withdrawn, it is not missing');
});

test('a source is announced, one per plugin, and its changes are grouped per account', async () => {
  const heard: (string | null)[] = [];
  const listen = (ev: BusEvent) => { if (ev.kind === 'mission_groups_changed') heard.push(ev.ownerUserId); };
  bus.on('event', listen);
  try {
    const handle = source(() => []);
    assert.throws(() => registerMissionGroupSource('goals', { read: () => [] }), /already/);
    handle.changed(ada);
    handle.changed(ada);
    handle.changed(bob);
    await sleep(350);
    handle.dispose();
    handle.changed(ada);
    await sleep(350);
    assert.deepEqual(heard, [null, ada, bob, null]);
  } finally { bus.off('event', listen); }
});

test('a person places a mission in a group; nobody else does, nor where the plugin does not offer it', async () => {
  const post = async (id: string, body: unknown, user: string | null = ada, auth?: string) => {
    const { port } = server.address() as AddressInfo;
    const r = await fetch(`http://127.0.0.1:${port}/api/missions/${id}/group`, {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(user ? { 'x-test-user': user } : {}), ...(auth ? { 'x-test-auth': auth } : {}) },
    });
    return { status: r.status, body: await r.json() as { error_code?: string; code?: string } };
  };
  mission('to-place');
  mission('of-bob', { owner: bob });
  const asked: unknown[] = [];
  let fails = false;
  const handle = registerMissionGroupSource('goals', {
    read: () => [group('a')],
    assign: ({ signal: _, ...request }) => { if (fails) throw new Error('disk full'); asked.push(request); },
  });
  cleanups.push(handle.dispose);
  source(() => [group('b')], 'other');

  assert.equal((await post('to-place', { group: 'goals:a' }, null)).status, 401, 'anonymous');
  assert.equal((await post('to-place', { group: 'goals:a' }, ada, 'api-token')).status, 403, 'an agent');
  assert.equal((await post('of-bob', { group: 'goals:a' })).status, 404, 'a mission they may not see');
  assert.equal((await post('to-place', { group: 'goals:none' })).status, 404, 'a group that is gone');
  assert.equal((await post('to-place', { group: 'other:b' })).status, 409, 'a plugin that only shows its groups');
  for (const body of [{}, { group: 'a' }, { group: 'goals:a', owner: bob }]) assert.equal((await post('to-place', body)).status, 400);
  assert.deepEqual(asked, [], 'no refusal reached the plugin');

  assert.equal((await post('to-place', { group: 'goals:a' })).status, 200);
  assert.equal((await post('to-place', { group: 'goals:a', remove: true })).status, 200);
  assert.deepEqual(asked, [
    { ownerUserId: ada, groupId: 'a', missionId: 'to-place', remove: false },
    { ownerUserId: ada, groupId: 'a', missionId: 'to-place', remove: true },
  ]);
  fails = true;
  const refused = await post('to-place', { group: 'goals:a' });
  assert.equal(refused.status, 502);
  assert.doesNotMatch(JSON.stringify(refused.body), /disk full/, 'what the plugin said stays in the log');
  assert.deepEqual((await view()).groups.map(({ id, assignable }) => [id, assignable]), [['goals:a', true], ['other:b', false]]);
});
