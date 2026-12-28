import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { QuotaPanel } from './quota-panel';

test('only measured windows get meters and Escape returns to the opener', async () => {
  const page = await mount(h('button', {}, 'Open'));
  const opener = page.document.body.appendChild(page.document.createElement('button'));
  opener.focus();
  let closed = false;
  const providers = [{ name: 'Test', mark: null, fiveHours: { used: 42, reset: '18:00' },
    history: [{ day: 'Monday', used: null }, { day: 'Tuesday', used: 20 }] }];
  await page.render(h(QuotaPanel, { providers, returnFocus: { current: opener }, onClose: () => { closed = true; } }));
  assert.equal(page.get('[role=dialog]').getAttribute('aria-label'), 'Quotas');
  assert.equal(page.document.querySelectorAll('[role=meter]').length, 1);
  assert.match(page.get('[role=meter]').getAttribute('aria-valuetext')!, /42%.*5 hours.*18:00/);
  assert.match(page.get('ol').textContent!, /Monday.*No reading yet.*Tuesday.*20%/);
  await page.key('Escape');
  assert.ok(closed);
  assert.equal(page.document.activeElement, opener);
  await page.render(h(QuotaPanel, { providers, variant: 'wide-tile' }));
  assert.equal(page.document.querySelector('[role=dialog]'), null);
  await page.unmount();
});
