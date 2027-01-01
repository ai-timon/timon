/**
 * The areas a person draws on an image, each with its note. Everything is a
 * fraction of the image (0 to 1), so an area stays on its detail whatever the
 * size the image is shown or saved at.
 */
import { t } from './i18n';

export type Point = { x: number; y: number };
export type Area = Point & { width: number; height: number };
export type ImageMark = Area & { id: string; note: string };

/** The smallest side an area is resized to. */
export const MIN_SIDE = 0.02;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** The area between two corners, in whatever order they were drawn. */
export function areaBetween(a: Point, b: Point): Area {
  const [left, right] = [a.x, b.x].map((x) => clamp(x, 0, 1)).sort((p, q) => p - q) as [number, number];
  const [top, bottom] = [a.y, b.y].map((y) => clamp(y, 0, 1)).sort((p, q) => p - q) as [number, number];
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Moved as a whole: an edge of the image stops it, and does not shrink it. */
export function moveArea({ x, y, width, height }: Area, dx: number, dy: number): Area {
  return { x: clamp(x + dx, 0, 1 - width), y: clamp(y + dy, 0, 1 - height), width, height };
}

/** Its bottom right corner moves, the opposite one stays. */
export function resizeArea({ x, y, width, height }: Area, dx: number, dy: number): Area {
  return { x, y, width: clamp(width + dx, MIN_SIDE, 1 - x), height: clamp(height + dy, MIN_SIDE, 1 - y) };
}

/** Where the "Add an area" button puts one: near the middle, never right on the last one. */
export function nextArea(count: number): Area {
  const shift = (count % 4) * 0.06;
  return { x: 0.3 + shift, y: 0.3 + shift, width: 0.3, height: 0.24 };
}

/**
 * What the agent reads next to the image: its name, its file, and the notes
 * under the numbers drawn on it. The name is not the user's own words: kept on one line.
 */
export function notesText({ name, file }: { name: string; file?: string }, marks: readonly ImageMark[]): string {
  const title = [name.replace(/\s+/g, ' ').trim(), file && `(${file})`].filter(Boolean).join(' ');
  const lines = marks.map(({ note }, i) => `${i + 1}. ${note.trim().replace(/\s*\n/g, '\n   ') || t('chatMedia.annotate.noNote')}`);
  return [t('chatMedia.annotate.messageTitle', { name: title }), ...lines].join('\n');
}
