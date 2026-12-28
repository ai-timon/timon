import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { BrainPage } from './brain-page';
import { BrainGraph } from './brain-page-graph';
import type { BrainPageProps } from './brain-page';

test('memory opens first, notes and missing links stay distinct and a dream reports the decision', async () => {
  const actions: string[] = [];
  const props: BrainPageProps = {
    now: 10000,
    notes: [{ path: 'a', title: 'Alpha', links: ['b', 'missing'], folder: 'one', modifiedAt: 9000 },
      { path: 'b', title: 'Beta', links: [], folder: 'two' }],
    rules: [{ id: '1', scope: 'role', type: 'decision', sentence: 'Use examples', date: 'Today', source: 'a' }],
    dreams: [{ id: '2', kind: 'merge', title: 'Combine', sources: ['a', 'b'] }],
    renderSheet: ({ children }) => h('div', {}, children),
    onOpenNote: note => actions.push(note.path),
    onStyleChange: style => actions.push(style),
    onDecision: (id, value) => actions.push(id + value),
  };
  const page = await mount(h(BrainPage, props));
  assert.equal(page.get('h2').textContent, 'Memory');
  await page.click(page.get('section section button'));
  assert.match(page.get('aside').textContent!, /Alpha.*Beta.*missing/);
  page.get('[role=radio]').focus();
  await page.key('ArrowRight');
  assert.match(page.get('figcaption').textContent!, /Notes: 2.*Links: 2.*Unlinked: 0/);
  assert.equal(page.document.querySelectorAll('line[stroke-dasharray]').length, 1);
  page.get('[role=combobox]').focus();
  await page.key('Enter');
  assert.equal(page.document.querySelectorAll('[role=option]').length, 7);
  await page.key('ArrowDown');
  await page.key('Enter');
  const search = page.get<HTMLInputElement>('input');
  const { act } = await import('react');
  await act(async () => {
    search.focus();
    search.setRangeText('beta');
    search.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.key('Enter');
  assert.equal(page.get('aside').getAttribute('aria-label'), 'Beta');
  await page.click(page.get('aside button:last-child'));
  await page.click(page.get('[role=radio]:last-child'));
  await page.click(page.get('article div button:last-child'));
  assert.deepEqual(actions, ['sky', 'b', '2accept']);
  await page.unmount();
});

test('a large graph keeps the real counts, caps recent lights and hides labels until hover', async () => {
  const notes = Array.from({ length: 2000 }, (_, i) => ({
    path: String(i), title: 'Entry ' + i, folder: String(i % 12), links: i ? [String(i - 1)] : [], modifiedAt: i,
  }));
  const page = await mount(h(BrainGraph, { notes, style: 'synapses', now: 2000, onOpen: () => {} }));
  assert.match(page.get('figcaption').textContent!, /Notes: 2,?000.*Links: 1,?999.*Unlinked: 0/);
  assert.equal(page.document.querySelectorAll('svg text').length, 0);
  assert.equal(page.document.querySelectorAll('circle[fill^="url"]').length, 14);
  assert.equal(page.document.querySelectorAll('li').length, 12);
  await page.unmount();
});
