import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { IconButton } from './icon-button';

test('a toggle keeps its accessible name and focus while busy', async () => {
  let clicks = 0;
  const props = { 'aria-label': 'Mute', 'aria-pressed': true, icon: h('svg'), onClick: () => { clicks++; } };
  const page = await mount(h(IconButton, props));
  const button = page.get<HTMLButtonElement>('button');
  assert.equal(button.type, 'button');
  assert.equal(button.getAttribute('aria-label'), 'Mute');
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  assert.equal(button.title, 'Mute');
  assert.ok(page.get('[aria-hidden="true"] svg'));
  button.focus();
  await page.click(button);
  await page.render(h(IconButton, { ...props, loading: true }));
  assert.equal(button.getAttribute('aria-busy'), 'true');
  assert.equal(page.document.activeElement, button);
  await page.click(button);
  assert.equal(clicks, 1);
  await page.unmount();
});
