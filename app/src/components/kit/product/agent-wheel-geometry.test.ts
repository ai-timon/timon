import assert from 'node:assert/strict';
import test from 'node:test';
import { wheelPlace, wheelPoint, wheelReach, wheelSpot } from '@/lib/phone-agents';
import {
  captionPlace, fitName, inkOn, PROJECT_NAME_MAX, PROJECT_RING, projectPill, projectSpots, swapSide, TIM_BAND, TIM_RING,
  WHEEL_REACH, WHEEL_ROOM, wheelCentre, wheelDrop, wheelHeight, wheelRotation,
} from './agent-wheel-geometry';

const near = (a: number, b: number, by = 0.01) => Math.abs(a - b) <= by;
const range = (count: number) => Array.from({ length: count }, (_, index) => index);
const tims = (count: number, turn = 0, hand: 'right' | 'left' = 'right') => (
  range(count).map((index) => wheelSpot(wheelPlace(index, turn, count, TIM_RING.shown), count, hand, TIM_RING)));
const projects = (count: number, { chosen = 0, turn = 0, nameWidth = PROJECT_NAME_MAX, hand = 'right' as 'right' | 'left' } = {}) => (
  projectSpots({ count, chosen, nameWidth, turn, hand }));

test('0, 1, 4 and 30 TIMs: four in sight at most, evenly on the inner ring, mirrored for the left hand', () => {
  assert.deepEqual(tims(0), []);
  const [one] = tims(1);
  assert.ok(near(one!.x, -one!.y * -1) && near(one!.opacity, 1), 'alone, in the middle of the quarter');
  for (const count of [4, 30]) {
    for (const turn of [0, 7]) {
      const seen = tims(count, turn).filter((spot) => spot.opacity > 0);
      assert.equal(seen.length, 4);
      for (const spot of seen) assert.ok(near(Math.hypot(spot.x, spot.y), TIM_RING.radius) && spot.x <= 0.01 && spot.y <= 0.01);
    }
  }
  tims(4).forEach((spot, index) => assert.ok(near(spot.x, -tims(4, 0, 'left')[index]!.x)));
  assert.equal(wheelReach(29, 0, 30, TIM_RING.shown), -1, 'the last is one step back');
});

test('a name of two lines under its face stays clear of the next face, and above the foot of the window', () => {
  // The face: 40 px, 10 px above its place. The name: 66 px wide, two lines of 14 px, 23 px under the middle of the face.
  const spots = tims(4);
  spots.forEach((spot, index) => {
    const top = spot.y - 10 + 23;
    assert.ok(top + 28 <= WHEEL_ROOM, 'above the foot');
    const next = spots[index + 1];
    if (!next) return;
    const gap = Math.hypot(Math.max(0, Math.abs(next.x - spot.x) - 33), Math.max(0, top - (next.y - 10), next.y - 10 - (top + 28)));
    assert.ok(gap >= 20, `name ${index} on the next face: ${gap}`);
  });
});

test('0, 1, 5 and 40 projects: five in sight at most, in the quarter, none over another', () => {
  assert.deepEqual(projects(0), []);
  assert.ok(near(projects(1)[0]!.angle, 45), 'alone, in the middle');
  for (const count of [5, 40]) {
    for (const chosen of [0, 2, 4]) {
      const seen = projects(count, { chosen }).filter((spot) => spot.opacity > 0);
      assert.equal(seen.length, 5);
      seen.forEach((spot, index) => {
        assert.ok(near(Math.hypot(spot.x, spot.y), PROJECT_RING.radius));
        assert.ok(spot.angle > -5 && spot.angle < 95, `out of the quarter: ${spot.angle}`);
        // A finger needs 44 px for each.
        if (index > 0) assert.ok(Math.hypot(spot.x - seen[index - 1]!.x, spot.y - seen[index - 1]!.y) >= 44);
      });
    }
  }
});

test('the chosen project stretches with its name, and the others close up around it', () => {
  const short = projects(5, { chosen: 2, nameWidth: 0 });
  const long = projects(5, { chosen: 2 });
  assert.ok(long[0]!.angle - long[4]!.angle > short[0]!.angle - short[4]!.angle);
  // The icon starts the pill on the side where its name is read from: the left of the screen for both hands.
  assert.ok(long[2]!.x < wheelPoint(long[2]!.angle, PROJECT_RING.radius, 'right').x);
  const left = projects(5, { chosen: 2, hand: 'left' });
  assert.ok(left[2]!.x < wheelPoint(left[2]!.angle, PROJECT_RING.radius, 'left').x);
  left.forEach((spot, index) => assert.ok(near(spot.angle, long[index]!.angle), 'the other hand mirrors the ring'));
});

