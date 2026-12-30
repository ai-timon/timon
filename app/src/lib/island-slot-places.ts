/**
 * Where the empty places of the board are on screen, for what is not a tile of
 * it: the sphere of a call floats above every page and may be put in one. The
 * board says where they are, the sphere which one it would take.
 */

import type { IslandId } from './island-tree';

export type ScreenBox = { left: number; top: number; width: number; height: number };

const places = new Map<IslandId, ScreenBox>();
let aimed: IslandId | null = null;
const listeners = new Set<() => void>();
const tell = () => { for (const listener of [...listeners]) listener(); };

export function subscribeSlotPlaces(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** `null` once the place is gone (filled, closed, another page). */
export function reportSlotPlace(id: IslandId, box: ScreenBox | null): void {
  const before = places.get(id);
  if (!box) {
    if (!places.delete(id)) return;
    if (aimed === id) aimed = null;
  } else {
    if (before && before.left === box.left && before.top === box.top && before.width === box.width && before.height === box.height) return;
    places.set(id, { left: box.left, top: box.top, width: box.width, height: box.height });
  }
  tell();
}

/** The same object until the place moves. */
export const slotPlace = (id: IslandId | null): ScreenBox | null => (id === null ? null : places.get(id) ?? null);

export function slotPlaceAt(x: number, y: number): IslandId | null {
  for (const [id, box] of places) {
    if (x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height) return id;
  }
  return null;
}

/** The place what is being dragged would take: it lights up. */
export function aimSlotPlace(id: IslandId | null): void {
  if (aimed === id) return;
  aimed = id;
  tell();
}
export const aimedSlotPlace = (): IslandId | null => aimed;
