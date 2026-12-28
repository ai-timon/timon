import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Popover } from './popover';

test('the trigger names its open panel and Escape goes back to it', async () => {
  const page = await mount(h(Popover, { trigger: h('button', null, 'Pick'), title: 'Colour' }, h('input')));
  const trigger = page.get('button');
  await page.click(trigger);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(trigger.getAttribute('aria-controls'), page.get('[role="dialog"]').id);
  assert.ok(page.document.activeElement === page.get('input'));
  await page.key('Escape');
  assert.ok(page.document.activeElement === trigger);
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  await page.click(trigger);
  await page.key('Tab');
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  await page.unmount();
});
