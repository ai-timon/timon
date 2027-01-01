/** The goals, in the package's own database: what survives a restart. */
import type { Limits } from './limits.js';
import type { Context } from './timon.js';

export type GoalState = 'active' | 'paused' | 'met' | 'impossible' | 'stalled' | 'limit';

/** Why a goal is not running. The screen translates the name; `detail` holds the words. */
export type GoalReason =
  | 'person' | 'stopped' | 'restarted' | 'quota' | 'turn_failed' | 'judge_failed' | 'send_failed'
  | 'evidence' | 'impossible' | 'no_progress' | 'turns' | 'duration';

/** One answer of the judge. */
export type Check = {
  turn: number;
  verdict: 'met' | 'not_met' | 'impossible';
  evidence: string | null;
  missing: string | null;
  /** The judge said "met", and no tool output proves it. A name, not words: each screen says it in its language. */
  unproven?: boolean;
  progress: boolean;
};

export type Goal = {
  missionId: string;
  owner: string;
  condition: string;
  state: GoalState;
  reason: GoalReason | null;
  detail: string | null;
  turns: number;
  maxTurns: number;
  spentMs: number;
  runningSince: number | null;
  maxMs: number;
  stalled: number;
  stallLimit: number;
  dry: number;
  switchPercent: number;
  leftUntil: Record<string, number>;
  reopensAt: number | null;
  waiting: boolean;
  vague: boolean;
  checks: Check[];
  createdAt: number;
  updatedAt: number;
};

type Row = {
  mission_id: string; owner_user_id: string; condition: string; state: GoalState; reason: GoalReason | null; detail: string | null;
  turns: number; max_turns: number; spent_ms: number; running_since: number | null; max_ms: number; stalled: number; stall_limit: number;
  dry: number; switch_at: number; left_until: string; reopens_at: number | null; waiting: number; vague: number; checks: string;
  created_at: number; updated_at: number;
};

const goalOf = (row: Row): Goal => ({
  missionId: row.mission_id, owner: row.owner_user_id, condition: row.condition, state: row.state, reason: row.reason, detail: row.detail,
  turns: row.turns, maxTurns: row.max_turns, spentMs: row.spent_ms, runningSince: row.running_since, maxMs: row.max_ms,
  stalled: row.stalled, stallLimit: row.stall_limit, dry: row.dry, switchPercent: row.switch_at,
  leftUntil: JSON.parse(row.left_until) as Record<string, number>, reopensAt: row.reopens_at, waiting: row.waiting === 1, vague: row.vague === 1,
  checks: JSON.parse(row.checks) as Check[], createdAt: row.created_at, updatedAt: row.updated_at,
});

/** Time the goal has worked, pauses left out. */
export const elapsed = (goal: Goal, now = Date.now()): number =>
  goal.spentMs + (goal.runningSince === null ? 0 : Math.max(0, now - goal.runningSince));

const CHECKS_KEPT = 3;

