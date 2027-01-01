/**
 * The commands a plugin adds to the chat (`chat-commands.ts`). The refusals carry
 * the weight: a command starts work in someone's name, so a text with no person
 * behind it, or a person who may not use the plugin, never runs one.
 */
import './test-home.js';
import '../tests/helpers/paid-license.js';
import { createTestAccount, grantTestPermissions } from '../tests/helpers/accounts.js';
import { AsyncResource } from 'node:async_hooks';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';

const { dbApi } = await import('./db.js');
const { SKILLS_DIR } = await import('./paths.js');
const { currentPluginOwnerUserId, pluginCallBySession, pluginCallForWaitingPerson } = await import('./plugins/als.js');
const { ChatCommandError, listChatCommands, MAX_COMMANDS_PER_PLUGIN, registerChatCommand, runChatCommand } = await import('./chat-commands.js');

type Definition = Parameters<typeof registerChatCommand>[1];
type Call = Parameters<Definition['run']>[0];

const ada = createTestAccount(dbApi, { email: 'commands-ada@example.test', name: 'Ada', passwordHash: 'unused' });
const bob = createTestAccount(dbApi, { email: 'commands-bob@example.test', name: 'Bob', passwordHash: 'unused' });
grantTestPermissions(dbApi, ada.id, ['plugin:goals']);

type Account = { id: string; email: string; name: string };
const identity = (user: Account) => ({
  viewer: { id: user.id, isSuperadmin: false, permissions: dbApi.listPermissionsForUser(user.id) },
  user: { id: user.id, email: user.email, name: user.name, is_superadmin: false },
  ownerUserId: user.id,
});
const person = (user: Account) => ({ ...identity(user), person: true as const });
const HERE = { missionId: 'm-1', agent: 'timon.coder', newConversation: false };

const handles: Array<{ dispose(): void }> = [];
function command(plugin: string, definition: Partial<Definition> = {}) {
  const handle = registerChatCommand(plugin, { name: 'goal', description: 'Sets a goal.', run: () => ({ kind: 'done' }), ...definition });
  handles.push(handle);
  return handle;
}
afterEach(() => { for (const handle of handles.splice(0)) handle.dispose(); });

test('only a person who may use the plugin runs its command', async () => {
  let runs = 0;
  command('goals', { run: () => { runs += 1; return { kind: 'done' }; } });
  assert.equal(await runChatCommand('/goal ship it', undefined, HERE), null, 'text written by a page, an agent or a channel');
  assert.equal(await runChatCommand('/goal ship it', { viewer: null, user: undefined, ownerUserId: null }, HERE), null, 'the daemon token');
  assert.equal(await runChatCommand('/goal ship it', identity(ada), HERE), null, 'a mission token acts for Ada, it is not Ada');
  assert.equal(await runChatCommand('/goal ship it', person(bob), HERE), null, 'Bob holds no plugin:goals');
  assert.equal(runs, 0);
  assert.equal((await runChatCommand('/goal ship it', person(ada), HERE))?.kind, 'done');
  assert.equal(runs, 1);
  assert.deepEqual(listChatCommands(bob.id), []);
  assert.deepEqual(listChatCommands(ada.id).map(({ name, id }) => [name, id]), [['goal', 'goals:goal']]);
});

test('the command is told the conversation and the arguments, and runs in the name of the person', async () => {
  const calls: Array<Call & { owner: string | null }> = [];
  command('goals', { run: (call) => { calls.push({ ...call, owner: currentPluginOwnerUserId('goals') }); return { kind: 'done', message: ' Goal set. ' }; } });
  const outcome = await runChatCommand('/Goal  ship it\nwith tests ', person(ada), { ...HERE, newConversation: true });
  assert.deepEqual(outcome, { kind: 'done', receipt: { name: 'goal', plugin: 'goals', message: 'Goal set.' } });
  assert.equal(calls.length, 1);
  const { signal, ...call } = calls[0]!;
  assert.deepEqual(call, { missionId: 'm-1', agent: 'timon.coder', args: 'ship it\nwith tests', newConversation: true, locale: 'en', owner: ada.id });
  assert.equal(signal.aborted, false);
  await runChatCommand('/goal', { ...person(ada), locale: 'pt-BR' }, HERE);
  assert.equal(calls.at(-1)!.locale, 'pt-BR');
  assert.equal(await runChatCommand('please /goal ship it', person(ada), HERE), null, 'a command opens the message');
  assert.equal(await runChatCommand('/goals', person(ada), HERE), null);
  assert.equal(await runChatCommand('/other:goal x', person(ada), HERE), null, 'the plugin named is not the one that answers');
});

test('`send` gives the agent the plugin\'s text, its instructions in a part of their own', async () => {
  command('goals', { run: ({ args }) => ({ kind: 'send', text: args, instructions: 'Work until the tests pass.' }) });
  const outcome = await runChatCommand('/goals:goal ship it', person(ada), HERE);
  assert.ok(outcome?.kind === 'send');
  assert.equal(outcome.slash.expanded, 'Work until the tests pass.\n\n---\n\nship it');
  assert.equal(outcome.slash.skill, null);
  assert.ok(outcome.slash.presentation, 'the thread shows the message, the instructions folded');
});

