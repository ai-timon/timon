import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { KanbanCard } from './kanban-card';

test('Space picks up and drops, Escape cancels, child buttons never pick up the card', async () => {
  const moves: number[] = [];
  const page = await mount(h(KanbanCard, {
    agent: { name: 'Kai', state: 'waiting' }, title: 'Check', state: 'permission', detail: '3 min', kind: 'Code',
    move: { columns: ['New', 'Running'], index: 0, onMove: i => moves.push(i) }, actions: { open: () => moves.push(-1) },
  }));
  assert.match(page.get('p').textContent!, /Waiting for your permission · 3 min/);
  page.get('button').focus();
  await page.key(' ');
  assert.equal(page.get('[role=status]').textContent, '');
  page.get('article').focus();
  await page.key(' ');
  assert.match(page.get('[role=status]').textContent!, /Picked up Check in New/);
  await page.key('ArrowRight');
  assert.match(page.get('[role=status]').textContent!, /Running/);
  await page.key('Escape');
  assert.match(page.get('[role=status]').textContent!, /cancelled/);
  assert.deepEqual(moves, []);
  for (const key of [' ', 'ArrowRight', ' ']) await page.key(key);
  assert.deepEqual(moves, [1]);
  await page.unmount();
});
