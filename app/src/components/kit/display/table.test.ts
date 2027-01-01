import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, act } from 'react';
import { mount } from '../test-support';
import { Table } from './table';

const rows = [
  { id: 'a', title: 'First', cells: { total: 0 } },
  { id: 'b', title: 'Second', cells: { total: null } },
];
const columns = [{ key: 'name', label: 'Name', sortable: true }, { key: 'total', label: 'Total', numeric: true }];

test('the read table exposes sorting, missing figures, real zeroes and expandable phone rows', async () => {
  let order = '';
  const page = await mount(h(Table, {
    rows, columns, label: 'Tasks', sort: { column: 'name', direction: 'ascending' },
    onSort: sort => { order = sort.direction; },
  }));
  assert.equal(page.get('table').getAttribute('aria-label'), 'Tasks');
  await page.click(page.get('th[scope="col"][aria-sort="ascending"] button'));
  assert.equal(order, 'descending');
  assert.equal(page.get('tbody tr:first-child td:last-child').textContent, '0');
  assert.equal(page.get('tbody tr:last-child td:last-child').textContent, '—');
  const phone = page.get('li button');
  await page.click(phone);
  assert.equal(phone.getAttribute('aria-expanded'), 'true');
  assert.equal(page.get('dl').hidden, false);
  await page.render(h(Table, { rows: rows.slice(1), columns, label: 'Tasks' }));
  assert.equal(page.document.querySelectorAll('tbody tr').length, 1);
  assert.equal(page.get('tbody td').textContent, 'Second');
  await page.unmount();
});

test('selectable rows expose a named checkbox and the phone action includes the status', async () => {
  let selected: string[] = [];
  const page = await mount(h(Table, {
    rows: [{ id: 'a', title: 'Review', cells: {}, status: { column: 'state', state: 'working' } }],
    columns: [...columns, { key: 'state', label: 'Status' }],
    label: 'Tasks', variant: 'selectable', selected, onSelectionChange: ids => { selected = ids; },
    checkbox: props => h('input', { ...props, type: 'checkbox' }),
  }));
  await page.click(page.get('table input[aria-label="Select Review"]'));
  assert.deepEqual(selected, ['a']);
  assert.match(page.get('li button').textContent!, /Working/);
  await page.unmount();
});

test('the box of the header selects every row, then none', async () => {
  let selected: string[] = ['a'];
  const table = () => h(Table, {
    rows, columns, label: 'Tasks', variant: 'selectable', selected, onSelectionChange: ids => { selected = ids; },
    checkbox: props => h('input', { ...props, type: 'checkbox' }),
  });
  const page = await mount(table());
  const all = () => page.get<HTMLInputElement>('thead input[aria-label="Select all"]');
  assert.equal(all().checked, false);
  await page.click(all());
  assert.deepEqual(selected, ['a', 'b']);
  await page.render(table());
  assert.equal(all().checked, true);
  await page.click(all());
  assert.deepEqual(selected, []);
  await page.unmount();
});

test('the grid has one tab stop and selection follows the focused row', async () => {
  let selection: string[] = [];
  const page = await mount(h(Table, {
    rows, columns, label: 'Tasks', variant: 'grid', selected: ['a'],
    onSelectionChange: next => { selection = next; },
    checkbox: props => h('input', { ...props, type: 'checkbox' }),
  }));
  assert.equal(page.document.querySelectorAll('[role="grid"] [tabindex="0"]').length, 1);
  const first = page.get('tr[aria-selected="true"] td');
  await act(async () => first.focus());
  await page.key('ArrowRight');
  await page.key('ArrowDown');
  assert.equal(page.document.activeElement?.textContent, 'Second');
  await page.key(' ');
  assert.deepEqual(selection, ['a', 'b']);
  await page.key('ArrowUp');
  await page.key(' ');
  assert.deepEqual(selection, []);
  await page.key('a', { ctrlKey: true });
  assert.deepEqual(selection, ['a', 'b']);
  await page.unmount();
});
