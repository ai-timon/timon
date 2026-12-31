/** Data sources: who reads what, what a plugin's source may cost, and what a widget is told when one stops answering. */
import '../test-home.js';
import '../../tests/helpers/paid-license.js';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import type { PluginDataSourceDefinition } from '../plugins/sdk-contract/data-sources.js';
import { createTestAccount, grantTestPermissions } from '../../tests/helpers/accounts.js';

const { bus } = await import('../bus.js');
const { db, dbApi } = await import('../db.js');
const { currentPluginUser, runPluginRequest } = await import('../plugins/als.js');
const { BUILTIN_SOURCES, startBuiltinSources } = await import('./builtin.js');
const { setRedactionSource } = await import('../secrets/redact.js');
const {
  cleanFigures, listDataSources, MAX_SOURCES_PER_PLUGIN, onDataSourceChange, readDataSource, registerPluginSource,
} = await import('./registry.js');

const account = (name: string, isSuperadmin = false) =>
  createTestAccount(dbApi, { email: `${name}@example.com`, name, passwordHash: 'x', isSuperadmin }).id;
const ada = account('ada');
const ben = account('ben');
for (const user of [ada, ben]) grantTestPermissions(dbApi, user, ['plugin:tube']);

const schema = z.object({ views: z.number() });
let cleanups: (() => void)[] = [];
afterEach(() => { for (const clean of cleanups) clean(); cleanups = []; });
function source(patch: Partial<PluginDataSourceDefinition> = {}, plugin = 'tube') {
  const handle = registerPluginSource(plugin, {
    id: 'channel', title: 'Channel', description: 'views: a count.', sample: { views: 1 }, schema, read: () => ({ views: 7 }), ...patch,
  });
  cleanups.push(handle.dispose);
  return handle;
}
const read = (owner = ada) => readDataSource(owner, 'tube/channel');

test('a plugin\'s source joins the catalogue with its sample, for the accounts that may use the plugin', async () => {
  source();
  const stranger = account('stranger');
  assert.deepEqual(listDataSources(ada).map(({ id, plugin, sample }) => ({ id, plugin, sample })), [{ id: 'tube/channel', plugin: 'tube', sample: { views: 1 } }]);
  assert.deepEqual(listDataSources(stranger), []);
  const { status, value, at } = await read();
  assert.deepEqual([status, value], ['live', { views: 7 }]);
  assert.ok(at! <= Date.now());
  assert.deepEqual(await read(stranger), { status: 'denied', title: 'Channel', at: null, value: null });
  assert.equal((await readDataSource('nobody', 'tube/channel')).status, 'denied');
});

test('a source is read for the owner it is told, as nobody\'s request, and never twice at once', async () => {
  const seen: unknown[] = [];
  source({
    async read({ ownerUserId }) {
      seen.push([ownerUserId, currentPluginUser()]);
      await sleep(5);
      return { views: ownerUserId === ada ? 1 : 2 };
    },
  });
  const user = { id: ben, name: 'ben', email: 'ben@example.com', is_superadmin: false };
  const [first, second] = await runPluginRequest({ ownerUserId: ben, user, viewer: null }, () => Promise.all([read(), read()]));
  assert.deepEqual([first.value, second.value], [{ views: 1 }, { views: 1 }]);
  assert.deepEqual((await read(ben)).value, { views: 2 });
  await read();
  assert.deepEqual(seen, [[ada, undefined], [ben, undefined]], 'kept until its interval is over');
});

test('a source that fails, or answers something else, keeps the last value and its age', async (t) => {
  t.mock.method(console, 'warn', () => {});
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  let next: () => unknown = () => ({ views: 3 });
  const handle = source({ read: () => next() as never });
  const good = await read();
  const announce = (owner?: string): void => { handle.changed(owner); t.mock.timers.tick(2_000); };
  const refused: (() => unknown)[] = [
    () => { throw new Error('quota'); }, () => ({ views: 'many' }), () => ({ views: 1, at: new Date() }), () => undefined,
  ];
  for (const answer of refused) {
    next = answer;
    announce(ada);
    assert.deepEqual(await read(), { ...good, status: 'failing' });
  }
  next = () => ({ views: 4 });
  announce();
  const back = await read();
  assert.deepEqual([back.status, back.value], ['live', { views: 4 }]);
  assert.ok(back.at! > good.at!);
});

test('a value over 64 KiB is refused, a secret in it is not the registry\'s to leak through an error', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  source({ schema: z.object({ text: z.string() }), sample: { text: '' }, read: () => ({ text: 'x'.repeat(70_000) }) });
  assert.deepEqual(await read(), { status: 'failing', title: 'Channel', at: null, value: null });
  assert.equal(warn.mock.calls.length, 1);
  assert.ok(String(warn.mock.calls[0]!.arguments[0]).length < 400);
});

test('a secret of the vault is masked at any depth a value may have, and a deeper one is refused', async (t) => {
  const secret = 'sk-very-secret-value-123456';
  setRedactionSource(() => [secret]);
  t.after(() => setRedactionSource(() => []));
  const nest = (depth: number): unknown => (depth ? { in: nest(depth - 1) } : secret);
  assert.doesNotMatch(JSON.stringify(cleanFigures(nest(10))), /very-secret/);
  assert.throws(() => cleanFigures(nest(11)), /nested/);
});

