import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { TopBar } from './top-bar';

test('the skip link leads, Basic omits agent tabs and Expert puts them before search', async () => {
  const bar = (expert: boolean) => h(TopBar, { expert, homeHref: '/', contentId: 'content', tabs: h('div', { role: 'tablist' }, 'Active'),
    search: h('button', null, 'Search'), notifications: h('button', null, 'Notifications'), menu: h('button', null, 'Menu') });
  const page = await mount(bar(false));
  assert.equal(page.get('header > :first-child').getAttribute('href'), '#content');
  assert.ok(!page.document.querySelector('[role="tablist"]'));
  await page.render(bar(true));
  assert.match(page.get('header').textContent ?? '', /ActiveSearchNotifications/);
  await page.unmount();
});
