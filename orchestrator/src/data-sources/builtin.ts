/**
 * Timon's own data sources: missions, Kanban tasks, tokens and subscription
 * quotas, each read with the rights of the widget's owner.
 *
 * Their descriptions are the contract an agent draws a page against: a field
 * that changes meaning breaks pages nobody will rewrite. Add, never rename.
 */
import { bus, type BusEvent } from '../bus.js';
import { db, missionScopeSql, taskScopeSql, type MissionRow } from '../db.js';
import { notComparedSql } from '../compare-missions.js';
import { missionInTurn } from '../mission-wait.js';
import { collectUsage } from '../usage.js';
import { usageByDay } from '../usage-ledger.js';
import type { DbViewer } from '../users/owned.js';
import { announceDataSource, DataSourceNotReady, registerBuiltinSource, type BuiltinSource } from './registry.js';

const LISTED = 20;
const TOKEN_DAYS = 30;

function midnight(): number {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

const short = (text: string): string => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > 120 ? `${line.slice(0, 119)}…` : line;
};

function missions(viewer: DbViewer) {
  const scope = missionScopeSql(viewer, 'm.');
  const listed = `${notComparedSql('m.')} AND ${scope.sql}`;
  const count = (where: string, ...params: unknown[]): number => Number((db.prepare(
    `SELECT COUNT(*) AS n FROM missions m WHERE ${where} AND ${listed}`,
  ).get(...params, ...scope.params) as { n: number }).n);
  const open = db.prepare(
    `SELECT m.id, m.agent_name, m.status, m.started_at, COALESCE(m.title, substr(m.mission, 1, 400)) AS title
       FROM missions m WHERE m.status IN ('running', 'queued') AND ${listed} ORDER BY m.started_at DESC`,
  ).all(...scope.params) as (Pick<MissionRow, 'id' | 'agent_name' | 'status' | 'started_at'> & { title: string })[];
  // A conversation stays open between two answers: only one that answers is at work.
  const working = open.filter((mission) => missionInTurn(mission));
  const since = midnight();
  return {
    working: working.length,
    open: open.length,
    list: working.slice(0, LISTED).map((mission) => ({
      title: short(mission.title), agent: mission.agent_name, startedAt: mission.started_at,
    })),
    today: {
      started: count('m.started_at >= ?', since),
      failed: count("m.ended_at >= ? AND m.status = 'failed'", since),
    },
  };
}

function tasks(viewer: DbViewer) {
  const scope = taskScopeSql(viewer, 'tasks.');
  const counts = new Map((db.prepare(
    `SELECT status, COUNT(*) AS n FROM tasks WHERE status IN ('PENDING', 'IN_PROGRESS', 'BLOCKED') AND ${scope.sql} GROUP BY status`,
  ).all(...scope.params) as { status: string; n: number }[]).map((row) => [row.status, Number(row.n)]));
  const list = (status: string) => (db.prepare(
    `SELECT title, agent_name AS agent, project, status_changed_at AS since
       FROM tasks WHERE status = ? AND ${scope.sql} ORDER BY status_changed_at DESC LIMIT ${LISTED}`,
  ).all(status, ...scope.params) as { title: string; agent: string; project: string | null; since: number | null }[])
    .map((row) => ({ ...row, title: short(row.title) }));
  const since = midnight();
  // `updated_at` is indexed and never older than the change of status.
  const done = db.prepare(
    `SELECT COUNT(*) AS n FROM tasks WHERE updated_at >= ? AND status = 'DONE' AND status_changed_at >= ? AND ${scope.sql}`,
  ).get(since, since, ...scope.params) as { n: number };
  return {
    pending: counts.get('PENDING') ?? 0,
    inProgress: counts.get('IN_PROGRESS') ?? 0,
    blocked: counts.get('BLOCKED') ?? 0,
    doneToday: Number(done.n),
    inProgressList: list('IN_PROGRESS'),
    blockedList: list('BLOCKED'),
  };
}

function tokens(viewer: DbViewer) {
  const days = usageByDay(viewer, TOKEN_DAYS);
  if (!days) throw new DataSourceNotReady('older turns are still being counted');
  return { days };
}

