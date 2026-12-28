import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { NotificationFeed } from './notification-feed';

test('the action of a notice runs without opening the notice', async () => {
  const done: string[] = [];
  const page = await mount(h(NotificationFeed, {
    items: [{ id: 'a', title: 'Lee is blocked', time: '10:00', unread: true, action: h('button', { id: 'go', onClick: () => done.push('action') }, 'Open') }],
    onOpen: () => done.push('open'), onMarkRead: () => {},
  }));
  assert.equal(page.document.querySelector('button button'), null);
  await page.click(page.get('#go'));
  assert.deepEqual(done, ['action']);
  await page.unmount();
});

test('new notices are announced once, urgent ones lead and answered questions disappear', async () => {
  const read = { id: 'a', title: 'Alex finished', time: '10:00', unread: false };
  const question = { id: 'b', title: 'Lee needs your answer', time: '10:05', unread: true, state: 'waiting' } as const;
  const opened: string[] = [];
  const marked: string[] = [];
  const feed = (items: Array<typeof read | (typeof question & { answered?: boolean })>) => h(NotificationFeed, {
    items, onOpen: id => opened.push(id), onMarkRead: id => marked.push(id),
  });
  const page = await mount(feed([read]));
  const live = page.get('[aria-live="polite"]');
  assert.equal(live.textContent, '');
  await page.render(feed([read, question]));
  assert.equal(live.textContent, question.title);
  const added = live.firstChild;
  await page.render(feed([read, question]));
  assert.equal(live.firstChild, added);
  const row = page.get('li:first-child button');
  assert.match(row.textContent!, /Lee needs your answer.*Unread/);
  await page.click(row);
  assert.deepEqual(opened, ['b']);
  const touch = (x: number) => [{ clientX: x, clientY: 0 }];
  row.dispatchEvent(Object.assign(new Event('touchstart', { bubbles: true }), { touches: touch(90) }));
  row.dispatchEvent(Object.assign(new Event('touchend', { bubbles: true }), { changedTouches: touch(8) }));
  assert.deepEqual(marked, ['b']);
  await page.render(feed([{ ...question, answered: true }]));
  assert.equal(page.document.querySelector('li'), null);
  assert.equal(live.textContent, '');
  assert.match(page.get('h3').textContent!, /Updates/);
  await page.unmount();
});
