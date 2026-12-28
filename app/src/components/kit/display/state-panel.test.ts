import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { StatePanel } from './state-panel';

test('loading names the awaited content, only user-triggered failures alert, and recovery is actionable', async () => {
  const page = await mount(h(StatePanel, { variant: 'loading', label: 'Loading chats', children: h('span') }));
  assert.equal(page.get('[aria-busy="true"]').textContent, 'Loading chats');
  let calls = 0;
  const retry = () => { calls++; };
  const error = { variant: 'error', title: 'Could not load chats', description: 'Your chats are safe.', cause: 'Offline', onRetry: retry } as const;
  await page.render(h(StatePanel, error));
  assert.equal(page.document.querySelector('[role="alert"]'), null);
  await page.render(h(StatePanel, { ...error, userInitiated: true }));
  assert.equal(page.get('[role="alert"] h3').textContent, error.title);
  assert.equal(page.get('button').textContent, 'Retry');
  await page.click(page.get('button'));
  await page.render(h(StatePanel, { variant: 'empty', title: 'No chats yet', description: 'Start a chat.', head: h('svg'), actionLabel: 'Start', onAction: retry }));
  await page.click(page.get('button'));
  assert.equal(calls, 2);
  await page.unmount();
});
