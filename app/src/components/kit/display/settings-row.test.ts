import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { SettingsRow } from './settings-row';

test('a switch is named and explained by the row, and clicking its text toggles it', async () => {
  const row = (disabled: boolean) => h(SettingsRow, {
    title: 'Updates', description: disabled ? 'Offline' : 'Get updates automatically', variant: 'switch', disabled,
    control: props => h('input', { ...props, type: 'checkbox' }),
  });
  const page = await mount(row(false));
  const input = page.get<HTMLInputElement>('input');
  const label = page.document.getElementById(input.getAttribute('aria-labelledby')!)!;
  assert.equal(label.textContent, 'Updates');
  await page.click(label);
  assert.equal(input.checked, true);
  await page.render(row(true));
  assert.equal(page.document.getElementById(input.getAttribute('aria-describedby')!)?.textContent, 'Offline');
  await page.click(label);
  assert.equal(input.checked, true);
  assert.ok(input.disabled);
  await page.unmount();
});

test('beside other actions, the text still toggles the switch and an action does not', async () => {
  let toggled = 0; let reset = 0;
  const page = await mount(h(SettingsRow, {
    title: 'Updates', variant: 'switch', aside: h('button', { id: 'reset', onClick: () => { reset += 1; } }),
    control: props => h('button', { ...props, role: 'switch', onClick: () => { toggled += 1; } }),
  }));
  await page.click(page.document.getElementById(page.get('[role=switch]').getAttribute('aria-labelledby')!)!);
  assert.equal(toggled, 1);
  await page.click(page.get('#reset'));
  assert.deepEqual([toggled, reset], [1, 1]);
  await page.click(page.get('[role=switch]'));
  assert.equal(toggled, 2);
  await page.unmount();
});

test('a link row opens its page, and the control it carries keeps its own click', async () => {
  let opened = 0; let toggled = 0;
  const page = await mount(h(SettingsRow, {
    title: 'Dreams', description: 'At 6', variant: 'link', onOpen: () => { opened += 1; },
    control: () => h('button', { role: 'switch', onClick: () => { toggled += 1; } }),
  }));
  const link = page.get('button[aria-labelledby]');
  assert.equal(page.document.getElementById(link.getAttribute('aria-labelledby')!)?.textContent, 'Dreams');
  await page.click(page.get('[role=switch]'));
  assert.deepEqual([opened, toggled], [0, 1]);
  await page.click(link);
  assert.equal(opened, 1);
  await page.unmount();
});

test('an error is announced and describes the control', async () => {
  const page = await mount(h(SettingsRow, { title: 'Delay', variant: 'field', error: 'Too long', below: h('p', { id: 'below' }), control: props => h('input', props) }));
  assert.equal(page.get('[role=alert]').textContent, 'Too long');
  assert.match(page.document.getElementById(page.get('input').getAttribute('aria-describedby')!)!.textContent!, /Too long/);
  assert.ok(page.get('#below'));
  await page.unmount();
});
