import assert from 'node:assert/strict';
import test from 'node:test';
import { missionRoots } from './mission-rail-groups';

const m = (id: string, parent: string | null = null) => ({ id, parent_mission_id: parent });

test('each mission belongs to its highest listed ancestor', () => {
  const roots = missionRoots([m('top'), m('child', 'top'), m('grandchild', 'child'), m('orphan', 'elsewhere')]);
  assert.deepEqual([...roots], [['top', 'top'], ['child', 'top'], ['grandchild', 'top'], ['orphan', 'orphan']]);
});

test('a cycle in the parent chain leaves its missions on their own instead of looping', () => {
  assert.deepEqual([...missionRoots([m('a', 'b'), m('b', 'a'), m('c', 'a')])], [['a', 'a'], ['b', 'b'], ['c', 'c']]);
});
