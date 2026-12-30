import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Radio } from './radio';

test('a labelled group submits just the chosen option and ignores disabled choices', async () => {
  const choices: string[] = [];
  const page = await mount(h('form', null, h(Radio, { name: 'mode', label: 'Mode', defaultValue: 'a',
    options: [{ value: 'a', label: 'One' }, { value: 'b', label: 'Two', help: 'Twice' }, { value: 'c', label: 'Three', disabled: true }],
    onValueChange: (value) => choices.push(value) })));
  assert.equal(page.get('fieldset[role=radiogroup] legend').textContent, 'Mode');
  const second = page.get<HTMLInputElement>('input[value=b]');
  const submitted = () => new window.FormData(second.form!).getAll('mode');
  assert.deepEqual(submitted(), ['a']);
  assert.equal(page.document.getElementById(second.getAttribute('aria-describedby')!)?.textContent, 'Twice');
  await page.click(second.labels![0]!);
  const unavailable = page.get<HTMLInputElement>('input[value=c]');
  assert.equal(unavailable.disabled, true);
  await page.click(unavailable.labels![0]!);
  assert.deepEqual(choices, ['b']);
  assert.deepEqual(submitted(), ['b']);
  await page.unmount();
});
