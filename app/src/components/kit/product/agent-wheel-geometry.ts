/**
 * Where everything stands on the wheel with two rings. Angles are in degrees
 * from the centre of its button: 0 beside it, away from the hand, 90 straight
 * above. Pure module, painted by the `agent-wheel-*.tsx` files.
 */
import { wheelPlace, wheelPoint, wheelSight, type WheelRing, type WheelSpot } from '@/lib/phone-agents';

export type WheelHand = 'right' | 'left';
export type Point = { x: number; y: number };

/** The ring of the TIMs, on `--kit-wheel-radius`: four in sight, over the whole quarter. */
export const TIM_RING: WheelRing = { shown: 4, step: 30, radius: 150 };
/** The ring of the projects. Its step is what a finger drags to pass one. */
export const PROJECT_RING: WheelRing = { shown: 5, step: 14, radius: 225 };
/** How thick the two bands and the pill of the chosen project are (px). */
export const TIM_BAND = 88;
export const PROJECT_BAND = 46;
export const PILL_BAND = 36;
/** From the centre to the outer edge of the wheel (px). */
export const WHEEL_REACH = PROJECT_RING.radius + PROJECT_BAND / 2;
/** What the lowest TIM and its name need under the centre, and beside the highest (px). */
export const WHEEL_ROOM = 56;
/** The search and the "+", between the button and the TIMs. */
export const SATELLITE_RADIUS = 70;
export const MIDDLE = 45;

/** The widest the name of the chosen project is written (px); longer, it is cut. */
export const PROJECT_NAME_MAX = 110;
const ICON_DEGREES = 12.5;
const PROJECTS_SPAN = 98;
const PROJECTS_GAP = 9;
/** In the pill, from its start: the middle of the icon, the start of the name, and what both leave around the name (px). */
const PILL_ICON = 21;
const PILL_NAME = 39;
const PILL_PADDING = 58;

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const degreesOf = (px: number): number => (px / PROJECT_RING.radius) * (180 / Math.PI);
/** Which way an angle that grows runs on the screen: clockwise away from the right hand. */
export const wheelSide = (hand: WheelHand): 1 | -1 => (hand === 'left' ? -1 : 1);

/**
 * The centre of the open wheel: the button's own, moved just enough for the
 * wheel to stay on screen. A window too small for it cuts its far edge, never
 * the part under the thumb.
 */
export function wheelCentre(button: Point, view: { width: number; height: number }, hand: WheelHand): Point {
  const fromHand = hand === 'left' ? button.x : view.width - button.x;
  const inside = Math.max(Math.min(fromHand, view.width - WHEEL_REACH), WHEEL_ROOM);
  return {
    x: hand === 'left' ? inside : view.width - inside,
    y: Math.min(Math.max(button.y, WHEEL_REACH), view.height - WHEEL_ROOM),
  };
}

/**
 * Where a person put the button: on which side, and how far down the window its
 * middle is (0 to 1), which a window of another size still understands.
 * `null`: in its own corner.
 */
export type WheelPlace = { hand: WheelHand; height: number | null };

/** Nearer the foot of the window than this, a button covers its own corner: it goes back into it (px). */
export const WHEEL_CORNER = 104;

/**
 * The middle of a button put at `y`: never so high that its open wheel would
 * leave the window. `null`: in its own corner, the only place of a low window.
 */
export function wheelHeight(y: number, viewHeight: number): number | null {
  const at = Math.max(y, WHEEL_REACH);
  return at > viewHeight - WHEEL_CORNER ? null : at;
}

/** The place nearest to where a button was let go: the wheel opens from an edge, never from the middle. */
export function wheelDrop(at: Point, view: { width: number; height: number }): WheelPlace {
  const y = wheelHeight(at.y, view.height);
  return { hand: at.x < view.width / 2 ? 'left' : 'right', height: y === null ? null : y / view.height };
}

