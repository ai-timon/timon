import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, act } from 'react';
import { mount } from '../test-support';
import { NavItem } from './nav-item';

test('a number is drawn as a count and zero draws nothing', async () => {
  const item = (count: number) => h(NavItem, { href: '/decisions', label: 'Decisions', icon: h('svg'), count, attention: true });
  const page = await mount(item(2));
  assert.equal(page.get('a').textContent, 'Decisions2');
  await page.render(item(0));
  assert.equal(page.get('a').textContent, 'Decisions');
  assert.equal(page.get('a').getAttribute('aria-label'), 'Decisions');
  await page.unmount();
});

test('a current rail link keeps its name and waiting count on the icon', async () => {
  const page = await mount(h(NavItem, { variant: 'rail', href: '/decisions', label: 'Decisions', icon: h('svg'), count: 2, countLabel: '2 waiting', active: true }));
  const link = page.get('a');
  assert.equal(link.getAttribute('aria-label'), 'Decisions, 2 waiting');
  assert.equal(link.getAttribute('aria-current'), 'page');
  assert.equal(link.textContent, '');
  await act(async () => link.focus());
  assert.equal(page.get('[role="tooltip"]').textContent, 'Decisions, 2 waiting');
  await page.unmount();
});
