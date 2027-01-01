import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { StatusDot } from './status-dot';

test('the dot is decorative and even the compact tab keeps the state name', async () => {
  const page = await mount(h(StatusDot, { state: 'working' }));
  for (const [state, label] of [
    ['working', 'Working'], ['waiting', 'Waiting for your answer'], ['blocked', 'Blocked'], ['idle', 'Idle'], ['done', 'Done'],
  ] as const) {
    await page.render(h(StatusDot, { state, compact: true, size: 'micro' }));
    assert.equal(page.get('span').textContent, label);
    assert.equal(page.get('[aria-hidden]').textContent, '');
  }
  await page.unmount();
});

test('a label says the state in the words of its place', async () => {
  const page = await mount(h(StatusDot, { state: 'done', label: 'Connected' }));
  assert.equal(page.get('span').textContent, 'Connected');
  await page.unmount();
});
