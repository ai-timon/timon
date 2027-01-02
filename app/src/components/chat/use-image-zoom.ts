/**
 * The zoom of every enlarged image of the chat. Zoom 1 is the fitted size;
 * past it the image takes its real size and overflows its view, which scrolls.
 *
 * The view is a flex box whose image has `m-auto`: centred while it fits,
 * scrollable up to every edge once it does not.
 */

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from 'react';

const ZOOM_STEP = 1.5;
const ZOOM_MAX = 8;
/** What a double click zooms to. */
const ZOOM_DOUBLE = 2.5;
/** How far an arrow key moves a zoomed image, in pixels. */
const PAN_STEP = 80;
/** Fingers released this close to the fitted size meant to go back to it. */
const PINCH_SNAP = 1.05;

const PAN_KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

type Point = { x: number; y: number };
/** The part of the image to keep in place, as a fraction of it, and where: the middle of the view when absent. */
type Anchor = { part: Point; at?: Point };

const middleOf = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const apart = (a: Point, b: Point): number => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
const centreOf = (node: Element): Point => {
  const box = node.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

export function useImageZoom({ enabled = true, pan = true, gestures }: {
  enabled?: boolean;
  /** Whether one pointer moves a zoomed image; two fingers always do. */
  pan?: boolean;
  /**
   * The area where the wheel and the fingers zoom and move the image; it needs
   * `touch-action: none`. Without it both keep scrolling the view, and only a
   * trackpad pinch zooms.
   */
  gestures?: RefObject<HTMLElement | null>;
} = {}) {
  /** An object: asking again for the same zoom, elsewhere, still moves the image. */
  const [{ zoom }, setShown] = useState({ zoom: 1 });
  /** The size of the fitted image, measured when it is first zoomed. */
  const [fitted, setFitted] = useState<{ width: number; height: number } | null>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  /** The zoom as last asked for: several moves may land between two renders. */
  const latest = useRef(1);
  const measured = useRef(false);
  const anchor = useRef<Anchor | null>(null);
  const fingers = useRef(new Map<number, Point>());
  const pinch = useRef<{ distance: number; zoom: number; part: Point } | null>(null);
  const zoomed = zoom > 1 && fitted !== null;

  /** Which part of the image is at a point of the window. */
  const partAt = (point: Point): Point => {
    const box = imageRef.current?.getBoundingClientRect();
    return box?.width && box.height
      ? { x: (point.x - box.left) / box.width, y: (point.y - box.top) / box.height }
      : { x: 0.5, y: 0.5 };
  };

  const zoomTo = (next: number, keep?: Anchor) => {
    const image = imageRef.current;
    const view = viewRef.current;
    if (!enabled || !image || !view) return;
    // Zooming in then out lands on 1.0000000002: that is the fitted size too.
    const value = next < 1.001 ? 1 : Math.min(ZOOM_MAX, next);
    if (value === latest.current && (value === 1 || !keep)) return;
    if (!measured.current) {
      // Not loaded yet: it has no size to zoom from, and would vanish at 0x0.
      if (!image.offsetWidth) return;
      measured.current = true;
      setFitted({ width: image.offsetWidth, height: image.offsetHeight });
    }
    anchor.current = keep ?? { part: partAt(centreOf(view)) };
    latest.current = value;
    setShown({ zoom: value });
  };
  const zoomAt = (next: number, at: Point) => zoomTo(next, { part: partAt(at), at });

  const reset = () => {
    latest.current = 1;
    measured.current = false;
    anchor.current = null;
    pinch.current = null;
    setShown({ zoom: 1 });
  };

  useLayoutEffect(() => {
    const view = viewRef.current;
    const box = imageRef.current?.getBoundingClientRect();
    const keep = anchor.current;
    anchor.current = null;
    if (!view || !box || !keep) return;
    const at = keep.at ?? centreOf(view);
    view.scrollLeft += box.left + keep.part.x * box.width - at.x;
    view.scrollTop += box.top + keep.part.y * box.height - at.y;
  });

  // The fitted size depends on the window: a resize or a rotated phone starts over.
  const startOver = useRef(reset);
  startOver.current = reset;
  useEffect(() => {
    const listen = () => startOver.current();
    window.addEventListener('resize', listen);
    return () => window.removeEventListener('resize', listen);
  }, []);

  const onWheel = (event: WheelEvent) => {
    const area = gestures ? gestures.current : viewRef.current;
    if (!area?.contains(event.target as Node)) return;
    // A trackpad pinch arrives as a wheel with Ctrl held, in much smaller deltas.
    if (!gestures && !event.ctrlKey) return;
    event.preventDefault();
    // Firefox counts a mouse wheel in lines.
    const pixels = Math.min(80, Math.max(-80, event.deltaMode === 0 ? event.deltaY : event.deltaY * 30));
    zoomAt(latest.current * Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.004)), { x: event.clientX, y: event.clientY });
  };
  const wheel = useRef(onWheel);
  wheel.current = onWheel;
  useEffect(() => {
    // Not React's listener, which is passive: the page's own zoom could not be
    // held back. On the window: a portal mounts its view after this effect.
    const listen = (event: WheelEvent) => wheel.current(event);
    window.addEventListener('wheel', listen, { passive: false });
    return () => window.removeEventListener('wheel', listen);
  }, []);

  /** Two fingers zoom as they part, and carry the image with them. */
  const beginPinch = () => {
    const [a, b, third] = [...fingers.current.values()];
    pinch.current = a && b && !third ? { distance: apart(a, b), zoom: latest.current, part: partAt(middleOf(a, b)) } : null;
  };
  const onPointerDown = (event: PointerEvent) => {
    // Without the gestures, a finger already pans by scrolling.
    if (event.button !== 0 || (!gestures && (!zoomed || event.pointerType === 'touch'))) return;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    beginPinch();
  };
  const onPointerMove = (event: PointerEvent) => {
    const from = fingers.current.get(event.pointerId);
    const view = viewRef.current;
    if (!from || !view) return;
    const to = { x: event.clientX, y: event.clientY };
    fingers.current.set(event.pointerId, to);
    const [a, b] = [...fingers.current.values()];
    if (pinch.current && a && b) {
      zoomTo(pinch.current.zoom * (apart(a, b) / pinch.current.distance), { part: pinch.current.part, at: middleOf(a, b) });
    } else if (pan && fingers.current.size === 1 && zoomed) {
      view.scrollLeft -= to.x - from.x;
      view.scrollTop -= to.y - from.y;
    }
  };
  const onPointerEnd = (event: PointerEvent) => {
    if (!fingers.current.delete(event.pointerId)) return;
    if (pinch.current && latest.current < PINCH_SNAP) zoomTo(1);
    beginPinch();
  };
  const onDoubleClick = (event: MouseEvent) => {
    if (latest.current > 1) zoomTo(1);
    else zoomAt(ZOOM_DOUBLE, { x: event.clientX, y: event.clientY });
  };

  /** Whether the key was one of the zoom's. */
  const onKeyDown = (event: KeyboardEvent): boolean => {
    // Ctrl/Cmd with these keys stays the browser's own page zoom.
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const pan = PAN_KEYS[event.key];
    const view = viewRef.current;
    if (event.key === '+' || event.key === '=') zoomIn();
    else if (event.key === '-') zoomOut();
    else if (event.key === '0') fit();
    else if (pan && zoomed && view) {
      view.scrollLeft += pan[0] * PAN_STEP;
      view.scrollTop += pan[1] * PAN_STEP;
    } else return false;
    event.preventDefault();
    return true;
  };

  const zoomIn = () => zoomTo(latest.current * ZOOM_STEP);
  const zoomOut = () => zoomTo(latest.current / ZOOM_STEP);
  const fit = () => zoomTo(1);

  return {
    zoom, zoomed, atMax: zoom >= ZOOM_MAX, zoomIn, zoomOut, fit,
    /** Another image starts at its fitted size. */
    reset,
    viewRef, imageRef,
    /** The size of a zoomed image, none while it is fitted. */
    imageStyle: zoomed ? { width: fitted.width * zoom, height: fitted.height * zoom, maxWidth: 'none', maxHeight: 'none' } : undefined,
    onKeyDown,
    pointer: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd },
    onDoubleClick,
  };
}
