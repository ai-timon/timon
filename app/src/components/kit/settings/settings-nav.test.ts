import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { SettingsNav } from './settings-nav';

const groups = [{ title: 'Personal', items: h('a', { href: '#a' }, 'A') }, { title: 'System', items: h('a', { href: '#b' }, 'B') }];

test('arrows walk across the groups and the footer', async () => {
  const page = await mount(h(SettingsNav, { label: 'Categories', groups, footer: h('a', { href: '#c' }, 'C') }));
  assert.equal(page.get('nav').getAttribute('aria-label'), 'Categories');
  assert.equal(page.document.querySelectorAll('[role=group]').length, 2);
  page.get('a').focus();
  await page.key('ArrowDown');
  assert.equal(page.document.activeElement?.textContent, 'B');
  await page.key('ArrowDown');
  await page.key('ArrowDown');
  assert.equal(page.document.activeElement?.textContent, 'A');
  await page.key('ArrowUp');
  assert.equal(page.document.activeElement?.textContent, 'C');
  await page.unmount();
});

test('the rail keeps the names of its groups for screen readers only', async () => {
  const page = await mount(h(SettingsNav, { label: 'Categories', groups, variant: 'rail' }));
  assert.equal(page.get('[role=group]').getAttribute('aria-label'), 'Personal');
  assert.equal(page.get('nav').textContent, 'AB');
  await page.unmount();
});
