import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { HorizonScene } from './horizon-scene';

test('the greeting follows the hour and the first waiting TIM, with five buttons and the full list', async () => {
  const agents = Array.from({ length: 8 }, (_, i) => ({ name: 'TIM ' + i, state: 'waiting' as const }));
  const picks: string[] = [];
  const page = await mount(h(HorizonScene, { greeting: { name: 'Alex', hour: 21 }, agents, onChoose: agent => picks.push(agent.name), onShowAll: () => picks.push('*') }));
  assert.match(page.get('h1').textContent!, /Good evening, Alex.*TIM 0 is waiting/);
  assert.equal(page.get('em').textContent, 'TIM 0');
  assert.equal(page.document.querySelectorAll('button').length, 6);
  await page.click(page.get('[aria-label^="TIM 1"]'));
  await page.click(page.get('button:last-child:not([aria-label])'));
  assert.deepEqual(picks, ['TIM 1', '*']);
  await page.render(h(HorizonScene, { flat: true, greeting: { name: 'Alex', hour: 7 } }));
  assert.match(page.get('h1').textContent!, /Good morning/);
  await page.unmount();
});
