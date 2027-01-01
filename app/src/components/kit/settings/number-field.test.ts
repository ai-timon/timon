import assert from 'node:assert/strict';
import test from 'node:test';
import { act, createElement as h, useState } from 'react';
import { mount } from '../test-support';
import { NumberField, type NumberFieldProps } from './number-field';

async function open(start: number, props: Partial<NumberFieldProps> = {}) {
  const seen: number[] = [];
  function Host() {
    const [value, set] = useState(start);
    return h(NumberField, { 'aria-label': 'Delay', ...props, value, onValueChange: (v) => { seen.push(v); set(v); } });
  }
  const page = await mount(h(Host));
  const input = () => page.get<HTMLInputElement>('input');
  const type = (text: string) => act(async () => {
    input().focus();
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
  const leave = () => act(async () => { input().blur(); });
  return { page, seen, input, type, leave };
}

test('a number is sent on Enter or on leaving, read with a comma, and Escape takes it back', async () => {
  const { page, seen, input, type, leave } = await open(5, { unit: 'min' });
  assert.equal(input().getAttribute('aria-valuetext'), '5 min');
  await type('12');
  assert.deepEqual(seen, []);
  await page.key('Enter');
  await type('2,5');
  await leave();
  await type('99');
  await page.key('Escape');
  assert.equal(input().value, '2.5');
  assert.deepEqual(seen, [12, 2.5]);
  await page.unmount();
});

test('arrows step within the bounds', async () => {
  const { page, seen, input } = await open(0.2, { step: 0.1, max: 0.3 });
  input().focus();
  await page.key('ArrowUp');
  await page.key('ArrowUp');
  assert.deepEqual(seen, [0.3]);
  await page.unmount();
});

test('a refused number is explained, or dropped when nobody shows why', async () => {
  const why: (string | null)[] = [];
  const first = await open(5, { min: 1, max: 10, integer: true, onRefusal: (r) => why.push(r) });
  await first.type('50');
  await first.page.key('Enter');
  assert.equal(why.at(-1), 'Enter a number from 1 to 10');
  assert.equal(first.input().getAttribute('aria-invalid'), 'true');
  await first.type('1.5');
  assert.equal(why.at(-1), 'Enter a whole number');
  await first.type('7');
  assert.equal(why.at(-1), null);
  await first.page.unmount();
  const second = await open(5);
  await second.type('abc');
  await second.leave();
  assert.equal(second.input().value, '5');
  assert.deepEqual(second.seen, []);
  await second.page.unmount();
});

test('live, each valid keystroke is sent', async () => {
  const { page, seen, type } = await open(5, { commit: 'live', max: 20 });
  await type('1');
  await type('150');
  assert.deepEqual(seen, [1]);
  await page.unmount();
});

test('zero reads as what it stands for, and leaves for a number', async () => {
  const { page, seen, input } = await open(0, { zero: { label: 'Unlimited', start: 20 } });
  const choice = page.get('[role=combobox]');
  assert.equal(choice.textContent, 'Unlimited');
  choice.focus();
  await page.key('ArrowDown');
  await page.key('End');
  await page.key('Enter');
  assert.deepEqual(seen, [20]);
  assert.equal(input().value, '20');
  const more = page.get('[aria-label="More choices"]');
  more.focus();
  await page.key('ArrowDown');
  await page.key('Enter');
  assert.deepEqual(seen, [20, 0]);
  await page.unmount();
});
