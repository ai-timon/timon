import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { HomeAgents } from './home-agents';

test('decisions come first and a single button reaches every TIM beyond the fifth', async () => {
  const agents = Array.from({ length: 30 }, (_, i) => ({ name: 'TIM ' + i, state: 'idle' as const }));
  const actions: string[] = [];
  const props = { agents, onChoose: (agent: { name: string }) => actions.push(agent.name), onShowAll: () => actions.push('*') };
  const page = await mount(h(HomeAgents, { ...props, waitingCards: h('button', {}, 'Decision') }));
  assert.equal(page.get('button').textContent, 'Decision');
  const faces = page.document.querySelectorAll('button[aria-label]');
  assert.equal(faces.length, 6);
  assert.equal(faces[0]?.getAttribute('aria-label'), 'TIM 0, Idle');
  await page.click(faces[0]!);
  assert.equal(faces[5]?.getAttribute('aria-label'), '+25 others');
  await page.click(faces[5]!);
  assert.deepEqual(actions, ['TIM 0', '*']);
  for (const n of [1, 5, 6, 12]) {
    await page.render(h(HomeAgents, { ...props, agents: agents.slice(0, n) }));
    assert.equal(page.document.querySelectorAll('button[aria-label]').length, Math.min(n, 6));
    if (n === 6) assert.equal(page.get('button[aria-label]:last-child').getAttribute('aria-label'), '+1 other');
  }
  await page.unmount();
});

test('what waits for you says who and why, and opens that TIM', async () => {
  const agent = { name: 'Moss', state: 'waiting' as const };
  const opened: string[] = [];
  const page = await mount(h(HomeAgents, { agents: [agent], onChoose: chosen => opened.push(chosen.name), onShowAll: () => {},
    waiting: [{ agent, detail: 'Keep 16 px?' }] }));
  assert.match(page.get('section').textContent!, /Waiting for you · 1.*Moss · Waiting.*Keep 16 px\?.*Your TIMs · 1/);
  await page.click(page.get('button'));
  assert.deepEqual(opened, ['Moss']);
  await page.unmount();
});
