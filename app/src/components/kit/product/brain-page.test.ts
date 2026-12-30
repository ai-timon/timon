import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { BrainPage } from './brain-page';
import { BrainGraph } from './brain-page-graph';
import { layoutGraph, MAP_STYLES } from './brain-page-layout';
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
  assert.equal(page.document.querySelectorAll('path[stroke-dasharray]').length, 1);
  assert.match(page.get('h2').textContent!, /Galaxy/);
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
  await page.click(page.get('aside > div:last-child button'));
  await page.click(page.get('[role=radio]:last-child'));
  await page.click(page.get('article > div:last-child button:last-child'));
  assert.deepEqual(actions, ['sky', 'b', '2accept']);
  await page.unmount();
});

test('each of the seven styles gives every note a place inside the picture', () => {
  for (const count of [1, 10, 200]) {
    const nodes = Array.from({ length: count }, (_, i) => ({ id: 'n' + i, group: i % 3, sub: i % 2 ? 'a' : '', degree: i % 5, modifiedAt: i }));
    for (const style of MAP_STYLES) {
      const { places, folded, link } = layoutGraph(style, nodes, 3, 800, 500, 'n0');
      const hidden = folded.reduce((sum, fold) => sum + fold.count, 0);
      assert.equal(places.size + hidden, count, style);
      assert.ok(places.has('n0'), style);
      for (const { x, y } of places.values()) assert.ok(x >= 0 && x <= 800 && y >= 0 && y <= 500, `${style}: ${x}, ${y}`);
      assert.doesNotMatch(link('n0', 'n' + (count - 1)) ?? '', /NaN/);
    }
  }
});

test('a large graph keeps the real counts, caps recent lights and hides labels until hover', async () => {
  const notes = Array.from({ length: 2000 }, (_, i) => ({
    path: String(i), title: 'Entry ' + i, folder: String(i % 12), links: i ? [String(i - 1)] : [], modifiedAt: i,
  }));
  const page = await mount(h(BrainGraph, { notes, style: 'synapses', now: 2000, onOpen: () => {} }));
  assert.match(page.get('figcaption').textContent!, /Notes: 2,?000.*Links: 1,?999.*Unlinked: 0/);
  // The twelve folders keep their name; no note writes its own.
  assert.equal(page.document.querySelectorAll('svg text').length, 12);
  assert.ok(Array.from(page.document.querySelectorAll('svg text')).every(text => /^\d+$/.test(text.textContent!)));
  assert.equal(page.document.querySelectorAll('circle[fill^="url"]').length, 14);
  assert.equal(page.document.querySelectorAll('li').length, 12);
  await page.unmount();
});
