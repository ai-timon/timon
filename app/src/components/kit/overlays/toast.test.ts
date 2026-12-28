import assert from 'node:assert/strict';
import test from 'node:test';
import { act, createElement as h } from 'react';
import { mount } from '../test-support';
import { Toast } from './toast';

test('the newest three are announced and F6 reaches the first action without stealing focus', async () => {
  const dismissed: string[] = [];
  const page = await mount(h(Toast, { items: [
    { id: '0', title: 'Old', variant: 'done' },
    { id: '1', title: 'Changed', variant: 'neutral', action: { label: 'Undo', onClick() {} } },
    { id: '2', title: 'Review', variant: 'to-check' },
    { id: '3', title: 'Failed', variant: 'error' },
  ], onDismiss: id => dismissed.push(id) }));
  assert.equal(page.document.querySelectorAll('[role="status"]').length, 2);
  assert.equal(page.get('[role="alert"]').textContent, 'Failed');
  assert.ok(page.document.activeElement === page.document.body);
  await page.key('F6', { ctrlKey: true });
  assert.equal(page.document.activeElement?.textContent, 'Undo');
  await page.key('Escape');
  assert.deepEqual(dismissed, ['1']);
  await page.unmount();
});

test('a line that leaves by itself with its action has no cross, one that waits keeps it', async () => {
  const action = { label: 'Undo', onClick() {} };
  const page = await mount(h(Toast, { items: [
    { id: '1', title: 'Archived', variant: 'done', action },
    { id: '2', title: 'Review', variant: 'to-check', action },
  ], onDismiss() {} }));
  assert.deepEqual(Array.from(page.document.querySelectorAll('button'), button => button.getAttribute('aria-label') ?? button.textContent),
    ['Undo', 'Undo', 'Close']);
  await page.unmount();
});

test('focus pauses a temporary notice and a warning waits for dismissal', async t => {
  const page = await mount(h('div'));
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const dismissed: string[] = [];
  await page.render(h(Toast, { items: [
    { id: 'done', title: 'Copied', variant: 'done' },
    { id: 'check', title: 'Review', variant: 'to-check' },
  ], onDismiss: id => dismissed.push(id) }));
  const tick = (ms: number) => act(async () => { t.mock.timers.tick(ms); });
  await tick(2000);
  await page.key('F6');
  await tick(6000);
  await act(async () => page.get('button').blur());
  await tick(2999);
  assert.deepEqual(dismissed, []);
  await tick(1);
  assert.deepEqual(dismissed, ['done']);
  assert.equal(page.get('[role="status"]').textContent, 'Review');
  await page.unmount();
});
