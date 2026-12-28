import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { StatusPill } from './status-pill';

test('the pill keeps its word before the optional detail and takes no focus', async () => {
  const page = await mount(h(StatusPill, { state: 'working', detail: '38 min' }));
  assert.equal(page.get('span').textContent, 'Working · 38 min');
  assert.equal(page.get('span').tabIndex, -1);
  await page.render(h(StatusPill, { state: 'idle', surface: 'island' }));
  assert.equal(page.get('span').textContent, 'Idle');
  assert.ok(page.get('[aria-hidden="true"]'));
  await page.unmount();
});
