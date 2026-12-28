import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, act } from 'react';
import { mount } from '../test-support';
import { Tooltip } from './tooltip';

test('a hint describes the focused button until Escape and stays off a phone', async () => {
  const page = await mount(h(Tooltip, { label: 'Copy', children: h('button', { 'aria-label': 'Copy' }) }));
  const button = page.get('button');
  await act(async () => button.focus());
  assert.equal(button.getAttribute('aria-describedby'), page.get('[role="tooltip"]').id);
  await page.key('Escape');
  assert.ok(page.document.activeElement === button);
  assert.equal(page.document.querySelector('[role="tooltip"]'), null);
  await act(async () => { window.innerWidth = 375; window.dispatchEvent(new Event('resize')); button.blur(); button.focus(); });
  assert.equal(page.document.querySelector('[role="tooltip"]'), null);
  const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  assert.equal(button.dispatchEvent(escape), true, 'the enclosing phone sheet still receives Escape');
  await page.unmount();
});
