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
