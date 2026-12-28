import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { VerticalNav } from './vertical-nav';

test('Basic filters expert pages, arrows wrap over groups, the bottom bar follows its own order', async () => {
  const item = (label: string) => ({ label, href: '/' + label, icon: h('svg') });
  const groups = [[{ ...item('Home'), bottom: 1 as const }, { ...item('Decisions'), bottom: 3 as const }],
    [{ ...item('Terminal'), expertOnly: true }, { ...item('Chat'), bottom: 2 as const }]];
  const page = await mount(h(VerticalNav, { groups, settings: item('Settings') }));
  assert.equal(page.get('nav').textContent, 'HomeDecisionsChatSettings');
  page.get('a').focus();
  await page.key('ArrowUp');
  assert.equal(page.document.activeElement?.textContent, 'Settings');
  await page.render(h(VerticalNav, { groups, variant: 'bottom-bar' }));
  assert.equal(page.get('nav').textContent, 'HomeChatDecisions');
  await page.unmount();
});
