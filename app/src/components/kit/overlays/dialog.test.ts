import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { Dialog } from './dialog';

test('a destructive decision starts on Cancel, ignores the scrim and cannot be dismissed while busy', async () => {
  const calls: boolean[] = [];
  const props = { open: true, onOpenChange: (value: boolean) => calls.push(value), variant: 'alert' as const,
    title: 'Delete project?', description: 'This deletes its files.', action: 'Delete', onAction() {} };
  const page = await mount(h(Dialog, props));
  const dialog = page.get('[role="alertdialog"]');
  assert.equal(page.document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent, props.title);
  assert.equal(page.document.activeElement?.textContent, 'Cancel');
  await page.click(dialog);
  await page.render(h(Dialog, { ...props, busy: true }));
  await page.key('Escape');
  assert.deepEqual(calls, []);
  await page.render(h(Dialog, props));
  await page.key('Escape');
  assert.deepEqual(calls, [false]);
  await page.unmount();
});

test('a creation puts its title and its cross over the scene', async () => {
  const calls: boolean[] = [];
  const page = await mount(h(Dialog, { open: true, onOpenChange: value => { calls.push(value); }, variant: 'creation', title: 'New TIM',
    scene: h('section', { id: 'sky' }), action: 'Create', onAction() {} }, h('input', { name: 'name' })));
  const sky = page.get('#sky').parentElement!;
  assert.equal(sky.querySelector('h2')?.textContent, 'New TIM');
  await page.click(sky.querySelector('[aria-label="Close"]')!);
  assert.deepEqual(calls, [false]);
  await page.unmount();
});

test('a submit reads the current field, and an error keeps its value', async () => {
  let name: FormDataEntryValue | null = null;
  const form = (error?: string) => h(Dialog, { open: true, onOpenChange() {}, variant: 'form', title: 'Project', action: 'Save',
    onAction: data => { name = data.get('name'); }, error }, h('input', { name: 'name' }));
  const page = await mount(form());
  const field = page.get<HTMLInputElement>('input');
  assert.ok(page.document.activeElement === field);
  field.value = 'Studio';
  await page.click(page.get('[type="submit"]'));
  assert.equal(name, 'Studio');
  await page.render(form('Try again'));
  assert.equal(page.get('[role="alert"]').textContent, 'Try again');
  assert.equal(page.get<HTMLInputElement>('input').value, name);
  await page.unmount();
});
