import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveAgent, ActiveState } from './agent-state';
import { phoneAgents, WHEEL_RADIUS, wheelAgents, wheelSpots } from './phone-agents';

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

test('the wheel holds four agents, which keep their places while it is open', () => {
  const others = ['ash', 'birch', 'cedar', 'elm', 'fir'].map((name) => live(name, 'idle', true));
  const wheel = (kept: string[], from = others) => wheelAgents(from, kept).map((agent) => agent.name);
  assert.deepEqual(wheel([]), ['ash', 'birch', 'cedar', 'elm'], 'closed: the order of the moment');
  assert.deepEqual(wheel(['fir', 'elm', 'cedar', 'birch']), ['fir', 'elm', 'cedar', 'birch']);
  assert.deepEqual(wheel(['ash', 'birch', 'cedar', 'elm'], others.slice(1)), ['birch', 'cedar', 'elm', 'fir'], 'a hidden one gives its place');
});

test('the wheel opens away from the hand, from above its button down to beside it', () => {
  const right = wheelSpots(5, 'right');
  assert.equal(right.length, 5);
  assert.ok(right[0]!.y < -140 && right[4]!.x < -140);
  for (const [index, spot] of right.entries()) {
    assert.ok(Math.abs(Math.hypot(spot.x, spot.y) - WHEEL_RADIUS) < 1.5);
    assert.equal(wheelSpots(5, 'left')[index]!.x + spot.x, 0, 'the other hand mirrors it');
    if (index) assert.ok(Math.hypot(spot.x - right[index - 1]!.x, spot.y - right[index - 1]!.y) >= 54, 'no two faces touch');
  }
});
