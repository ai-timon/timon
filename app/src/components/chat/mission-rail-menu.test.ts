/** What a person does to a mission from its row: the menu, its dialogs, and what a refusal leaves. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DropRegion, IslandContent } from '@/lib/island-tree';
import { shortSessionId } from '@/lib/mission-session-id';
import { mayPurgeMission } from '@/lib/mission-purge';
import { forkSourceOf } from '@/lib/mission-fork';
import { DAY, HOUR, ME, NOW, conversation, daemon, group, openRail, wait, work } from './mission-rail.fixture';

const SESSION = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const list = (...conversations: ReturnType<typeof conversation>[]) => ({ pages: { '': { conversations } } });

async function workspace(narrow = false) {
  const { announceIslandWorkspace, publishIslandTabs } = await import('@/lib/island-bus');
  const opened: { content: IslandContent; edge: DropRegion | 'float' }[] = [];
  const handle = { open: (content: IslandContent, edge: DropRegion | 'float') => { opened.push({ content, edge }); return true; }, activate: () => {}, close: () => {} };
  const leave = announceIslandWorkspace(handle);
  publishIslandTabs(handle, [], narrow);
  return { opened, leave };
}

test('one "Open" row of three named pictos, then the gestures, what ends the mission last', async () => {
  const { opened, leave } = await workspace();
  const ui = await openRail(daemon(list(conversation('m-1', 'Live one', { running: true }))), { onKill: async () => {} });
  try {
    await ui.menu('m-1');
    const row = document.querySelector<HTMLElement>('[role="menu"] [role="group"]')!;
    const buttons = ui.all('button[role="menuitem"]', row);
    assert.deepEqual(buttons.map((node) => node.getAttribute('aria-label')), ['Open as a popup', 'Open to the right', 'Open to the left']);
    assert.ok(buttons.every((node) => !/\btext-/.test(node.querySelector('svg')?.getAttribute('class') ?? '')), 'the picto follows the row');
    const labels = ui.items().filter((node) => !row.contains(node)).map((node) => node.textContent?.trim());
    assert.deepEqual(labels.slice(0, 2), ['Rename', 'Fork']);
    assert.equal(labels.indexOf('Pin') + 1, labels.indexOf('Archive'));
    assert.match(labels.at(-1) ?? '', /Stop/);
    await ui.click(buttons[1]);
    assert.deepEqual(opened, [{ content: { type: '@timon/missions:chat', params: { agent: 'demo.main', missionId: 'm-1', fresh: false } }, edge: 'right' }]);
  } finally { await ui.close(); leave(); }
  const phone = await workspace(true);
  const narrow = await openRail(daemon(list(conversation('m-1', 'Live one'))));
  try {
    await narrow.menu('m-1');
    assert.deepEqual(narrow.all('[role="menu"] [role="group"] button', document).map((node) => node.getAttribute('aria-label')), ['Open in the workspace']);
  } finally { await narrow.close(); phone.leave(); }
});

test('the row carries its actions, each named, and the menu opens from its button too', async () => {
  const ui = await openRail(daemon(list(conversation('m-1', 'Live one', { running: true }))), { onKill: async () => {} });
  try {
    await ui.until(() => !!ui.row('m-1'), 'the row');
    const names = ui.all('button[aria-label]', ui.row('m-1')!).map((node) => node.getAttribute('aria-label'));
    assert.equal(names.length, 3, `stop, pin, more: ${names.join()}`);
    await ui.click(ui.row('m-1')!.querySelector('[aria-haspopup="menu"]'));
    await ui.until(() => !!ui.item('Rename'), 'the menu');
  } finally { await ui.close(); }
});

test('a pin moves the row at once; refused, it goes back', async () => {
  const state = daemon(list(conversation('m-1', 'First'), conversation('m-2', 'Second', { at: NOW - 2 * DAY })));
  const ui = await openRail(state);
  try {
    await ui.menu('m-2');
    await ui.click(ui.item('Pin'));
    await ui.until(() => ui.order().join() === 'pinned:m-2,day:m-1', 'the pinned row to move up');
    assert.ok(!ui.row('m-2')!.querySelector('[data-mission-pinned]'), 'the heading already says it');
    await ui.until(() => ui.seen.reloads === 1 && ui.asked('/m-2/pin').length === 1, 'the chat to read its list again');
    state.refuse = { '/unpin': 403 };
    await ui.menu('m-2');
    await ui.click(ui.item('Unpin'));
    await ui.until(() => ui.asked('/m-2/unpin').length === 1, 'the request');
    await ui.until(() => ui.order()[0] === 'pinned:m-2', 'the row to go back');
    assert.equal(ui.seen.reloads, 1);
  } finally { await ui.close(); }
});

test('Archive explains first; the box keeps the answer for the account', async () => {
  const ui = await openRail(daemon(list(conversation('m-1', 'First one'), conversation('m-2', 'Second one'))));
  const dialog = () => document.querySelector('[data-mission-removal-dialog]');
  try {
    await ui.menu('m-1');
    await ui.click(ui.item('Archive'));
    await ui.until(() => !!dialog(), 'the explanation');
    for (const kept of ['First one', 'database', 'memory', 'search']) assert.ok(dialog()!.textContent?.includes(kept), kept);
    assert.equal(ui.asked('/archive').length, 0, 'nothing archived before the yes');
    await ui.click(dialog()!.querySelector('[data-mission-removal-skip]'));
    await ui.click(dialog()!.querySelector('[data-mission-removal-choice="archive"]'));
    await ui.until(() => !ui.row('m-1'), 'the row to leave');
    assert.deepEqual(ui.calls.find((call) => call.method === 'POST' && call.url.startsWith('/api/ui/prefs/dismissed-notices'))?.body, { id: '@timon/missions:mission-archive-explainer' });
    await ui.menu('m-2');
    await ui.click(ui.item('Archive'));
    await ui.until(() => ui.asked('/m-2/archive').length === 1, 'the second archive, without a word');
    assert.equal(dialog(), null);
  } finally { await ui.close(); }
});

/** The explanation of Archive shows until an account asks it not to: a test before may have. */
async function remove(ui: Awaited<ReturnType<typeof openRail>>, id: string, gesture: 'Archive' | 'Delete'): Promise<void> {
  const dialog = () => document.querySelector('[data-mission-removal-dialog]');
  const asked = () => ui.asked(`/${id}/${gesture === 'Archive' ? 'archive' : 'purge'}`).length === 1;
  await ui.menu(id);
  await ui.until(() => !!ui.item(gesture), gesture);
  await ui.click(ui.item(gesture));
  await ui.until(() => !!dialog() || asked(), 'the dialog');
  if (dialog()) await ui.click(dialog()!.querySelector(`[data-mission-removal-choice="${gesture.toLowerCase()}"]`));
  await ui.until(asked, 'the request');
}

