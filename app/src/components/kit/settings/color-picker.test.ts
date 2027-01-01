import assert from 'node:assert/strict';
import test from 'node:test';
import { act, createElement as h } from 'react';
import { mount } from '../test-support';
import { ColorPicker } from './color-picker';

test('a swatch is chosen in one click, any other colour through the picker', async () => {
  const seen: string[] = [];
  const swatches = [{ value: '#AA3300', label: 'Rust' }, { value: '#224466', label: 'Navy' }];
  const page = await mount(h(ColorPicker, { value: '#aa3300', swatches, onValueChange: (v) => seen.push(v) }));
  assert.equal(page.get('[aria-label=Rust]').getAttribute('aria-pressed'), 'true');
  await page.click(page.get('[aria-label=Navy]'));
  const free = page.get<HTMLInputElement>('input[type=color]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(free, '#123456');
    free.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.deepEqual(seen, ['#224466', '#123456']);
  await page.unmount();
});
