/**
 * The "Column" widget: a card that holds columns of widgets, one shown at a
 * time (`column-widget-card.tsx`). This file is its names; what a gesture does
 * to its columns is in `widget-columns.ts`.
 *
 * Each of its columns is a zone of the one widget host, like a side column: a
 * widget in it is placed by its `rail`, as anywhere else. The zones are named
 * after the card, not after where the card stands, so moving it leaves its
 * widgets where they are. Everything is in the view's widget row: a version
 * that does not know the card keeps its widgets' places, in zones it does not
 * paint, and offers them in the widget window.
 *
 * Several registrations, because a placement id is unique per view: the widget
 * window offers the first one that is free.
 */
import { pluginPlacementId } from './widget-catalog';
import type { ZoneId } from './widget-layout';

export const COLUMN_WIDGET_MODULE = '@timon/ui-layout';
export const LEGACY_CHAT_COLUMN_KEYS = ['column-chat-left', 'column-chat-right', 'column-chat-left-extra', 'column-chat-right-extra'] as const;
export const LEGACY_CHAT_COLUMN_IDS: readonly string[] = LEGACY_CHAT_COLUMN_KEYS.map((key) => pluginPlacementId(COLUMN_WIDGET_MODULE, key));
export const COLUMN_WIDGET_KEYS = ['column', 'column-2', 'column-3', 'column-4', ...LEGACY_CHAT_COLUMN_KEYS] as const;
export const COLUMN_WIDGET_IDS: readonly string[] = COLUMN_WIDGET_KEYS.map((key) => pluginPlacementId(COLUMN_WIDGET_MODULE, key));

/** The slot of its zones: the last segment says they take any widget (`slot-compat.ts`). */
export const COLUMN_WIDGET_SLOT = 'column.widget';

/** The drop target of a column in the strip of its card, before its zone: the zone itself is one too, once shown. */
export const COLUMN_DROP_PREFIX = 'column:';

/** How many columns one card may hold: past it, their dashes no longer fit a narrow card. */
export const MAX_COLUMNS = 8;

const ZONE = /^columns\.([a-z0-9-]+)\.([a-z0-9]{1,8})$/;

export function isColumnWidget(id: string): boolean {
  return COLUMN_WIDGET_IDS.includes(id);
}

/** Within the daemon's grammar of zone ids (`widget-model.ts`): an agent reads and fills these like any other. */
export function columnZoneOf(widget: string, column: string): ZoneId {
  return `columns.${widget.slice(widget.lastIndexOf(':') + 1)}.${column}`;
}

/** The card and the column a zone belongs to; `null` for any other zone. */
export function columnOfZone(zone: ZoneId): { widget: string; column: string } | null {
  const [, key, column] = ZONE.exec(zone) ?? [];
  if (!key || !column) return null;
  const widget = pluginPlacementId(COLUMN_WIDGET_MODULE, key);
  return isColumnWidget(widget) ? { widget, column } : null;
}

/** A "Column" holds widgets, never another "Column": it could end up inside itself. */
export function nestsColumns(widget: string, zone: ZoneId): boolean {
  return isColumnWidget(widget) && columnOfZone(zone) !== null;
}
