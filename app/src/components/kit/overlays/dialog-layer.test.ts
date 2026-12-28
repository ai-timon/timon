import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { CommandPalette } from './command-palette';
import { Dialog } from './dialog';
import { Drawer } from './drawer';
import { Menu } from './menu';
import { Popover } from './popover';
import { Sheet } from './sheet';
import { Toast } from './toast';
import { Tooltip } from './tooltip';

test('drawn in the page, an overlay stays where it is put and leaves the focus and the keyboard alone', async () => {
  const calls: unknown[] = [];
  const shared = { inline: true, open: true, onOpenChange: (value: boolean) => { calls.push(value); } };
  const button = h('button', { type: 'button' }, 'Open');
  const page = await mount(h('main', null, h('input', { id: 'outside' }),
    h(Dialog, { ...shared, title: 'Archive?', action: 'Archive', onAction() {} }),
    h(Sheet, { ...shared, title: 'Route' }, 'Pine Lake'),
    h(Drawer, { ...shared, title: 'Details' }, 'Facts'),
    h(CommandPalette, { ...shared, results: [{ id: 'a', label: 'Home', group: 'pages', recent: true, run() {} }] }),
    h(Popover, { inline: true, title: 'Display', trigger: button }, 'Times'),
    h(Menu, { inline: true, title: 'Actions', trigger: button, groups: [{ items: [{ label: 'Rename' }] }] }),
    h(Tooltip, { inline: true, label: 'Copy the link', children: button }),
    h(Toast, { inline: true, items: [{ id: '1', title: 'Copied', variant: 'done' }], onDismiss: id => calls.push(id) }),
  ));
  assert.equal(page.document.querySelector('dialog'), null);
  assert.equal(page.document.querySelector('[data-native-view-cover]'), null);
  const main = page.get('main').textContent ?? '';
  for (const text of ['Archive?', 'Pine Lake', 'Facts', 'Home', 'Times', 'Rename', 'Copy the link', 'Copied']) assert.ok(main.includes(text), text);
  assert.ok(page.document.activeElement === page.document.body);
  page.get('#outside').focus();
  await page.key('k', { ctrlKey: true });
  await page.key('F6');
  assert.equal(page.document.activeElement?.id, 'outside');
  assert.deepEqual(calls, []);
  await page.unmount();
});
