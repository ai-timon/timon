import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, act } from 'react';
import { mount } from '../test-support';
import { Select } from './select';

const options = ['Apple', 'Pear', 'Mango', 'Plum', 'Banana', 'Orange'].map((label, index) => ({
  label, value: label.toLowerCase(), disabled: index === 1,
}));

test('arrows can reach disabled options, but only enabled choices commit', async () => {
  const changes: string[] = [];
  const page = await mount(h(Select, { label: 'Fruit', value: 'apple', options, onValueChange: (v) => changes.push(v) }));
  const field = page.get('[role=combobox]');
  field.focus();
  await page.key('ArrowDown');
  assert.equal(page.get('[role=listbox]').id, field.getAttribute('aria-controls'));
  assert.equal(page.get('[role=option][aria-selected=true]').textContent, 'Apple');
  assert.ok(page.document.querySelector('[data-native-view-cover]'));
  const active = () => page.document.getElementById(field.getAttribute('aria-activedescendant')!)!;
  await page.key('ArrowDown');
  assert.equal(active().getAttribute('aria-disabled'), 'true');
  await page.key('Enter');
  await page.click(active());
  assert.deepEqual(changes, []);
  await page.key('Home');
  await page.key('ArrowUp');
  assert.equal(active().textContent, 'Orange');
  await page.key('ArrowDown');
  assert.equal(active().textContent, 'Apple');
  await page.key('m');
  await page.key('Enter');
  assert.deepEqual(changes, ['mango']);
  assert.equal(field.getAttribute('aria-expanded'), 'false');
  assert.equal(page.document.querySelector('[role=listbox]'), null);
  assert.equal(page.document.activeElement, field);
  await page.unmount();
});

test('without a label, the field and its list take the name of the row, and an unknown value shows the placeholder', async () => {
  const page = await mount(h('div', null, h('span', { id: 'row' }, 'Default model'),
    h(Select, { 'aria-labelledby': 'row', size: 'sm', value: '', placeholder: 'Choose a model', options, onValueChange: () => {} })));
  const field = page.get('[role=combobox]');
  assert.equal(page.document.querySelector('label'), null);
  assert.equal(field.getAttribute('aria-labelledby'), 'row');
  assert.equal(field.textContent, 'Choose a model');
  await page.click(field);
  assert.equal(page.get('[role=listbox]').getAttribute('aria-labelledby'), 'row');
  await page.unmount();
});

test('Escape and Tab abandon the highlighted choice', async () => {
  const page = await mount(h(Select, { label: 'Fruit', value: 'apple', options, onValueChange: () => assert.fail() }));
  const field = page.get('button');
  field.focus();
  for (const key of ['Escape', 'Tab']) {
    await page.key(' ');
    await page.key('End');
    await page.key(key);
    assert.equal(field.getAttribute('aria-expanded'), 'false');
    if (key === 'Escape') assert.equal(page.document.activeElement, field);
  }
  await page.unmount();
});

test('the phone sheet filters a long list and accepts a result from the keyboard', async () => {
  let choice = '';
  const page = await mount(h(Select, { label: 'Fruit', value: 'apple', options: [
    ...options, ...options.map(({ label, value }) => ({ label: label + ' juice', value: value + '-juice' })),
  ], sheet: (content) => h('section', null, content), onValueChange: (value) => { choice = value; } }));
  Object.defineProperty(window, 'matchMedia', { value: () => ({ matches: true }) });
  await page.click(page.get('button'));
  const search = page.get<HTMLInputElement>('section input');
  assert.equal(page.document.activeElement, search);
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(search, 'pear juice');
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(page.document.querySelectorAll('[role=option]').length, 1);
  await page.key('Enter');
  assert.equal(choice, 'pear-juice');
  await page.unmount();
});
