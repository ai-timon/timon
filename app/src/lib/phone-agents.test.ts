import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveAgent, ActiveState } from './agent-state';
import { phoneAgents } from './phone-agents';

const live = (name: string, state: ActiveState): ActiveAgent => ({ name, state, mission_id: `m-${name}`, at: 0, pending_count: 0, project: null });
const configured = ['ash', 'birch', 'cedar', 'elm'].map((name) => ({ name }));
const names = (input: Partial<Parameters<typeof phoneAgents>[0]>) => (
  phoneAgents({ configured, active: [], pins: [], current: null, ...input }).map((agent) => agent.name)
);

test('the agents that wait come first, then those at work, then the ones just done', () => {
  const active = [live('birch', 'done'), live('cedar', 'thinking'), live('elm', 'needs_action')];
  assert.deepEqual(names({ active }), ['elm', 'cedar', 'birch', 'ash']);
});

test('at rest: the agent on screen, the card, the pins, then the others', () => {
  assert.deepEqual(names({ current: 'elm', card: ['cedar', 'elm'], pins: ['birch'] }), ['elm', 'cedar', 'birch', 'ash']);
});

test('a pin whose agent is gone has no face, and a passing agent shows only while it works', () => {
  assert.deepEqual(names({ pins: ['gone', 'elm'] }), ['elm', 'ash', 'birch', 'cedar']);
  const passing = [...configured, { name: 'temp', ephemeral: true }];
  assert.ok(!names({ configured: passing }).includes('temp'));
  assert.equal(names({ configured: passing, active: [live('temp', 'thinking')] })[0], 'temp');
});
