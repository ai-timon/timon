import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { AgentWheel } from './agent-wheel';

test('four named options plus all, type ahead, choose, reopen and dismiss', async () => {
  const picks: string[] = [];
  const agents = ['Ada', 'Bela', 'Kai', 'Lin', 'Max'].map(name => ({ name, state: 'waiting' as const }));
  const page = await mount(h(AgentWheel, { agents, chosen: 'Ada', onChoose: agent => picks.push(agent.name), onShowAll: () => picks.push('*') }));
  const fab = page.get('button');
  assert.match(fab.getAttribute('aria-label')!, /5 waiting/);
  await page.click(fab);
  assert.equal(page.document.activeElement, page.get('[role=listbox]'));
  assert.equal(page.document.querySelectorAll('[role=option]').length, 5);
  await page.key('k');
  await page.key('Enter');
  assert.deepEqual(picks, ['Kai']);
  assert.equal(page.document.activeElement, fab);
  await page.click(fab);
  await page.key('ArrowUp');
  await page.key('Enter');
  assert.deepEqual(picks, ['Kai', '*']);
  await page.click(fab);
  await page.key('Escape');
  assert.equal(fab.getAttribute('aria-expanded'), 'false');
  await page.unmount();
});

test('a recipient outside the first four can be reopened by shortcut on either side', async () => {
  const agents = ['A', 'B', 'C', 'D', 'E'].map(name => ({ name, state: 'idle' as const }));
  const picks: string[] = [];
  const page = await mount(h(AgentWheel, { agents, chosen: 'E', shortcut: 'w', variant: 'left-handed',
    onChoose: agent => picks.push(agent.name), onShowAll: () => picks.push('*') }));
  await page.key('w', { altKey: true });
  const selected = page.get('[role=option][aria-selected=true]');
  assert.equal(selected.getAttribute('aria-label'), 'E, Idle');
  assert.equal(page.get('[role=listbox]').getAttribute('aria-activedescendant'), selected.id);
  await page.key('Enter');
  assert.deepEqual(picks, ['E']);
  await page.unmount();
});
