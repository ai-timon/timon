import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, act } from 'react';
import { mount } from '../test-support';
import { ContextMenu } from './context-menu';

test('the focused item opens its actions by keyboard or right click and gets focus back', async () => {
  const page = await mount(h(ContextMenu, { trigger: h('button', null, 'File'), title: 'File actions',
    groups: [{ items: [{ label: 'Copy' }] }] }));
  const file = page.get('button');
  file.focus();
  for (const key of ['F10', 'ContextMenu']) {
    await page.key(key, { shiftKey: key === 'F10' });
    assert.equal(page.document.activeElement?.textContent, 'Copy');
    await page.key('Escape');
    assert.ok(page.document.activeElement === file);
  }
  await act(async () => { file.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })); });
  assert.equal(page.get('[role="menuitem"]').textContent, 'Copy');
  await page.unmount();
});
