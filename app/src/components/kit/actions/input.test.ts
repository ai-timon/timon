import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, useState } from 'react';
import { mount } from '../test-support';
import { Input } from './input';

test('required, validation, help and external hint stay attached to the input', async () => {
  const page = await mount(h(Input, { id: 'title', label: 'Title', help: 'Use a verb', error: 'Add a title', required: true, 'aria-describedby': 'extra' }));
  const input = page.get<HTMLInputElement>('input');
  assert.equal(input.labels?.[0]?.textContent, 'Title Required');
  assert.equal(input.required, true);
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.equal(input.getAttribute('aria-describedby'), 'title-error title-help extra');
  assert.equal(page.get('#title-error').textContent, 'Add a title');
  await page.unmount();
});

test('Escape clears a controlled search even while loading and respects read-only', async () => {
  function Search() {
    const [value, setValue] = useState('paper');
    return h(Input, { label: 'Filter', loading: true, value, type: 'search', onChange: (event) => setValue(event.target.value) });
  }
  const page = await mount(h(Search));
  const input = page.get<HTMLInputElement>('input');
  assert.equal(page.get('[role=status]').textContent, 'Searching…');
  assert.equal(input.disabled, false);
  input.focus();
  await page.key('Escape');
  await page.render(h(Search));
  assert.equal(input.value, '');
  assert.equal(page.document.activeElement, input);
  await page.render(h(Input, { label: 'Filter', type: 'search', defaultValue: 'fixed', readOnly: true }));
  page.get('input').focus();
  await page.key('Escape');
  assert.equal(page.get<HTMLInputElement>('input').value, 'fixed');
  await page.unmount();
});

test('without a label, the field takes the name of its row', async () => {
  const page = await mount(h('div', null, h('span', { id: 'row' }, 'Name'), h(Input, { size: 'sm', 'aria-labelledby': 'row' })));
  assert.ok(!page.document.querySelector('label'));
  assert.equal(page.get('input').getAttribute('aria-labelledby'), 'row');
  await page.unmount();
});
