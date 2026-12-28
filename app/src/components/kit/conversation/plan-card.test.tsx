import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { PlanCard } from './plan-card';

test('steps show owners, only one group opens and the launch count follows the steps', async () => {
  let launched = false;
  const groups = ['Indigo', 'Blue'].map(name => ({ title: name, steps: [{ name, title: 'Check' }], settings: <input /> }));
  const page = await mount(<PlanCard title="Release" groups={groups} onLaunch={() => { launched = true; }} />);
  assert.equal(page.get('ol li:last-child span').textContent, 'Blue');
  const buttons = Array.from(page.document.querySelectorAll('button'));
  await page.click(buttons[2]!);
  await page.click(buttons[0]!);
  await page.click(buttons[1]!);
  assert.equal(buttons[0]!.getAttribute('aria-expanded'), 'false');
  assert.equal(buttons[1]!.getAttribute('aria-expanded'), 'true');
  assert.equal(buttons[3]!.textContent, 'Launch the 2 tasks');
  await page.click(buttons[3]!);
  assert.equal(launched, true);
  await page.unmount();
});
