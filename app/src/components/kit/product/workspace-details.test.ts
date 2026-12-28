import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { WorkspaceDetails } from './workspace-details';

test('sheet sections toggle, previews open and Escape returns focus', async () => {
  const agent = { name: 'Lin', state: 'working' as const };
  const calls: string[] = [];
  const props = { onClose: () => calls.push('close') };
  const page = await mount(h(WorkspaceDetails, { ...props, task: null }));
  assert.match(page.get('aside').textContent!, /No task/);
  const trigger = page.document.body.appendChild(page.document.createElement('button'));
  await page.render(h(WorkspaceDetails, { ...props, variant: 'sheet', returnFocus: { current: trigger },
    task: { title: 'Review', agent, state: 'running', progress: h('progress'), step: 3, total: 5, duration: '5 min' },
    members: [{ agent, task: 'Read', status: 'Working', duration: '2 min', onOpen: () => calls.push('open') }],
    files: [{ path: 'example.md', added: 5, removed: 2, onPreview: () => calls.push('preview') }],
  }));
  assert.match(page.get('aside').textContent!, /Step 3 of 5/);
  await page.click(page.get('[aria-expanded]'));
  assert.equal(page.get('[aria-expanded]').getAttribute('aria-expanded'), 'false');
  await page.click(page.get('[aria-label^=Lin]'));
  const file = page.get('button[title]');
  await page.click(file);
  file.focus();
  await page.key('Escape');
  assert.equal(page.document.activeElement, trigger);
  assert.deepEqual(calls, ['open', 'preview', 'close']);
  await page.unmount();
});
