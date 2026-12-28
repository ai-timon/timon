import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { PermissionCard } from './permission-card';

test('only threshold changes are announced, and an expired request cannot be approved', async () => {
  const answers: boolean[] = [];
  const card = (seconds: number) => <PermissionCard seconds={seconds} command="example" effect="Checks the files"
    name="Indigo" onDecide={answer => answers.push(answer)} />;
  const page = await mount(card(45));
  const dialog = page.get('[role=alertdialog]');
  assert.notEqual(page.document.activeElement, dialog);
  assert.equal(page.document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent, 'Checks the files');
  const announcement = page.get('[aria-live]');
  assert.equal(announcement.textContent, '');
  await page.render(card(30));
  assert.equal(announcement.textContent, 'Refused in 0:30');
  await page.render(card(29));
  assert.equal(announcement.textContent, 'Refused in 0:30');
  await page.render(card(10));
  assert.equal(announcement.textContent, 'Refused in 0:10');
  await page.click(page.get('div:last-child > button:last-child'));
  assert.deepEqual(answers, [true]);
  await page.render(card(0));
  assert.equal(page.document.querySelector('button'), null);
  await page.render(<PermissionCard variant="expired" name="Indigo" at="16:46" />);
  assert.match(page.get('p').textContent!, /16:46 · Indigo stopped/);
  await page.unmount();
});