test('the ring of projects turns without a jump, and the chosen one comes back in sight', () => {
  for (let turn = 0; turn < 8; turn += 0.05) {
    const before = projects(40, { chosen: 3, turn });
    const after = projects(40, { chosen: 3, turn: turn + 0.01 });
    before.forEach((spot, index) => {
      if (spot.opacity > 0.05 && after[index]!.opacity > 0.05) assert.ok(Math.abs(spot.angle - after[index]!.angle) < 2, `${index} at ${turn}`);
    });
  }
  assert.equal(wheelReach(39, 0, 40, PROJECT_RING.shown), -1);
  assert.equal(projects(40, { turn: 20 })[0]!.opacity, 0);
});

test('what is drawn in the middle rotates to its place, each hand its way', () => {
  assert.equal(wheelRotation(90, 'right'), 45);
  assert.equal(wheelRotation(90, 'left'), -45);
  assert.equal(swapSide(1, 3), 1);
  assert.equal(swapSide(3, 1), -1);
  const [right, left] = [projectPill(60, 'right'), projectPill(60, 'left')];
  assert.ok(right.spread > 0 && right.spread === left.spread);
  for (const { line } of [right, left]) {
    const [from, to] = [/^M([-\d.]+)/.exec(line)![1], /([-\d.]+) [-\d.]+$/.exec(line)![1]].map(Number);
    assert.ok(from! < to!, 'a name is read from left to right');
  }
});

test('the whole wheel stays on a phone of 320 px, and in a low window', () => {
  for (const view of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
    for (const hand of ['right', 'left'] as const) {
      for (const y of [0, 200, view.height]) {
        const at = wheelCentre({ x: hand === 'left' ? 36 : view.width - 36, y }, view, hand);
        const away = hand === 'left' ? view.width - at.x : at.x;
        assert.ok(away >= WHEEL_REACH && view.width - away >= WHEEL_ROOM, `${hand} ${away}`);
        assert.ok(at.y >= WHEEL_REACH && at.y <= view.height - WHEEL_ROOM);
      }
    }
  }
  const free = { x: 900, y: 500 };
  assert.deepEqual(wheelCentre(free, { width: 1280, height: 800 }, 'right'), free, 'with room, around its button');
  assert.ok(wheelCentre({ x: 300, y: 250 }, { width: 320, height: 280 }, 'right').y === 224, 'too low a window cuts the top');
});

test('the caption goes above, beside in a low window, and nowhere without room', () => {
  assert.equal(captionPlace({ x: 264, y: 500 }, { width: 320, height: 568 }, 'right'), 'above');
  assert.equal(captionPlace({ x: 512, y: 264 }, { width: 568, height: 320 }, 'right'), 'beside');
  assert.equal(captionPlace({ x: 56, y: 264 }, { width: 568, height: 320 }, 'left'), 'beside');
  assert.equal(captionPlace({ x: 264, y: 264 }, { width: 320, height: 320 }, 'right'), null);
});

test('a long name is cut, in any script', () => {
  const measure = (text: string) => Array.from(text).length * 10;
  assert.deepEqual(fitName('Atlas', 110, measure), { text: 'Atlas', width: 50 });
  const cut = fitName('Le grand voyage', 110, measure);
  assert.equal(cut.text, 'Le grand v…');
  assert.ok(cut.width <= 110);
  assert.equal(fitName('京都の長いプロジェクト名前', 110, measure).text, '京都の長いプロジェク…');
});

test('the name of a project reads on its colour', () => {
  assert.equal(inkOn('#ffe066'), 'black');
  assert.equal(inkOn('#123'), 'white');
  assert.equal(inkOn(null), undefined);
  assert.equal(inkOn('var(--kit-tag-teal-ink)'), undefined);
  assert.ok(TIM_RING.radius - TIM_BAND / 2 > 70 + 22, 'the satellites stay clear of the TIMs');
});

test('a button goes to the nearest edge, where its whole open wheel fits; low, it is back in its corner', () => {
  const phone = { width: 390, height: 800 };
  assert.deepEqual(wheelDrop({ x: 120, y: 400 }, phone), { hand: 'left', height: 0.5 });
  assert.deepEqual(wheelDrop({ x: 300, y: 400 }, phone), { hand: 'right', height: 0.5 });
  assert.equal(wheelDrop({ x: 300, y: 10 }, phone).height, WHEEL_REACH / 800, 'no higher than its wheel');
  assert.deepEqual(wheelDrop({ x: 120, y: 780 }, phone), { hand: 'left', height: null });
  for (const height of [568, 800, 1100]) {
    for (let y = 0; y <= height; y += 10) {
      const at = wheelHeight(y, height);
      if (at === null) continue;
      const button = { x: 353, y: at };
      assert.equal(wheelCentre(button, { width: 390, height }, 'right').y, at, 'the wheel opens around the button itself');
    }
  }
  // Turned on its side, then back: the height is kept, a low window only has the corner.
  assert.equal(wheelHeight(0.5 * 320, 320), null);
  assert.equal(wheelHeight(0.5 * 800, 800), 400);
});
