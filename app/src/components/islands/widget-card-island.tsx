'use client';

/**
 * Any widget of the catalog as a content of the island workspace
 * (`@timon/ui-layout:widget-card`): a page made of one card, no code.
 *
 * It paints the very card the `WidgetHost` would — same component, same
 * plugin boundary — in the island's body, without its drag handle (the island
 * has its own). A widget of a chat's columns is about the conversation beside
 * it: the chat that holds the columns paints it there through a portal
 * (`PageCards`). Without that chat it paints what it paints; nothing is faked.
 */

import { useCallback, useEffect, useMemo, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { useCockpitBoardValue } from '@/components/cockpit/use-cockpit-board';
import { useIslandContent } from '@/components/islands/island-content';
import { usePageColumns } from '@/components/islands/page-columns';
import { isColumnWidget } from '@/components/widget-host/column-widget';
import { useWidgetCatalog, type RenderableEntry } from '@/components/widget-host/use-widget-catalog';
import { publishIslandAbout } from '@/components/widget-host/widget-about';
import { WidgetSelfProvider, type WidgetSelf } from '@/components/widget-host/widget-self';
import { t } from '@/lib/i18n';
import type { IslandParams } from '@/lib/island-tree';
import { slotEntries, slotNames } from '@/lib/plugin-host/slots';
import { pluginPlacementId } from '@/components/widget-host/widget-catalog';

export const WIDGET_CARD_KEY = 'widget-card';

/** Placement ids are `plugin:<module>:<key>`; the bound is the params' room, not a guess. */
const WIDGET_ID = /^[A-Za-z0-9@:._/-]{1,200}$/;

/**
 * `{ widget }`: the placement id from `widgets_get`. The catalog says whether
 * it exists. `empty`: no card, a place of the grid left empty (`isSlotTab`).
 * `lent`: taken out of a zone of the page (`lentCardOf`).
 */
export function parseWidgetCardParams(raw: unknown): IslandParams | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { widget, empty, lent } = raw as Record<string, unknown>;
  if (typeof widget !== 'string' || !WIDGET_ID.test(widget)) return null;
  return { widget, ...(empty === true ? { empty } : {}), ...(lent === true ? { lent } : {}) };
}

/**
 * Whether the card `params.widget` names takes its island whole on `route`
 * (`WidgetOptions.bareIslandOn`). Read from the registry at each call: a
 * plugin registered late is honoured from its first paint.
 */
export function widgetCardBare(params: IslandParams, view: { route: string }): boolean {
  const id = params.widget;
  if (typeof id !== 'string') return false;
  for (const name of slotNames()) {
    for (const entry of slotEntries(name)) {
      if (!entry.widget?.bareIslandOn || pluginPlacementId(entry.pluginId, entry.key) !== id) continue;
      return entry.widget.bareIslandOn.includes(view.route);
    }
  }
  return false;
}

export function WidgetCardIsland(): ReactElement {
  const { params, setParams, setTitle } = useIslandContent();
  const id = typeof params.widget === 'string' ? params.widget : '';
  // A tab saved before its widget changed id (moved to another module,
  // renamed key) finds the card under its new id.
  const entry = useWidgetCatalog().lookup(id);
  const board = useCockpitBoardValue();
  const route = usePathname() ?? '';

  useEffect(() => { if (entry) setTitle(entry.title); }, [entry, setTitle]);
  // Store the current id: `singletonBy: ['widget']` then focuses this tab
  // instead of opening a second one for the same card.
  useEffect(() => { if (entry && entry.id !== id) setParams({ ...params, widget: entry.id }); }, [entry, id, params, setParams]);

  const columns = usePageColumns();
  const setPlace = columns?.setPlace;
  const place = useCallback((el: HTMLElement | null) => { setPlace?.(`${CARD_PLACE}${id}`, el); }, [setPlace, id]);
  // A "Column" may hold widgets about the chat: they need it around them as much as in a side column.
  if (columns?.held && entry && (params.lent === true || isColumnWidget(entry.id) || entry.slots.every((slot) => slot.startsWith('chat.')))) {
    return <div ref={place} data-page-card={id} className="flex h-full min-h-0 flex-col" />;
  }

  // Its plugin may still be on its way: nothing is missing yet.
  if (!entry && board && !board.settled) return <div className="h-full" />;
  if (!entry) {
    return <p className="p-4 text-[12.5px] text-muted-foreground">{t('islands.widgetCard.missing', { widget: id })}</p>;
  }
  return (
    <CardBody
      entry={entry}
      bare={widgetCardBare(params, { route })}
      onReplace={board ? (replacement) => { board.replace(id, replacement); setParams({ widget: replacement }); } : undefined}
    />
  );
}

/** What the workspace calls the place of a card its page paints, among those of the columns. */
const CARD_PLACE = 'card:';

/** The cards of the tiles that are about this page's chat, painted from inside it: mounted by the page that holds the columns. */
export function PageCards(): ReactElement {
  const places = usePageColumns()?.places;
  const { lookup } = useWidgetCatalog();
  const route = usePathname() ?? '';
  return (
    <>
      {[...places ?? []].filter(([key]) => key.startsWith(CARD_PLACE)).map(([key, place]) => {
        const id = key.slice(CARD_PLACE.length);
        const entry = lookup(id);
        return entry ? createPortal(<CardBody entry={entry} bare={widgetCardBare({ widget: id }, { route })} />, place, key) : null;
      })}
    </>
  );
}

/** An island's header has no count, no dot and no actions of a widget: it keeps painting its own. */
const nowhere = (): void => {};

function CardBody({ entry, bare, onReplace }: {
  entry: RenderableEntry;
  bare: boolean;
  onReplace?: (replacement: string) => void;
}): ReactElement {
  const self = useMemo<WidgetSelf>(() => ({
    id: entry.id, tabbed: false, selected: true, publishCount: nowhere, publishMenu: nowhere, publishAttention: nowhere, publishAbout: publishIslandAbout,
  }), [entry.id]);
  const card = <WidgetSelfProvider value={self}>{entry.render({ handle: null, className: 'h-full min-h-0', onReplace })}</WidgetSelfProvider>;
  if (bare) return <div className="flex h-full min-h-0 flex-col overflow-auto">{card}</div>;
  // The island is the card's frame and says its title: the card's own edge,
  // fill and title would draw a second one inside it. Same frame as in a zone
  // (`widget-card.tsx`), so the same rules flatten it.
  return (
    <div className="widget-frame flex h-full min-h-0 min-w-0 flex-col" data-borderless data-transparent data-untitled>
      <div className="widget-content flex min-h-0 min-w-0 flex-1 flex-col overflow-auto">{card}</div>
    </div>
  );
}
