/**
 * What an occupant of `mission.row` draws: one conversation, its words ready
 * to show. The list keeps the data and the gestures around the line (the menu,
 * the drag, the works folded under it); the occupant paints, and calls `open`.
 */
import { createContext, useContext } from 'react';

export type MissionRowValue = {
  id: string;
  title: string;
  agent: { name: string; label: string };
  /** Named only when it is not the one the list is about. */
  project: string | null;
  /** The group of missions it belongs to, where the list does not already say it. */
  group: string | null;
  state: 'waiting' | 'working' | 'failed' | 'idle';
  /** Why it deserves a look; null when it is at rest. */
  stateLabel: string | null;
  /** Its last activity: the hour today, the date before. */
  time: string;
  /** The same moment, epoch ms. */
  at: number;
  selected: boolean;
  pinned: boolean;
  archived: boolean;
  /** What it started, at any depth. */
  works: { total: number; waiting: number; working: number; failed: number };
  /** Opens it, where its answer is given when the line is in the section of what waits. */
  open: () => void;
};

const MissionRowContext = createContext<MissionRowValue | null>(null);
export const MissionRowProvider = MissionRowContext.Provider;

/** The line being drawn; `null` outside the `mission.row` slot. */
export function useMissionRow(): MissionRowValue | null {
  return useContext(MissionRowContext);
}
