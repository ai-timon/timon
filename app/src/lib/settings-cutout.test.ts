/**
 * The clip that leaves the popups their place in the Settings layer: every
 * point of a popup is out of the layer, popups that overlap included, and the
 * rest of the window stays in it.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { cutoutClipPath, cutoutOf, type Cutout } from './settings-cutout';

/** Whether the layer still covers a point, by the even-odd rule, over the square boxes of the path. */
function covers(clip: string, x: number, y: number): boolean {
  const boxes = Array.from(clip.matchAll(/M(-?[\d.]+) (-?[\d.]+)h([\d.]+)v([\d.]+)h-/g), (m) => m.slice(1).map(Number));
  const crossed = boxes.filter(([bx, by, w, h]) => x > bx! && x < bx! + w! && y > by! && y < by! + h!).length;
  return crossed % 2 === 0;
}

const hole = (x: number, y: number, width: number, height: number): Cutout => ({ x, y, width, height, radius: 0 });

test('without a popup the layer is whole', () => {
  assert.equal(cutoutClipPath([]), undefined);
});

test('a popup is cut out with its rounded corners', () => {
  const clip = cutoutClipPath([{ x: 10, y: 20, width: 100, height: 80, radius: 12 }])!;
  assert.match(clip, /^path\(evenodd, "M0 0H100000V100000H0ZM22 20h76a12 12 /);
  assert.equal(clip.match(/a12 12 /g)?.length, 4);
});

test('popups that overlap are all cut out, their common part too', () => {
  const holes = [hole(100, 100, 200, 200), hole(200, 200, 200, 200), hole(150, 250, 300, 20)];
  const clip = cutoutClipPath(holes)!;
  for (let x = 5; x < 500; x += 10) {
    for (let y = 5; y < 500; y += 10) {
      const inPopup = holes.some((h) => x > h.x && x < h.x + h.width && y > h.y && y < h.y + h.height);
      assert.equal(covers(clip, x, y), !inPopup, `at ${x},${y}`);
    }
  }
});

test('the hole follows the pixels the popup is painted on, plus its ring', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const at = (left: number, right: number) => ({ getBoundingClientRect: () => ({ left, right, top: 10.25, bottom: 60.75 }) }) as unknown as Element;
  const windowAt = (devicePixelRatio: number) => Object.defineProperty(globalThis, 'window', {
    value: { devicePixelRatio, getComputedStyle: () => ({ borderTopLeftRadius: '16px' }) }, configurable: true, writable: true,
  });
  try {
    windowAt(1);
    assert.deepEqual(cutoutOf(at(381.5, 1032.5)), { x: 381, y: 9, width: 653, height: 53, radius: 17 });
    windowAt(2);
    assert.deepEqual(cutoutOf(at(381.5, 1032.5)), { x: 380.5, y: 9.5, width: 653, height: 52.5, radius: 17 });
  } finally {
    if (had) Object.defineProperty(globalThis, 'window', had);
    else delete (globalThis as { window?: unknown }).window;
  }
});

test('a popup hidden inside another adds nothing', () => {
  assert.equal(cutoutClipPath([hole(0, 0, 100, 100), hole(20, 20, 10, 10)]), cutoutClipPath([hole(0, 0, 100, 100)]));
});
