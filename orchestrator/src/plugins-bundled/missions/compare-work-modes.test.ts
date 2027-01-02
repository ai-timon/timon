/**
 * The permission mode of a compared model: the conversation's when it does the work, rounded as
 * its backend runs it, and read-only whatever the conversation is in when it only answers.
 * Claude stands for the backends that ask Timon, Codex for those with a sandbox.
 */
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { PermissionMode } from '../../backends/permission-models.js';

const {
  AGENT, asPrivileged, call, compare, conversation, launches, launchOf,
} = await import('../../../tests/helpers/compare-models.js');
const {
  branches, comparedRows, compareWork, copiesLeft, copyOf, project, snapshot, workIn,
} = await import('../../../tests/helpers/compare-work.js');
const { waitUntil } = await import('../../../tests/helpers/wait-until.js');
const agent = await import('../../agent.js');
const { dbApi } = await import('../../db.js');
const { listPending, resolvePermission } = await import('../../permissions.js');
const { missionFenceApplies } = await import('../../resources.js');

/** Codex's automatic review needs its own sandbox, which Timon's fence turns off. */
const fenced = missionFenceApplies();
const codexAuto = fenced ? 'acceptEdits' : 'auto';

/** What the conversation is in (`null`: nothing set, on it or its agent), then what each model runs in. */
const TABLE: readonly (readonly [PermissionMode | null, string, string])[] = [
  [null, 'default', codexAuto],
  ['plan', 'auto', codexAuto],
  ['default', 'default', codexAuto],
  ['acceptEdits', 'acceptEdits', codexAuto],
  ['auto', 'auto', codexAuto],
  ['dontAsk', 'auto', codexAuto],
  ['bypassPermissions', 'bypassPermissions', 'bypassPermissions'],
];

function conversationIn(mode: PermissionMode | null): string {
  const origin = conversation();
  if (mode) dbApi.setMissionPermissionModeOverride(origin, mode);
  return origin;
}

/** Ends every model, so that a test asking again and again stays under the ceiling of live missions. */
const endAll = (): void => { for (const { child } of launches) child.kill(); };

for (const [mode, claude, codex] of TABLE) {
  test(`models at work from a conversation in ${mode ?? 'no set mode'}: claude runs in ${claude}, codex as ${codex === codexAuto ? 'auto' : codex}, at every turn`, async () => {
    workIn(project(), null);
    const origin = conversationIn(mode);
    const r = await asPrivileged(() => compareWork(origin));
    assert.equal(r.status, 201, JSON.stringify(r.json));
    const ids = r.json.candidates.map((one) => one.mission_id);
    const check = (turn: string) => {
      const [first, second] = ids.map(launchOf);
      assert.deepEqual([first!.opts.cfg.permission_mode, second!.opts.cfg.permission_mode], [claude, codex], turn);
      assert.equal(first!.args[first!.args.indexOf('--permission-mode') + 1], claude, turn);
      assert.equal(second!.args.includes('approvals_reviewer="auto_review"'), codex === 'auto', turn);
      if (!fenced) {
        assert.equal(second!.args[second!.args.indexOf('--sandbox') + 1], codex === 'auto' ? 'workspace-write' : 'danger-full-access', turn);
      }
      for (const { opts } of [first!, second!]) {
        assert.deepEqual([opts.cfg.allowed_tools ?? [], opts.cfg.mcp_servers ?? [], opts.extraDirs], [[], [], undefined], turn);
      }
    };
    check('first turn');

    for (const id of ids) {
      launchOf(id).child.kill();
      await waitUntil(() => !agent.isRunning(id), 'the process to end');
      dbApi.setMissionSession(id, `s-${id}`);
    }
    launches.length = 0;
    for (const id of ids) await agent.respawnWithResume(id, 'Go on.');
    check('second turn');
    assert.equal(dbApi.getMission(origin)!.permission_mode_override ?? null, mode, 'the conversation keeps its own');
  });
}

test('the mode of the agent counts when the conversation has none of its own', async () => {
  workIn(project(), 'acceptEdits');
  const r = await compareWork(conversation());
  assert.equal(launchOf(r.json.candidates[0]!.mission_id).opts.cfg.permission_mode, 'acceptEdits');
});

test('an account that may not choose to bypass permissions launches no model that would, and nothing is created', async () => {
  const repo = project();
  const [before, copies] = [snapshot(repo), copiesLeft()];
  const origin = conversationIn('bypassPermissions');
  const r = await compareWork(origin);
  assert.equal(r.status, 403, JSON.stringify(r.json));
  assert.equal(comparedRows(origin), 0);
  assert.equal(launches.length, 0);
  assert.equal(branches(repo), '');
  assert.deepEqual([snapshot(repo), copiesLeft()], [before, copies]);
  for (const mode of ['plan', 'default', 'acceptEdits', 'auto'] as const) {
    assert.equal((await compareWork(conversationIn(mode))).status, 201, mode);
    endAll();
  }
});

test('a model at work in the mode that asks sends its card to the person, for an edit of its copy too', async () => {
  project();
  const r = await compareWork(conversationIn('default'));
  const id = r.json.candidates[0]!.mission_id;
  const asked = call<{ behavior: string }>('POST', '/api/permissions/request', {
    mission_id: id, agent: AGENT, tool_name: 'Edit', input: { file_path: join(copyOf(id), 'README.md') }, tool_use_id: randomUUID(),
  });
  await waitUntil(() => listPending(id).length === 1, 'the card');
  await resolvePermission(listPending(id)[0]!.id, { behavior: 'allow' });
  assert.equal((await asked).json.behavior, 'allow');
});

test('models that only answer stay read-only, whatever mode the conversation is in', async () => {
  for (const [mode] of TABLE) {
    workIn(project(), null);
    // Without the right to bypass: nothing is asked of who only wants an answer.
    const r = await compare(conversationIn(mode));
    assert.equal(r.status, 201, JSON.stringify(r.json));
    const [claude, codex] = r.json.candidates.map((one) => launchOf(one.mission_id));
    assert.deepEqual([claude!.opts.cfg.permission_mode, codex!.opts.cfg.permission_mode], ['dontAsk', 'plan'], String(mode));
    if (!fenced) assert.match(codex!.args.join(' '), /--sandbox read-only/);
    endAll();
  }
});
