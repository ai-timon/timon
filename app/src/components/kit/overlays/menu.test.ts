import assert from 'node:assert/strict';
import test from 'node:test';
import { act, createElement as h } from 'react';
import { mount } from '../test-support';
import { Menu } from './menu';

test('arrows wrap through disabled items, typeahead finds a checkbox and Enter toggles it', async () => {
  let chosen = false;
  const page = await mount(h(Menu, { title: 'Options', trigger: h('button'), groups: [{ title: 'View', items: [
    { label: 'Show', checked: false, onSelect: value => { chosen = !!value; } },
    { label: 'Delete', danger: true, disabledReason: 'Locked' },
  ] }] }));
  const trigger = page.get('button');
  trigger.focus();
  await page.key('ArrowUp');
  assert.equal(page.document.activeElement?.getAttribute('aria-disabled'), 'true');
  await page.key('Enter');
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  await page.key('ArrowDown');
  assert.ok(page.document.activeElement === page.get('[role="menuitemcheckbox"]'));
  await page.key('End');
  await page.key('s');
  await page.key('Enter');
  assert.ok(chosen);
  assert.ok(page.document.activeElement === trigger);
  await page.unmount();
});

test('right opens a submenu, left goes back and Escape closes', async () => {
  const page = await mount(h(Menu, { title: 'Options', trigger: h('button'), groups: [{ items: [
    { label: 'Rename' }, { label: 'More', submenu: [{ items: [{ label: 'Copy' }] }] },
  ] }] }));
  await page.click(page.get('button'));
  await page.key('ArrowDown');
  await page.key('ArrowRight');
  assert.equal(page.document.activeElement?.textContent, 'Copy');
  await page.key('ArrowLeft');
  assert.equal(page.document.activeElement?.textContent, 'More');
  await page.key('Escape');
  assert.equal(page.document.querySelector('[role="menu"]'), null);
  await page.unmount();
});

test('ArrowUp on a phone opens the sheet on the last entry and Escape restores the trigger', async () => {
  const page = await mount(h(Menu, { title: 'Options', trigger: h('button'), groups: [
    { items: [{ label: 'Rename' }, { label: 'Copy' }] },
  ] }));
  await act(async () => { window.innerWidth = 360; window.dispatchEvent(new Event('resize')); });
  const trigger = page.get('button');
  trigger.focus();
  await page.key('ArrowUp');
  assert.ok(page.get('dialog[open] [role="menu"]'));
  assert.equal(page.document.activeElement?.textContent, 'Copy');
  await page.key('Escape');
  assert.ok(page.document.activeElement === trigger);
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  await page.unmount();
});
