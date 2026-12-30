/**
 * Tokens per day and per backend, over every mission a viewer may read, from
 * `usage_ledger` (`usage-ledger-schema.ts` says why not from the events nor
 * from `missions.tokens_in/out`).
 *
 * The turns written before the table existed are copied by `startUsageLedgerBackfill`,
 * a slice at a time like `mission-stats.ts`. Until the last one is in, there is
 * no figure at all (`null`): a total that is still growing reads as a wrong one.
 */
import { splitBackendInstance } from './backends/instance-id.js';
import { db, eventsArchiveAttached, missionScopeSql } from './db.js';
import { eachTurn, startBackendOf, stepsOf, type UsageEventRow, type UsageStep } from './project-usage.js';
import { copyUsageSql } from './usage-ledger-schema.js';
import type { DbViewer } from './users/owned.js';

/** Span of event ids read per transaction: about 40 ms on a cold disk. */
const CHUNK = 5_000;
const SLICE_MS = 15;
const PAUSE_MS = 40;
/** After `mission-stats.ts` has begun: the boot settles first. */
const START_DELAY_MS = 8_000;
const ERROR_DELAY_MS = 30_000;

type Progress = { cursor: number; upto: number | null };
const progressStmt = db.prepare('SELECT cursor, upto FROM usage_ledger_backfill WHERE id = 1');
const uptoStmt = db.prepare('UPDATE usage_ledger_backfill SET upto = ? WHERE id = 1');
const cursorStmt = db.prepare('UPDATE usage_ledger_backfill SET cursor = ? WHERE id = 1');

/** The archive keeps the ids of the rows it took: one range of ids covers both tables. */
const eventTables = (): string[] => (eventsArchiveAttached() ? ['events', 'archive.events'] : ['events']);

const progress = (): Progress => progressStmt.get() as Progress;
const finished = ({ cursor, upto }: Progress): boolean => upto !== null && cursor >= upto;

const advance = db.transaction((): boolean => {
  const { cursor, upto } = progress();
  if (upto === null) {
    // The trigger has been copying since the table exists: whatever is newer than this is its own.
    const newest = eventTables().map((table) => Number((db.prepare(`SELECT COALESCE(MAX(id), 0) AS n FROM ${table}`).get() as { n: number }).n));
    uptoStmt.run(Math.max(...newest));
    return true;
  }
  if (cursor >= upto) return false;
  const next = Math.min(cursor + CHUNK, upto);
  for (const table of eventTables()) db.prepare(copyUsageSql(table, 'id > ? AND id <= ?')).run(cursor, next);
  cursorStmt.run(next);
  return next < upto;
});

/** Copies for about `budgetMs`. Returns true while work remains. */
export function backfillUsageLedgerStep(budgetMs = SLICE_MS): boolean {
  if (finished(progress())) return false;
  const deadline = performance.now() + budgetMs;
  do {
    if (!advance.immediate()) return false;
  } while (performance.now() < deadline);
  return true;
}

export function startUsageLedgerBackfill(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = (ms: number): void => {
    timer = setTimeout(tick, ms);
    timer.unref?.();
  };
  const tick = (): void => {
    let next = PAUSE_MS;
    try {
      if (!backfillUsageLedgerStep()) return;
    } catch (err) {
      console.warn(`[usage-ledger] backfill paused: ${(err as Error).message}`);
      next = ERROR_DELAY_MS;
    }
    schedule(next);
  };
  schedule(START_DELAY_MS);
  return () => { if (timer) clearTimeout(timer); };
}

export type DayTokens = { input: number; output: number; cacheRead: number; cacheWrite: number; turns: number };
export type UsageDay = {
  /** A day of this machine's clock, `YYYY-MM-DD`. */
  date: string;
  /** No total of the prompt tokens: Codex counts the cached ones in `input`, Claude does not. */
  output: number;
  turns: number;
  backends: Array<DayTokens & { backend: string }>;
};

