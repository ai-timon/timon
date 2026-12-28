import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Sheet } from './sheet';

test('a hidden header still names the sheet and keeps its close button', async () => {
  let open = true;
  const page = await mount(h(Sheet, { open, onOpenChange: value => { open = value; }, title: 'Actions', header: 'hidden' }, 'Rename'));
  const heading = page.get('h2');
  assert.equal(heading.textContent, 'Actions');
  assert.ok(heading.closest('.sr-only'));
  await page.click(page.get('.sr-only [aria-label="Close"]'));
  assert.equal(open, false);
  await page.unmount();
});

test('closing a sheet restores focus and keeps the draft for next time', async () => {
  let close = false;
  const view = (open: boolean) => h('div', null, h('button', { id: 'opener' }), h(Sheet, {
    open, onOpenChange: value => { close = !value; }, variant: 'over-keyboard', title: 'Note',
  }, h('textarea')));
  const page = await mount(view(false));
  const opener = page.get('#opener');
  opener.focus();
  await page.render(view(true));
  assert.equal(page.get('dialog').getAttribute('aria-modal'), 'true');
  page.get<HTMLTextAreaElement>('textarea').value = 'Unfinished';
  await page.click(page.get('dialog [aria-label="Close"]'));
  assert.equal(close, true);
  await page.render(view(false));
  assert.equal(page.document.activeElement?.id, opener.id);
  assert.equal(page.document.querySelector('dialog[open]'), null);
  assert.equal(page.document.querySelector('[data-native-view-cover]'), null);
  await page.render(view(true));
  assert.equal(page.get<HTMLTextAreaElement>('textarea').value, 'Unfinished');
  await page.click(page.get('dialog'));
  await page.unmount();
});
