'use client';

import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { Picto } from '@/components/picto';
import type { TileAbout } from '@/components/tile-header/tile-about';

/**
 * What the host tells a widget about the card that paints it, and the three
 * things a widget may hand back: a count, a reason for attention, and the
 * actions of its header. Open to every plugin (client API 19), not only the
 * product's own widgets.
 *
 * In a stack, a widget's own title is hidden (its tab names it), so a count
 * painted next to that title stood alone at the top of the body and meant
 * nothing; and a header left with a single button kept a whole line for it.
 * The count goes to the tab ("PR 3"), the button to the widget's menu (its
 * arrow, or a right click on the tabs): at 300 px the tab strip has no room
 * left for it.
 */
export type WidgetMenuItem = {
  key: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
};

export type WidgetSelf = {
  id: string;
  /** The widget is one tab of a stack. */
  tabbed: boolean;
  /** Its card's header says its title, and its count beside it. */
  named?: boolean;
  /** Its tab is the one in front (a `liveCount` widget stays mounted behind). */
  selected: boolean;
  publishCount: (id: string, count: number | null) => void;
  publishMenu: (id: string, items: readonly WidgetMenuItem[] | null) => void;
  publishAttention: (id: string, label: string | null) => void;
  publishAbout?: (id: string, about: WidgetAbout | null) => void;
};

/** What a widget says of itself, and what the person may do to it: all of it for the menu of its header. */
export type WidgetAbout = TileAbout & { actions: readonly WidgetMenuItem[] };

const WidgetSelfContext = createContext<WidgetSelf | null>(null);

export const WidgetSelfProvider = WidgetSelfContext.Provider;

/** The placement the widget is painted for; `null` where it is only pictured (the widget window, a card in the hand). */
export const useWidgetId = (): string | null => useContext(WidgetSelfContext)?.id ?? null;

/**
 * The picto the widget declares (`WidgetOptions.icon`), for the title of the
 * tile it paints. `null` where something else already wears it (a tab, an
 * island's header), and inside the tile: only the outer one is the widget's.
 */
export const WidgetPictoContext = createContext<string | null>(null);

export function WidgetTitlePicto(): ReactNode {
  const icon = useContext(WidgetPictoContext);
  return icon ? <Picto icon={icon} className="mr-1.5 size-4 align-[-3px] text-muted-foreground" /> : null;
}

/**
 * Publishes the number shown next to the widget's title, on its tab or in the
 * header of its card (nothing for `null` or 0). Returns whether the host shows
 * it: when it does not (a tile of the grid, a page), the widget paints it next
 * to its own title. The count leaves with the widget, so a header never shows
 * a number its widget no longer stands behind.
 */
export function useWidgetCount(count: number | null | undefined): boolean {
  const self = useContext(WidgetSelfContext);
  const publish = self?.publishCount;
  const id = self?.id;
  const value = count ?? null;
  useEffect(() => {
    if (!publish || !id) return;
    publish(id, value);
    return () => { publish(id, null); };
  }, [publish, id, value]);
  return !!self?.tabbed || !!self?.named;
}

/**
 * Asks for a dot on the widget's tab while something in it waits for the
 * person ("2 to approve"): `label` names it for the tooltip and a screen
 * reader; `null` or an empty text clears it. Returns whether the host shows
 * it: a card alone has no tab, and the widget's rows already say it.
 */
export function useWidgetAttention(label: string | null | undefined): boolean {
  const self = useContext(WidgetSelfContext);
  const publish = self?.publishAttention;
  const id = self?.id;
  const value = label ? label : null;
  useEffect(() => {
    if (!publish || !id) return;
    publish(id, value);
    return () => { publish(id, null); };
  }, [publish, id, value]);
  return !!self?.tabbed;
}

/**
 * Hands header actions to the widget's menu while it is a tab of a stack.
 * Returns whether it did: when it did not (a card alone), the widget keeps
 * them in its header. Items are republished when their keys or labels change;
 * a click always runs the latest `onSelect`.
 */
export function useWidgetMenu(items: readonly WidgetMenuItem[]): boolean {
  const self = useContext(WidgetSelfContext);
  const publish = self?.publishMenu;
  const id = self?.id;
  const tabbed = !!self?.tabbed;
  const latest = useRef(items);
  latest.current = items;
  const signature = items.map((item) => `${item.key}\u0000${item.label}`).join('\u0001');
  useEffect(() => {
    if (!publish || !id || !tabbed) return;
    publish(id, latest.current.map((item) => ({
      ...item,
      onSelect: () => { latest.current.find((current) => current.key === item.key)?.onSelect(); },
    })));
    return () => { publish(id, null); };
  }, [publish, id, tabbed, signature]);
  return tabbed;
}

/**
 * Hands the header's menu what a widget would otherwise keep on screen in a
 * line of its own: who filled it, how fresh it is, and what may be done to it.
 * Unlike `useWidgetMenu`, wherever it is shown: a card alone, a tab, an
 * island, a popup. `problems` also put a mark in the header, so keep them for
 * what is wrong now. For the product's own packages (`@timon/system`).
 */
export function useWidgetAbout(about: WidgetAbout): void {
  const self = useContext(WidgetSelfContext);
  const publish = self?.publishAbout;
  const id = self?.id;
  const latest = useRef(about);
  latest.current = about;
  const signature = JSON.stringify([about.facts, about.problems, about.actions.map(({ key, label }) => [key, label])]);
  useEffect(() => {
    if (!publish || !id) return;
    publish(id, {
      ...latest.current,
      actions: latest.current.actions.map((action) => ({
        ...action,
        onSelect: () => { latest.current.actions.find(({ key }) => key === action.key)?.onSelect(); },
      })),
    });
    return () => { publish(id, null); };
  }, [publish, id, signature]);
}

/**
 * Whether the widget is in view: always for a card alone, only while its tab
 * is in front for a stacked one kept mounted behind (`liveCount`).
 */
export function useWidgetInFront(): boolean {
  const self = useContext(WidgetSelfContext);
  return !self?.tabbed || self.selected;
}