const noTokens = (): DayTokens => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, turns: 0 });

function dateOf(at: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

type LedgerRow = UsageEventRow & { mission_id: string; agent_name: string; backend_override: string | null };
type History = { start: string; steps: UsageStep[] };

/**
 * A provider whose counter runs over the whole session marks its results since
 * 0.1.17; it counted the same way before. Its older results take the mark from
 * the first one that carries it, or each would add the session all over again.
 */
function markOlderSessions(histories: readonly History[]): void {
  const each = (visit: (backend: string, step: Extract<UsageStep, { kind: 'result' }>) => void): void => {
    for (const { start, steps } of histories) {
      let instance = start;
      for (const step of steps) {
        if (step.kind === 'switch') instance = step.backend;
        else visit(splitBackendInstance(instance).backend, step);
      }
    }
  };
  const first = new Map<string, number>();
  each((backend, step) => { if (step.cumulative) first.set(backend, Math.min(first.get(backend) ?? Infinity, step.at)); });
  each((backend, step) => { if (step.at < (first.get(backend) ?? 0)) step.cumulative = true; });
}

/**
 * The last `days` days, today included, oldest first and with no gap; `null`
 * while the older turns are still being copied. The accounts of one backend
 * are added up. A backend that reports no tokens appears nowhere.
 */
export function usageByDay(viewer: DbViewer | null, days: number, now = Date.now()): UsageDay[] | null {
  // A small home is done here, without waiting for the timer.
  if (backfillUsageLedgerStep()) return null;
  const list: UsageDay[] = Array.from({ length: days }, (_, index) => {
    const day = new Date(now);
    // Noon, then back by calendar days: a day of 23 or 25 hours neither repeats nor is skipped.
    day.setHours(12, 0, 0, 0);
    day.setDate(day.getDate() - (days - 1 - index));
    return { date: dateOf(day), output: 0, turns: 0, backends: [] };
  });
  const byDate = new Map(list.map((day) => [day.date, day]));
  const first = new Date(now);
  first.setHours(0, 0, 0, 0);
  first.setDate(first.getDate() - (days - 1));

  const scope = missionScopeSql(viewer, 'm.');
  // Whole missions, not the period alone: a cumulative counter is read against the result before it.
  const rows = db.prepare(
    `SELECT l.*, m.agent_name, m.backend_override
       FROM usage_ledger l JOIN missions m ON m.id = l.mission_id
      WHERE l.mission_id IN (SELECT mission_id FROM usage_ledger WHERE timestamp >= ?) AND ${scope.sql}
      ORDER BY l.mission_id, l.event_id`,
  ).all(first.getTime(), ...scope.params) as LedgerRow[];

  const histories: History[] = [];
  for (let start = 0; start < rows.length;) {
    let end = start + 1;
    while (end < rows.length && rows[end]!.mission_id === rows[start]!.mission_id) end += 1;
    const own = rows.slice(start, end);
    // No provider is active and the agent names none: its turns still happened.
    let backend = 'unknown';
    try { backend = startBackendOf(own[0]!, own); } catch { /* kept under that name */ }
    histories.push({ start: backend, steps: stepsOf(own) });
    start = end;
  }
  markOlderSessions(histories);

  for (const { start, steps } of histories) {
    eachTurn(start, steps, (instance, at, turn) => {
      const day = byDate.get(dateOf(new Date(at)));
      if (!day) return;
      const { backend } = splitBackendInstance(instance);
      let share = day.backends.find((one) => one.backend === backend);
      if (!share) { share = { backend, ...noTokens() }; day.backends.push(share); }
      share.input += turn.input;
      share.cacheRead += turn.cacheRead;
      share.cacheWrite += turn.cacheCreation;
      for (const into of [day, share]) {
        into.output += turn.output;
        into.turns += 1;
      }
    });
  }
  for (const day of list) day.backends.sort((a, b) => a.backend.localeCompare(b.backend));
  return list;
}
