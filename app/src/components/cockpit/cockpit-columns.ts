/**
 * Widths of the cockpit's columns, from the days it was a page of three.
 *
 * Nothing writes this row any more: the cards are islands (`cockpit-bento.ts`)
 * and their sizes live in the island tree. It is still read, so that a cockpit
 * whose columns were resized turns into a grid with those widths.
 */

/** Suffix of the stored row (`<workspace key>.cockpit-columns`), read ahead by `WORKSPACE_LAYOUT_ROWS`. */
export const COCKPIT_COLUMNS_SUFFIX = 'cockpit-columns';

/** Shares of the row, in percent. A side without one had its default width. */
export type CockpitColumns = Partial<Record<'left' | 'right', number>>;

const SHARE_MIN = 10;
const SHARE_MAX = 85;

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
