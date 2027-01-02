import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { ProgressRing } from './progress-ring';

test('the ring says what moves forward and how far', async () => {
  const page = await mount(h(ProgressRing, { label: 'New shop', value: 3, max: 5 }));
  const ring = page.get('[role="progressbar"]');
  assert.equal(ring.getAttribute('aria-label'), 'New shop');
  assert.equal(ring.getAttribute('aria-valuenow'), '3');
  assert.equal(ring.getAttribute('aria-valuetext'), '60%');
  assert.equal(page.get('text').textContent, '60');
  await page.render(h(ProgressRing, { label: 'New shop', value: 3, max: 5, valueText: '3 of 5 steps' }));
  assert.equal(ring.getAttribute('aria-valuetext'), '3 of 5 steps');
  await page.unmount();
});

test('nothing done draws no arc, and only the end reads 100', async () => {
  const ring = (value: number, max?: number) => h(ProgressRing, { label: 'New shop', value, max });
  const page = await mount(ring(0, 0));
  const shown = () => [page.get('text').textContent, page.document.querySelectorAll('circle').length];
  assert.deepEqual(shown(), ['0', 1]);
  await page.render(ring(999, 1000));
  assert.deepEqual(shown(), ['99', 2]);
  await page.render(ring(7, 5));
  assert.deepEqual(shown(), ['100', 2]);
  await page.render(ring(Number.NaN));
  assert.deepEqual(shown(), ['0', 1]);
  await page.unmount();
});
