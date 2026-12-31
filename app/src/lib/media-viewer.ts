/**
 * The arithmetic of the chat's media viewer: zoom, pan, pinch and swipe.
 * Pure, so every gesture is pinned without mounting anything.
 *
 * Points are counted from the middle of the stage. `zoom` 1 is the fitted
 * size, and `x` / `y` is how far the middle of the image sits from the
 * middle of the stage. Sizes are measured at zoom 1.
 */

/** The same step and maximum as every zoomable image of the chat. */
export const ZOOM_STEP = 1.5;
export const ZOOM_MAX = 8;
/** What a double click or a double tap zooms to. */
export const ZOOM_DOUBLE = 2.5;
/** How far an arrow key moves a zoomed image, in pixels. */
export const PAN_STEP = 80;

/** Released this far sideways, or this fast (pixels per millisecond), a swipe changes the image. */
const SWIPE_DISTANCE = 70;
const SWIPE_SPEED = 0.5;
/** Below this, a quick touch is a tap that slipped. */
const SWIPE_MIN = 8;
/** A pinch released this close to the fitted size meant to go back to it. */
const PINCH_SNAP = 1.05;

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type View = { zoom: number; x: number; y: number };
/** The fitted size of the image and the size of the stage around it. */
export type Frame = { image: Size; stage: Size };

export const FITTED: View = { zoom: 1, x: 0, y: 0 };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Keeps the image over the stage: an edge never comes further in than the stage's own, and a side that fits stays centred. */
export function clampView(view: View, { image, stage }: Frame): View {
  const x = Math.max(0, (image.width * view.zoom - stage.width) / 2);
  const y = Math.max(0, (image.height * view.zoom - stage.height) / 2);
  return { zoom: view.zoom, x: clamp(view.x, -x, x), y: clamp(view.y, -y, y) };
}

/** Zooms so that the part of the image under `from` ends up under `to`. */
export function zoomTo(view: View, zoom: number, frame: Frame, from: Point = { x: 0, y: 0 }, to: Point = from): View {
  // Zooming in then out lands on 1.0000000002: that is the fitted size too.
  const next = zoom < 1.001 ? 1 : Math.min(ZOOM_MAX, zoom);
  const ratio = next / view.zoom;
  return clampView({ zoom: next, x: to.x - (from.x - view.x) * ratio, y: to.y - (from.y - view.y) * ratio }, frame);
}

export function panBy(view: View, dx: number, dy: number, frame: Frame): View {
  return clampView({ zoom: view.zoom, x: view.x + dx, y: view.y + dy }, frame);
}

/**
 * The zoom after one wheel event. `mode` is `deltaMode`: Firefox counts a
 * mouse wheel in lines. A trackpad pinch arrives as a wheel with Ctrl held,
 * in much smaller deltas.
 */
export function wheelZoom(zoom: number, delta: number, mode: number, pinch: boolean): number {
  const pixels = mode === 0 ? delta : delta * 30;
  return zoom * Math.exp(-clamp(pixels, -80, 80) * (pinch ? 0.01 : 0.004));
}

/** Two fingers: they zoom as they part, and carry the image with them. */
export function pinchView(view: View, start: readonly [Point, Point], now: readonly [Point, Point], frame: Frame): View {
  const distance = ([a, b]: readonly [Point, Point]) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  const middle = ([a, b]: readonly [Point, Point]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return zoomTo(view, view.zoom * (distance(now) / distance(start)), frame, middle(start), middle(now));
}

/** What a released pinch leaves: a hair above the fitted size would trap the next swipe. */
export function settlePinch(view: View): View {
  return view.zoom < PINCH_SNAP ? FITTED : view;
}

/** How far the images follow a swiping finger; they resist where there is nothing further. */
export function swipeOffset(dx: number, hasPrevious: boolean, hasNext: boolean): number {
  return (dx > 0 ? hasPrevious : hasNext) ? dx : dx * 0.25;
}

/** Where a released swipe goes: to the previous image (-1), the next (1), or nowhere (0). */
export function swipeStep(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  const distance = Math.abs(dx);
  if (distance <= SWIPE_MIN || distance <= Math.abs(dy)) return 0;
  if (distance < SWIPE_DISTANCE && distance / Math.max(1, ms) < SWIPE_SPEED) return 0;
  return dx < 0 ? 1 : -1;
}
