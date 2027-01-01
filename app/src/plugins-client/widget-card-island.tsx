'use client';

import { t } from '@/lib/i18n';
import { ISLAND_ICON_WIDGET_ZONE } from '@/lib/island-tab-icons';
import {
  parseWidgetCardParams,
  WIDGET_CARD_KEY,
  widgetCardBare,
  WidgetCardIsland,
} from '@/components/islands/widget-card-island';
import {
  parseWidgetZoneParams,
  WIDGET_ZONE_KEY,
  WidgetZoneIsland,
} from '@/components/islands/widget-zone-island';
import { PAGE_COLUMN_KEY, PageColumnIsland, parsePageColumnParams } from '@/components/islands/page-columns';
import type { BundledClientPlugin } from './types';

/** Client half of `@timon/ui-layout`'s island contents: a catalog widget, a zone of widgets or a side column of the page, as an island. */
export const widgetCardIslandClient: BundledClientPlugin = {
  module: '@timon/ui-layout',
  apply(ctx) {
    ctx.register({
      slot: 'island.content',
      key: WIDGET_CARD_KEY,
      island: {
        title: t('islands.widgetCard.title'),
        parseParams: parseWidgetCardParams,
        params: {
          widget: {
            type: 'string',
            required: true,
            maxLength: 200,
            description: 'Placement id of a widget, as widgets_get lists them (e.g. "plugin:@timon/missions:Missions").',
          },
          empty: {
            type: 'boolean',
            description: 'True for an empty space of the cockpit: the widget is not shown, its place is kept free.',
          },
          lent: {
            type: 'boolean',
            description: 'True for a widget taken out of a column of the page: the column does not show it while this tab is open, and has it back when the tab closes.',
          },
        },
        // One tab per widget: opening it again focuses it.
        singletonBy: ['widget'],
        bare: widgetCardBare,
        minWidth: 240,
      },
    }, WidgetCardIsland);
    // A zone to drop widgets into: a page assembled by hand or by an agent, no code.
    ctx.register({
      slot: 'island.content',
      key: WIDGET_ZONE_KEY,
      island: {
        title: t('islands.widgetZone.title'),
        icon: ISLAND_ICON_WIDGET_ZONE,
        parseParams: parseWidgetZoneParams,
        params: {
          key: {
            type: 'string',
            maxLength: 40,
            description: 'Optional stable key (lowercase letters, digits and hyphens, beginning with a letter or digit). Fill its island.named-<key> zone with widgets in the same proposal.',
          },
        },
        minWidth: 240,
      },
    }, WidgetZoneIsland);
    // A side column of the page on screen, taken out of it (`lib/page-columns.ts`).
    ctx.register({
      slot: 'island.content',
      key: PAGE_COLUMN_KEY,
      island: {
        title: t('islands.pageColumn.title'),
        icon: ISLAND_ICON_WIDGET_ZONE,
        parseParams: parsePageColumnParams,
        params: {
          zone: {
            type: 'string',
            required: true,
            maxLength: 80,
            description: 'Widget zone of a side column of the page, e.g. "chat.left.widget". The page shows it there instead of beside its content; closing the tab brings it back.',
          },
        },
        // A page has each of its columns once.
        singletonBy: ['zone'],
        minWidth: 240,
      },
    }, PageColumnIsland);
  },
};
