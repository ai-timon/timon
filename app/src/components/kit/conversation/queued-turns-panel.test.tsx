import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { mount } from '../test-support';
import { QueuedTurnsPanel } from './queued-turns-panel';

test('waiting messages keep their order and actions identify the turn', async () => {
  const actions: string[] = [];
  const page = await mount(<QueuedTurnsPanel turns={[{ id: 'a', text: 'First' }, { id: 'b', text: 'Last' }]}
    onEdit={turn => actions.push(turn.id)} onRemove={turn => actions.push(turn.id)} />);
  assert.equal(page.get('ul').getAttribute('aria-label'), 'Waiting messages');
  await page.click(page.get('li:first-child [aria-label="Edit “First”"]'));
  await page.click(page.get('li:last-child [aria-label="Remove “Last”"]'));
  assert.deepEqual(actions, ['a', 'b']);
  await page.unmount();
});
