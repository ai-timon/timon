import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Logo } from './logo';

test('the drawing is decorative inside the named Home or Cockpit link', async () => {
  const page = await mount(h(Logo, { href: '/' }));
  assert.equal(page.get('a').getAttribute('aria-label'), 'Timon, Home');
  assert.equal(page.get('svg').getAttribute('aria-hidden'), 'true');
  await page.render(h(Logo, { expert: true, href: '/cockpit', variant: 'full' }));
  assert.equal(page.get('a').getAttribute('aria-label'), 'Timon, Cockpit');
  assert.equal(page.get('a').getAttribute('href'), '/cockpit');
  await page.unmount();
});