async function readAgain(ui: Awaited<ReturnType<typeof openRail>>): Promise<void> {
  const reads = ui.asked('/conversations').length;
  await ui.emit('permission_resolved', { missionId: 'any' });
  await ui.until(() => ui.asked('/conversations').length > reads, 'the list to be read again');
}

test('archived here while it waits, a mission stays at the top', async () => {
  const ui = await openRail(daemon({ kept: [conversation('m-1', 'Current'), conversation('m-2', 'Asks', { waiting: [wait('m-2')] })] }));
  try {
    await remove(ui, 'm-2', 'Archive');
    assert.deepEqual(ui.order(), ['waiting:m-2', 'day:m-1']);
    await readAgain(ui);
    assert.deepEqual(ui.order(), ['waiting:m-2', 'day:m-1']);
  } finally { await ui.close(); }
});

test('past a hundred rows, an archived or deleted one does not come back with the next read', async () => {
  const rows = Array.from({ length: 130 }, (_, i) => conversation(`m-${i}`, `Talk ${i}`, { at: NOW - i * HOUR }));
  const ui = await openRail(daemon({ kept: rows }));
  const shown = () => ui.all('[data-mission-row]').length;
  const more = async (count: number) => {
    await ui.click(ui.host.querySelector('[data-missions-more]'));
    await ui.until(() => shown() === count, `${count} rows`);
  };
  try {
    await ui.until(() => shown() === 40, 'the first page');
    for (const count of [80, 120, 130]) await more(count);
    await remove(ui, 'm-3', 'Archive');
    await remove(ui, 'm-4', 'Delete');
    await remove(ui, 'm-115', 'Archive');
    await remove(ui, 'm-116', 'Delete');
    // Twice: nothing on screen is then what a gesture painted.
    await readAgain(ui);
    await readAgain(ui);
    await ui.until(() => shown() === 126, 'the rows left');
    for (const id of ['m-3', 'm-4', 'm-115', 'm-116']) assert.equal(!!ui.row(id), false, id);
    assert.equal(!!ui.row('m-129'), true, 'the older pages stay');
  } finally { await ui.close(); }
});

