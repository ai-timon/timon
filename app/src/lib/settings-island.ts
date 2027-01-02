/**
 * Settings as a content of the island workspace: the popup, its docking, its
 * tab, its menu and its folded form are the workspace's own. Named apart from
 * the panel (`components/settings/settings-dialog.tsx`), which only loads the
 * first time somebody opens it.
 *
 * `at` is what `?settings=` holds while the address carries it. The workspace
 * keeps it with the tab, so a page left and found again shows Settings where
 * it stood, whatever the address says by then.
 */
import { activateIslandTab, islandTabsOnScreen } from './island-bus';
import type { IslandContent, IslandParams, IslandTab } from './island-tree';

export const SETTINGS_ISLAND_KEY = 'settings';
export const SETTINGS_ISLAND_TYPE = `@timon/settings:${SETTINGS_ISLAND_KEY}`;

/** A category, its tab and a plugin or an engine id: far under the 1 KiB a tab may store. */
export const SETTINGS_AT_MAX = 300;

/** px: narrower, Settings shows its categories and its pages one at a time. */
export const SETTINGS_RAIL_FROM = 600;

export function settingsIslandContent(at: string | null): IslandContent {
  return { type: SETTINGS_ISLAND_TYPE, params: parseSettingsIslandParams({ at }) };
}

/** Never refused: an address nobody knows opens Settings on its first page, as in a link. */
export function parseSettingsIslandParams(raw: unknown): IslandParams {
  const at = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).at : undefined;
  return typeof at === 'string' && at !== '' && at.length <= SETTINGS_AT_MAX ? { at } : {};
}

/** The tab showing Settings in the workspace on screen. */
export function settingsIslandTab(tabs: readonly IslandTab[] = islandTabsOnScreen()): IslandTab | null {
  return tabs.find((tab) => tab.content.type === SETTINGS_ISLAND_TYPE) ?? null;
}

/** Brings the open Settings island forward, where it stands. `false` when there is none to bring. */
export function revealSettingsIsland(): boolean {
  const tab = settingsIslandTab();
  if (!tab) return false;
  activateIslandTab(tab.id);
  return true;
}
