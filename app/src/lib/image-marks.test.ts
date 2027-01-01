import assert from 'node:assert/strict';
import test from 'node:test';

import { drawMarks } from './annotated-image';
import { areaBetween, MIN_SIDE, moveArea, nextArea, notesText, resizeArea, type Area, type ImageMark } from './image-marks';

const near = (actual: Area, expected: Area) => {
  for (const key of ['x', 'y', 'width', 'height'] as const) assert.ok(Math.abs(actual[key] - expected[key]) < 1e-9, `${key}: ${actual[key]} for ${expected[key]}`);
};
const AREA: Area = { x: 0.2, y: 0.3, width: 0.4, height: 0.2 };
const mark = (area: Area, note = ''): ImageMark => ({ ...area, id: `${area.x}-${note}`, note });

test('an area is the same whichever corner it is drawn from, and stops at the edges of the image', () => {
  near(areaBetween({ x: 0.2, y: 0.3 }, { x: 0.6, y: 0.5 }), AREA);
  near(areaBetween({ x: 0.6, y: 0.5 }, { x: 0.2, y: 0.3 }), AREA);
  near(areaBetween({ x: 0.6, y: 0.3 }, { x: 0.2, y: 0.5 }), AREA);
  near(areaBetween({ x: 0.5, y: 0.5 }, { x: 1.4, y: -0.2 }), { x: 0.5, y: 0, width: 0.5, height: 0.5 });
});

test('an area moves without shrinking, and is resized without leaving the image or vanishing', () => {
  near(moveArea(AREA, 0.1, -0.1), { ...AREA, x: 0.3, y: 0.2 });
  near(moveArea(AREA, 5, 5), { ...AREA, x: 0.6, y: 0.8 });
  near(moveArea(AREA, -5, -5), { ...AREA, x: 0, y: 0 });
  near(resizeArea(AREA, 0.1, 0.1), { ...AREA, width: 0.5, height: 0.3 });
  near(resizeArea(AREA, 5, 5), { ...AREA, width: 0.8, height: 0.7 });
  near(resizeArea(AREA, -5, -5), { ...AREA, width: MIN_SIDE, height: MIN_SIDE });
});

test('areas added by the button stay inside the image, and do not hide the one before', () => {
  const four = [0, 1, 2, 3].map(nextArea);
  assert.equal(new Set(four.map(({ x }) => x)).size, 4);
  for (const { x, y, width, height } of four) assert.ok(x + width <= 1 && y + height <= 1);
});

test('the agent reads the image, its file and each note under its number', () => {
  const text = notesText({ name: 'Home\npage', file: 'a.png' }, [mark(AREA, ' Shorter title\non one line '), mark(AREA)]);
  assert.equal(text, 'Notes on the image: Home page (a.png)\n1. Shorter title\n   on one line\n2. Area marked, without a note.');
});

/** Records what is drawn. */
function canvas() {
  const rects: number[][] = [];
  const badges: Array<{ x: number; y: number; radius: number }> = [];
  const numbers: string[] = [];
  const ctx = {
    strokeStyle: '', fillStyle: '', lineWidth: 0, lineJoin: 'miter' as const, font: '', textAlign: 'start' as const, textBaseline: 'top' as const,
    drawImage() {}, beginPath() {}, fill() {}, stroke() {},
    strokeRect: (...rect: number[]) => { rects.push(rect); },
    arc: (x: number, y: number, radius: number) => { badges.push({ x, y, radius }); },
    fillText: (text: string) => { numbers.push(text); },
  };
  return { ctx: ctx as unknown as Parameters<typeof drawMarks>[0], rects, badges, numbers };
}

test('the picture has every area in place, with a number that is never cut by its edge', () => {
  const { ctx, rects, badges, numbers } = canvas();
  drawMarks(ctx, 2000, 1000, [mark({ x: 0, y: 0, width: 0.5, height: 0.5 }), mark({ x: 0.9, y: 0.99, width: 0.1, height: 0.01 })], { line: 'orange', ink: 'black' });
  assert.deepEqual(rects[0], [0, 0, 1000, 500]);
  assert.deepEqual(numbers, ['1', '2']);
  for (const { x, y, radius } of badges) {
    assert.ok(x - radius >= 0 && x + radius <= 2000);
    assert.ok(y - radius >= 0 && y + radius <= 1000);
  }
  const small = canvas();
  drawMarks(small.ctx, 400, 200, [mark(AREA)], { line: 'orange', ink: 'black' });
  assert.ok(small.badges[0]!.radius >= 12, 'readable on a small image');
  assert.ok(badges[0]!.radius > small.badges[0]!.radius, 'and as readable on a large one');
});
