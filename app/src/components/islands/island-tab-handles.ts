/**
 * Where the tabs of an island's title bar are on screen: the drop layer, a
 * tile moved by its title and a widget in the hand all aim among them.
 */

import { tabInsertIndex } from '@/lib/island-drop';
import type { IslandId, TabId } from '@/lib/island-tree';

export type TabHandle = { id: TabId; left: number; width: number };

/** The tabs of `islandId`, counted from `originLeft` (a client coordinate). */
export function tabHandlesOf(frame: HTMLElement | null, islandId: IslandId, originLeft: number): TabHandle[] {
  // A header that hides is painted over the content, out of its chassis.
  const handles = frame?.querySelectorAll<HTMLElement>(
    `:is([data-island="${islandId}"], [data-island-header="${islandId}"]) [data-island-tab-handle]`,
  );
  return Array.from(handles ?? []).map((el) => {
    const r = el.getBoundingClientRect();
    return { id: el.dataset.islandTabHandle ?? '', left: r.left - originLeft, width: r.width };
  });
}

/** The place among those tabs a drop at `x` takes, `dragged` left out. */
export function tabIndexIn(frame: HTMLElement | null, originLeft: number, dragged?: TabId): (islandId: IslandId, x: number) => number {
  return (islandId, x) => {
    const handles = tabHandlesOf(frame, islandId, originLeft);
    // A column still in its page paints no title bar: what joins it goes after it.
    return handles.length === 0 ? 1 : tabInsertIndex(handles, x, dragged);
  };
}
