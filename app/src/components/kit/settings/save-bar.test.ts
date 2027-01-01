import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { SaveBar } from './save-bar';

test('it counts the changes, saves or cancels, and waits while one is invalid', async () => {
  const seen: string[] = [];
  const on = { onSave: () => seen.push('save'), onCancel: () => seen.push('cancel') };
  const page = await mount(h(SaveBar, { count: 1, ...on }));
  const [cancel, save] = Array.from(page.document.querySelectorAll('button'));
  assert.equal(page.get('[role=status]').textContent, '1 change');
  await page.click(save!);
  await page.click(cancel!);
  assert.deepEqual(seen, ['save', 'cancel']);
  await page.render(h(SaveBar, { count: 3, blocked: true, ...on }));
  assert.equal(page.get('[role=status]').textContent, '3 changes');
  assert.ok(save!.disabled);
  await page.unmount();
});
