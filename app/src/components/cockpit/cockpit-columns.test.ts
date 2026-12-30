import assert from 'node:assert/strict';
import test from 'node:test';
import { readCockpitColumns } from './cockpit-columns';

test('the stored widths are checked before they size the grid', () => {
  assert.deepEqual(readCockpitColumns({ left: 25, right: 'wide', centre: 50 }), { left: 25 });
  assert.deepEqual(readCockpitColumns([1]), {});
  assert.deepEqual(readCockpitColumns({ left: 400 }), { left: 85 });
});
