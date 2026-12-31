/**
 * What the chat's own cards are, without what paints them.
 *
 * They are registered only while the chat page is on screen, yet the daemon is
 * handed the whole widget catalog from whichever page is open, and replaces the
 * previous one: published from anywhere else, it lost them, and an agent read a
 * card tiled on a chat view as a widget that does not exist.
 */
import { buildWidgetCatalog, pluginPlacementId, type CatalogEntry } from '@/components/widget-host/widget-catalog';
import { isWidgetSurfaceAllowed, isZoneVisible, type Capabilities } from '@/lib/capabilities';
import { t as i18n } from '@/lib/i18n';
import type { WidgetOptions } from '@/lib/plugin-host/slots';
import { widgetPicto } from '@/plugins-client/widget-pictos';

/**
 * The chat panels' zones. Both carry the name of their slot, like
 * `sidebar.left.widget`: the slot → zone table is the identity, and the cockpit
 * stays the only exception. The `.widget` suffix is what opens them to any
 * widget, from the product or from a third party (`slot-compat.ts`).
 */
export const CHAT_LEFT_ZONE = 'chat.left.widget';
export const CHAT_RIGHT_ZONE = 'chat.right.widget';

export type ChatRailCard = {
  zone: string;
  pluginId: string;
  key: 'Missions' | 'agent-todos' | 'mission';
  /** What the card says about itself to the host: title, heights (U.3). */
  widget?: WidgetOptions;
  /**
   * UI zone the panel depends on (`chat.panel.*`). Absent = the widget is
   * always registered. Present and hidden (module off or `ui.hidden`): the
   * widget is NOT registered. It is an install filter, not a removal by the
   * user (which can be restored from the palette).
   */
  uiZone?: string;
};

/** A catalogue entry's name and sentence, read when the widget is registered and
 *  not when this module loads: the locale is not known before that. */
function card(key: string, options: WidgetOptions = {}): WidgetOptions {
  return {
    ...options,
    icon: widgetPicto(key),
    get title() { return i18n(`widgetCatalog.${key}.title`); },
    get description() { return i18n(`widgetCatalog.${key}.description`); },
  };
}

/**
 * Visual order, not writing order: `defaultRank` follows the order of this
 * array (see `buildWidgetCatalog`), so a card added here lands where the block
 * it replaces stood in the mission sheet.
 */
export const CHAT_RAIL_CARDS: readonly ChatRailCard[] = [
  { zone: CHAT_LEFT_ZONE, pluginId: '@timon/missions', key: 'Missions', widget: card('missionsList') },
  // Its own plugin (TODO #356), reading the agent's folder from the core
  // `@timon/agents` (`/api/agents/:name/files`), which it depends on: the
  // zone follows `@timon/files-widget`, off whenever that route is.
  // `formerIds` keeps the place a user gave the card under `kanban-code`
  // (TODO #311) then `agents`.
  {
    zone: CHAT_RIGHT_ZONE,
    pluginId: '@timon/missions',
    key: 'agent-todos',
    widget: card('agentTasks', { height: 200, minHeight: 110 }),
  },
  {
    zone: CHAT_RIGHT_ZONE,
    pluginId: '@timon/missions',
    key: 'mission',
    widget: card('missionDetails', { height: 260, minHeight: 150 }),
  },
];

/**
 * Which cards register, for these capabilities. Each is behind the
 * `widget:<module>` grant of its plugin (TODO #356, #357, #645). The daemon
 * checks its routes on its own: this only decides what is painted.
 */
export function visibleChatRailCards(caps: Capabilities | null): ChatRailCard[] {
  return CHAT_RAIL_CARDS.filter((i) =>
    (!i.uiZone || isZoneVisible(caps, i.uiZone))
    && isWidgetSurfaceAllowed(caps, i.pluginId, i.key));
}

/** The catalog to publish: the registered widgets, plus the chat cards this page does not register. */
export function withChatRailCards(entries: readonly CatalogEntry[], caps: Capabilities | null): CatalogEntry[] {
  return buildWidgetCatalog(
    entries,
    // A registered card keeps its placement id, so it is left out here: the
    // builder would otherwise take the second one for another widget.
    visibleChatRailCards(caps)
      .filter((c) => !entries.some((e) => e.id === pluginPlacementId(c.pluginId, c.key)))
      .map((c) => ({
        registrationId: pluginPlacementId(c.pluginId, c.key),
        pluginId: c.pluginId,
        key: c.key,
        slot: c.zone,
        options: c.widget,
        official: true,
      })),
  );
}
