/**
 * How a person keeps the missions list: the agents' avatars, the missions that
 * ran on their own or only those started by hand (TODO #284), and which groups
 * of missions are unfolded. Stored by the daemon in the account's layout rows,
 * like the TO DO display.
 */

/** Daemon layout scope (`^[a-z0-9][a-z0-9._-]{0,63}$`). */
export const MISSION_RAIL_DISPLAY_SCOPE = 'missions.rail';

/** `mineOnly` keeps its historical name: the filter menu shows it inverted, as "Automated missions". */
export type MissionRailDisplay = { showAvatar: boolean; mineOnly: boolean; openGroups: readonly string[] };

export const DEFAULT_MISSION_RAIL_DISPLAY: MissionRailDisplay = { showAvatar: true, mineOnly: false, openGroups: [] };

/** Groups close and their ids stay behind: the latest opened are kept. */
const OPEN_GROUPS_MAX = 50;

/** Anything unreadable falls back to the default. */
export function readMissionRailDisplay(raw: unknown): MissionRailDisplay {
  const entry = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const flag = (key: 'showAvatar' | 'mineOnly'): boolean => {
    const value = entry[key];
    return typeof value === 'boolean' ? value : DEFAULT_MISSION_RAIL_DISPLAY[key];
  };
  return {
    showAvatar: flag('showAvatar'),
    mineOnly: flag('mineOnly'),
    openGroups: Array.isArray(entry.openGroups) ? entry.openGroups.filter((id): id is string => typeof id === 'string').slice(-OPEN_GROUPS_MAX) : [],
  };
}

export function writeMissionRailDisplay({ showAvatar, mineOnly, openGroups }: MissionRailDisplay): { v: 1 } & MissionRailDisplay {
  return { v: 1, showAvatar, mineOnly, openGroups: openGroups.slice(-OPEN_GROUPS_MAX) };
}

/** True when a filter of the widget differs from the default: the filter button wears a dot. */
export function missionRailDisplayChanged(display: MissionRailDisplay): boolean {
  return display.showAvatar !== DEFAULT_MISSION_RAIL_DISPLAY.showAvatar || display.mineOnly !== DEFAULT_MISSION_RAIL_DISPLAY.mineOnly;
}
