import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { ChoiceGrid } from './choice-grid';

const options = ['a', 'b', 'c', 'd'].map((value) => ({ value, label: value.toUpperCase(), preview: null, disabled: value === 'b' }));

test('arrows skip a disabled choice', async () => {
  const seen: string[] = [];
  const page = await mount(h(ChoiceGrid, { label: 'Style', value: 'a', options, onValueChange: (v) => seen.push(v) }));
  page.get('[aria-checked=true]').focus();
  await page.key('ArrowRight');
  await page.key('ArrowLeft');
  assert.deepEqual(seen, ['c', 'a']);
  await page.unmount();
});

test('folded, the chosen one still shows', async () => {
  const page = await mount(h(ChoiceGrid, { label: 'Style', value: 'd', options, limit: 2, onValueChange: () => {} }));
  const labels = () => Array.from(page.document.querySelectorAll('[role=radio]')).map((r) => r.textContent).join('');
  assert.equal(labels(), 'AD');
  await page.click(page.get('[aria-expanded=false]'));
  assert.equal(labels(), 'ABCD');
  assert.equal(page.get('[aria-expanded=true]').textContent, 'See less');
  await page.unmount();
});
