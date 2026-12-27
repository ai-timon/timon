/**
 * Widths of the cockpit's columns.
 *
 * Pure model, like `widget-layout.ts`: the row is stored by `useStoredLayout`
 * under the view's key, beside its cards, so a saved layout carries both.
 *
 * Only the side columns have a width, a share of the row in percent. One
 * column always takes what is left (`fillingColumn`): the centre when it holds
 * a card, else a side one. Leaving the centre empty used to leave a hole
 * there, between two columns nothing could widen.
 */

/** Suffix of the stored row (`<workspace key>.cockpit-columns`), read ahead by `WORKSPACE_LAYOUT_ROWS`. */
export const COCKPIT_COLUMNS_SUFFIX = 'cockpit-columns';

export type CockpitColumn = 'left' | 'centre' | 'right';
export type CockpitSide = Exclude<CockpitColumn, 'centre'>;

/** Shares of the row, in percent. A side without one keeps its default width. */
export type CockpitColumns = Partial<Record<CockpitSide, number>>;

const SHARE_MIN = 10;
const SHARE_MAX = 85;

/** Narrowest column a drag can leave, in px: a card stays readable. */
export const COLUMN_MIN_WIDTH = 220;

/** Where an edge sticks, as shares of the row. */
export const COLUMN_SNAPS: readonly number[] = [25, 100 / 3, 50, 200 / 3, 75];
/** How close to a snap, in percent of the row, an edge must come to stick. */
export const COLUMN_SNAP_TOLERANCE = 1.5;

function readShare(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.min(SHARE_MAX, Math.max(SHARE_MIN, value));
}

/** The stored row, checked. */
export function readCockpitColumns(raw: unknown): CockpitColumns {
  if (typeof raw !== 'object' || raw === null) return {};
  const { left, right } = raw as Record<string, unknown>;
  const out: CockpitColumns = {};
  const l = readShare(left);
  const r = readShare(right);
  if (l !== undefined) out.left = l;
  if (r !== undefined) out.right = r;
  return out;
}

/** The row with one side's share changed; `null` (nothing stored) once both are at their default. */
export function withColumnShare(raw: unknown, side: CockpitSide, share: number | null): CockpitColumns | null {
  const next = readCockpitColumns(raw);
  if (share === null) delete next[side];
  else next[side] = readShare(share);
  return next.left === undefined && next.right === undefined ? null : next;
}

/** The columns holding a card, in screen order; all three on a board without any. */
export function occupiedColumns(holds: Readonly<Record<CockpitColumn, boolean>>): CockpitColumn[] {
  const all: CockpitColumn[] = ['left', 'centre', 'right'];
  const held = all.filter((column) => holds[column]);
  return held.length > 0 ? held : all;
}

/** The column that takes the room the others leave. */
export function fillingColumn(occupied: readonly CockpitColumn[]): CockpitColumn {
  if (occupied.includes('centre')) return 'centre';
  return occupied.includes('right') ? 'right' : 'left';
}

/**
 * The share a side column takes when its edge asks for `wanted` px, in a row
 * of `row` px whose other columns cannot give more than `room` px in all.
 */
export function columnShare(wanted: number, row: number, room: number, snap = true): number {
  if (row <= 0) return SHARE_MIN;
  const max = Math.min(SHARE_MAX, (Math.max(0, room) / row) * 100);
  const min = Math.min(max, Math.max(SHARE_MIN, (COLUMN_MIN_WIDTH / row) * 100));
  let share = Math.min(max, Math.max(min, (wanted / row) * 100));
  if (snap) {
    const near = COLUMN_SNAPS
      .filter((s) => s >= min && s <= max && Math.abs(s - share) <= COLUMN_SNAP_TOLERANCE)
      .sort((a, b) => Math.abs(a - share) - Math.abs(b - share))[0];
    if (near !== undefined) share = near;
  }
  return Math.round(share * 10) / 10;
}
