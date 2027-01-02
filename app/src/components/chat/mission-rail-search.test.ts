/** The search of the missions list: words, dates, a group, and what its results offer. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSearching, missionSearchUrl, NO_SEARCH, periodShortcuts, readMissionSearchAnswer, resultMoment } from '@/lib/mission-rail-search';
import { DAY, NOW, conversation, daemon, openRail } from './mission-rail.fixture';

const found = (id: string, title: string, more: object = {}) => ({
  mission_id: id, agent_name: 'demo.main', status: 'completed', started_at: NOW - 9 * DAY, ts: NOW - 2 * DAY, title, task_id: null, task_title: null,
  mission: title, project: 'demo', match: 'text', role: 'user', fragments: 1, excerpt: [{ text: 'the ', match: false }, { text: 'code', match: true }], ...more,
});
const list = { pages: { '': { conversations: [conversation('m-1', 'Current')] } } };

test('typing searches, a result opens its mission, clearing gives the list back', async () => {
  const ui = await openRail(daemon({ ...list, found: [found('m-7', 'Coupons'), found('m-8', 'Older', { ts: NOW - 5 * DAY, archived: true })] }));
  const results = () => ui.all('[data-mission-search-row]');
  try {
    await ui.until(() => !!ui.row('m-1'), 'the list');
    await ui.type('code');
    await ui.until(() => results().length === 2, 'the results');
    assert.equal(!!ui.row('m-1'), false);
    assert.equal(results()[0]!.querySelector('mark')?.textContent, 'code');
    assert.ok(results()[1]!.hasAttribute('data-mission-archived'));
    assert.equal(ui.all('[data-missions-section]').length, 2, 'one section per day');
    await ui.click(results()[0]!.querySelector('button'));
    assert.equal(ui.picked[0]?.id, 'm-7');
    await ui.type('');
    await ui.until(() => !!ui.row('m-1'), 'the list again');
  } finally { await ui.close(); }
});

test('Enter opens the first line on screen, not the daemon\'s best match', async () => {
  const ui = await openRail(daemon({ ...list, found: [found('m-best', 'Best match', { ts: NOW - 5 * DAY }), found('m-late', 'Latest')] }));
  try {
    await ui.type('code');
    await ui.until(() => ui.all('[data-mission-search-row]').length === 2, 'the results');
    assert.equal(ui.all('[data-mission-search-row]')[0]!.dataset.missionSearchRow, 'm-late');
    await ui.React.act(async () => {
      ui.host.querySelector('input[type="search"]')!.dispatchEvent(new ui.dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    assert.deepEqual(ui.picked.map((pick) => pick.id), ['m-late']);
  } finally { await ui.close(); }
});

test('a day picked in the calendar of the filter searches without a word, and its tag takes it off', async () => {
  const ui = await openRail(daemon({ ...list, found: [found('m-7', 'Coupons', { match: 'period', excerpt: [], active_at: NOW })] }));
  try {
    await ui.until(() => !!ui.row('m-1'), 'the list');
    await ui.filter();
    await ui.click(document.querySelector('[data-mission-by-date]'));
    const today = () => ui.all('button', document).find((node) => node.textContent?.trim() === 'Today');
    await ui.until(() => !!today(), 'the calendar');
    const panel = () => document.querySelector('[data-mission-filter]');
    assert.ok(panel()!.querySelector('[role="grid"]'), 'in the menu itself, not in a box beside it');
    await ui.until(() => ui.asked('/missions/days').length > 0, 'the days that had missions');
    await ui.click(panel()!.querySelector('[data-mission-filter-back]'));
    await ui.until(() => !!panel()!.querySelector('[data-mission-view="archives"]'), 'the choices again');
    assert.equal(document.activeElement, panel()!.querySelector('[data-mission-by-date]'));
    await ui.click(panel()!.querySelector('[data-mission-by-date]'));
    await ui.until(() => !!today(), 'the calendar again');
    await ui.click(today());
    await ui.until(() => !panel(), 'the menu to uncover the results');
    await ui.until(() => ui.all('[data-mission-search-row]').length === 1, 'the results');
    assert.ok(ui.host.querySelector('[data-filter-dot]'), 'the filter says that one is on');
    const url = new URL(ui.asked('/missions/find')[0]!.url, 'http://localhost');
    assert.equal(url.searchParams.get('q'), null);
    const since = Number(url.searchParams.get('since'));
    const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    assert.equal(since, midnight.getTime());
    await ui.click(ui.host.querySelector('[data-mission-search-results] button'));
    await ui.until(() => !!ui.row('m-1'), 'the list again');
  } finally { await ui.close(); }
});

test('a search result restores or archives from its right-click menu', async () => {
  const ui = await openRail(daemon({ ...list, found: [found('m-8', 'Older', { archived: true })] }));
  try {
    await ui.type('code');
    const result = () => ui.host.querySelector('[data-mission-search-row="m-8"]');
    await ui.until(() => !!result(), 'the result');
    const open = () => ui.React.act(async () => { result()!.dispatchEvent(new ui.dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); });
    await open();
    assert.equal(!!ui.item('Rename'), false, 'the rest of the menu would be a guess');
    await ui.click(ui.item('Restore'));
    await ui.until(() => !result()!.hasAttribute('data-mission-archived') && ui.asked('/m-8/unarchive').length === 1, 'the badge to go');
    await open();
    assert.ok(ui.item('Archive'));
  } finally { await ui.close(); }
});

test('the query and the answer are read defensively', () => {
  assert.equal(isSearching(NO_SEARCH), false);
  assert.equal(isSearching({ ...NO_SEARCH, q: '  ' }), false);
  assert.equal(isSearching({ ...NO_SEARCH, group: { id: 'jobs:shop', title: 'Shop' } }), true);
  const query = new URL(missionSearchUrl({ q: ' code ', period: { from: '2026-12-24', to: '2026-12-26' }, group: { id: 'jobs:shop', title: 'Shop' } }, 'c1'), 'http://localhost').searchParams;
  assert.deepEqual([query.get('q'), query.get('group'), query.get('before')], ['code', 'jobs:shop', 'c1']);
  assert.equal(Number(query.get('since')), new Date(2026, 11, 24).getTime());
  assert.equal(Number(query.get('until')), new Date(2026, 11, 27).getTime() - 1, 'the last day counts whole');
  const answer = readMissionSearchAnswer({ results: [found('m-1', 'A', { excerpt: null }), { nope: 1 }, null], next: 4 });
  assert.equal(answer.results.length, 1);
  assert.deepEqual(answer.results[0]!.excerpt, []);
  assert.equal(answer.next, null);
  assert.deepEqual(readMissionSearchAnswer('x'), { results: [], indexing: false, next: null });
  assert.equal(resultMoment({ ...answer.results[0]!, match: 'period', active_at: 7 }), 7);
  assert.deepEqual(periodShortcuts(new Date(2027, 0, 1, 9)).map(({ period }) => `${period.from}/${period.to}`),
    ['2027-01-01/2027-01-01', '2026-12-31/2026-12-31', '2026-12-26/2027-01-01', '2027-01-01/2027-01-01']);
});
