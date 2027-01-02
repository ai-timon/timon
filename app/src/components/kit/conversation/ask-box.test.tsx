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
  assert.ok(!page.document.querySelector('[role=status]'));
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

test('a question takes the place of the message, and the conversation stays one tap away', async () => {
  const recipient = { id: 'a', name: 'Indigo' };
  let opened = 0;
  const page = await mount(<AskBox variant="phone" open onOpenChange={() => {}} recipient={recipient} recipients={[recipient]} onRecipient={() => {}}
    onOpenConversation={() => { opened += 1; }} onSubmit={() => {}} onChange={() => {}} value="Draft" question={<p id="asked">Which photo?</p>} />);
  assert.ok(page.get('[role=dialog] #asked'));
  assert.ok(!page.document.querySelector('textarea'));
  const ways = Array.from(page.document.querySelectorAll('button')).filter((el) => /Open the conversation/.test(el.textContent! + el.getAttribute('aria-label')));
  assert.deepEqual(ways.map((el) => el.textContent), ['Open the conversation'], 'said once, in words, under the question');
  assert.ok(page.get('#asked').compareDocumentPosition(ways[0]!) & 4, 'under it');
  await page.click(ways[0]!);
  assert.equal(opened, 1);
  await page.unmount();
});

test('closed by its caller once the message has left, the box gives the focus back, and takes it from nobody', async () => {
  const recipient = { id: 'a', name: 'Indigo' };
  const view = (open: boolean) => <><button id="open" /><button id="else" /><AskBox variant="phone" open={open} onOpenChange={() => {}}
    recipient={recipient} recipients={[recipient]} onRecipient={() => {}} onOpenConversation={() => {}} onSubmit={() => {}} onChange={() => {}} value="" /></>;
  const page = await mount(view(false));
  page.get('#open').focus();
  await page.render(view(true));
  assert.equal(page.document.activeElement, page.get('textarea'));
  await page.render(view(false));
  assert.equal(page.document.activeElement, page.get('#open'));
  await page.render(view(true));
  page.get('#else').focus();
  await page.render(view(false));
  assert.equal(page.document.activeElement, page.get('#else'));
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
  assert.ok(!page.document.querySelector('textarea'));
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
  assert.ok(!page.document.querySelector('[role=dialog]'));
  await page.unmount();
});