test('announced changes are grouped, and reach only the account they name', async () => {
  const handle = source();
  await read();
  await read(ben);
  const heard: (string | null)[] = [];
  cleanups.push(onDataSourceChange((_id, owner) => heard.push(owner)));
  for (let i = 0; i < 50; i += 1) handle.changed(ada);
  await sleep(300);
  assert.deepEqual(heard, [ada]);
  handle.changed();
  await sleep(300);
  assert.deepEqual(heard, [ada], 'the next one waits for its turn');
});

test('an unloaded plugin: the source is off, its read is aborted, and its handle does nothing', async () => {
  let aborted = false;
  const handle = source({ read: ({ signal }) => new Promise(() => { signal.addEventListener('abort', () => { aborted = true; }); }) });
  const pending = read();
  await sleep(5);
  handle.dispose();
  assert.equal((await pending).status, 'off');
  assert.equal(aborted, true);
  assert.deepEqual(await read(), { status: 'off', title: null, at: null, value: null });
  handle.changed();
  source();
  assert.equal((await read()).status, 'live', 'the id is free again');
});

test('an invalid definition is refused, with the field at fault', () => {
  const refused: [Partial<PluginDataSourceDefinition>, RegExp][] = [
    [{ id: 'Bad id' }, /`id`/], [{ title: 'two\nlines' }, /`title`/], [{ description: '' }, /`description`/],
    [{ sample: { views: 'x' } }, /`sample`/], [{ refreshSeconds: 1 }, /`refreshSeconds`/], [{ read: undefined }, /`read`/],
    [{ schema: undefined }, /`schema`/],
    [{ schema: z.object({ text: z.string() }), sample: { text: 'x'.repeat(5_000) } }, /`sample` exceeds/],
  ];
  for (const [patch, message] of refused) assert.throws(() => source(patch), message);
  source();
  assert.throws(() => source(), /already registered/);
  for (let i = 1; i < MAX_SOURCES_PER_PLUGIN; i += 1) source({ id: `s${i}` });
  assert.throws(() => source({ id: 'one-more' }), /at most 16/);
  source({}, 'other-plugin');
});

test('Timon\'s own sources answer in the shape of their sample, with the owner\'s rows only', async () => {
  cleanups.push(startBuiltinSources());
  dbApi.createMission('m-ada', 'coder', 'Ada\'s   secret plan', undefined, ada);
  dbApi.createMission('m-ben', 'coder', 'Ben\'s', undefined, ben);
  db.prepare("UPDATE missions SET status = 'queued' WHERE id IN ('m-ada', 'm-ben')").run();
  const now = Date.now();
  const task = db.prepare(
    `INSERT INTO tasks (id, title, agent_name, status, created_at, updated_at, owner_user_id) VALUES (?, ?, 'coder', ?, ${now}, ${now}, ?)`,
  );
  task.run('t1', 'Ada runs', 'IN_PROGRESS', ada);
  task.run('t2', 'Ada done', 'DONE', ada);
  task.run('t3', 'Ben waits', 'PENDING', ben);
  db.prepare('INSERT INTO events (mission_id, type, timestamp, payload) VALUES (?, ?, ?, ?)')
    .run('m-ada', 'result', now, JSON.stringify({ usage: { input_tokens: 5, output_tokens: 3 } }));

  const shape = (value: unknown): unknown => (Array.isArray(value) ? value.slice(0, 1).map(shape)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, shape(one)])) : value === null ? null : typeof value);
  for (const { id, sample } of BUILTIN_SOURCES) {
    const reading = await readDataSource(ada, id);
    assert.equal(reading.status, 'live', id);
    if (id === 'missions') assert.deepEqual(shape(reading.value), shape(sample));
    assert.deepEqual(Object.keys(reading.value as object).sort(), Object.keys(sample as object).sort(), id);
  }
  const value = async (owner: string, id: string) => (await readDataSource(owner, id)).value as Record<string, never>;
  const mine = JSON.stringify([await value(ada, 'missions'), await value(ada, 'tasks')]);
  assert.match(mine, /Ada's secret plan/);
  assert.doesNotMatch(mine, /Ben/);
  assert.deepEqual([(await value(ada, 'tasks')).inProgress, (await value(ada, 'tasks')).doneToday, (await value(ada, 'tasks')).pending], [1, 1, 0]);
  assert.equal((await value(ben, 'tasks')).pending, 1);
  const days = (await value(ada, 'tokens')).days as { output: number }[];
  assert.deepEqual([days.length, days.at(-1)!.output], [30, 3]);
});

test('an event of the daemon makes the source it concerns out of date', async () => {
  cleanups.push(startBuiltinSources());
  const before = (await readDataSource(ben, 'missions')).value as { today: { started: number } };
  dbApi.createMission('m-ben-2', 'coder', 'Another', undefined, ben);
  const told: string[] = [];
  cleanups.push(onDataSourceChange((id) => told.push(id)));
  bus.publish({ kind: 'mission_started', missionId: 'm-ben-2', agent: 'coder', channel: null, ownerUserId: ben, at: Date.now() });
  await sleep(300);
  assert.deepEqual(told, ['missions']);
  const after = (await readDataSource(ben, 'missions')).value as typeof before;
  assert.equal(after.today.started, before.today.started + 1);
});
