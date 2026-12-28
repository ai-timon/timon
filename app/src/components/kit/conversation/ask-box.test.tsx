import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { AskBox } from './ask-box';

test('shortcut opens the field, recipient search and page removal affect the submitted message', async () => {
  const calls: unknown[] = [];
  const recipients = [{ id: 'a', name: 'Indigo' }, { id: 'b', name: 'Blue' }];
  const props = { recipient: recipients[0]!, recipients, onRecipient: (r: { name: string }) => calls.push(r.name),
    onChange() {}, value: 'Draft', page: 'Settings', onOpenConversation() {}, onOpenChange: (open: boolean) => calls.push(open),
    onSubmit: (...args: unknown[]) => calls.push(args) };
  const page = await mount(<AskBox {...props} open={false} />);
  await page.key('j', { ctrlKey: true });
  await page.render(<AskBox {...props} open />);
  assert.equal(page.get('[role=dialog]').getAttribute('aria-label'), 'Ask Indigo');
  assert.equal(page.document.activeElement, page.get('textarea'));
  await page.key('Enter');
  await page.click(page.get('[aria-haspopup=listbox]'));
  assert.equal(page.document.activeElement, page.get('input'));
  await page.key('ArrowDown');
  await page.key('Enter');
  await page.click(page.get('[aria-pressed=true]'));
  await page.key('Enter', { ctrlKey: true });
  await page.key('Escape');
  assert.deepEqual(calls, [true, ['ask', 'Draft', 'Settings'], 'Blue', ['inform', 'Draft', undefined], false]);
  await page.render(<AskBox {...props} open sent />);
  assert.equal(page.get('button').textContent, 'IndigoAsked · waiting');
  assert.equal(page.document.querySelector('[role=status]'), null);
  await page.render(<AskBox {...props} open sent answer="On it." />);
  assert.equal(page.get('button').textContent, 'Indigo answeredOn it.');
  assert.ok(page.get('[role=status]'));
  await page.click(page.get('[aria-label=Close]'));
  assert.equal(calls.at(-1), false);
  await page.unmount();
});

test('after a failure, Retry sends the same way as before', async () => {
  const calls: unknown[] = [];
  const recipients = [{ id: 'a', name: 'Indigo' }, { id: 'b', name: 'Blue' }];
  const props = { open: true, inline: true, recipient: recipients[0]!, recipients, onRecipient: (r: { name: string }) => calls.push(r.name), picker: 'heads' as const,
    onChange() {}, value: 'Draft', onOpenConversation() {}, onOpenChange() {}, onSubmit: (intent: string) => calls.push(intent) };
  const button = (name: string) => Array.from(page.document.querySelectorAll('button')).find(b => b.textContent === name)!;
  const page = await mount(<AskBox {...props} />);
  assert.equal(page.document.activeElement, page.document.body);
  await page.click(button('Inform'));
  await page.render(<AskBox {...props} error="Offline" />);
  await page.click(button('Retry'));
  page.get('[role=radio][aria-checked=true]').focus();
  await page.key('ArrowRight');
  assert.deepEqual(calls, ['inform', 'inform', 'Blue']);
  await page.unmount();
});

test('phone picker closes first and Escape returns to the opener with the draft intact', async () => {
  const recipient = { id: 'a', name: 'Indigo' };
  let closed = false;
  const view = (open: boolean) => <><button id="open" /><AskBox variant="phone" open={open}
    onOpenChange={value => { closed = !value; }} recipient={recipient} recipients={[recipient]}
    onRecipient={() => {}} onOpenConversation={() => {}} onSubmit={() => {}} onChange={() => {}} value="Draft" error="Offline" /></>;
  const page = await mount(view(false));
  page.get('#open').focus();
  await page.render(view(true));
  await page.click(page.get('[aria-haspopup=listbox]'));
  assert.equal(page.document.querySelector('textarea'), null);
  await page.key('Escape');
  assert.equal(closed, false);
  const field = page.get<HTMLTextAreaElement>('textarea');
  assert.equal(page.document.activeElement, field);
  assert.equal(field.value, 'Draft');
  assert.equal(field.getAttribute('aria-describedby'), page.get('[role=alert]').id);
  await page.key('Escape');
  assert.equal(closed, true);
  assert.equal(page.document.activeElement, page.get('#open'));
  await page.render(view(false));
  assert.equal(page.document.querySelector('[role=dialog]'), null);
  await page.unmount();
});
