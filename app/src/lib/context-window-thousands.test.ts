import assert from 'node:assert/strict';
import test from 'node:test';
import { parseContextWindow } from '@/lib/context-window';

test('commas grouping thousands are read as separators (#990)', () => {
  assert.equal(parseContextWindow('128,000'), 128_000);
  assert.equal(parseContextWindow('1,000,000'), 1_000_000);
  assert.equal(parseContextWindow('1,048,576 tokens'), 1_048_576);
});

test('grouped thousands keep their unit suffix (#990)', () => {
  assert.equal(parseContextWindow('1,024k'), 1_024_000);
  assert.equal(parseContextWindow('1,024K'), 1_024_000);
});

test('a decimal comma still reads as a decimal point (#990)', () => {
  assert.equal(parseContextWindow('1,5M'), 1_500_000);
  assert.equal(parseContextWindow('1,50k'), 1_500);
  assert.equal(parseContextWindow('1,5m tokens'), 1_500_000);
  // No grouped number starts with a zero: this is 0.05M, not 50M.
  assert.equal(parseContextWindow('0,050M'), 50_000);
});

test('malformed comma groups are refused (#990)', () => {
  for (const bad of ['12,34', '1,23,456', '1,000,00', '1234,567,890', ',128,000', '128,000,']) {
    assert.equal(parseContextWindow(bad), undefined, bad);
  }
});
