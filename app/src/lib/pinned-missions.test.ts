import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_FILTER } from './kanban-filters';
import { PINNED_COLUMN_LIMIT, filterPinnedMissions, pinnedMissionsQuery, type PinnedMission } from './pinned-missions';

const row = (id: string, fields: Partial<PinnedMission> = {}): PinnedMission => ({
  id, mission: `brief of ${id}`, agent_name: 'demo.coder', status: 'completed', started_at: 1, ended_at: 2, ...fields,
});

test('the column asks the daemon for the pins alone, narrowed by the board filters', () => {
  const all = new URLSearchParams(pinnedMissionsQuery({ project: ALL_FILTER, agent: ALL_FILTER }));
  assert.equal(all.get('pinned'), 'only');
  assert.equal(all.get('limit'), String(PINNED_COLUMN_LIMIT));
  assert.equal(all.has('project'), false);
  assert.equal(all.has('agent'), false);

  assert.equal(new URLSearchParams(pinnedMissionsQuery({ project: 'site', agent: ALL_FILTER })).get('project'), 'site');
  // An agent is narrower than its project: the daemon takes one or the other.
  const agent = new URLSearchParams(pinnedMissionsQuery({ project: 'site', agent: 'site.coder' }));
  assert.equal(agent.get('agent'), 'site.coder');
  assert.equal(agent.has('project'), false);
});

test('the latest pin comes first, and the keyword reads the title, the agent and the project', () => {
  const rows = [
    row('a', { title: 'Release review', pinned_at: 10 }),
    row('b', { title: 'Logo decision', agent_name: 'site.designer', pinned_at: 30 }),
    row('c', { mission: 'TASK_ID: 8841bfb8-5c3a-4905-8adb-bf6742987b69\n\nMigrate the database', pinned_at: 20 }),
  ];
  const describe = (m: PinnedMission) => ({
    agent: m.agent_name === 'site.designer' ? 'Designer' : 'Coder',
    project: m.agent_name.startsWith('site.') ? 'site' : null,
  });
  assert.deepEqual(filterPinnedMissions(rows, '', describe).map((m) => m.id), ['b', 'c', 'a']);
  assert.deepEqual(filterPinnedMissions(rows, '  REVIEW ', describe).map((m) => m.id), ['a']);
  assert.deepEqual(filterPinnedMissions(rows, 'designer', describe).map((m) => m.id), ['b']);
  assert.deepEqual(filterPinnedMissions(rows, 'site', describe).map((m) => m.id), ['b']);
  assert.deepEqual(filterPinnedMissions(rows, 'migrate', describe).map((m) => m.id), ['c']);
  assert.equal(rows[0]?.id, 'a', 'the rows given are not reordered in place');
});
