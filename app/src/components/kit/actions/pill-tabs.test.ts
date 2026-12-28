import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, useState } from 'react';
import { mount } from '../test-support';
import { PillTabs } from './pill-tabs';

test('one tab stop follows selection, skipping disabled choices and wrapping', async () => {
  function View() {
    const [value, setValue] = useState('a');
    return h(PillTabs, { 'aria-label': 'View', value, onValueChange: setValue, options: [
      { label: 'Table', value: 'a' }, { label: 'Map', value: 'b', disabled: true }, { label: 'List', value: 'c' },
    ] });
  }
  const page = await mount(h(View));
  const chosen = () => page.get('[role=radio][aria-checked=true][tabindex="0"]');
  chosen().focus();
  await page.key('ArrowRight');
  assert.equal(chosen().textContent, 'List');
  assert.equal(page.document.activeElement, chosen());
  await page.key('ArrowRight');
  assert.equal(chosen().textContent, 'Table');
  await page.key('ArrowLeft');
  assert.equal(chosen().textContent, 'List');
  assert.equal(page.document.querySelectorAll('[tabindex="0"]').length, 1);
  await page.unmount();
});
