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
  assert.ok(!page.document.querySelector('[role=dialog]'));
  await page.unmount();
});

test('measured providers share a two-column grid, the others take a full row', async () => {
  const providers = [
    { name: 'One', mark: null, fiveHours: { used: 42, reset: '18:00' } },
    { name: 'Two', mark: null, sevenDays: { used: 91 } },
    { name: 'Three', mark: null, note: 'Not connected' },
  ];
  const page = await mount(h(QuotaPanel, { providers, variant: 'wide-tile' }));
  const grid = page.get('[data-quota-grid]');
  assert.match(grid.getAttribute('class')!, /\bgrid-cols-2\b/);
  assert.deepEqual(Array.from(grid.querySelectorAll(':scope > section')).map(tile => tile.getAttribute('aria-label')), ['One', 'Two']);
  assert.match(page.get('[data-quota-rows]').textContent!, /Three.*Not connected/);
  // The tile shows the time alone; the meter keeps the sentence.
  assert.ok(!grid.textContent!.includes('Resets'));
  assert.match(page.get('[role=meter]').getAttribute('aria-valuetext')!, /Resets at 18:00/);
  await page.unmount();
});
