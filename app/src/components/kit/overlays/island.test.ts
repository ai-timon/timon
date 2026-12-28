import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Island, IslandWorkspace } from './island';

test('a workspace keeps its sunken colour under the backdrop', async () => {
  const page = await mount(h(IslandWorkspace, null, h(Island, { title: 'Activity', variant: 'narrow', actions: 'More' })));
  const classes = page.get('main').className;
  assert.match(classes, /bg-kit-surface-sunken/);
  assert.match(classes, /--kit-backdrop-calm/);
  assert.equal(page.get('section').textContent, 'ActivityMore');
  await page.unmount();
});

test('each work area has a unique heading and keeps its header slot before the content', async () => {
  const page = await mount(h('main', null, h(Island, { title: 'Review', header: 'Idle', variant: 'wide' }, 'One'), h(Island, { title: 'Changes' })));
  const areas = page.document.querySelectorAll('section');
  assert.equal(areas[0]?.textContent, 'ReviewIdleOne');
  assert.deepEqual(Array.from(areas, area => page.document.getElementById(area.getAttribute('aria-labelledby')!)?.textContent), ['Review', 'Changes']);
  await page.unmount();
});
