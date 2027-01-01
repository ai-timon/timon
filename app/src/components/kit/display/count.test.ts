import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Count } from './count';

test('the exact count remains available above the cap and in the rail', async () => {
  const page = await mount(h(Count, { value: 99 }));
  assert.equal(page.get('span').textContent, '99');
  await page.render(h(Count, { variant: 'badge', value: 124, attention: true }));
  assert.equal(page.get('[aria-hidden="true"]').textContent, '99+');
  assert.equal(page.get('span > span').textContent, '124');
  await page.render(h(Count, { variant: 'dot', value: 2 }));
  assert.equal(page.get('span').textContent, '2');
  await page.render(h(Count, { value: 1, 'aria-hidden': true }));
  assert.equal(page.get('span').getAttribute('aria-hidden'), 'true');
  await page.unmount();
});
