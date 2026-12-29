import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveAgent, ActiveState } from './agent-state';
import { phoneAgents, stackFaces, tightBar } from './phone-agents';

const live = (name: string, state: ActiveState, attended?: boolean): ActiveAgent => ({ name, state, mission_id: `m-${name}`, at: 0, started_at: 10, pending_count: 0, project: null, attended });
const configured = Array.from({ length: 145 }, (_, index) => ({ name: `agent-${index}` })).concat(['ash', 'birch', 'cedar', 'elm'].map((name) => ({ name })));
const names = (input: Partial<Parameters<typeof phoneAgents>[0]>) => (
  phoneAgents({ configured, active: [], closed: {}, pins: [], current: null, now: 0, ...input }).map((agent) => agent.name)
);

test('only the pinned agents and those in a conversation with the person, however many there are', () => {
  assert.deepEqual(names({}), []);
  const active = [live('ash', 'idle', true), live('birch', 'thinking', false), live('cedar', 'done', false)];
  assert.deepEqual(names({ active, pins: ['elm'] }), ['elm', 'ash'], 'neither a task nor what just ended');
  assert.deepEqual(names({ active, pins: ['birch'] }), ['birch', 'ash'], 'a pinned agent stays, whatever it works on');
});

test('the ones that wait, then those at work, then the pins, then the conversations at rest', () => {
  const active = [live('ash', 'idle', true), live('birch', 'thinking', true), live('cedar', 'needs_action', false)];
  assert.deepEqual(names({ active, pins: ['elm'] }), ['cedar', 'birch', 'elm', 'ash'], 'a question counts, even of a task');
});

test('a hidden agent stays hidden, unless it is on screen', () => {
  const active = [live('ash', 'thinking', true)];
  const closed = { ash: { at: 20, missions: ['m-ash'] } };
  assert.deepEqual(names({ active, closed }), []);
  assert.deepEqual(names({ active, closed, current: 'ash' }), ['ash']);
});

test('a pin whose agent is gone has no face', () => {
  assert.deepEqual(names({ pins: ['gone', 'elm'] }), ['elm']);
});

test('an older daemon does not say who takes part: every running mission counts', () => {
  assert.deepEqual(names({ active: [live('ash', 'thinking'), live('birch', 'done')] }), ['ash']);
});

test('the stack gives way to the name, down to one face', () => {
  assert.equal(stackFaces({ room: 0, name: 100, count: 9 }), 3, 'not measured yet');
  assert.equal(stackFaces({ room: 230, name: 40, count: 9 }), 3);
  assert.equal(stackFaces({ room: 230, name: 70, count: 9 }), 2);
  assert.equal(stackFaces({ room: 230, name: 110, count: 9 }), 1);
  assert.equal(stackFaces({ room: 230, name: 300, count: 9 }), 1);
  assert.equal(stackFaces({ room: 230, name: 40, count: 2 }), 2);
  assert.equal(stackFaces({ room: 230, name: 40, count: 0 }), 0);
});

test('past one face, the bar tightens before the name is cut', () => {
  assert.equal(tightBar({ room: 0, name: 100, count: 5 }), false, 'not measured yet');
  assert.equal(tightBar({ room: 214, name: 70, count: 5 }), false);
  assert.equal(tightBar({ room: 214, name: 100, count: 5 }), true);
  assert.equal(tightBar({ room: 214, name: 100, count: 0 }), false, 'nobody else: all the room is its own');
  assert.equal(tightBar({ room: 214, name: 0, count: 5 }), false);
});
