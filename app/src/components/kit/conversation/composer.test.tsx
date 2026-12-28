import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { Composer } from './composer';

test('empty, typing, composing characters, queue, stop, retry and disabled', async () => {
  const calls: string[] = [];
  const fieldRef = React.createRef<HTMLTextAreaElement>();
  const props = { fieldRef, name: 'Indigo', model: 'Mini', value: '', onChange() {}, onAttach() {}, onDictate() {}, onModel() {},
    onSend: (text: string) => calls.push(text), onQueue: (text: string) => calls.push('queue ' + text), onStop: () => calls.push('stop') };
  const page = await mount(<Composer {...props} />);
  assert.equal(page.get<HTMLButtonElement>('[aria-label=Send]').disabled, true);
  const field = page.get<HTMLTextAreaElement>('textarea');
  assert.equal(fieldRef.current, field);
  assert.equal(field.getAttribute('aria-label'), 'Message to Indigo');
  props.value = 'Draft';
  await page.render(<Composer {...props} />);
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
  await page.click(page.get('[role=alert] button'));
  await page.render(<Composer {...props} disabledReason="Paused" />);
  assert.ok(field.matches(':disabled'));
  assert.equal(page.document.getElementById(field.getAttribute('aria-describedby')!)?.textContent, 'Paused');
  assert.deepEqual(calls, ['Draft', 'queue Draft', 'stop', 'Draft']);
  await page.unmount();
});
