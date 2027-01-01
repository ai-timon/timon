import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, useState } from 'react';
import { mount } from '../test-support';
import { Slider } from './slider';

test('the value and its unit follow ten-step page jumps, bounded by the range', async () => {
  function Volume() {
    const [value, setValue] = useState(85);
    return h(Slider, { label: 'Volume', variant: 'with-bounds', value, min: 5, max: 95, step: 2,
      formatValue: (n) => n + '%', onValueChange: setValue });
  }
  const page = await mount(h(Volume));
  const range = page.get<HTMLInputElement>('input[type=range]');
  assert.equal(range.labels?.[0]?.textContent, 'Volume');
  assert.equal(range.getAttribute('aria-valuetext'), '85%');
  assert.match(page.document.body.textContent!, /5%95%/);
  range.focus();
  await page.key('PageUp');
  assert.equal(range.getAttribute('aria-valuetext'), '95%');
  await page.key('PageDown');
  assert.equal(range.getAttribute('aria-valuetext'), '75%');
  await page.unmount();
});
