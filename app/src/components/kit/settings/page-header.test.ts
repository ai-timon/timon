import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { PageHeader } from './page-header';

test('a sub-page leads back, a first page does not', async () => {
  let back = 0;
  const page = await mount(h(PageHeader, { title: 'Claude', parent: 'Models', status: 'Saved', onBack: () => { back += 1; } }));
  assert.equal(page.get('h2').textContent, 'Claude');
  assert.match(page.get('header').textContent!, /Saved/);
  await page.click(page.get('[aria-label=Back]'));
  await page.click(page.get('button[tabindex="-1"]'));
  assert.equal(back, 2);
  await page.render(h(PageHeader, { title: 'Models' }));
  assert.ok(!page.document.querySelector('button'));
  await page.unmount();
});
