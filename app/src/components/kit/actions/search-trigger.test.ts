import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { SearchTrigger } from './search-trigger';

test('click and Ctrl K open the palette once, including in the phone bar', async () => {
  let opened = 0;
  const onOpen = () => { opened++; };
  const page = await mount(h(SearchTrigger, { onOpen }));
  const trigger = page.get('button');
  assert.equal(trigger.getAttribute('aria-haspopup'), 'dialog');
  assert.equal(trigger.getAttribute('aria-label'), 'Search (Ctrl K)');
  assert.equal(page.document.querySelector('input'), null);
  await page.click(trigger);
  await page.key('k', { ctrlKey: true });
  await page.key('k', { ctrlKey: true, repeat: true });
  await page.key('k', { ctrlKey: true, shiftKey: true });
  assert.equal(opened, 2);
  await page.render(h(SearchTrigger, { onOpen, variant: 'phone' }));
  assert.equal(page.get('button').getAttribute('aria-label'), 'Search (Ctrl K)');
  await page.key('k', { metaKey: true });
  await page.render(h(SearchTrigger, { onOpen, disabled: true }));
  await page.key('k', { ctrlKey: true });
  await page.click(page.get('button'));
  assert.equal(opened, 3);
  await page.unmount();
});