test('the archives list the archived missions, offer no pin, and Restore brings one back', async () => {
  const ui = await openRail(daemon({ ...list(conversation('m-1', 'Current')), archived: [{ ...conversation('m-9', 'Old one'), conversation: undefined, archived: true }] }));
  try {
    await ui.until(() => !!ui.row('m-1'), 'the list');
    await ui.filter();
    await ui.click(document.querySelector('[data-mission-view="archives"]'));
    await ui.until(() => !!ui.row('m-9'), 'the archived mission');
    // A boolean, never the node: a failed comparison prints its operands, and a node prints the whole page.
    assert.equal(!!ui.row('m-1'), false);
    assert.ok(ui.calls.some((call) => call.url.includes('archived=only') && call.url.includes('project=demo')));
    // The filters stay open after a choice, and "Pinned conversations" is one of their boxes.
    await ui.closeFilter();
    await ui.menu('m-9');
    assert.equal(!!ui.item('Archive'), false);
    assert.equal(!!ui.item('Pin'), false);
    await ui.click(ui.item('Restore'));
    await ui.until(() => !ui.row('m-9') && ui.asked('/m-9/unarchive').length === 1, 'the mission to leave the archives');
  } finally { await ui.close(); }
});

test('Delete warns in red, offers Archive beside it, and only purges on the answer', async () => {
  const state = daemon({ ...list(conversation('m-1', 'Doomed'), conversation('m-2', 'Other')), refuse: { '/m-2/purge': 409 } });
  const ui = await openRail(state, { currentMissionId: 'm-1' });
  const dialog = () => document.querySelector('[data-mission-removal-dialog]');
  const writes = () => ui.calls.filter((call) => call.method !== 'GET' && call.url.includes('/missions/'));
  try {
    await ui.menu('m-1');
    await ui.until(() => !!ui.item('Delete'), 'the account to be known');
    await ui.click(ui.item('Delete'));
    await ui.until(() => !!dialog(), 'the warning');
    assert.ok(dialog()!.hasAttribute('data-danger'));
    assert.ok(dialog()!.querySelector('[data-mission-removal-choice="archive"]'));
    assert.equal(writes().length, 0);
    await ui.click(dialog()!.querySelector('[data-mission-removal-choice="delete"]'));
    await ui.until(() => !ui.row('m-1') && ui.seen.news === 1, 'the row to leave and the open chat to close');
    await ui.menu('m-2');
    await ui.click(ui.item('Delete'));
    await ui.until(() => !!dialog(), 'the second warning');
    await ui.click(dialog()!.querySelector('[data-mission-removal-choice="delete"]'));
    await ui.until(() => writes().some((call) => call.url.includes('m-2')), 'the request');
    await ui.until(() => !!ui.row('m-2'), 'the refused row to come back');
  } finally { await ui.close(); }
});

test('Delete is offered for a mission the person owns and that does not run', () => {
  const owned = { running: false, owner: { id: ME.id, name: ME.name, avatar_url: null } };
  assert.equal(mayPurgeMission(owned, ME), true);
  assert.equal(mayPurgeMission({ ...owned, running: true }, ME), false, 'a running mission is stopped first');
  assert.equal(mayPurgeMission({ running: false, owner: { id: 'u-other', name: 'Other', avatar_url: null } }, ME), false);
  assert.equal(mayPurgeMission({ running: false, owner: null }, ME), false, 'an unowned mission is a superadmin\'s');
  assert.equal(mayPurgeMission({ running: false, owner: null }, { ...ME, is_superadmin: true }), true);
  assert.equal(mayPurgeMission(owned, null), false, 'not while the account is unknown');
});

