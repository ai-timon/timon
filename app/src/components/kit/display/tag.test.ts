import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Tag } from './tag';

test('only a filter toggles and only the remove button deletes a tag', async () => {
  const common = { family: 'teal', label: 'Design' } as const;
  const page = await mount(h(Tag, common));
  assert.equal(page.document.querySelector('button'), null);
  let pressed = false;
  await page.render(h(Tag, { ...common, variant: 'clickable', pressed, onPressedChange: next => { pressed = next; } }));
  assert.equal(page.get('button').getAttribute('aria-pressed'), 'false');
  await page.click(page.get('button'));
  assert.equal(pressed, true);
  let removed = 0;
  await page.render(h(Tag, { ...common, variant: 'removable', onRemove: () => { removed++; } }));
  const remove = page.get('button[aria-label="Remove Design"]');
  remove.focus();
  await page.key('Backspace');
  assert.equal(removed, 1);
  await page.unmount();
});
