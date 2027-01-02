/**
 * How a person keeps the missions list: the agents' avatars, the missions that
 * ran on their own or only those started by hand (TODO #284), which sections
 * it has and which are folded to their heading, and which groups of missions
 * are unfolded. Stored by the daemon in the account's layout rows, like the
 * TO DO display.
 */

/** Daemon layout scope (`^[a-z0-9][a-z0-9._-]{0,63}$`). */
export const MISSION_RAIL_DISPLAY_SCOPE = 'missions.rail';

/** The sections a person can fold, or do without. */
export const OPTIONAL_SECTIONS = ['pinned', 'groups'] as const;
export type OptionalSection = (typeof OPTIONAL_SECTIONS)[number];

export type MissionRailDisplay = {
  showAvatar: boolean;
  /** Keeps its historical name: the filter menu shows it inverted, as "Automated missions". */
  mineOnly: boolean;
  /** Off, the section is gone and its missions are back in the rest of the list. */
  showPinned: boolean;
  showGroups: boolean;
  /** Folded, a section keeps its heading and its missions. */
  folded: readonly OptionalSection[];
  openGroups: readonly string[];
};

export const DEFAULT_MISSION_RAIL_DISPLAY: MissionRailDisplay = { showAvatar: true, mineOnly: false, showPinned: true, showGroups: true, folded: [], openGroups: [] };

const FLAGS = ['showAvatar', 'mineOnly', 'showPinned', 'showGroups'] as const;

/** Groups close and their ids stay behind: the latest opened are kept. */
const OPEN_GROUPS_MAX = 50;

/** Anything unreadable falls back to the default. */
export function readMissionRailDisplay(raw: unknown): MissionRailDisplay {
  const entry = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const flag = (key: (typeof FLAGS)[number]): boolean => {
    const value = entry[key];
    return typeof value === 'boolean' ? value : DEFAULT_MISSION_RAIL_DISPLAY[key];
  };
  return {
    showAvatar: flag('showAvatar'),
    mineOnly: flag('mineOnly'),
    showPinned: flag('showPinned'),
    showGroups: flag('showGroups'),
    folded: OPTIONAL_SECTIONS.filter((section) => Array.isArray(entry.folded) && entry.folded.includes(section)),
    openGroups: Array.isArray(entry.openGroups) ? entry.openGroups.filter((id): id is string => typeof id === 'string').slice(-OPEN_GROUPS_MAX) : [],
  };
}

export function writeMissionRailDisplay({ openGroups, ...display }: MissionRailDisplay): { v: 1 } & MissionRailDisplay {
  return { v: 1, ...display, openGroups: openGroups.slice(-OPEN_GROUPS_MAX) };
}

/** True when a filter of the widget differs from the default: the filter button wears a dot. */
export function missionRailDisplayChanged(display: MissionRailDisplay): boolean {
  return FLAGS.some((key) => display[key] !== DEFAULT_MISSION_RAIL_DISPLAY[key]);
}