test('a fork opens beside the list, or in the chat with no workspace; refused, it opens nothing', async () => {
  const state = daemon(list(conversation('m-1', 'Source', { agent_name: 'demo.coder' })));
  const { opened, leave } = await workspace();
  const ui = await openRail(state);
  try {
    await ui.menu('m-1');
    await ui.click(ui.item('Fork'));
    await ui.until(() => opened.length === 1, 'the fork');
    assert.deepEqual(ui.asked('/m-1/fork')[0]?.body, {}, 'no agent: the daemon keeps the source\'s');
    assert.deepEqual(opened[0], { content: { type: '@timon/missions:chat', params: { agent: 'demo.coder', missionId: 'm-fork', fresh: false } }, edge: 'right' });
    leave();
    await ui.menu('m-1');
    await ui.click(ui.item('Fork'));
    await ui.until(() => ui.picked.length === 1, 'the chat to open it');
    state.refuse = { '/fork': 400 };
    const reloads = ui.seen.reloads;
    await ui.menu('m-1');
    await ui.click(ui.item('Fork'));
    await ui.until(() => ui.asked('/m-1/fork').length === 3, 'the third request');
    assert.deepEqual([ui.picked.length, opened.length, ui.seen.reloads], [1, 1, reloads]);
  } finally { await ui.close(); }
  assert.equal(forkSourceOf({}), null);
  assert.deepEqual(forkSourceOf({ forked_from: 'a', forked_from_title: '  ' }), { id: 'a', title: null });
});

test('the CLI session id is copied whole and shown short; a mission without one has no entry', async () => {
  const copied: string[] = [];
  const ui = await openRail(daemon(list(conversation('m-1', 'With', { session_id: SESSION }), conversation('m-2', 'Without', { session_id: null }))));
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { copied.push(text); } }, configurable: true });
  try {
    await ui.menu('m-2');
    assert.ok(ui.item('Copy ID'));
    assert.equal(!!ui.item('Copy CLI session ID'), false);
    await ui.menu('m-1');
    const entry = ui.item('Copy CLI session ID')!;
    assert.equal(entry.title, SESSION);
    assert.ok(entry.textContent?.includes('0f1e2d3c…') && !entry.textContent.includes(SESSION));
    await ui.click(entry);
    await ui.until(() => copied.length === 1, 'the copy');
    assert.deepEqual(copied, [SESSION]);
  } finally { await ui.close(); }
  assert.equal(shortSessionId('thread-42'), 'thread-42');
});

test('a mission renamed from the list keeps the name typed', async () => {
  const state = daemon(list(conversation('m-1', 'Before')));
  const ui = await openRail(state);
  try {
    await ui.menu('m-1');
    await ui.click(ui.item('Rename'));
    state.refuse = { '/title': 500 };
    await ui.name(() => ui.row('m-1'), '  After   all ');
    await ui.until(() => ui.asked('/m-1/title').length > 0, 'the request');
    assert.deepEqual(ui.asked('/m-1/title')[0]?.body, { title: 'After all' });
    await ui.until(() => /Before/.test(ui.row('m-1')?.textContent ?? ''), 'the refused name to go back');
  } finally { await ui.close(); }
});

test('a mission shown both on top and in its open group is renamed where its menu was opened', async () => {
  const asks = conversation('m-1', 'Before', { waiting: [wait('m-1')] });
  const ui = await openRail(daemon({
    ...list(asks),
    groups: { groups: [group('jobs:shop', 'Online shop')], memberships: { 'm-1': [{ group: 'jobs:shop', via: 'mission' }] } },
    contents: { 'jobs:shop': { conversations: [asks] } },
  }), { openConversationId: 'm-1' });
  try {
    await ui.until(() => !!ui.row('m-1', 'group') && !!ui.row('m-1', 'waiting'), 'both lines');
    await ui.menu('m-1');
    await ui.click(ui.item('Rename'));
    await ui.until(() => ui.all('input[maxlength="200"]').length === 1, 'one field');
    await ui.name(() => ui.row('m-1', 'waiting'), 'After');
    await ui.until(() => ui.asked('/m-1/title').length > 0, 'the request');
    assert.deepEqual(ui.asked('/m-1/title').map((call) => call.body), [{ title: 'After' }]);
  } finally { await ui.close(); }
});

