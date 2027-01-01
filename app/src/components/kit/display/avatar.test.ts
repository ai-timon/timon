import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, act } from 'react';
import { mount } from '../test-support';
import { Avatar } from './avatar';

test('a failed image falls back to initials with the full accessible name', async () => {
  const page = await mount(h(Avatar, { name: 'Alex Lee', src: '/portrait' }));
  assert.equal(page.get('img').getAttribute('alt'), 'Alex Lee');
  await act(async () => { page.get('img').dispatchEvent(new Event('error')); });
  assert.equal(page.get('[role="img"]').getAttribute('aria-label'), 'Alex Lee');
  assert.equal(page.get('span').textContent, 'AL');
  await page.render(h(Avatar, { name: 'Alex Lee', src: '/new', decorative: true }));
  assert.equal(page.get('img').getAttribute('alt'), '');
  await page.unmount();
});
