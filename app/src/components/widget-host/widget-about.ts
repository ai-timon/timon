'use client';

/**
 * What the widgets shown as islands say of themselves (`useWidgetAbout`), by
 * placement id. An island's header is painted by the workspace, a sibling of
 * the card, and the card may even come from the page through a portal: no
 * context reaches from one to the other. A widget is shown once as an island
 * (`singletonBy`), so its id is enough.
 */

import { useSyncExternalStore } from 'react';
import type { WidgetAbout } from './widget-self';

const abouts = new Map<string, WidgetAbout>();
const listeners = new Set<() => void>();

export function publishIslandAbout(id: string, about: WidgetAbout | null): void {
  if (about) abouts.set(id, about);
  else abouts.delete(id);
  for (const listener of [...listeners]) listener();
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** `null` for a tab that is not a widget, or a widget that says nothing. */
export function useIslandAbout(id: string | null): WidgetAbout | null {
  return useSyncExternalStore(subscribe, () => (id === null ? null : abouts.get(id) ?? null), () => null);
}
