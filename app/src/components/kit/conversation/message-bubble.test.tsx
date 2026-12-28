import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { MessageBubble } from './message-bubble';

test('only the end of a TIM turn is announced, without taking focus', async () => {
  const turn = (streaming: boolean, text: string) => <MessageBubble name="Indigo" variant="tim" streaming={streaming}>{text}</MessageBubble>;
  const page = await mount(<MessageBubble name="Indigo" variant="tim-thinking" elapsed="12 s">Partial answer</MessageBubble>);
  assert.match(page.get('article').textContent!, /Partial answer.*Indigo is thinking · 12 s/);
  const live = () => page.get('[aria-live="polite"]').textContent;
  await page.render(turn(true, 'Part'));
  assert.equal(live(), '');
  await page.render(turn(false, 'Complete'));
  assert.equal(live(), 'Indigo finished answering');
  assert.equal(page.document.activeElement, page.document.body);
  await page.render(<MessageBubble variant="tim" name="Indigo" history>Previous</MessageBubble>);
  assert.equal(page.document.querySelector('[aria-live]'), null);
  await page.render(<MessageBubble variant="person" name="Alex">Hello</MessageBubble>);
  assert.equal(page.document.querySelector('[aria-live]'), null);
  await page.unmount();
});
