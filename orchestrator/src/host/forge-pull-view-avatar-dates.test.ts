/**
 * Picture addresses and dates of a pull request page: query keys named like a
 * member of Object.prototype, and dates written with a time zone offset.
 */
import '../test-home.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { githubAvatarUrl, parsePullEventsPage, parsePullRequestPage } from './forge-pull-view.js';

const SHA = 'b'.repeat(40);

/** The least a page needs to be read: a number, a state and an address. */
const PAGE = { number: 42, state: 'OPEN', url: 'https://github.com/acme/widgets/pull/42' };

test('a picture address whose query key is a name of Object.prototype is refused, never thrown on', () => {
  for (const key of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    const address = `https://avatars.githubusercontent.com/u/1?${key}=1`;
    assert.equal(githubAvatarUrl(address), null, address);
  }
});

test('a date keeps its time zone offset, and an impossible one is dropped', () => {
  const dateOf = (authoredDate: unknown) =>
    parsePullRequestPage(JSON.stringify({ ...PAGE, commits: [{ oid: SHA, messageHeadline: 'x', authoredDate }] }))?.commits[0]?.date;
  for (const kept of [
    '2026-10-12T10:00:00Z',
    '2026-10-12T10:00:00.123Z',
    '2026-10-12T10:00:00+02:00',
    '2026-10-12T10:00:00-05:00',
    '2026-10-12T10:00:00.123+00:00',
    '2026-10-12T10:00:00+05:30',
  ]) {
    assert.equal(dateOf(kept), kept);
  }
  for (const dropped of [
    'not-a-date',
    '2026-10-12T10:00:00+99:99',
    '2026-10-12T10:00:00+24:00',
    '2026-10-12T10:00:00+02:60',
    '2026-10-12T10:00:00+02:00Z',
    '2026-10-12T10:00:00+02:00 junk',
    '2026-13-12T10:00:00+02:00',
    '2026-10-12T:::Z',
    42,
  ]) {
    assert.equal(dateOf(dropped), '', String(dropped));
  }
});

test('dates written in different time zones are ordered by the moment they name', () => {
  const comment = (body: string, createdAt: string) => ({ author: { login: 'maintainer' }, body, createdAt });
  const page = parsePullRequestPage(JSON.stringify({
    ...PAGE,
    comments: [comment('second', '2026-10-12T09:00:00Z'), comment('first', '2026-10-12T10:00:00+02:00'), comment('undated', 'not-a-date')],
  }));
  assert.deepEqual(page?.timeline.map((entry) => entry.kind === 'comment' && entry.body), ['undated', 'first', 'second']);

  const label = (name: string, createdAt: string) => ({ __typename: 'LabeledEvent', createdAt, actor: null, label: { name } });
  const read = parsePullEventsPage(JSON.stringify({ data: { repository: { pullRequest: {
    timelineItems: { totalCount: 2, nodes: [label('second', '2026-10-12T09:00:00Z'), label('first', '2026-10-12T10:00:00+02:00')] },
  } } } }), 'acme/widgets');
  assert.deepEqual(read?.events.map((event) => 'label' in event && event.label.name), ['first', 'second']);
});
