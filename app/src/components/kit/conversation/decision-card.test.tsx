import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { DecisionCard } from './decision-card';

test('unanswered questions gate the tabs, multi-select and single answers are sent together', async () => {
  let result: unknown;
  const page = await mount(<DecisionCard name="Indigo" focusOnArrival questions={[
    { title: 'Choose', options: [{ label: 'One', actor: 'agent' }] },
    { title: 'Choose several', multiSelect: true, options: [{ label: 'Two' }, { label: 'Three' }] },
  ]} onAnswers={answers => { result = answers; }} />);
  assert.equal(page.document.activeElement, page.get('[role=group]'));
  assert.ok(page.get<HTMLButtonElement>('[role=tab]:last-child').disabled);
  await page.click(page.get('input[type=radio]'));
  await page.click(page.get('button[type=submit]'));
  assert.equal(page.document.activeElement, page.get('[role=tab]:last-child'));
  await page.key('Home');
  assert.equal(page.document.activeElement, page.get('[role=tab]'));
  assert.equal(page.get<HTMLInputElement>('input').checked, true);
  await page.key('ArrowRight');
  for (const box of Array.from(page.document.querySelectorAll('input[type=checkbox]'))) await page.click(box);
  await page.click(page.get('button[type=submit]'));
  assert.deepEqual(result, [{ selected: [0], text: '' }, { selected: [0, 1], text: '' }]);
  await page.render(<DecisionCard variant="answered" answer="One, Two, Three" time="16:44" />);
  assert.equal(page.get('p').textContent, 'You answered: One, Two, Three· 16:44');
  assert.equal(page.document.querySelector('button'), null);
  await page.unmount();
});

test('direct choices allow a different answer', async () => {
  let answer = '';
  const page = await mount(<DecisionCard question="Apply?" primary="Apply" secondary="Skip" onAnswer={value => { answer = value; }} />);
  await page.click(page.get('form button'));
  assert.equal(answer, 'Apply');
  await page.click(page.get('[aria-expanded=false]'));
  assert.equal(page.document.activeElement, page.get('textarea'));
  await page.unmount();
});

test('a typed answer survives selecting and deselecting a radio', async () => {
  let result: unknown;
  const page = await mount(<DecisionCard questions={[{ title: 'Choose', options: [{ label: 'One' }] }]}
    onAnswers={answers => { result = answers; }} />);
  await page.click(page.get('[aria-expanded=false]'));
  const field = page.get<HTMLTextAreaElement>('textarea');
  await React.act(async () => {
    field.setRangeText('Clarification');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const radio = page.get('input');
  await page.click(radio);
  await page.click(page.get('[type=submit]'));
  assert.deepEqual(result, [{ selected: [0], text: 'Clarification' }]);
  await page.click(radio);
  await page.click(page.get('[type=submit]'));
  assert.deepEqual(result, [{ selected: [], text: 'Clarification' }]);
  await page.unmount();
});
