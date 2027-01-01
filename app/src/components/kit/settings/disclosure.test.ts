import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Disclosure } from './disclosure';

test('it unfolds on a click and says so', async () => {
  const seen: boolean[] = [];
  const page = await mount(h(Disclosure, { title: 'Technical', summary: '3', onOpenChange: (o) => seen.push(o) }, h('p', null, 'Inside')));
  const button = page.get('button');
  assert.equal(button.textContent, 'Technical3');
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.ok(!page.document.querySelector('p'));
  await page.click(button);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(page.document.getElementById(button.getAttribute('aria-controls')!)?.textContent, 'Inside');
  assert.deepEqual(seen, [true]);
  await page.unmount();
});

test('controlled, it follows its owner', async () => {
  const page = await mount(h(Disclosure, { title: 'Technical', open: false }, h('p')));
  await page.click(page.get('button'));
  assert.ok(!page.document.querySelector('p'));
  await page.render(h(Disclosure, { title: 'Technical', open: true }, h('p')));
  assert.ok(page.document.querySelector('p'));
  await page.unmount();
});
