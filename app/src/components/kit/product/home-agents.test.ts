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
  const buttons = page.document.querySelectorAll('button');
  assert.equal(buttons.length, 7);
  assert.equal(buttons[0]?.textContent, 'Decision');
  assert.equal(buttons[1]?.getAttribute('aria-label'), 'TIM 0, Idle');
  await page.click(buttons[1]!);
  assert.equal(buttons[6]?.textContent, '+25 others');
  await page.click(buttons[6]!);
  assert.deepEqual(actions, ['TIM 0', '*']);
  for (const n of [1, 5, 6, 12]) {
    await page.render(h(HomeAgents, { ...props, agents: agents.slice(0, n) }));
    assert.equal(page.document.querySelectorAll('button').length, Math.min(n, 6));
    if (n === 6) assert.equal(page.get('button:last-child').textContent, '+1 other');
  }
  await page.unmount();
});
