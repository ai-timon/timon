'use client';

/**
 * Where the dashes of a "Column" are drawn: just above its frame, never in it.
 *
 * In a zone, the card leaves the room over itself (`data-column-card`) and the
 * strip hangs from its top edge. A tile and a popup cannot: their content is a
 * box of its own, cut at its edges, so the workspace lays a place over the
 * plate and the card paints its strip into it. A store and not a context: the
 * page may paint the card from inside itself (`PageCards`), away from its tile.
 */

import { useCallback, useSyncExternalStore } from 'react';

/** Height of the strip, and how much lower than its neighbours the card starts. */
export const COLUMN_STRIP_PX = 28;

const places = new Map<string, HTMLElement>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Gives the card `widget` the place above the tile that shows it; returns what takes it back. */
export function holdColumnStrip(widget: string, place: HTMLElement): () => void {
  const tell = () => { for (const listener of [...listeners]) listener(); };
  places.set(widget, place);
  tell();
  return () => {
    // The tile it moves to may come before the one it leaves goes.
    if (places.get(widget) !== place) return;
    places.delete(widget);
    tell();
  };
}

export function useColumnStripPlace(widget: string): HTMLElement | null {
  return useSyncExternalStore(subscribe, useCallback(() => places.get(widget) ?? null, [widget]), () => null);
}
