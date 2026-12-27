import assert from 'node:assert/strict';
import test from 'node:test';
import { columnShare, fillingColumn, occupiedColumns, readCockpitColumns, withColumnShare } from './cockpit-columns';

test('an empty column leaves its room to the others', () => {
  const noCentre = occupiedColumns({ left: true, centre: false, right: true });
  assert.deepEqual(noCentre, ['left', 'right']);
  assert.equal(fillingColumn(noCentre), 'right', 'no hole in the middle: the right column fills');
  assert.equal(fillingColumn(['left', 'centre', 'right']), 'centre');
  assert.equal(fillingColumn(['left']), 'left');
  assert.deepEqual(occupiedColumns({ left: false, centre: false, right: false }), ['left', 'centre', 'right'], 'an empty board keeps its three zones');
});

test('an edge sticks to a quarter, moves freely with Shift, and never crushes a column', () => {
  assert.equal(columnShare(260, 1000, 780), 25);
  assert.equal(columnShare(260, 1000, 780, false), 26);
  assert.equal(columnShare(40, 1000, 780), 22, 'the narrowest a card stays readable at');
  assert.equal(columnShare(990, 1000, 600), 60, 'the other columns keep theirs');
});

test('the stored row is checked, and goes away once both sides are at their default', () => {
  assert.deepEqual(readCockpitColumns({ left: 25, right: 'wide', centre: 50 }), { left: 25 });
  assert.deepEqual(readCockpitColumns([1]), {});
  assert.deepEqual(readCockpitColumns({ left: 400 }), { left: 85 });
  assert.deepEqual(withColumnShare({ left: 25 }, 'right', 40), { left: 25, right: 40 });
  assert.equal(withColumnShare({ left: 25 }, 'left', null), null);
});
