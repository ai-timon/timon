import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, act } from 'react';
import { mount } from '../test-support';
import { CommandPalette } from './command-palette';

test('Ctrl K opens from a field, arrows wrap and Tab exposes actions in the listbox', async () => {
  let open = false;
  let ran = '';
  const view = () => h('div', null, h('input', { id: 'outside' }), h(CommandPalette, {
    open, onOpenChange: next => { open = next; }, results: [
      { id: 'a', label: 'Indigo', group: 'agents', waiting: true, run() {}, actions: [{ id: 'ask', label: 'Ask Indigo', run: () => { ran = 'ask'; } }] },
      { id: 'b', label: 'Home', group: 'pages', recent: true, run() {} },
      { id: 'c', label: 'Terminal', group: 'pages', expert: true, recent: true, run() {} },
    ],
  }));
  const page = await mount(view());
  page.get('#outside').focus();
  await page.key('k', { ctrlKey: true });
  assert.equal(open, true);
  await page.render(view());
  const field = page.get('[role="combobox"]');
  assert.ok(page.document.activeElement === field);
  assert.equal(page.document.querySelectorAll('[role="option"]').length, 2);
  await page.key('ArrowUp');
  assert.match(page.document.getElementById(field.getAttribute('aria-activedescendant')!)?.textContent ?? '', /^Home/);
  await page.key('ArrowDown');
  await page.key('Tab');
  assert.match(page.get('[role="option"]').textContent ?? '', /^Ask Indigo/);
  await page.key('Enter');
  assert.equal(ran, 'ask');
  assert.equal(open, false);
  await page.render(view());
  assert.equal(page.document.activeElement?.id, 'outside');
  await page.unmount();
});

test('nothing typed shows one Recent list, typing brings the groups back, Ctrl K closes', async () => {
  let open = true;
  const page = await mount(h(CommandPalette, { open, onOpenChange: next => { open = next; }, results: [
    { id: 'a', label: 'Indigo', group: 'agents', waiting: true, run() {} },
    { id: 'b', label: 'Home', group: 'pages', recent: true, run() {} },
  ] }));
  const titles = () => Array.from(page.document.querySelectorAll('[role="listbox"] > [role="group"]'),
    group => page.document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent);
  assert.deepEqual(titles(), ['Recent']);
  await act(async () => {
    const input = page.get<HTMLInputElement>('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'o');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(titles().length, 2);
  await page.key('k', { ctrlKey: true });
  assert.equal(open, false);
  await page.unmount();
});

test('a name is found without its accents, and a page that searches one thing says what in its own words', async () => {
  const page = await mount(h(CommandPalette, { open: true, onOpenChange() {}, placeholder: 'Find a TIM', emptyHint: 'Try a project.',
    results: [{ id: 'a', label: 'Ramón', group: 'agents', run() {} }, { id: 'b', label: 'Indigo', group: 'agents', detail: 'Jardín', run() {} }] }));
  const input = page.get<HTMLInputElement>('input');
  const type = (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(input.placeholder, 'Find a TIM');
  await type('ramon');
  assert.equal(page.get('[role="option"] strong').textContent, 'Ramón');
  await type('JARDIN');
  assert.match(page.get('[role="option"]').textContent!, /Indigo/);
  await type('zzq');
  assert.match(page.get('[role="status"]').textContent!, /Try a project\./);
  await page.unmount();
});

test('each group expands after five results, Escape clears a failed search before closing', async () => {
  let open = true;
  const page = await mount(h(CommandPalette, { open, onOpenChange: next => { open = next; },
    results: Array.from({ length: 8 }, (_, i) => ({ id: String(i), label: 'Project ' + i, group: 'pages' as const, recent: true, run() {} })),
  }));
  assert.equal(page.document.querySelectorAll('[role="option"]').length, 6);
  await page.key('ArrowUp');
  await page.key('Enter');
  assert.equal(page.document.querySelectorAll('[role="option"]').length, 8);
  const input = page.get<HTMLInputElement>('input');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'zzq');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.match(page.get('[role="status"]').textContent ?? '', /zzq/);
  await page.key('Escape');
  assert.equal(input.value, '');
  assert.equal(open, true);
  await page.key('Escape', { isComposing: true });
  assert.equal(open, true);
  await page.key('Escape');
  assert.equal(open, false);
  await page.unmount();
});
