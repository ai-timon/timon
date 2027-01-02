import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { ListRow } from './list-row';
import { StatusDot } from './status-dot';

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

test('a text is cut at one line unless it is given two', async () => {
  const cut = (selector: string) => ['truncate', 'line-clamp-2'].filter((name) => page.get(selector).classList.contains(name));
  const page = await mount(h(ListRow, { title: 'Open the new shop', subtitle: 'Nora' }));
  assert.deepEqual([cut('[data-title]'), cut('[data-secondary]')], [['truncate'], ['truncate']]);
  await page.render(h(ListRow, { title: 'Open the new shop', subtitle: 'Nora', titleLines: 2, subtitleLines: 2 }));
  assert.deepEqual([cut('[data-title]'), cut('[data-secondary]')], [['line-clamp-2'], ['line-clamp-2']]);
  await page.unmount();
});

test('a second-level row reads its title, its state, then who does it, and still opens', async () => {
  let opened = 0;
  const page = await mount(h(ListRow, { level: 2, title: 'Shipping costs', status: h(StatusDot, { state: 'working', label: 'In review' }), subtitle: 'Moss', time: '10:15', onClick: () => { opened++; } }));
  const row = page.get('button');
  assert.equal(row.textContent, 'Shipping costsIn reviewMoss10:15');
  await page.click(row);
  assert.equal(opened, 1);
  await page.unmount();
});
