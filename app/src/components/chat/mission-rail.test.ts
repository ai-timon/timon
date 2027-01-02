/** What the missions list shows, and in which order. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR, NOW, conversation, daemon, group, openRail, wait, work } from './mission-rail.fixture';

const SHOP = group('jobs:shop', 'Online shop', { waiting: ['w-1'], note: 'Plug the payment in', progress: { done: 3, total: 5 } });

test('a mission that waits heads the list while its group stays folded, and opens where the answer is given', async () => {
  const launch = conversation('m-1', 'Launch the shop', { at: NOW - 9 * DAY, works: { total: 2, waiting: 1 }, waiting: [wait('w-1')] });
  const ui = await openRail(daemon({
    pages: { '': { conversations: [conversation('m-2', 'Gift ideas')], waiting_conversations: [launch] } },
    groups: { groups: [SHOP], memberships: { 'm-1': [{ group: 'jobs:shop', via: 'mission' }] } },
  }));
  try {
    await ui.until(() => ui.order().length === 2, 'the rows');
    assert.equal(ui.sections()[0], 'waiting');
    assert.deepEqual(ui.order(), ['waiting:m-1', 'day:m-2']);
    assert.match(ui.row('m-1')!.querySelector('button > span[title]')?.getAttribute('title') ?? '', /Online shop/, 'its avatar names its group');
    const folder = ui.host.querySelector('[data-mission-folder]')!;
    assert.equal(folder.getAttribute('aria-expanded'), 'false');
    assert.equal(folder.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow'), '60');
    assert.doesNotMatch(folder.textContent ?? '', /Plug the payment in/);
    await ui.click(ui.row('m-1')!.querySelector('button'));
    assert.deepEqual(ui.picked, [{ id: 'w-1', card: 'card-w-1' }]);
  } finally { await ui.close(); }
});

test('a wait no row shows is fetched from its folded group', async () => {
  const hidden = { ...work('w-1', 'Product pictures', 'waiting', { waiting: [wait('w-1')] }), conversation_id: 'm-far', conversation_title: 'Somewhere else' };
  const ui = await openRail(daemon({
    pages: { '': { conversations: [conversation('m-2', 'Gift ideas')] } },
    groups: { groups: [SHOP], memberships: {} },
    contents: { 'jobs:shop': { works: [hidden] } },
  }));
  try {
    await ui.until(() => !!ui.section('waiting'), 'the waiting section');
    assert.match(ui.section('waiting')!.textContent ?? '', /Product pictures[\s\S]*Online shop/);
    assert.equal(ui.host.querySelector('[data-mission-folder]')!.getAttribute('aria-expanded'), 'false');
  } finally { await ui.close(); }
});

test('an archived mission that waits is at the top and nowhere else, until it is answered', async () => {
  const asks = conversation('m-1', 'Launch the shop', { at: NOW - 9 * DAY, archived: true, waiting: [wait('m-1')] });
  const state = daemon({ kept: [conversation('m-2', 'Gift ideas'), asks] });
  const ui = await openRail(state);
  try {
    await ui.until(() => ui.order().length === 2, 'the rows');
    assert.deepEqual(ui.order(), ['waiting:m-1', 'day:m-2']);
    state.kept = [state.kept![0]!, { ...asks, conversation: { ...asks.conversation, waiting: [] } }];
    await ui.emit('permission_resolved', { missionId: 'm-1' });
    await ui.until(() => !ui.row('m-1'), 'the answered mission to go back to the archive');
    assert.deepEqual(ui.order(), ['day:m-2']);
  } finally { await ui.close(); }
});

test('an archived mission that waits in a folded group is at the top too, and leaves with its answer', async () => {
  const asks = conversation('m-1', 'Launch the shop', { archived: true, waiting: [wait('w-1')] });
  const state = daemon({
    kept: [conversation('m-2', 'Gift ideas')],
    groups: { groups: [SHOP], memberships: { 'm-1': [{ group: 'jobs:shop', via: 'mission' }] } },
    contents: { 'jobs:shop': { conversations: [asks] } },
  });
  const ui = await openRail(state);
  const folder = () => ui.host.querySelector('[data-mission-folder]');
  try {
    await ui.until(() => !!ui.row('m-1'), 'the mission of the group');
    assert.deepEqual(ui.order(), ['waiting:m-1', 'day:m-2']);
    assert.equal(folder()!.getAttribute('aria-expanded'), 'false');
    await ui.click(folder());
    await ui.until(() => !!ui.host.querySelector('[data-mission-folder-content]'), 'the group to unfold');
    assert.deepEqual(ui.order(), ['waiting:m-1', 'day:m-2'], 'its group does not show it again');
    await ui.click(folder());
    state.groups = { ...state.groups, groups: [{ ...SHOP, waiting: [] }] };
    state.contents = {};
    await ui.emit('permission_resolved', { missionId: 'w-1' });
    await ui.until(() => !ui.row('m-1'), 'the answered mission to leave');
    assert.equal(folder()!.getAttribute('aria-expanded'), 'false');
  } finally { await ui.close(); }
});

test('without a plugin that keeps groups the list is whole; when one fails, the list says so and stays', async () => {
  const rows = [conversation('m-1', 'One', { waiting: [wait('m-1')] }), conversation('m-2', 'Two', { at: NOW - 3 * DAY })];
  let ui = await openRail(daemon({ pages: { '': { conversations: rows } } }));
  try {
    await ui.until(() => ui.order().length === 2, 'the rows');
    assert.deepEqual(ui.order(), ['waiting:m-1', 'day:m-2']);
    assert.equal(!!ui.section('groups'), false);
    await ui.menu('m-2');
    assert.equal(!!ui.item('Workstream'), false, 'no group to put it in');
  } finally { await ui.close(); }
  ui = await openRail(daemon({ pages: { '': { conversations: rows } }, refuse: { '/missions/groups': 502 } }));
  try {
    await ui.until(() => ui.order().length === 2, 'the rows');
    assert.ok(ui.all('[role="status"]').some((node) => node.className.includes('text-warning')), 'the failure is said');
  } finally { await ui.close(); }
});

test('a group unfolds onto what it holds, and the choice is kept', async () => {
  const member = conversation('m-1', 'Pick a payment provider', { at: NOW - 2 * DAY });
  const ui = await openRail(daemon({
    pages: { '': { conversations: [member, conversation('m-2', 'Gift ideas')] } },
    groups: { groups: [group('jobs:shop', 'Online shop')], memberships: { 'm-1': [{ group: 'jobs:shop', via: 'mission' }] } },
    contents: { 'jobs:shop': { conversations: [member] } },
  }));
  try {
    await ui.until(() => ui.order().length === 1, 'the row out of the group');
    assert.deepEqual(ui.order(), ['day:m-2'], 'a member stands in its group only');
    await ui.click(ui.host.querySelector('[data-mission-folder]'));
    await ui.until(() => !!ui.row('m-1', 'group'), 'the member');
    await ui.until(() => ui.calls.some((call) => call.method !== 'GET' && JSON.stringify(call.body).includes('"openGroups":["jobs:shop"]')), 'the choice to be stored');
    await ui.click(ui.host.querySelector('[data-mission-folder]'));
    await ui.until(() => !ui.row('m-1'), 'the group to fold');
  } finally { await ui.close(); }
});

const sorted = () => {
  const member = conversation('m-1', 'Pick a payment provider', { at: NOW - 2 * DAY });
  return daemon({
    pages: { '': { conversations: [member, conversation('m-2', 'Gift ideas'), conversation('m-3', 'Carriers', { at: NOW - DAY, pinned_at: 5 })] } },
    groups: { groups: [group('jobs:shop', 'Online shop')], memberships: { 'm-1': [{ group: 'jobs:shop', via: 'mission' }] } },
  });
};
const stored = (ui: Awaited<ReturnType<typeof openRail>>, text: string) =>
  ui.until(() => ui.calls.some((call) => call.method !== 'GET' && JSON.stringify(call.body).includes(text)), `${text} to be stored`);

test('the heading of the pins and of the workstreams folds its section, and the choice is kept', async () => {
  const ui = await openRail(sorted());
  const heading = (name: string) => ui.section(name)?.querySelector('h3 > button');
  try {
    await ui.until(() => !!heading('pinned') && !!heading('groups'), 'the two sections');
    for (const name of ['pinned', 'groups']) {
      assert.equal(heading(name)!.getAttribute('aria-expanded'), 'true', `${name}: unfolded at first`);
      assert.equal(heading(name)!.querySelectorAll('svg').length, 2, 'its picto and the chevron');
    }
    await ui.click(heading('pinned'));
    await ui.until(() => !ui.row('m-3'), 'the pins to fold');
    assert.equal(heading('pinned')!.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(ui.order(), ['day:m-2'], 'folded, the section does not give its missions back');
    await stored(ui, '"folded":["pinned"]');
    await ui.click(heading('groups'));
    await ui.until(() => !ui.host.querySelector('[data-mission-folder]'), 'the workstreams to fold');
    assert.ok(heading('groups'), 'the heading stays');
    assert.ok(!ui.host.querySelector('[data-filter-dot]'), 'a fold is no filter');
    await ui.click(heading('pinned'));
    await ui.until(() => !!ui.row('m-3', 'pinned'), 'the pins again');
  } finally { await ui.close(); }
});

test('the sections of the pins and of the workstreams can be left out: their missions go back to their day', async () => {
  const ui = await openRail(sorted());
  const toggle = (label: RegExp) => ui.all('[role="menuitemcheckbox"]', document).find((node) => label.test(node.textContent ?? ''));
  try {
    await ui.until(() => ui.order().join() === 'pinned:m-3,day:m-2', 'the rows');
    await ui.filter();
    assert.deepEqual([toggle(/Workstreams/), toggle(/Pinned/)].map((node) => node?.getAttribute('aria-checked')), ['true', 'true']);
    await ui.click(toggle(/Workstreams/));
    await ui.until(() => ui.order().join() === 'pinned:m-3,day:m-2,day:m-1', 'the member back in the list');
    assert.equal(!!ui.section('groups'), false);
    await ui.click(toggle(/Pinned/));
    await ui.until(() => ui.order().join() === 'day:m-2,day:m-3,day:m-1', 'the pin back at its day');
    assert.ok(ui.row('m-3')!.querySelector('[data-mission-pinned]'), 'still marked as pinned');
    await stored(ui, '"showPinned":false,"showGroups":false');
    assert.ok(ui.host.querySelector('[data-filter-dot]'));
  } finally { await ui.close(); }
});

test('a curve ties each line to the one it unfolds from, at every level', async () => {
  const member = conversation('m-1', 'Launch', { works: { total: 2, working: 1 } });
  const ui = await openRail(daemon({
    pages: { '': { conversations: [member, conversation('m-2', 'Gift ideas')] } },
    groups: { groups: [group('jobs:shop', 'Online shop')], memberships: { 'm-1': [{ group: 'jobs:shop', via: 'mission' }] } },
    contents: { 'jobs:shop': { conversations: [member] } },
    works: { 'm-1': [work('w-1', 'Keep the basket', 'working'), work('w-2', 'Shipping costs', 'done')] },
  }), { currentMissionId: 'm-1', openConversationId: 'm-1' });
  const branches = (node: Element | null) => node?.querySelectorAll('[data-mission-branch]').length;
  try {
    await ui.until(() => !!ui.row('m-1', 'group'), 'the member');
    await ui.click(ui.row('m-1')!.querySelector('[data-mission-works-toggle]'));
    await ui.until(() => !!ui.host.querySelector('[data-mission-work="w-1"]'), 'the works');
    assert.equal(branches(ui.row('m-1')), 1);
    assert.equal(branches(ui.host.querySelector('[data-mission-work="w-1"]')), 1);
    assert.equal(branches(ui.host.querySelector('[data-mission-folder-content]')), 3, 'the finished works, behind their button, have one too');
    assert.equal(branches(ui.row('m-2')), 0, 'nothing ties a line of the list itself');
  } finally { await ui.close(); }
});

test('the group of the open mission unfolds by itself', async () => {
  const member = conversation('m-1', 'Pick a payment provider');
  const ui = await openRail(daemon({
    pages: { '': { conversations: [member] } },
    groups: { groups: [group('jobs:shop', 'Online shop')], memberships: { 'm-1': [{ group: 'jobs:shop', via: 'mission' }] } },
    contents: { 'jobs:shop': { conversations: [member] } },
  }), { currentMissionId: 'm-1', openConversationId: 'm-1' });
  try {
    await ui.until(() => !!ui.row('m-1', 'group'), 'the open mission');
    assert.ok(ui.row('m-1')!.querySelector('[aria-current="true"]'));
  } finally { await ui.close(); }
});

test('the works of a conversation unfold under it, the finished ones behind one more click', async () => {
  const ui = await openRail(daemon({
    pages: { '': { conversations: [conversation('m-1', 'Launch', { works: { total: 3, working: 1, failed: 1 } })] } },
    works: { 'm-1': [
      work('w-1', 'Keep the basket', 'working', { step: { task_id: 't', type: 'review', iteration: 2 } }),
      work('w-2', 'Double e-mails', 'failed'), work('w-3', 'Shipping costs', 'done'),
    ] },
  }));
  try {
    await ui.until(() => !!ui.row('m-1'), 'the row');
    assert.equal(ui.asked('/works').length, 0, 'nothing is read before it is unfolded');
    const toggle = ui.host.querySelector('[data-mission-works-toggle]')!;
    assert.match(toggle.textContent ?? '', /3 tasks/);
    await ui.click(toggle);
    await ui.until(() => ui.all('[data-mission-work]').length === 2, 'the unfinished works');
    assert.match(ui.host.querySelector('[data-mission-work="w-1"]')!.textContent ?? '', /2/, 'the round of the review');
    await ui.click(ui.all('button').find((node) => /1 .*(finished|done)/i.test(node.textContent ?? '')));
    await ui.until(() => ui.all('[data-mission-work]').length === 3, 'the finished work');
    await ui.click(ui.host.querySelector('[data-mission-work="w-2"] button'));
    assert.equal(ui.picked.at(-1)?.id, 'w-2');
  } finally { await ui.close(); }
});

test('the open mission shows its conversation unfolded', async () => {
  const ui = await openRail(daemon({
    pages: { '': { conversations: [conversation('m-1', 'Launch', { works: { total: 1, working: 1 } })] } },
    works: { 'm-1': [work('w-1', 'Keep the basket', 'working')] },
  }), { currentMissionId: 'w-1', openConversationId: 'm-1' });
  try {
    await ui.until(() => !!ui.host.querySelector('[data-mission-work="w-1"] [aria-current="true"]'), 'the open work');
  } finally { await ui.close(); }
});

test('days follow the activity, pins come first, and the next page adds to the list', async () => {
  const many = Array.from({ length: 15 }, (_, i) => conversation(`m-${i}`, `Talk ${i}`, { at: NOW - i * DAY }));
  const ui = await openRail(daemon({ pages: {
    '': { conversations: many, next_cursor: 'c1', pinned_conversations: [conversation('p-1', 'Older pin', { at: NOW - 90 * DAY, pinned_at: 5 }), conversation('p-2', 'Newer pin', { at: NOW - 80 * DAY, pinned_at: 9 })] },
    c1: { conversations: [conversation('m-old', 'Long ago', { at: NOW - 40 * DAY })], next_cursor: null },
  } }));
  try {
    await ui.until(() => ui.order().length === 17, 'the first page');
    assert.deepEqual(ui.order().slice(0, 3), ['pinned:p-2', 'pinned:p-1', 'day:m-0']);
    await ui.click(ui.host.querySelector('[data-missions-more]'));
    await ui.until(() => !!ui.row('m-old'), 'the next page');
    assert.equal(ui.order().at(-1), 'day:m-old');
    assert.ok(!ui.host.querySelector('[data-missions-more]'), 'nothing more to read');
  } finally { await ui.close(); }
});

test('a page full of routines is read on, and a cursor that does not move stops the reading', async () => {
  const ui = await openRail(daemon({ pages: {
    '': { conversations: [conversation('m-1', 'Talk')], next_cursor: 'c1' },
    c1: { conversations: [], next_cursor: 'c1' },
  } }));
  try {
    await ui.until(() => ui.asked('/conversations').some((call) => call.url.includes('before=c1')), 'the second page');
    await ui.until(() => !ui.host.querySelector('[data-missions-more]'), 'the reading to stop');
    assert.equal(ui.asked('/conversations').filter((call) => call.url.includes('before=c1')).length, 1);
  } finally { await ui.close(); }
});

test('a routine is one row, every one of its runs folded under it', async () => {
  const run = (id: string, ago: number) => conversation(id, 'Morning report', { at: NOW - ago, origin: 'routine' });
  const ui = await openRail(daemon({ pages: { '': { conversations: [conversation('m-1', 'Talk')] } }, routines: [run('r-1', HOUR), run('r-2', DAY), run('r-3', 2 * DAY)] }));
  const shown = () => ui.order().filter((row) => row.startsWith('routine:'));
  try {
    await ui.until(() => !!ui.section('routines'), 'the routines');
    assert.deepEqual(shown(), ['routine:r-1']);
    const toggle = ui.section('routines')!.querySelector('[data-mission-works-toggle]')!;
    assert.equal(toggle.textContent, '3 runs');
    await ui.click(toggle);
    await ui.until(() => shown().length === 4, 'the runs');
    assert.deepEqual(shown(), ['routine:r-1', 'routine:r-1', 'routine:r-2', 'routine:r-3']);
    const lines = ui.all('[data-mission-row="r-2"] [data-title]');
    assert.doesNotMatch(lines[0]?.textContent ?? '', /Morning report/, 'its date names a run, the title being the same');
    await ui.click(ui.row('r-3')!.querySelector('button'));
    assert.equal(ui.picked.at(-1)?.id, 'r-3');
  } finally { await ui.close(); }
});

test('a routine keeps in sight that its last run failed, and the run that waits goes on top', async () => {
  const run = (id: string, ago: number, more: object = {}) => conversation(id, 'Morning report', { at: NOW - ago, origin: 'routine', ...more });
  const ui = await openRail(daemon({
    pages: { '': { conversations: [conversation('m-1', 'Talk')], waiting_conversations: [run('r-0', HOUR / 2, { waiting: [wait('r-0')] })] } },
    routines: [run('r-1', HOUR, { state: 'failed' }), run('r-2', DAY)],
  }));
  try {
    await ui.until(() => !!ui.section('routines') && !!ui.section('waiting'), 'the two sections');
    assert.ok(ui.row('r-0', 'waiting'));
    assert.equal(ui.row('r-1')!.dataset.missionState, 'failed');
    assert.match(ui.row('r-1')!.querySelector('[data-secondary]')?.textContent ?? '', /Failed.*2 runs/);
  } finally { await ui.close(); }
});

test('a line at rest is its title and its time; a second one only says what is out of the ordinary', async () => {
  const ui = await openRail(daemon({ pages: { '': { conversations: [
    conversation('m-1', 'Plain'), conversation('m-2', 'Busy', { works: { total: 3, working: 1, failed: 1 } }),
  ] } } }));
  try {
    await ui.until(() => ui.order().length === 2, 'the rows');
    assert.ok(!ui.row('m-1')!.querySelector('[data-secondary]'));
    const second = ui.row('m-2')!.querySelector('[data-secondary]')!;
    assert.match(second.textContent ?? '', /3 tasks · 1 failed/);
    assert.equal(ui.row('m-2')!.querySelectorAll('[data-secondary]').length, 1);
  } finally { await ui.close(); }
});

test('one agent, or only what a person started: the daemon is asked for it', async () => {
  const ui = await openRail(daemon({ pages: { '': { conversations: [conversation('m-1', 'Mine'), conversation('m-2', 'Theirs', { agent_name: 'demo.coder' })] } } }));
  try {
    await ui.until(() => ui.order().length === 2, 'the rows');
    await ui.filter();
    await ui.click(ui.all('[role="menuitemradio"]', document).find((node) => /coder/i.test(node.textContent ?? '')));
    await ui.until(() => ui.order().join() === 'day:m-2', 'the rows of one agent');
    await ui.click(ui.all('[role="menuitemcheckbox"]', document).find((node) => /automated/i.test(node.textContent ?? '')));
    await ui.until(() => ui.asked('/conversations').some((call) => call.url.includes('origin=user')), 'the read without the automated ones');
    assert.ok(ui.host.querySelector('[data-filter-dot]'));
  } finally { await ui.close(); }
});

test('a list that cannot be read says so and offers to try again; an empty one is another thing', async () => {
  const state = daemon({ refuse: { '/conversations': 502 } });
  let ui = await openRail(state);
  try {
    const retry = () => ui.all('button').find((node) => /try again|retry/i.test(node.textContent ?? ''));
    await ui.until(() => !!retry(), 'the failure');
    state.refuse = {};
    state.pages = { '': { conversations: [conversation('m-1', 'Back')] } };
    await ui.click(retry());
    await ui.until(() => !!ui.row('m-1'), 'the list');
  } finally { await ui.close(); }
  ui = await openRail(daemon());
  try {
    await ui.until(() => /No missions/.test(ui.host.textContent ?? ''), 'the empty list');
  } finally { await ui.close(); }
});

test('the avatar tells what the row does not write: fork, origin, project of elsewhere', async () => {
  const ui = await openRail(daemon({ pages: { '': { conversations: [
    conversation('m-1', 'Child', { forked_from: 'm-src', forked_from_title: 'Source' }),
    conversation('m-2', 'Woken', { origin: 'agent', project: 'blog' }), conversation('m-3', 'Plain'),
  ] } } }));
  try {
    await ui.until(() => ui.order().length === 3, 'the rows');
    const told = (id: string) => ui.row(id)!.querySelector('button > span[title]')?.getAttribute('title') ?? '';
    assert.match(told('m-1'), /Forked from “Source”/);
    assert.match(told('m-2'), /blog/);
    assert.doesNotMatch(told('m-3'), /Forked|Started/);
    assert.doesNotMatch(told('m-3'), /demo\b(?!\.)/, 'its own project goes without saying');
    assert.ok((ui.row('m-2')!.querySelector('button')?.textContent ?? '').includes(told('m-2')), 'a screen reader has it too');
  } finally { await ui.close(); }
});
