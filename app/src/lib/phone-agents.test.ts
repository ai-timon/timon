import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveAgent, ActiveState } from './agent-state';
import { phoneAgents, WHEEL_EDGE, WHEEL_RADIUS, wheelAgents, wheelName, wheelNameShift, wheelPlace, wheelReach, wheelSpot, wheelTurnKept } from './phone-agents';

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

test('the wheel holds the whole group, which keeps its order while it is open', () => {
  const group = ['ash', 'birch', 'cedar', 'elm', 'fir'].map((name) => live(name, 'idle', true));
  const wheel = (kept: string[], from = group) => wheelAgents(from, kept).map((agent) => agent.name);
  assert.deepEqual(wheel([]), ['ash', 'birch', 'cedar', 'elm', 'fir'], 'the order of the moment');
  assert.deepEqual(wheel(['fir', 'elm', 'cedar', 'birch']), ['fir', 'elm', 'cedar', 'birch', 'ash'], 'a new one at the end');
  assert.deepEqual(wheel(['ash', 'birch', 'cedar'], group.slice(1)), ['birch', 'cedar', 'elm', 'fir'], 'a hidden one closes the gap');
});

test('the wheel turns round and round, and not at all with four agents or fewer', () => {
  const places = (turn: number, count: number) => Array.from({ length: count }, (_, index) => wheelPlace(index, turn, count));
  assert.deepEqual(places(0, 7), [0, 1, 2, 3, 4, 4, -1]);
  assert.deepEqual(places(5, 7), [2, 3, 4, 4, -1, 0, 1], 'after the last one, the first again');
  assert.deepEqual(places(-1, 7), places(6, 7), 'both ways');
  assert.deepEqual(places(2.5, 4), [0, 1, 2, 3]);
  assert.equal(wheelReach(3, 0, 7), 0, 'already in sight');
  assert.equal(wheelReach(4, 0, 7), 1);
  assert.equal(wheelReach(6, 0, 7), -1, 'the short way');
  assert.equal(wheelReach(0, 9, 10), 0, 'in sight again after the last');
});

test('an agent that leaves does not turn the wheel under the thumb', () => {
  const before = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  assert.equal(wheelTurnKept(before, before.slice(1), 3), 2, 'one before: the same four stay');
  assert.equal(wheelTurnKept(before, before.filter((key) => key !== 'd'), 3), 3, 'the first in sight: the next comes');
  assert.equal(wheelTurnKept(before, before.slice(0, 4), 3), 0, 'four left: nothing to turn');
});

test('the faces stand on a circle around the button, evenly, away from the hand', () => {
  const right = [0, 1, 2, 3].map((place) => wheelSpot(place, 9, 'right'));
  assert.ok(Math.abs(right[0]!.x) < 0.001 && Math.abs(right[3]!.y) < 0.001, 'from straight above it to straight beside it');
  const apart = right.slice(1).map((spot, index) => Math.hypot(spot.x - right[index]!.x, spot.y - right[index]!.y));
  for (const [index, spot] of right.entries()) {
    assert.ok(Math.abs(Math.hypot(spot.x, spot.y) - WHEEL_RADIUS) < 0.001);
    assert.ok(Math.abs(wheelSpot(index, 9, 'left').x + spot.x) < 0.001, 'the other hand mirrors it');
  }
  assert.ok(apart.every((gap) => gap > 90 && Math.abs(gap - apart[0]!) < 0.001));
  const two = [0, 1].map((place) => wheelSpot(place, 2, 'right'));
  assert.ok(Math.abs(two[0]!.x - two[1]!.y) < 0.001, 'fewer stay together, around the diagonal');
  assert.equal(wheelSpot(-1, 9, 'right').opacity, 0);
  assert.equal(wheelSpot(4, 9, 'right').opacity, 0);
});

test('two lines of a name stay inside the disc, clear of every face and of each other, wherever the wheel is', () => {
  const [width, height] = [72, 26];
  for (let turn = 0; turn < 1; turn += 0.05) {
    const spots = [0, 1, 2, 3, 4].map((place) => wheelSpot(place - turn, 9, 'right')).filter((spot) => spot.opacity > 0.5);
    const names = spots.map((spot) => {
      const shift = wheelNameShift(spot, width, height);
      return { x: spot.x + shift.x, y: spot.y + shift.y };
    });
    for (const [index, name] of names.entries()) {
      assert.ok(Math.hypot(Math.abs(name.x) + width / 2, Math.abs(name.y) + height / 2) < WHEEL_EDGE);
      for (const face of spots) {
        const gap = Math.hypot(Math.max(0, Math.abs(name.x - face.x) - width / 2), Math.max(0, Math.abs(name.y - face.y) - height / 2));
        assert.ok(gap > 18, `a name on a face at ${turn}`);
      }
      const next = names[index + 1];
      if (next) assert.ok(Math.abs(name.x - next.x) > width || Math.abs(name.y - next.y) > height, `two names touch at ${turn}`);
    }
  }
});

test('the main agent of a project goes by its project', () => {
  assert.equal(wheelName('atlas.main'), 'atlas');
  assert.equal(wheelName('_main'), '_\u200bmain');
  assert.equal(wheelName('atlas.reviewer'), 'atlas.\u200breviewer', 'cut after the dot first');
  assert.equal(wheelName('Nova Main'), 'Nova Main');
});
