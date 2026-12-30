import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { QuotaRings } from './quota-rings';

test('all providers stay on a single trigger, the busiest reading wins and missing data stays missing', async () => {
  let opened = false;
  const providers = [null, 42, 70, 90, 100].map((used, i) => ({ name: 'P' + i, mark: null, fiveHours: { used, reset: '18:00' } }));
  const page = await mount(h(QuotaRings, { providers, onClick: () => { opened = true; } }));
  const trigger = page.get('button');
  assert.equal(page.document.querySelectorAll('svg').length, 5);
  assert.equal(trigger.textContent, '100%');
  assert.match(trigger.getAttribute('aria-label')!, /No reading yet.*42%.*Calm.*Soon full.*Almost full.*Limit reached.*18:00/);
  await page.click(trigger);
  assert.ok(opened);
  await page.render(h(QuotaRings, { providers: providers.slice(0, 1) }));
  assert.equal(trigger.textContent, '');
  await page.unmount();
});
