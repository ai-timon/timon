import assert from 'node:assert/strict';
import test from 'node:test';
import { act, createElement as h } from 'react';
import { mount } from '../test-support';
import { AgentTabList } from './agent-tab-list';

test('arrows move focus without switching tabs, Delete closes the focused TIM', async () => {
  let closed = false;
  const agent = { name: 'a', display_name: 'Indigo', state: 'working' as const };
  const page = await mount(h(AgentTabList, { 'aria-label': 'TIMs', onShowAll: () => {}, tabs: [
    { agent, selected: true, duration: '4 min', capsule: 'one' },
    { agent: { ...agent, name: 'b' }, disabled: true, capsule: 'one' },
    { agent: { ...agent, name: 'c', state: 'waiting' }, variant: 'state-dots', onClose: () => { closed = true; } },
  ] }));
  const active = page.get('[aria-selected=true]');
  assert.equal(active.getAttribute('aria-label'), 'Indigo, Working, 4 min');
  active.focus();
  await page.key('ArrowRight');
  assert.equal(page.document.activeElement?.getAttribute('aria-label'), 'Indigo, Waiting for your answer');
  await page.key('Delete');
  assert.ok(closed);
  await page.key('ArrowRight');
  assert.equal(page.document.activeElement, active);
  await page.unmount();
});

test('clipped tabs have a way to open the full list', async () => {
  let opened = false;
  const page = await mount(h(AgentTabList, { 'aria-label': 'TIMs', variant: 'two-rows',
    tabs: [{ agent: { name: 'Lin', state: 'working' }, selected: true }],
    onShowAll: () => { opened = true; },
  }));
  const row = page.get('[role=tablist]');
  page.get('[role=tab]').getBoundingClientRect = () => new page.document.defaultView!.DOMRect(100, 0, 40, 40);
  await act(async () => { row.dispatchEvent(new Event('scroll')); });
  const all = page.get('button[aria-label^=All]');
  assert.equal(all.textContent, '+1');
  await page.click(all);
  assert.ok(opened);
  await page.unmount();
});
