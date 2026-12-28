import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, act } from 'react';
import { mount } from '../test-support';
import { Drawer } from './drawer';

test('details leave the page usable, a form takes a modal and a phone gets a sheet', async () => {
  let open = true;
  const props = { title: 'Details', open, onOpenChange: (value: boolean) => { open = value; } };
  const page = await mount(h(Drawer, props));
  const details = page.get('[role="complementary"]');
  assert.equal(page.document.getElementById(details.getAttribute('aria-labelledby')!)?.textContent, 'Details');
  assert.equal(page.document.querySelector('[aria-modal]'), null);
  await page.key('Escape');
  assert.equal(open, false);
  await page.render(h(Drawer, { ...props, variant: 'modal' },
    h('input', { type: 'hidden' }), h('input', { disabled: true }), h('textarea')));
  assert.ok(page.get('[role="dialog"][aria-modal="true"]'));
  assert.ok(page.document.activeElement === page.get('textarea'));
  await act(async () => { window.innerWidth = 390; window.dispatchEvent(new Event('resize')); });
  await page.render(h(Drawer, props));
  assert.ok(page.get('[role="dialog"][aria-modal="true"]'));
  await page.unmount();
});
