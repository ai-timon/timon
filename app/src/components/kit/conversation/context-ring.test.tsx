import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { ContextRing } from './context-ring';

test('unknown, empty, compacting and exceeded windows keep meaningful labels and limits', async () => {
  const panel = (content: import('react').ReactNode) => <section>{content}</section>;
  const page = await mount(<ContextRing used={1000} limit={null} renderPanel={panel} />);
  const meter = page.get('[role=meter]');
  assert.equal(meter.hasAttribute('aria-valuenow'), false);
  assert.match(page.get('button').title, /unknown/);
  await page.render(<ContextRing used={0} limit={200000} renderPanel={panel} />);
  assert.equal(meter.textContent, '200k');
  assert.equal(meter.getAttribute('aria-valuenow'), '0');
  await page.render(<ContextRing used={320000} limit={200000} renderPanel={panel} />);
  assert.equal(meter.textContent, '400k');
  assert.equal(meter.getAttribute('aria-valuenow'), '80');
  await page.click(page.get('button'));
  assert.match(page.get('section').textContent!, /Compacting is advised/);
  await page.render(<ContextRing used={320000} limit={400000} renderPanel={panel} compacting />);
  assert.equal(page.get('button').getAttribute('aria-busy'), 'true');
  await page.unmount();
});