export function createStore(sql: Context['sql']) {
  const get = (missionId: string): Goal | undefined => {
    const row = sql.prepare('SELECT * FROM goal WHERE mission_id = ?').get(missionId) as Row | undefined;
    return row && goalOf(row);
  };
  /** Ends the running period, counted up to `until`. */
  const leave = (missionId: string, state: Exclude<GoalState, 'active'>, reason: GoalReason, detail: string | null, until: number, reopensAt: number | null): void => {
    sql.prepare(
      `UPDATE goal SET state = ?, reason = ?, detail = ?, reopens_at = ?, waiting = 0, updated_at = ?,
         spent_ms = spent_ms + MAX(0, ? - COALESCE(running_since, ?)), running_since = NULL
       WHERE mission_id = ? AND state = 'active'`,
    ).run(state, reason, detail, reopensAt, Date.now(), until, until, missionId);
  };

  return {
    get,
    active: (): Goal[] => (sql.prepare("SELECT * FROM goal WHERE state = 'active'").all() as Row[]).map(goalOf),
    all: (): Goal[] => (sql.prepare('SELECT * FROM goal').all() as Row[]).map(goalOf),

    /** Takes the place of any earlier goal of the conversation. */
    start(missionId: string, owner: string, condition: string, limits: Limits): Goal {
      const now = Date.now();
      return sql.transaction(() => {
        sql.prepare('DELETE FROM goal_work WHERE mission_id = ?').run(missionId);
        sql.prepare('DELETE FROM goal WHERE mission_id = ?').run(missionId);
        sql.prepare(
          `INSERT INTO goal (mission_id, owner_user_id, condition, state, max_turns, step_turns, max_ms, step_ms, stall_limit, switch_at,
             running_since, seen_at, created_at, updated_at)
           VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(missionId, owner, condition, limits.maxTurns, limits.maxTurns, limits.maxMs, limits.maxMs, limits.stallTurns, limits.switchPercent, now, now, now, now);
        return get(missionId)!;
      });
    },

    /**
     * Back to work. The counters stay where they are: a limit that was reached moves
     * by what it was at the start, and only because a person asked.
     */
    resume(missionId: string): Goal | undefined {
      const now = Date.now();
      sql.prepare(
        `UPDATE goal SET
           max_turns = CASE WHEN max_turns > 0 AND turns >= max_turns THEN turns + step_turns ELSE max_turns END,
           max_ms = CASE WHEN spent_ms >= max_ms THEN spent_ms + step_ms ELSE max_ms END,
           stalled = CASE WHEN state = 'stalled' THEN 0 ELSE stalled END,
           state = 'active', reason = NULL, detail = NULL, reopens_at = NULL, dry = 0, running_since = ?, seen_at = ?, updated_at = ?
         WHERE mission_id = ? AND state IN ('paused', 'stalled', 'limit')`,
      ).run(now, now, now, missionId);
      return get(missionId);
    },

    stop: (missionId: string, state: Exclude<GoalState, 'active'>, reason: GoalReason, detail: string | null = null, reopensAt: number | null = null): void =>
      leave(missionId, state, reason, detail, Date.now(), reopensAt),

    /** At start-up: what was running is paused, and counted up to the last sign of life. */
    pauseInterrupted(): Goal[] {
      const rows = sql.prepare("SELECT mission_id, seen_at FROM goal WHERE state = 'active'").all() as Array<{ mission_id: string; seen_at: number }>;
      for (const { mission_id: id, seen_at: seenAt } of rows) leave(id, 'paused', 'restarted', null, seenAt, null);
      return rows.flatMap(({ mission_id: id }) => get(id) ?? []);
    },

    remove: (missionId: string): boolean => sql.transaction(() => {
      sql.prepare('DELETE FROM goal_work WHERE mission_id = ?').run(missionId);
      return sql.prepare('DELETE FROM goal WHERE mission_id = ?').run(missionId).changes > 0;
    }),

    seen: (missionId: string): void => {
      sql.prepare("UPDATE goal SET seen_at = ? WHERE mission_id = ? AND state = 'active'").run(Date.now(), missionId);
    },

    /** Written as soon as a turn ends, so before anything it may start. */
    countTurn: (missionId: string): void => {
      const now = Date.now();
      sql.prepare('UPDATE goal SET turns = turns + 1, dry = 0, waiting = 0, seen_at = ?, updated_at = ? WHERE mission_id = ?').run(now, now, missionId);
    },
    countDry: (missionId: string): void => {
      const now = Date.now();
      sql.prepare('UPDATE goal SET dry = dry + 1, waiting = 0, seen_at = ?, updated_at = ? WHERE mission_id = ?').run(now, now, missionId);
    },
    setWaiting: (missionId: string, waiting: boolean): void => {
      sql.prepare('UPDATE goal SET waiting = ?, updated_at = ? WHERE mission_id = ?').run(waiting ? 1 : 0, Date.now(), missionId);
    },
    setLeftUntil: (missionId: string, leftUntil: Record<string, number>): void => {
      sql.prepare('UPDATE goal SET left_until = ? WHERE mission_id = ?').run(JSON.stringify(leftUntil), missionId);
    },

    check(goal: Goal, check: Check, stalled: number, vague: boolean): void {
      sql.prepare('UPDATE goal SET checks = ?, stalled = ?, vague = ?, updated_at = ? WHERE mission_id = ?')
        .run(JSON.stringify([...goal.checks, check].slice(-CHECKS_KEPT)), stalled, vague ? 1 : 0, Date.now(), goal.missionId);
    },

    /** Remembers a state of the repository; `false` when the goal already went through it. */
    newWork: (missionId: string, work: string): boolean =>
      sql.prepare('INSERT OR IGNORE INTO goal_work (mission_id, work) VALUES (?, ?)').run(missionId, work).changes > 0,
  };
}

export type Store = ReturnType<typeof createStore>;
