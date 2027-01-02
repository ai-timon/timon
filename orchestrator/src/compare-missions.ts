/**
 * The missions of a comparison: one request sent to two or three models, each
 * answering in a mission of its own. Those missions are working material of the
 * conversation they come from, never conversations: every list of missions leaves
 * them out with `notComparedSql`, and only the comparison's own routes show them.
 *
 * Imports a type alone: `db.ts` reads this module.
 */
import type { SwitchContextMode } from './agent.js';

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
};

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
