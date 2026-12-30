/**
 * The popups of the island workspace (a chat, a terminal) stay usable while
 * Settings is open over the page: someone following an agent's instructions
 * reads them, and answers, without leaving the setting.
 *
 * No z-index does it. A popup lives in its page's stacking context
 * (`relative z-[1]`, then the workspace's own `isolate`), and Settings is
 * outside it; carrying the popup to `<body>` would remount its content, a
 * running terminal or a half-written message included. So Settings steps out
 * of the way instead: its layer is clipped where the popups stand. A clipped
 * region neither paints nor takes the pointer, and the popup shows through,
 * where it has always been.
 */
import { useSyncExternalStore } from 'react';

/** What stays reachable around Settings: a popup's parts, the toasts, the stop button of computer use. */
export const BESIDE_SETTINGS = { 'data-beside-settings': '' } as const;
const BESIDE_SELECTOR = '[data-beside-settings]';

/** A popup's place in the window, on whole device pixels. */
export type Cutout = { x: number; y: number; width: number; height: number; radius: number };

const NONE: readonly Cutout[] = [];
let cutouts: readonly Cutout[] = NONE;
let owner: symbol | null = null;
const listeners = new Set<() => void>();

const same = (a: readonly Cutout[], b: readonly Cutout[]) => a.length === b.length && a.every((c, i) => {
  const d = b[i]!;
  return c.x === d.x && c.y === d.y && c.width === d.width && c.height === d.height && c.radius === d.radius;
});

/** The popups `by` shows now. Only the last workspace that showed some can take them back. */
export function publishCutouts(by: symbol, next: readonly Cutout[]): void {
  if (next.length === 0 && owner !== by) return;
  owner = next.length === 0 ? null : by;
  if (same(cutouts, next)) return;
  cutouts = next.length === 0 ? NONE : next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useCutouts(): readonly Cutout[] {
  return useSyncExternalStore(subscribe, () => cutouts, () => NONE);
}

/** The 1px ring drawn around a popup. */
const RING = 1;

/**
 * The popup's box on screen, plus its ring. A box is painted on whole device
 * pixels: the hole is rounded the same way, or the page behind would show in a
 * hairline along the popup.
 */
export function cutoutOf(el: Element): Cutout {
  const r = el.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const snap = (value: number) => Math.round(value * ratio) / ratio;
  const x = snap(r.left) - RING;
  const y = snap(r.top) - RING;
  const radius = parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 0;
  return {
    x,
    y,
    width: snap(r.right) + RING - x,
    height: snap(r.bottom) + RING - y,
    radius: radius > 0 ? radius + RING : 0,
  };
}

/** What is left of `a` outside `b`: `a` itself when they do not meet, else up to four square boxes. */
function minus(a: Cutout, b: Cutout): Cutout[] {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const top = Math.max(a.y, b.y);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (left >= right || top >= bottom) return [a];
  return [
    { x: a.x, y: a.y, width: a.width, height: top - a.y, radius: 0 },
    { x: a.x, y: bottom, width: a.width, height: a.y + a.height - bottom, radius: 0 },
    { x: a.x, y: top, width: left - a.x, height: bottom - top, radius: 0 },
    { x: right, y: top, width: a.x + a.width - right, height: bottom - top, radius: 0 },
  ].filter((piece) => piece.width > 0 && piece.height > 0);
}

function box({ x, y, width, height, radius }: Cutout): string {
  const r = Math.min(radius, width / 2, height / 2);
  if (r <= 0) return `M${x} ${y}h${width}v${height}h${-width}Z`;
  const arc = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
  return `M${x + r} ${y}h${width - 2 * r}${arc(r, r)}v${height - 2 * r}${arc(-r, r)}h${2 * r - width}${arc(-r, -r)}v${2 * r - height}${arc(r, -r)}Z`;
}

/** Larger than any window: the clip then needs no update when the window is resized. */
const FAR = 100_000;

/**
 * The `clip-path` of a full-window layer with the popups cut out of it. Under
 * the even-odd rule a point in two holes would be painted again, so popups
 * that overlap are first cut into boxes that do not.
 */
export function cutoutClipPath(holes: readonly Cutout[]): string | undefined {
  if (holes.length === 0) return undefined;
  const apart: Cutout[] = [];
  for (const hole of holes) {
    apart.push(...apart.reduce<Cutout[]>((pieces, taken) => pieces.flatMap((piece) => minus(piece, taken)), [hole]));
  }
  return `path(evenodd, "M0 0H${FAR}V${FAR}H0Z${apart.map(box).join('')}")`;
}

/** The popup, toast or stop button an event comes from, if any. */
export function isBesideSettings(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(BESIDE_SELECTOR) !== null;
}

/**
 * Makes the page inert (keyboard, pointer, screen readers), except `layer` and
 * what stays reachable beside it. `inert` cannot be lifted from inside, so the
 * walk goes down to the siblings of what is kept. Returns the undo.
 */
export function inertAround(layer: Element): () => void {
  const kept = [layer, ...Array.from(document.querySelectorAll(BESIDE_SELECTOR))];
  const silenced: Element[] = [];
  const visit = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      if (kept.includes(child)) continue;
      if (kept.some((el) => child.contains(el))) visit(child);
      else if (!child.hasAttribute('inert')) {
        child.setAttribute('inert', '');
        silenced.push(child);
      }
    }
  };
  visit(document.body);
  return () => { for (const el of silenced) el.removeAttribute('inert'); };
}
