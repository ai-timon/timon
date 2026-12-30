import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { mount } from '../test-support';
import { ScenePlaque } from './scene-plaque';

test('names retain their state as text and figures update without counting', async () => {
  const page = await mount(h(ScenePlaque, { dot: '●', state: 'Working' }, 'Indigo'));
  assert.equal(page.get('[aria-hidden]').textContent, '●');
  assert.match(page.document.body.textContent!, /IndigoWorking/);
  for (const figure of [0, 7]) {
    await page.render(h(ScenePlaque, { variant: 'figure', figure }, 'running'));
    assert.equal(page.document.body.textContent, figure + 'running');
  }
  await page.unmount();
});