test('a skill of the same name keeps the short form; the full one reaches the plugin', async () => {
  command('goals');
  mkdirSync(join(SKILLS_DIR, 'goal'), { recursive: true });
  writeFileSync(join(SKILLS_DIR, 'goal', 'SKILL.md'), '---\nname: goal\ndescription: Mine.\n---\nDo it my way.\n');
  assert.equal(await runChatCommand('/goal x', person(ada), HERE), null);
  assert.equal((await runChatCommand('/goals:goal x', person(ada), HERE))?.kind, 'done');
});

test('a command that breaks or answers nonsense stops the message, without quoting the plugin', async () => {
  const bad: Array<Definition['run']> = [
    () => { throw new Error('token sk-123456 refused'); },
    () => undefined as never,
    () => ({ kind: 'send', text: '  ' }),
    () => ({ kind: 'send', text: 'x'.repeat(20_001) }),
    () => ({ kind: 'done', message: 'x'.repeat(1_001) }),
  ];
  for (const run of bad) {
    const handle = command('goals', { run });
    await assert.rejects(runChatCommand('/goals:goal', person(ada), HERE), (err: unknown) =>
      err instanceof ChatCommandError && err.command === 'goal' && !err.message.includes('sk-'));
    handle.dispose();
  }
});

test('an unloaded plugin answers nothing more, a command under way included', async () => {
  const handle = command('goals', { run: () => new Promise(() => undefined) });
  const pending = runChatCommand('/goals:goal', person(ada), HERE);
  handle.dispose();
  await assert.rejects(pending, ChatCommandError);
  assert.equal(await runChatCommand('/goals:goal', person(ada), HERE), null);
  assert.deepEqual(listChatCommands(ada.id), []);
});

test('what a command leaves running no longer acts for a waiting person, however the call ended', async () => {
  const standing = () => [pluginCallForWaitingPerson(), pluginCallBySession()];
  const ends: Record<string, (handle: { dispose(): void }) => ReturnType<Definition['run']>> = {
    done: () => ({ kind: 'done' }),
    send: () => ({ kind: 'send', text: 'ship it' }),
    throw: () => { throw new Error('broken'); },
    unload: (handle) => { handle.dispose(); return new Promise(() => undefined); },
  };
  for (const [label, end] of Object.entries(ends)) {
    let release!: () => void;
    const settled = new Promise<void>((resolve) => { release = resolve; });
    let during: boolean[] = [];
    let detached!: Promise<boolean[]>;
    const handle = command('goals', {
      async run() {
        detached = settled.then(standing);
        await Promise.resolve();
        during = standing();
        return end(handle);
      },
    });
    const caller = { ...person(ada), session: true as const };
    const before = { ...caller };
    await runChatCommand('/goals:goal', caller, HERE).catch((err: unknown) => assert.ok(err instanceof ChatCommandError, label));
    release();
    assert.deepEqual(during, [true, true], label);
    assert.deepEqual(await detached, [false, false], label);
    assert.deepEqual(caller, before, 'the request keeps its own identity');
    handle.dispose();
  }
});

test('a command cut for its delay acts for nobody, its own abort listener included', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let heard: boolean[] | undefined;
  let started!: () => void;
  const running = new Promise<void>((resolve) => { started = resolve; });
  command('goals', {
    run: ({ signal }) => {
      // Bound to the command's identity, as the real timer binds it: the mocked one runs in the test's.
      signal.addEventListener('abort', AsyncResource.bind(() => { heard = [pluginCallForWaitingPerson(), pluginCallBySession()]; }));
      started();
      return new Promise(() => undefined);
    },
  });
  const pending = runChatCommand('/goals:goal', { ...person(ada), session: true as const }, HERE);
  await running;
  t.mock.timers.tick(30_000);
  await assert.rejects(pending, ChatCommandError);
  assert.deepEqual(heard, [false, false]);
});

test('a registration is checked, and a name belongs to the first plugin that takes it', () => {
  for (const name of ['', 'Goal', '1goal', 'my goal', 'a:b', 'x'.repeat(41)]) assert.throws(() => command('goals', { name }), /`name`/, name);
  for (const description of ['', 'two\nlines', 'x'.repeat(201)]) assert.throws(() => command('goals', { description }), /`description`/);
  assert.throws(() => command('goals', { argumentHint: '' }), /`argumentHint`/);
  const first = command('goals');
  assert.throws(() => command('others'), /already answered by the plugin `goals`/);
  first.dispose();
  const second = command('others');
  first.dispose();
  assert.throws(() => command('goals'), /`others`/, 'an old handle never withdraws the command of another plugin');
  second.dispose();
  for (let i = 0; i < MAX_COMMANDS_PER_PLUGIN; i += 1) command('goals', { name: `c${i}` });
  assert.throws(() => command('goals', { name: 'more' }), /at most/);
});
