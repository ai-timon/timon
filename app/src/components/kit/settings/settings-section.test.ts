import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { SettingsSection } from './settings-section';

test('the title names the group, which holds its scope, its action and its rows', async () => {
  const page = await mount(h(SettingsSection, { title: 'Devices', scope: 'For you', actions: h('button', null, 'Add') }, h('p', null, 'Laptop')));
  const group = page.get('section');
  assert.equal(page.document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent, 'Devices');
  assert.equal(group.textContent, 'DevicesFor youAddLaptop');
  await page.render(h(SettingsSection, null, h('p', null, 'Laptop')));
  assert.ok(!page.document.querySelector('h3'));
  assert.ok(!page.get('section').hasAttribute('aria-labelledby'));
  await page.unmount();
});
