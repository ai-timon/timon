import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { InlineConfirm } from './inline-confirm';

test('the focus lands on Cancel, Escape cancels, and the focus goes back', async () => {
  const seen: string[] = [];
  const ask = h(InlineConfirm, { message: 'Revoke access?', confirmLabel: 'Revoke', onConfirm: () => seen.push('yes'), onCancel: () => seen.push('no') });
  const page = await mount(h('div', null, h('button', { id: 'from' })));
  page.get('#from').focus();
  await page.render(h('div', null, h('button', { id: 'from' }), ask));
  const box = page.get('[role=alertdialog]');
  assert.equal(page.document.getElementById(box.getAttribute('aria-labelledby')!)?.textContent, 'Revoke access?');
  assert.equal(page.document.activeElement?.textContent, 'Cancel');
  await page.key('Escape');
  await page.click(box.querySelectorAll('button')[1]!);
  assert.deepEqual(seen, ['no', 'yes']);
  await page.render(h('div', null, h('button', { id: 'from' })));
  assert.equal(page.document.activeElement?.id, 'from');
  await page.unmount();
});
