import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Tabs } from './tabs';

test('one tab stop, arrows and Home/End skip disabled views and expose the matching panel', async () => {
  const page = await mount(h(Tabs, { label: 'Project', tabs: [
    { label: 'Chat', value: 'chat', content: 'Messages' },
    { label: 'Review', value: 'review', content: 'Summary', disabledReason: 'Locked' },
    { label: 'Details', value: 'details', content: 'Files' },
  ] }));
  assert.equal(page.document.querySelectorAll('button[tabindex="0"]').length, 1);
  page.get('button').focus();
  for (const [key, content] of [['ArrowRight', 'Files'], ['ArrowRight', 'Messages'], ['End', 'Files'], ['Home', 'Messages']] as const) {
    await page.key(key);
    const tab = page.get('[aria-selected="true"]');
    assert.ok(page.document.activeElement === tab);
    const panel = page.get('[role="tabpanel"]:not([hidden])');
    assert.equal(panel.textContent, content);
    assert.equal(tab.getAttribute('aria-controls'), panel.id);
    assert.equal(panel.getAttribute('aria-labelledby'), tab.id);
  }
  await page.unmount();
});
