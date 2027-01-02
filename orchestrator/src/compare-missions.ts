/**
 * The missions of a comparison: one request sent to two or three models, each
 * answering in a mission of its own. Those missions are working material of the
 * conversation they come from, never conversations: every list of missions leaves
 * them out with `notComparedSql`, and only the comparison's own routes show them.
 *
 * Imports no module that opens the database: `db.ts` reads this one.
 */
import { join, relative, resolve, sep } from 'node:path';
import type { SwitchContextMode } from './agent.js';
import { TIMON_HOME } from './paths.js';

/** `source.channel` of a compared mission. The daemon alone sets it: a request naming it is refused. */
export const COMPARE_CHANNEL = 'compare';
/** Why a launch request may not name the channel: its mission would run unseen by every list. */
export const COMPARE_CHANNEL_RESERVED = `source_channel "${COMPARE_CHANNEL}" is reserved: use POST /api/missions/:id/compare`;

/** What a compared mission's source meta says of its comparison, under `compare`. */
export type CompareMark = {
  group: string;
  /** The conversation the request was sent from. */
  origin: string;
  /** Place in the request's list of models. */
  index: number;
  /** How the conversation reached the models: whole, summarised, cut to its end, or nothing to carry yet. */
  context: SwitchContextMode;
  /** Last message of the conversation when the request was sent, 0 when there was none. */
  through: number;
  /** This answer is the one kept in the conversation. */
  kept?: true;
  /** With `kept`, for a model that did the work: how many of its files arrived in the project. */
  applied?: number;
  /** The copies of this comparison are given up: nothing of them can be kept, and one still there is being removed. */
  discarded?: true;
  /** Set when the model does the work, in a copy of the project of its own; absent when it only answers. */
  work?: CompareWork;
};

/** `answer`: each model answers, read-only. `work`: each model works in its own copy of the project. */
export type CompareMode = 'answer' | 'work';

/** Where the copy of a working candidate comes from. Its folder and its branch follow from the mission's id. */
export type CompareWork = {
  /** Top folder of the project the copy was made from: where a kept result goes, wherever the agent works by then. */
  root: string;
  /** The git directory of the project, shared with the copy. */
  repo: string;
  /** The commit the copy was made from. */
  base: string;
};

/**
 * The permission mode of a working candidate at every turn: its CLI's own judge decides, as for an
 * agent in its worktree. A backend without one runs in `AUTO_MODE_FALLBACK` (`resolvedPermissionModeFor`).
 */
export const COMPARE_WORK_MODE = 'auto';

const COPY_PREFIX = 'compare-';
const COPY_NAME = /^compare-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

/** Name of a candidate's copy among the worktrees of Timon. */
export const compareCopyName = (missionId: string): string => `${COPY_PREFIX}${missionId}`;
export const compareCopyBranch = (missionId: string): string => `timon/compare/${missionId}`;

/** The candidate a folder of the worktrees root is named after, or `null`. */
export function compareCopyMission(name: string): string | null {
  return COPY_NAME.exec(name)?.[1] ?? null;
}

/**
 * Whether `cwd` is a candidate's copy, or a folder of it. A task's worktree is
 * given the main checkout to write, to commit and to merge into; a copy never is.
 */
export function inCompareCopy(cwd: string): boolean {
  const inside = relative(join(TIMON_HOME, 'worktrees'), resolve(cwd));
  return compareCopyMission(inside.split(sep)[0] ?? '') !== null;
}

export function isCompareMission(mission: { source_channel: string | null }): boolean {
  return mission.source_channel === COMPARE_CHANNEL;
}

/** SQL: the mission `alias` (`m.`, or nothing) is not a compared one. The channel is a constant, so it is inlined. */
export function notComparedSql(alias = ''): string {
  return `COALESCE(${alias}source_channel, '') <> '${COMPARE_CHANNEL}'`;
}

export function compareMarkOf(mission: { source_channel: string | null; source_meta: string | null }): CompareMark | null {
  if (!isCompareMission(mission) || !mission.source_meta) return null;
  try {
    return (JSON.parse(mission.source_meta) as { compare?: CompareMark } | null)?.compare ?? null;
  } catch {
    return null;
  }
}

/** The copy a compared mission works in, or `null` when it only answers. Read from the channel the daemon alone sets. */
export function compareWorkOf(mission: { source_channel: string | null; source_meta: string | null }): CompareWork | null {
  return compareMarkOf(mission)?.work ?? null;
}