async function quotas(viewer: DbViewer) {
  const entries = await collectUsage(viewer);
  return {
    backends: entries
      // No probe at all is not a quota at zero: such a provider is left out.
      .filter((entry) => entry.available || entry.error !== undefined || entry.connected === false)
      .map((entry) => ({
        backend: entry.backend,
        label: entry.label,
        state: entry.available ? 'ok' : entry.connected === false ? 'signed_out' : 'unavailable',
        windows: Object.entries(entry.usage?.windows ?? {}).flatMap(([name, window]) => (window
          ? [{ name, usedPercent: window.utilization, resetsAt: window.resets_at, group: window.group ?? null }]
          : [])),
      })),
  };
}

export const BUILTIN_SOURCES: readonly BuiltinSource[] = [
  {
    id: 'missions',
    title: 'Missions',
    description: 'Missions now. working: answering at this moment; open: working plus conversations that wait for a message. '
      + `list: the ${LISTED} latest at work. today: since midnight on this machine. Times are milliseconds since the epoch.`,
    refreshSeconds: 5,
    sample: { working: 1, open: 4, list: [{ title: 'Fix the login page', agent: 'coder', startedAt: 1767085200000 }], today: { started: 12, failed: 1 } },
    read: missions,
  },
  {
    id: 'tasks',
    title: 'Kanban tasks',
    description: 'Kanban tasks now, all projects. doneToday: closed since midnight on this machine. '
      + `Lists hold the ${LISTED} latest; since: when the task took this status, in milliseconds since the epoch.`,
    refreshSeconds: 10,
    sample: {
      pending: 5, inProgress: 1, blocked: 1, doneToday: 8,
      inProgressList: [{ title: 'Add dark mode', agent: 'coder', project: 'website', since: 1767085200000 }],
      blockedList: [{ title: 'Publish the site', agent: 'coder', project: 'website', since: 1767081600000 }],
    },
    read: tasks,
  },
  {
    id: 'tokens',
    title: 'Tokens per day',
    description: `Tokens of the last ${TOKEN_DAYS} days, oldest first, today last and still growing. turns: answers counted. `
      + 'output and turns are totals of the day; input is given per backend only, because Codex counts cacheRead in it and Claude does not: '
      + 'show it per backend, never as one sum. '
      + 'A backend that reports no tokens is absent, not at zero: say so if the page shows a total.',
    refreshSeconds: 30,
    sample: {
      days: [{
        date: '2026-01-31', output: 9800, turns: 37,
        backends: [{ backend: 'example', input: 41000, output: 9800, cacheRead: 910000, cacheWrite: 52000, turns: 37 }],
      }],
    },
    // Every answer of every mission announces one: the sum is not free, and nobody reads it by the second.
    changeGapMs: 15_000,
    read: tokens,
  },
  {
    id: 'quotas',
    title: 'Subscription quotas',
    description: 'How much of each subscription is used. usedPercent: 0 to 100; resetsAt: ISO date or null; '
      + 'group: the family of models the window counts, null for the whole account. '
      + 'state: ok, signed_out or unavailable (windows is then empty). A backend with no quota to read is absent.',
    refreshSeconds: 60,
    sample: { backends: [{ backend: 'example', label: 'Example provider', state: 'ok', windows: [{ name: 'five_hour', usedPercent: 42, resetsAt: '2026-01-31T18:00:00Z', group: null }] }] },
    read: quotas,
  },
];

/** The built-in sources an event of the daemon makes out of date. */
function movedBy(event: BusEvent): string | null {
  if (event.kind === 'event') return event.type === 'result' ? 'tokens' : null;
  if (event.kind.startsWith('task_')) return 'tasks';
  return event.kind === 'mission_started' || event.kind === 'mission_complete' || event.kind === 'mission_title_changed'
    || event.kind === 'turn_started' || event.kind === 'turn_complete' ? 'missions' : null;
}

/** Offers the built-in sources until the returned function is called. */
export function startBuiltinSources(): () => void {
  const removals = BUILTIN_SOURCES.map(registerBuiltinSource);
  const heard = (event: BusEvent): void => {
    const id = movedBy(event);
    if (id) announceDataSource(id);
  };
  bus.on('event', heard);
  return () => {
    bus.off('event', heard);
    for (const remove of removals) remove();
  };
}
