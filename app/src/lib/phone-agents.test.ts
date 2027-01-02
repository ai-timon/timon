import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveAgent, ActiveState } from './agent-state';
import { keptGroups, phoneAgents, wheelGroups, wheelName, wheelPlace, wheelReach, wheelTurnKept, type WheelGroup } from './phone-agents';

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

const show = (groups: readonly WheelGroup[]) => groups.map(({ id, agents }) => `${id}: ${agents.map((agent) => agent.name).join(' ')}`.trim());
const ring = (input: Partial<Parameters<typeof wheelGroups>[0]>) => wheelGroups({ waiting: [], atHand: [], configured: [], active: [], projects: new Map(), labelOf: (name) => name, ...input });

test('around them, those that wait, those at hand, the projects at work, the others by name, and the agents without one', () => {
  const projects = new Map([['zinc', { name: 'Atlas' }], ['nova', { name: null }], ['lune', { name: 'Lune' }], ['void', { name: 'Empty' }]]);
  const agents = [
    { name: 'sable', project: 'zinc' }, { name: 'moss', project: 'nova' }, { name: 'plum', project: 'LUNE' }, { name: 'indigo', project: 'lune' },
    { name: 'main' }, { name: 'stray', project: 'gone' }, { name: 'once', project: 'nova', ephemeral: true },
  ];
  const moss = live('moss', 'needs_action', true);
  const atHand = [moss, live('main', 'idle', true)];
  assert.deepEqual(show(ring({ waiting: [moss], atHand, configured: agents, active: [...atHand, live('indigo', 'done'), { ...live('helper', 'thinking', false), project: 'nova' }], projects })), [
    '@waiting: moss', '@hand: moss main', 'nova: moss helper', 'zinc: sable', 'void:', 'gone: stray', 'lune: indigo plum', '@none: main',
  ]);
  assert.deepEqual(show(ring({ configured: [{ name: 'sable', project: 'zinc' }], projects: new Map([['zinc', { name: 'Atlas' }]]) })), ['zinc: sable'],
    'nobody waits, nobody at hand, nobody without a project');
  assert.deepEqual(ring({}), [], 'no agent and no project');
});

test('everything keeps its place while the wheel is open', () => {
  const group = (id: string, ...agents: string[]): WheelGroup => ({ id, agents: agents.map((name) => live(name, 'idle', true)) });
  const kept = [group('@hand', 'ash', 'birch', 'cedar'), group('nova', 'moss', 'plum'), group('atlas', 'sable')];
  assert.deepEqual(show(keptGroups([group('@waiting', 'plum'), group('@hand', 'plum', 'cedar', 'birch'), group('atlas', 'sable'), group('nova', 'plum', 'moss')], kept)),
    ['@hand: birch cedar plum', 'nova: moss plum', 'atlas: sable', '@waiting: plum'], 'a new one at the end, a hidden one closes the gap');
});

test('a ring turns round and round, and not at all when it shows everyone', () => {
  const places = (turn: number, count: number) => Array.from({ length: count }, (_, index) => wheelPlace(index, turn, count, 4));
  assert.deepEqual(places(0, 7), [0, 1, 2, 3, 4, 4, -1]);
  assert.deepEqual(places(5, 7), [2, 3, 4, 4, -1, 0, 1], 'after the last one, the first again');
  assert.deepEqual(places(-1, 7), places(6, 7), 'both ways');
  assert.deepEqual(places(2.5, 4), [0, 1, 2, 3]);
  assert.equal(wheelReach(3, 0, 7, 4), 0, 'already in sight');
  assert.equal(wheelReach(4, 0, 7, 4), 1);
  assert.equal(wheelReach(6, 0, 7, 4), -1, 'the short way');
  assert.equal(wheelReach(0, 9, 10, 4), 0, 'in sight again after the last');
});

test('an agent that leaves does not turn the wheel under the thumb', () => {
  const before = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  assert.equal(wheelTurnKept(before, before.slice(1), 3, 4), 2, 'one before: the same four stay');
  assert.equal(wheelTurnKept(before, before.filter((key) => key !== 'd'), 3, 4), 3, 'the first in sight: the next comes');
  assert.equal(wheelTurnKept(before, before.slice(0, 4), 3, 4), 0, 'four left: nothing to turn');
});

test('the main agent of a project goes by its project', () => {
  assert.equal(wheelName('atlas.main'), 'atlas');
  assert.equal(wheelName('_main'), '_\u200bmain');
  assert.equal(wheelName('atlas.reviewer'), 'atlas.\u200breviewer', 'cut after the dot first');
  assert.equal(wheelName('Nova Main'), 'Nova Main');
});