/** An arc around the centre from one angle to another, as an SVG path. */
export function wheelArc(radius: number, from: number, to: number, hand: WheelHand): string {
  const start = wheelPoint(from, radius, hand);
  const end = wheelPoint(to, radius, hand);
  const sweep = (to > from) === (hand === 'right') ? 1 : 0;
  return `M${start.x.toFixed(2)} ${start.y.toFixed(2)}A${radius} ${radius} 0 0 ${sweep} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/** `angle`: the middle of the project's share of the ring. The spot is its icon's, which starts the pill of the chosen one. */
export type ProjectSpot = WheelSpot & { angle: number };

/**
 * The projects once their ring has turned by `turn` places. The chosen one
 * takes the room of its name, the others close up; one on its way out gives
 * its room back as it fades.
 */
export function projectSpots({ count, chosen, nameWidth, turn, hand }: {
  count: number; chosen: number; nameWidth: number; turn: number; hand: WheelHand;
}): ProjectSpot[] {
  const { shown, radius } = PROJECT_RING;
  const pill = degreesOf(PILL_PADDING + nameWidth);
  const places = Array.from({ length: count }, (_, index) => wheelPlace(index, turn, count, shown));
  const sights = places.map((place) => wheelSight(place, shown));
  const widths = sights.map((sight, index) => sight * (index === chosen ? pill : ICON_DEGREES));
  const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
  const between = Math.max(0, sum(sights) - 1);
  const gap = between > 0 ? clamp((PROJECTS_SPAN - sum(widths)) / between, 0, PROJECTS_GAP) : 0;
  let edge = MIDDLE + (sum(widths) + gap * between) / 2;
  const spots: ProjectSpot[] = new Array(count);
  for (const index of places.map((_, at) => at).sort((a, b) => places[a]! - places[b]!)) {
    const width = widths[index]!;
    const angle = edge - width / 2;
    edge -= width + gap * sights[index]!;
    const icon = index === chosen ? angle - wheelSide(hand) * (pill / 2 - degreesOf(PILL_ICON)) : angle;
    spots[index] = { ...wheelPoint(icon, radius, hand), opacity: sights[index]!, angle };
  }
  return spots;
}

/** The chosen project's pill around the middle of the wheel, as the two halves that stretch it, and the line its name is written on. */
export function projectPill(nameWidth: number, hand: WheelHand): { halves: [string, string]; line: string; spread: number } {
  const { radius } = PROJECT_RING;
  const half = degreesOf(PILL_PADDING + nameWidth) / 2;
  // The round ends are drawn past the line.
  const end = half - degreesOf(PILL_BAND / 2);
  const side = wheelSide(hand);
  const start = MIDDLE - side * (half - degreesOf(PILL_NAME));
  return {
    halves: [wheelArc(radius, MIDDLE - end, MIDDLE, hand), wheelArc(radius, MIDDLE, MIDDLE + end, hand)],
    // The middle of the letters is on the ring, not their foot.
    line: wheelArc(radius - 4.5, start, start + side * degreesOf(nameWidth + 16), hand),
    spread: end / 2,
  };
}

/** How far to rotate, on the screen, what is drawn at the middle of the wheel for it to stand at an angle. */
export function wheelRotation(angle: number, hand: WheelHand): number {
  return wheelSide(hand) * (angle - MIDDLE);
}

/** Which way the TIMs leave for those of another project: the way the eye went on the ring. */
export function swapSide(from: number, to: number): 1 | -1 {
  return to > from ? 1 : -1;
}

const CAPTION_GAP = 12;
const CAPTION_HEIGHT = 64;
const CAPTION_WIDTH = 200;

/** Where the name of who is aimed at is written: above the wheel, beside it in a low window, or nowhere. */
export function captionPlace(centre: Point, view: { width: number; height: number }, hand: WheelHand): 'above' | 'beside' | null {
  if (centre.y - WHEEL_REACH - CAPTION_GAP >= CAPTION_HEIGHT) return 'above';
  const away = hand === 'left' ? view.width - centre.x : centre.x;
  return away - WHEEL_REACH - CAPTION_GAP >= CAPTION_WIDTH ? 'beside' : null;
}

/** The name, cut so that it is no wider than `max`. */
export function fitName(name: string, max: number, measure: (text: string) => number): { text: string; width: number } {
  const whole = measure(name);
  if (whole <= max) return { text: name, width: whole };
  const letters = Array.from(name);
  while (letters.length > 1 && measure(`${letters.join('').trimEnd()}…`) > max) letters.pop();
  const text = `${letters.join('').trimEnd()}…`;
  return { text, width: Math.min(max, measure(text)) };
}

/** Black or white, whichever reads best on a project's own colour (4.5:1 at least); nothing for the theme's colours, which have an ink. */
export function inkOn(color: string | null | undefined): 'black' | 'white' | undefined {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color?.trim() ?? '')?.[1];
  if (!hex) return undefined;
  const full = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
  const [r, g, b] = [0, 2, 4].map((at) => {
    const value = parseInt(full.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? 'black' : 'white';
}
