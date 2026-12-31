/** The zoom, pan, pinch and swipe of the chat's media viewer. */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FITTED, ZOOM_MAX, clampView, panBy, pinchView, settlePinch, swipeOffset, swipeStep, wheelZoom, zoomTo, type Frame,
} from './media-viewer';

const frame: Frame = { image: { width: 400, height: 200 }, stage: { width: 400, height: 400 } };

test('zooming stays between the fitted size and the maximum', () => {
  assert.equal(zoomTo(FITTED, 1.5, frame).zoom, 1.5);
  assert.equal(zoomTo(FITTED, 100, frame).zoom, ZOOM_MAX);
  assert.deepEqual(zoomTo({ zoom: 2, x: 50, y: 0 }, 0.2, frame), FITTED);
});

test('the point under the pointer stays under it', () => {
  const view = zoomTo(FITTED, 4, frame, { x: 100, y: 20 });
  // 100 px right of the middle at zoom 1 is 400 px right of it at zoom 4.
  assert.deepEqual(view, { zoom: 4, x: -300, y: -60 });
});

test('a zoomed image never leaves the stage, and a side that fits stays centred', () => {
  assert.deepEqual(clampView({ zoom: 2, x: 900, y: 50 }, frame), { zoom: 2, x: 200, y: 0 });
  assert.deepEqual(panBy({ zoom: 3, x: 0, y: 0 }, -5000, -5000, frame), { zoom: 3, x: -400, y: -100 });
  assert.deepEqual(panBy(FITTED, 80, 80, frame), FITTED);
});

test('the wheel zooms in upwards and out downwards, by the same factor', () => {
  const closer = wheelZoom(1, -100, 0, false);
  assert.ok(closer > 1.3 && closer < 1.5);
  assert.ok(Math.abs(wheelZoom(closer, 100, 0, false) - 1) < 1e-9);
  assert.equal(wheelZoom(1, -3, 1, false), closer, 'three lines are a notch too');
  assert.ok(wheelZoom(1, -2, 0, true) > wheelZoom(1, -2, 0, false), 'a trackpad pinch sends small deltas');
});

test('a pinch zooms by the distance between the fingers and follows them', () => {
  const start = [{ x: -50, y: 0 }, { x: 50, y: 0 }] as const;
  assert.deepEqual(pinchView(FITTED, start, [{ x: -100, y: 0 }, { x: 100, y: 0 }], frame), { zoom: 2, x: 0, y: 0 });
  assert.deepEqual(pinchView(FITTED, start, [{ x: -70, y: 0 }, { x: 130, y: 0 }], frame), { zoom: 2, x: 30, y: 0 });
  assert.equal(pinchView(FITTED, start, [{ x: -10, y: 0 }, { x: 10, y: 0 }], frame).zoom, 1);
});

test('a pinch released next to the fitted size goes back to it', () => {
  assert.deepEqual(settlePinch({ zoom: 1.02, x: 3, y: 0 }), FITTED);
  assert.deepEqual(settlePinch({ zoom: 1.4, x: 3, y: 0 }), { zoom: 1.4, x: 3, y: 0 });
});

test('a swipe goes to the neighbour when it is long or quick, and mostly sideways', () => {
  assert.equal(swipeStep(-90, 10, 800), 1);
  assert.equal(swipeStep(90, 10, 800), -1);
  assert.equal(swipeStep(-40, 5, 60), 1, 'short but quick');
  assert.equal(swipeStep(-40, 5, 800), 0, 'short and slow');
  assert.equal(swipeStep(-6, 0, 5), 0, 'a tap that slipped');
  assert.equal(swipeStep(-90, 200, 100), 0, 'vertical');
});

test('the images follow the finger, and resist at either end', () => {
  assert.equal(swipeOffset(-60, false, true), -60);
  assert.equal(swipeOffset(60, false, true), 15);
  assert.equal(swipeOffset(-60, true, false), -15);
});
