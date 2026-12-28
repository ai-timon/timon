import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { ComposerContext } from './composer-context';

test('arrows select one item, only the visible branch is shortened', async () => {
  const branch = 'feature/redesign-components';
  let copied = '';
  const page = await mount(<ComposerContext project="App" branch={branch} model="Mini" folder="/app"
    renderSheet={content => <section>{content}</section>} onCopy={s => { copied = s; }} onChangeContext={() => {}} />);
  const button = page.get('button');
  button.focus();
  await page.key('ArrowRight');
  assert.equal(button.getAttribute('aria-label'), 'Branch ' + branch);
  assert.ok(button.textContent?.includes(branch.slice(0, 10) + '…' + branch.slice(-11)));
  await page.click(button);
  assert.ok(page.get('section').textContent?.includes(branch));
  await page.click(page.get('section button'));
  assert.equal(copied, branch);
  await page.unmount();
});
