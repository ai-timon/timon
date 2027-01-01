import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Kbd } from './kbd';

test('a shortcut is a key hint, not another action', async () => {
  const page = await mount(h('button', { 'aria-keyshortcuts': 'Control+k' }, h(Kbd, { sunken: true }, 'Ctrl K')));
  assert.equal(page.get('button > kbd').textContent, 'Ctrl K');
  assert.equal(page.get('kbd').tabIndex, -1);
  await page.unmount();
});
