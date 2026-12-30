import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Switch } from './switch';

test('the row toggles immediately without submitting the form', async () => {
  const changes: boolean[] = [];
  const props = { label: 'Show the map', onCheckedChange: (next: boolean) => changes.push(next) };
  const page = await mount(h(Switch, { ...props, checked: false }));
  const button = page.get<HTMLButtonElement>('button[role=switch]');
  assert.equal(button.type, 'button');
  assert.equal(button.labels[0]?.textContent, 'Show the map');
  await page.click(page.get('label'));
  await page.render(h(Switch, { ...props, checked: true }));
  assert.equal(button.getAttribute('aria-checked'), 'true');
  await page.click(button);
  await page.render(h(Switch, { ...props, checked: true, 'aria-disabled': true }));
  await page.click(button);
  assert.deepEqual(changes, [true, false]);
  await page.unmount();
});
