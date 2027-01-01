import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, act } from 'react';
import { mount } from '../test-support';
import { Textarea } from './textarea';

test('a soft limit allows editing past it and announces only threshold changes', async () => {
  const page = await mount(h(Textarea, { id: 'note', label: 'Note', variant: 'with-counter', limit: 10, rows: 1, help: 'Plain text' }));
  const area = page.get<HTMLTextAreaElement>('textarea');
  assert.equal(area.rows, 3);
  assert.equal(area.labels?.[0]?.textContent, 'Note');
  assert.equal(area.getAttribute('aria-describedby'), 'note-help note-count');
  const live = page.get('[aria-live=polite]');
  async function type(length: number) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')!.set!.call(area, 'a'.repeat(length));
      area.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.equal(page.get('#note-count').textContent, length + ' / 10');
  }
  await type(8);
  assert.equal(live.textContent, '');
  await type(9);
  assert.match(live.textContent!, /close/);
  await type(10);
  assert.match(live.textContent!, /close/);
  await type(11);
  assert.match(live.textContent!, /exceeded/);
  await type(5);
  assert.equal(live.textContent, '');
  await page.render(h(Textarea, { id: 'note', label: 'Note', note: 'Markdown' }));
  assert.equal(page.get('textarea').getAttribute('aria-describedby'), 'note-note');
  assert.equal(page.get('#note-note').textContent, 'Markdown');
  await page.unmount();
});

test('without a label, the field takes the name of its row', async () => {
  const page = await mount(h(Textarea, { 'aria-labelledby': 'row' }));
  assert.ok(!page.document.querySelector('label'));
  assert.equal(page.get('textarea').getAttribute('aria-labelledby'), 'row');
  await page.unmount();
});
