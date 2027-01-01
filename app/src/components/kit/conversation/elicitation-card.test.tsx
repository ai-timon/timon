import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { ElicitationCard } from './elicitation-card';

test('radio choices and structured fields submit only the selected form values', async () => {
  let selected = '';
  const result: unknown[] = [];
  const submit = (data: FormData) => data.forEach((value, key) => result.push([key, value]));
  const card = () => <ElicitationCard variant="options" title="Pick" selected={selected}
    options={[{ value: 'a', label: 'Alpha' }]} onSelect={value => { selected = value; }} onSubmit={submit} />;
  const page = await mount(card());
  assert.equal(page.get<HTMLButtonElement>('button').disabled, true);
  await page.click(page.get('[role=radiogroup] input'));
  await page.render(card());
  await page.click(page.get('button'));
  await page.render(<ElicitationCard variant="form" title="Name" onSubmit={submit}><input name="name" defaultValue="Alex" /></ElicitationCard>);
  await page.click(page.get('button'));
  assert.deepEqual(result, [['choice', 'a'], ['name', 'Alex']]);
  await page.unmount();
});
