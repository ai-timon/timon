import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { act } from 'react';
import { mount } from '../test-support';
import { Composer } from './composer';

const silent = { onChange() {}, onSend() {}, onQueue() {}, onStop() {} };

test('empty, typing, composing characters, queue, stop, retry and disabled', async () => {
  const calls: string[] = [];
  const fieldRef = React.createRef<HTMLTextAreaElement>();
  const props = { fieldRef, name: 'Indigo', model: 'Mini', value: '', onChange() {}, onAttach() {}, onDictate: () => calls.push('dictate'), onModel() {},
    onSend: (text: string) => calls.push(text), onQueue: (text: string) => calls.push('queue ' + text), onStop: () => calls.push('stop') };
  const page = await mount(<Composer {...props} />);
  // One round button: with nothing written it starts a dictation.
  assert.ok(!page.document.querySelector('[aria-label=Send]'));
  await page.click(page.get('[aria-label=Dictate]'));
  await page.render(<Composer {...props} dictating />);
  await page.click(page.get('[aria-label="Stop dictation"]'));
  await page.render(<Composer {...props} />);
  const field = page.get<HTMLTextAreaElement>('textarea');
  assert.equal(fieldRef.current, field);
  assert.equal(field.getAttribute('aria-label'), 'Message to Indigo');
  props.value = 'Draft';
  await page.render(<Composer {...props} />);
  assert.ok(page.get('[aria-label=Send]'));
  field.focus();
  await page.key('Enter', { shiftKey: true });
  await page.key('Enter', { isComposing: true });
  await page.key('Enter');
  assert.equal(page.document.activeElement, field);
  await page.render(<Composer {...props} working />);
  await page.key('Enter');
  await page.click(page.get('[aria-label=Stop]'));
  await page.render(<Composer {...props} error="Offline" />);
  assert.equal(field.value, 'Draft');
  assert.equal(page.document.getElementById(field.getAttribute('aria-describedby')!)?.textContent, 'Offline');
  await page.click(Array.from(page.document.querySelectorAll('button')).find(button => button.textContent === 'Retry')!);
  await page.render(<Composer {...props} disabledReason="Paused" />);
  assert.ok(field.matches(':disabled'));
  assert.equal(page.document.getElementById(field.getAttribute('aria-describedby')!)?.textContent, 'Paused');
  assert.deepEqual(calls, ['dictate', 'dictate', 'Draft', 'queue Draft', 'stop', 'Draft']);
  await page.unmount();
});

test('without dictation the empty button waits, a working TIM turns it into stop, and a file can be taken off', async () => {
  const removed: string[] = [];
  const props = { ...silent, name: 'Indigo', onAttach() {}, onRemoveAttachment: (id: string) => removed.push(id) };
  const page = await mount(<Composer {...props} value="" />);
  assert.equal(page.get<HTMLButtonElement>('[aria-label=Send]').disabled, true);
  await page.render(<Composer {...props} value="" working />);
  assert.ok(page.get('[aria-label=Stop]'));
  assert.ok(page.get('[aria-label=Attach]'));
  await page.render(<Composer {...props} value="" attachments={[{ id: 'f', name: 'topbar.tsx' }]} />);
  assert.equal(page.get<HTMLButtonElement>('[aria-label=Send]').disabled, false);
  await page.click(page.get('[aria-label="Remove “topbar.tsx”"]'));
  assert.deepEqual(removed, ['f']);
  await page.unmount();
});

test('the tab names the project and the branch, and opens the context', async () => {
  let opened = 0;
  const page = await mount(<Composer {...silent} name="Indigo" value="" project="Prune" branch="redesign" onContext={() => opened++} />);
  const tab = page.get('[data-composer-tab]');
  assert.equal(tab.textContent, 'Pruneredesign');
  await page.click(tab.querySelector('button')!);
  assert.equal(opened, 1);
  await page.unmount();
});

test('on a phone the composer rests on one line until the field is focused, and keeps the hand’s corner', async () => {
  const props = { ...silent, name: 'Indigo', value: '', onAttach() {}, model: 'Mini', variant: 'phone' as const, corner: <button type="button">Agents</button> };
  const page = await mount(<Composer {...props} hand="left" />);
  assert.equal(page.get('[data-composer-corner]').getAttribute('data-composer-corner'), 'left');
  assert.ok(!page.document.querySelector('[aria-label=Attach]'));
  assert.ok(!page.document.querySelector('[title=Mini]'));
  assert.ok(!page.document.querySelector('[data-composer-send]'));
  const field = page.get<HTMLTextAreaElement>('textarea');
  await act(async () => { field.focus(); });
  // Writing: send stands beside the field, the tools come back under it.
  assert.ok(page.get('[data-composer-send] [aria-label=Send]'));
  assert.ok(page.get('[aria-label=Attach]'));
  assert.equal(page.get('textarea'), field);
  await page.render(<Composer {...props} />);
  assert.equal(page.get('[data-composer-corner]').getAttribute('data-composer-corner'), 'right');
  await page.render(<Composer {...props} working />);
  assert.ok(page.get('[data-composer-send] [aria-label=Stop]'));
  await page.unmount();
});

test('cards waiting for an answer are piled above the composer, in the stuck block, over the queue', async () => {
  const page = await mount(<Composer {...silent} name="Indigo" value=""
    waiting={[<p key="a">Allow?</p>, <p key="b">Apply?</p>]} queue={<p>Queued</p>} />);
  const root = page.get('[data-composer-stack]').parentElement!;
  assert.ok(root.className.split(' ').includes('sticky'));
  assert.ok(root.contains(page.get('textarea')));
  assert.deepEqual(Array.from(page.document.querySelectorAll('[data-composer-floor]'), floor => [floor.getAttribute('data-composer-floor'), floor.textContent]),
    [['waiting', 'Allow?'], ['waiting', 'Apply?'], ['queue', 'Queued']]);
  await page.render(<Composer {...silent} name="Indigo" value="" />);
  assert.ok(!page.document.querySelector('[data-composer-stack]'));
  await page.unmount();
});
