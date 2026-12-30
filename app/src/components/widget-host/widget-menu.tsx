'use client';

import type { ReactElement } from 'react';
import { TileMenuItems } from '@/components/tile-header/tile-menu';
import { openInIsland, useIslandBus } from '@/lib/island-bus';
import { WIDGET_CARD_TYPE } from '@/lib/island-tree';
import { isAddWidgetPlaceholder } from './add-widget';
import { isColumnWidget } from './column-widget';
import { effectiveWidgetStyle, useWidgetStyleDefaults } from './use-widget-style';
import { useWidgetHost } from './widget-host';
import type { WidgetLayout } from './widget-layout';
import type { WidgetAbout, WidgetMenuItem } from './widget-self';

/** What a right click must leave to the browser: text to copy, a link to open,
 *  a field to paste into. */
const NATIVE = 'input, textarea, select, a[href], [contenteditable=""], [contenteditable="true"]';
export const wantsNativeMenu = (target: EventTarget | null): boolean => target instanceof Element && target.closest(NATIVE) !== null;

/**
 * What a card of a zone puts in the menu every tile has (`tile-menu.tsx`). A
 * bare widget (the top bar's line, a column of icons) has no frame to style
 * and no header to hide, so it only offers to be deleted.
 */
export function WidgetMenuItems({ entry, grouped, bare, headerHidden, about, extra }: {
  entry: WidgetLayout;
  grouped: boolean;
  bare: boolean;
  headerHidden: boolean;
  about?: WidgetAbout | null;
  extra?: readonly WidgetMenuItem[];
}): ReactElement {
  const host = useWidgetHost();
  const site = useWidgetStyleDefaults();
  const islands = useIslandBus();
  const { borderless, transparent, own } = effectiveWidgetStyle(entry, site);
  // "Your widget here" marks a free place: it has no header to hide, and no use as a window.
  const placeholder = isAddWidgetPlaceholder(entry.id);
  return (
    <TileMenuItems
      title={host.widget(entry.id)?.title ?? ''}
      about={about}
      extra={[...about?.actions ?? [], ...extra ?? []]}
      // `lent`: its place in the zone waits for it, as when it is dragged out (`lentCardOf`).
      onPopup={!bare && !placeholder && islands.present && !islands.narrow
        ? () => { openInIsland({ type: WIDGET_CARD_TYPE, params: { widget: entry.id, lent: true } }, { edge: 'float' }); }
        : undefined}
      onDetachTab={grouped ? () => host.onDetach(entry.id) : undefined}
      // A "Column" alone has a bar in place of a header, and no title: nothing to choose.
      header={bare || placeholder || (!grouped && isColumnWidget(entry.id)) ? undefined : { hidden: headerHidden, onChange: (hidden) => host.onHideHeader(entry.id, hidden) }}
      appearance={bare ? undefined : {
        borderless,
        transparent,
        ...(grouped || placeholder || isColumnWidget(entry.id) ? {} : { untitled: entry.untitled === true }),
        onChange: (patch) => host.onStyle(entry.id, patch),
        onFollowSite: own ? () => host.onStyle(entry.id, { borderless: undefined, transparent: undefined }) : undefined,
      }}
      onDelete={() => host.onRemove(entry.id)}
    />
  );
}