test('a delegated mission is renamed on its own line; a task, named on the board, is not', async () => {
  const ui = await openRail(daemon({
    ...list(conversation('m-1', 'Launch', { works: { total: 2, working: 2 } })),
    works: { 'm-1': [work('w-1', 'Basket', 'working', { kind: 'mission' }), work('w-2', 'Payment', 'working')] },
  }));
  const line = (id: string) => ui.host.querySelector(`[data-mission-work="${id}"]`);
  const menu = (id: string) => ui.React.act(async () => {
    line(id)!.dispatchEvent(new ui.dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  });
  try {
    await ui.until(() => !!ui.row('m-1'), 'the row');
    await ui.click(ui.host.querySelector('[data-mission-works-toggle]'));
    await ui.until(() => !!line('w-2'), 'the works');
    await menu('w-2');
    await ui.until(() => !!ui.item('Fork'), 'the menu of the task');
    assert.equal(!!ui.item('Rename'), false);
    await menu('w-1');
    await ui.until(() => !!ui.item('Rename'), 'the menu of the mission');
    await ui.click(ui.item('Rename'));
    await ui.name(() => line('w-1'), 'Cart');
    await ui.until(() => ui.asked('/w-1/title').length > 0, 'the request');
    assert.deepEqual(ui.asked('/w-1/title')[0]?.body, { title: 'Cart' });
    await ui.until(() => !line('w-1')?.querySelector('input'), 'the line to come back');
  } finally { await ui.close(); }
});

test('a person puts a mission in a group, and takes out only what a person put there', async () => {
  const state = daemon({
    ...list(conversation('m-1', 'Talk'), conversation('m-2', 'Child')),
    groups: {
      groups: [group('jobs:shop', 'Online shop'), group('jobs:sales', 'January sales'), group('ext:fixed', 'Kept by its plugin', { assignable: false })],
      memberships: { 'm-1': [{ group: 'jobs:sales', via: 'mission' }], 'm-2': [{ group: 'jobs:sales', via: 'parent' }] },
    },
    contents: { 'jobs:sales': { conversations: [conversation('m-1', 'Talk'), conversation('m-2', 'Child')] } },
  });
  const ui = await openRail(state, { openConversationId: 'm-1' });
  const choose = async (id: string, title: string) => {
    await ui.menu(id);
    await ui.click(ui.items().find((node) => node.getAttribute('aria-haspopup') === 'menu'));
    await ui.until(() => !!ui.item(title), title);
    assert.equal(!!ui.item('Kept by its plugin'), false);
    assert.ok(ui.item(title)!.querySelector('svg.lucide-construction'), 'the picto of its heading');
    assert.equal(ui.item(title)!.getAttribute('aria-checked'), String(title === 'January sales'));
    await ui.click(ui.item(title));
  };
  try {
    await choose('m-1', 'Online shop');
    await ui.until(() => ui.asked('/m-1/group').length === 1, 'the mission to be put in');
    assert.deepEqual(ui.asked('/m-1/group')[0]?.body, { group: 'jobs:shop' });
    await choose('m-1', 'January sales');
    await ui.until(() => ui.asked('/m-1/group').length === 2, 'the mission to be taken out');
    assert.deepEqual(ui.asked('/m-1/group')[1]?.body, { group: 'jobs:sales', remove: true });
    await choose('m-2', 'January sales');
    assert.equal(ui.asked('/m-2/group').length, 0, 'it is there through its parent');
  } finally { await ui.close(); }
});

test('the works under a row offer neither pin nor archive: the list would not show them', async () => {
  const ui = await openRail(daemon({
    ...list(conversation('m-1', 'Launch', { works: { total: 1, working: 1 } })),
    works: { 'm-1': [{ ...work('w-1', 'Basket', 'working'), mission: { ...conversation('w-1', 'Basket'), conversation: undefined } as never }] },
  }));
  try {
    await ui.until(() => !!ui.row('m-1'), 'the row');
    await ui.click(ui.host.querySelector('[data-mission-works-toggle]'));
    await ui.until(() => !!ui.host.querySelector('[data-mission-work]'), 'the work');
    await ui.React.act(async () => {
      ui.host.querySelector('[data-mission-work]')!.dispatchEvent(new ui.dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    await ui.until(() => !!ui.item('Fork'), 'the menu');
    assert.equal(!!ui.item('Pin'), false);
    assert.equal(!!ui.item('Archive'), false);
  } finally { await ui.close(); }
});
