/**
 * Compared missions against what groups and commands conversations: no group
 * counts one and no plugin command starts work in one, whether the models only
 * answer or do the work.
 */
import '../../test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { compare, conversation, owner } = await import('../../../tests/helpers/compare-models.js');
const { compareWork, project } = await import('../../../tests/helpers/compare-work.js');
const { grantTestPermissions } = await import('../../../tests/helpers/accounts.js');
const { dbApi } = await import('../../db.js');
const { registerMissionGroupSource } = await import('../../mission-groups/registry.js');
const { missionGroupsView } = await import('../../mission-groups/view.js');
const { registerChatCommand, runChatCommand } = await import('../../chat-commands.js');

const viewer = { id: owner.id, isSuperadmin: true, permissions: [] };

/** A conversation and the missions of its models, in each mode of a comparison. */
async function compared(mode: 'answer' | 'work'): Promise<{ origin: string; ids: string[] }> {
  if (mode === 'work') project();
  const origin = conversation();
  const r = await (mode === 'work' ? compareWork(origin) : compare(origin));
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return { origin, ids: r.json.candidates.map(({ mission_id }) => mission_id) };
}

for (const mode of ['answer', 'work'] as const) {
  test(`a group of missions neither counts nor places a compared mission it names (${mode})`, async () => {
    const { origin, ids } = await compared(mode);
    const work = [origin, ...ids].map((ref) => ({ kind: 'mission' as const, ref }));
    const source = registerMissionGroupSource('goals', { read: () => [{ id: 'launch', title: 'Launch', work }] });
    try {
      const view = await missionGroupsView(viewer, owner.id, {});
      assert.equal(view.groups[0]!.missions, 1);
      assert.deepEqual(Object.keys(view.memberships), [origin]);
    } finally {
      source.dispose();
    }
  });

  test(`no plugin command, a goal included, reaches a compared mission (${mode})`, async () => {
    let runs = 0;
    grantTestPermissions(dbApi, owner.id, ['plugin:goals']);
    const command = registerChatCommand('goals', { name: 'goal', description: 'Sets a goal.', run: () => { runs += 1; return { kind: 'done' }; } });
    try {
      const { origin, ids } = await compared(mode);
      const person = {
        person: true as const, ownerUserId: owner.id,
        viewer: { id: owner.id, isSuperadmin: true, permissions: dbApi.listPermissionsForUser(owner.id) },
        user: { id: owner.id, email: 'alex@example.test', name: 'Alex', is_superadmin: true },
      };
      const here = (missionId: string) => ({ missionId, agent: 'acme.main', newConversation: false });
      assert.equal(await runChatCommand('/goal ship it', person, here(ids[0]!)), null);
      assert.equal(runs, 0);
      assert.equal((await runChatCommand('/goal ship it', person, here(origin)))?.kind, 'done', 'the conversation takes its goal');
      assert.equal(runs, 1);
    } finally {
      command.dispose();
    }
  });
}
