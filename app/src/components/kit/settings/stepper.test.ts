import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Stepper } from './stepper';

test('it moves one notch and stops at its bounds', async () => {
  const seen: number[] = [];
  const props = { min: 70, max: 105, step: 10, onValueChange: (v: number) => seen.push(v), formatValue: (v: number) => v + ' %' };
  const page = await mount(h(Stepper, { ...props, value: 100 }));
  assert.equal(page.get('output').textContent, '100 %');
  await page.click(page.get('[aria-label=Decrease]'));
  await page.click(page.get('[aria-label=Increase]'));
  assert.deepEqual(seen, [90, 105]);
  await page.render(h(Stepper, { ...props, value: 70 }));
  assert.ok(page.get<HTMLButtonElement>('[aria-label=Decrease]').disabled);
  await page.unmount();
});
