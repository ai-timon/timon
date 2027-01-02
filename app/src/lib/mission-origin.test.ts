import test from 'node:test';
import assert from 'node:assert/strict';

import { isMissionOrigin } from './mission-origin';
import { DEFAULT_MISSION_RAIL_DISPLAY, missionRailDisplayChanged, readMissionRailDisplay, writeMissionRailDisplay } from './mission-rail-display';

test('the origin vocabulary is closed', () => {
  assert.equal(isMissionOrigin('routine'), true);
  assert.equal(isMissionOrigin('automated'), false);
  assert.equal(isMissionOrigin(null), false);
});

test('the display is stored with the unfolded groups; a row of an older version keeps what still exists', () => {
  assert.deepEqual(readMissionRailDisplay(undefined), { showAvatar: true, mineOnly: false, showPinned: true, showGroups: true, folded: [], openGroups: [] });
  assert.deepEqual(readMissionRailDisplay({ v: 1, showAvatar: false, mineOnly: true, groupByOrchestrator: true }), { ...DEFAULT_MISSION_RAIL_DISPLAY, showAvatar: false, mineOnly: true });
  const display = { showAvatar: false, mineOnly: true, showPinned: false, showGroups: false, folded: ['groups' as const], openGroups: ['jobs:shop'] };
  assert.deepEqual(readMissionRailDisplay(writeMissionRailDisplay(display)), display);
  assert.deepEqual(readMissionRailDisplay({ folded: ['days', 'pinned', 3] }).folded, ['pinned']);
  const many = Array.from({ length: 80 }, (_, i) => `g${i}`);
  assert.deepEqual([writeMissionRailDisplay({ ...DEFAULT_MISSION_RAIL_DISPLAY, openGroups: many }).openGroups.length, readMissionRailDisplay({ openGroups: many }).openGroups.at(-1)], [50, 'g79']);
});

test('the filter button flags a filter that differs from the default, not an unfolded group', () => {
  assert.equal(missionRailDisplayChanged(DEFAULT_MISSION_RAIL_DISPLAY), false);
  assert.equal(missionRailDisplayChanged({ ...DEFAULT_MISSION_RAIL_DISPLAY, showAvatar: false }), true);
  assert.equal(missionRailDisplayChanged({ ...DEFAULT_MISSION_RAIL_DISPLAY, mineOnly: true }), true);
  assert.equal(missionRailDisplayChanged({ ...DEFAULT_MISSION_RAIL_DISPLAY, showGroups: false }), true);
  assert.equal(missionRailDisplayChanged({ ...DEFAULT_MISSION_RAIL_DISPLAY, showPinned: false }), true);
  assert.equal(missionRailDisplayChanged({ ...DEFAULT_MISSION_RAIL_DISPLAY, openGroups: ['jobs:shop'], folded: ['pinned'] }), false);
});
