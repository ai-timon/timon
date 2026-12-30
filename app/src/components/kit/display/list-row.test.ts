import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { ListRow } from './list-row';

test('choices move with arrows, links expose the current page and unread text', async () => {
  const page = await mount(h('div', { role: 'listbox' },
    h(ListRow, { role: 'option', title: 'First', variant: 'selected' }),
    h(ListRow, { role: 'option', title: 'Second', disabled: true }),
    h(ListRow, { role: 'option', title: 'Third' })));
  const first = page.get('[aria-selected="true"]');
  first.focus();
  await page.key('ArrowDown');
  assert.equal(page.document.activeElement?.textContent, 'Third');
  assert.equal(page.document.activeElement?.getAttribute('tabindex'), '0');
  await page.key('Home');
  assert.equal(page.document.activeElement, first);
  await page.render(h(ListRow, { href: '/chats', title: 'Chats', unread: true, variant: 'selected' }));
  assert.match(page.get('a[aria-current="page"]').textContent!, /Unread/);
  await page.unmount();
});
