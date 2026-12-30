import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h, createRef, useState } from 'react';
import { mount } from '../test-support';
import { Checkbox } from './checkbox';

test('mixed is native indeterminate, and clicking the label changes the form value', async () => {
  const ref = createRef<HTMLInputElement>();
  function Form() {
    const [checked, setChecked] = useState<boolean | 'mixed'>('mixed');
    return h('form', null, h(Checkbox, { ref, label: 'All', name: 'all', checked, help: 'Every row',
      onChange: (event) => setChecked(event.target.checked) }));
  }
  const page = await mount(h(Form));
  const input = page.get<HTMLInputElement>('input');
  assert.equal(input, ref.current);
  assert.equal(input.indeterminate, true);
  assert.equal(new window.FormData(input.form!).has('all'), false);
  await page.click(page.get('label'));
  assert.equal(input.indeterminate, false);
  assert.equal(input.checked, true);
  assert.equal(new window.FormData(input.form!).has('all'), true);
  await page.render(h(Checkbox, { id: 'ack', label: 'Accept', disabled: true, error: 'Check to continue' }));
  await page.click(page.get('label'));
  assert.equal(page.get<HTMLInputElement>('input').checked, false);
  assert.equal(page.get('input').getAttribute('aria-describedby'), 'ack-error');
  await page.unmount();
});
