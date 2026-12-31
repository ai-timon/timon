'use client';

/**
 * How a tab of the island workspace looks, and where that choice is kept.
 *
 * On the tab itself (`IslandTab.look`), so it follows the tab from the grid to
 * a popup and back. One exception: a widget lent by a zone of the page
 * (`lentCardOf`) is that zone's card seen elsewhere, so it reads and writes
 * the card's own choice: taken out and put back, it is the same widget.
 */

import { useWidgetStyleDefaults, type WidgetStyleDefaults } from '@/components/widget-host/use-widget-style';
import { useOptionalWidgetHost } from '@/components/widget-host/widget-host';
import type { WidgetLayout } from '@/components/widget-host/widget-layout';
import { lentCardOf, type IslandTab, type TabLook } from '@/lib/island-tree';

export type ShownLook = Required<TabLook>;

/** `own`, over what the place gives: an edge to a popup, none to a docked island. */
export function shownLook(own: TabLook, floating: boolean): ShownLook {
  return {
    borderless: own.borderless ?? !floating,
    transparent: own.transparent ?? false,
    untitled: own.untitled ?? false,
  };
}

/**
 * What the person chose for a card, and nothing else: neither the site's style
 * nor an undated choice, which is how a fresh install dresses its columns. A
 * popup without an edge that nobody asked for is lost over the page.
 */
export function chosenLook(card: WidgetLayout, site: WidgetStyleDefaults): TabLook {
  const counts = (at: number | undefined) => at !== undefined && at > site.at;
  return {
    ...(card.borderless !== undefined && counts(card.borderlessAt) ? { borderless: card.borderless } : {}),
    ...(card.transparent !== undefined && counts(card.transparentAt) ? { transparent: card.transparent } : {}),
    ...(card.untitled ? { untitled: true } : {}),
  };
}

export type TabLooks = {
  /** What was chosen for the tab, wherever it is kept. */
  own: (tab: IslandTab) => TabLook;
  /** Writes it on the card of a lent widget; `false`: it belongs on the tab. */
  writeCard: (tab: IslandTab, patch: TabLook) => boolean;
};

export function useTabLooks(): TabLooks {
  const host = useOptionalWidgetHost();
  const site = useWidgetStyleDefaults();
  const cardOf = (tab: IslandTab): WidgetLayout | undefined => {
    const id = lentCardOf(tab);
    return id === null ? undefined : host?.placement(id);
  };
  return {
    own: (tab) => {
      const card = cardOf(tab);
      return card ? chosenLook(card, site) : tab.look ?? {};
    },
    writeCard: (tab, patch) => {
      const card = cardOf(tab);
      if (!card || !host) return false;
      host.onStyle(card.id, patch);
      return true;
    },
  };
}
