import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { KanbanColumn } from './kanban-column';

test('the list name counts only real cards, including while a drop is pending', async () => {
  const props = { name: 'Running', dot: null, count: (n: number) => n, empty: 'Empty' };
  const page = await mount(h(KanbanColumn, props));
  assert.equal(page.get('ul').getAttribute('aria-label'), 'Running, 0');
  assert.match(page.get('section').textContent!, /Empty/);
  await page.render(h(KanbanColumn, { ...props, dropTarget: true }, 'First', false, null, 'Second'));
  assert.equal(page.get('ul').getAttribute('aria-label'), 'Running, 2');
  assert.equal(page.document.querySelectorAll('li').length, 2);
  assert.doesNotMatch(page.get('section').textContent!, /Empty/);
  await page.unmount();
});
