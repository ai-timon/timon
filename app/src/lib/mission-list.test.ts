/** The order of the missions list, apart from any screen. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NO_GROUPS, buildMissionList, groupNameOf, mergeRows, readConversationPage, readGroupContent, readGroups, readWorks, shownGroups, unseenWaits, waitTarget, waitingFirst,
  type ConversationRow, type GroupWorkRow, type MissionGroupRow, type MissionWait,
} from './mission-list';

const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime();
const wait = (id: string | null, since: number): MissionWait => ({ mission_id: id, task_id: null, kind: 'question', since, action_id: null });
const row = (id: string, activity: number, more: Partial<ConversationRow> = {}, waiting: MissionWait[] = []): ConversationRow => ({
  id, mission: id, title: id, status: 'completed', running: false, started_at: activity, ended_at: null, agent_name: 'a', origin: 'user', project: 'shop', ...more,
  conversation: { last_activity_at: activity, state: 'idle', works: { total: 0, waiting: 0, working: 0, failed: 0 }, work_projects: [], waiting },
});
const group = (id: string, more: Partial<MissionGroupRow> = {}): MissionGroupRow =>
  ({ id, plugin: 'jobs', title: id, project: 'shop', progress: null, note: null, closed_at: null, missions: 0, working: 0, waiting: [], last_activity_at: null, ...more });
const scope = { project: 'shop', agent: 'a' };
const build = (input: Partial<Parameters<typeof buildMissionList>[0]>) => buildMissionList({ rows: [], groups: NO_GROUPS, contents: {}, scope, ...input });

test('what waits leaves its group, its pin and its day for the top, the oldest wait first', () => {
  const rows = [row('fresh', at(30)), row('pinned', at(20), { pinned_at: 5 }, [wait('pinned', 20)]), row('member', at(1), {}, [wait('child', 10)]), row('routine', at(29), { origin: 'routine' }, [wait('routine', 30)])];
  const view = build({ rows, groups: { groups: [group('g')], memberships: { member: [{ group: 'g', via: 'mission' }] }, failing: [] } });
  assert.deepEqual(view.waiting.map((item) => item.kind === 'conversation' && item.row.id), ['member', 'pinned', 'routine']);
  assert.deepEqual([view.pinned, view.routines], [[], []]);
  assert.deepEqual(view.days.map((day) => [day.day, day.rows.map((r) => r.id)]), [['2026-12-30', ['fresh']]]);
});

test('a work that waits in a group is shown once, unless its conversation already says it', () => {
  const work = (id: string, conversation: string): GroupWorkRow => ({
    id, kind: 'task', title: id, project: 'shop', state: 'waiting', waiting: [wait(`m-${id}`, 5)], last_activity_at: 0, step: null, missions: [], mission: null, conversation_id: conversation, conversation_title: null,
  });
  const groups = { groups: [group('g'), group('h')], memberships: {}, failing: [] };
  const content = { conversations: [], works: [work('far', 'elsewhere'), work('near', 'here')], truncated: false };
  const view = build({ rows: [row('here', at(2), {}, [wait('m-near', 5)])], groups, contents: { g: content, h: content } });
  assert.deepEqual(view.waiting.map((item) => (item.kind === 'work' ? item.work.id : item.row.id)).sort(), ['far', 'here']);
  assert.deepEqual(unseenWaits(group('g', { waiting: ['m-near', 'm-far'] }), [row('here', 1, {}, [wait('m-near', 5)])]), ['m-far']);
});

test('a closed group is no folder: its missions go back to their day', () => {
  const memberships = { m: [{ group: 'g', via: 'mission' }] };
  const view = build({ rows: [row('m', at(3))], groups: { groups: [group('g', { closed_at: 1 })], memberships, failing: [] } });
  assert.equal(view.groups.length, 0);
  assert.deepEqual(view.days[0]?.rows.map((r) => r.id), ['m']);
});

test('a project shows its groups, those of no project, and the ones that hold its missions', () => {
  const groups = { groups: [group('own'), group('none', { project: null }), group('held', { project: 'blog' }), group('other', { project: 'blog' })], memberships: { m: [{ group: 'held', via: 'task' }] }, failing: [] };
  assert.deepEqual(shownGroups(groups, [row('m', 1)], scope).map((g) => g.id), ['own', 'none', 'held']);
  assert.equal(shownGroups(groups, [], { project: null, agent: null }).length, 4, 'the page of every mission shows them all');
});

test('a conversation that only started the work of a group is named after it, not filed in it', () => {
  const groups = { groups: [group('g')], memberships: { m: [{ group: 'g', via: 'started' }] }, failing: [] };
  assert.equal(groupNameOf('m', groups), 'g');
  assert.equal(build({ rows: [row('m', at(3))], groups }).days.length, 1);
});

test('the runs of a routine make one row, per agent', () => {
  const run = (id: string, day: number, agent = 'a') => row(id, at(day), { origin: 'routine', title: 'Report', agent_name: agent });
  const view = build({ rows: [run('r2', 2)], routines: [run('r3', 3), run('r2', 2), run('b1', 1, 'b')] });
  assert.deepEqual(view.routines.map(({ latest, earlier }) => [latest.id, earlier.map((r) => r.id)]), [['r3', ['r2']], ['b1', []]]);
});

test('a later page never replaces a row, and the answer opens where it is awaited', () => {
  const newer = row('m', 2);
  assert.deepEqual(mergeRows([newer], [row('m', 1), row('n', 1)]).map((r) => r.conversation.last_activity_at), [2, 1]);
  assert.deepEqual(waitTarget([wait(null, 1), { ...wait('child', 2), action_id: 'card' }], 'm'), { id: 'child', action: 'card' });
  assert.deepEqual(waitTarget([wait(null, 1)], 'm'), { id: 'm', action: null });
  assert.deepEqual(waitingFirst([row('a', 9), row('b', 1, {}, [wait('b', 7)]), row('c', 2, {}, [wait('c', 3)])]).map((r) => r.id), ['c', 'b', 'a']);
});

test('an answer the client does not know drops its rows rather than breaking the list', () => {
  assert.deepEqual(readConversationPage(null), { rows: [], next: null });
  assert.deepEqual(readConversationPage({ conversations: [{ id: 'old daemon' }, row('m', 1)], pinned_conversations: [row('p', 1)], next_cursor: 3 }).rows.map((r) => r.id), ['m', 'p']);
  assert.deepEqual(readGroups({ groups: [{ id: 'g' }], failing: ['jobs', 4] }), { groups: [], memberships: {}, failing: ['jobs'] });
  assert.deepEqual(readWorks({ works: [{}] }), { works: [], next: null });
  assert.deepEqual(readGroupContent({ works: [{ id: 'w', state: 'done', waiting: [] }], truncated: true }), { conversations: [], works: [], truncated: true });
});
