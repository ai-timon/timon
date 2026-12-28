import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { ToolCard } from './tool-card';

test('the fourth tool folds the stack, details toggle without moving focus', async () => {
  const tools = ['a', 'b', 'c', 'd'].map(id => ({ id, name: id, output: 'missing file', variant: 'failed' as const }));
  const page = await mount(<ToolCard variant="stack" tools={tools} />);
  const button = page.get('button');
  assert.equal(button.textContent, '4 tools');
  const region = page.get('[role=region]');
  assert.equal(button.getAttribute('aria-controls'), region.id);
  assert.ok(region.hasAttribute('inert'));
  button.focus();
  await page.click(button);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.equal(page.document.activeElement, button);
  assert.equal(page.get('code').textContent, 'missing file');
  await page.render(<ToolCard variant="stack" tools={tools.slice(0, 3)} />);
  assert.match(page.get('button').textContent!, /Failed/);
  await page.render(<ToolCard variant="running" name="Check" progress={35} output="" />);
  assert.equal(page.get('[role=progressbar]').getAttribute('aria-valuenow'), '35');
  await page.render(<ToolCard variant="running" name="Check" output="" />);
  assert.equal(page.get('[role=progressbar]').hasAttribute('aria-valuenow'), false);
  await page.unmount();
});
