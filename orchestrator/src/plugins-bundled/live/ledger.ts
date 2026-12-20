/**
 * The Live ledger: the durable record of a person's spoken thread with Timon,
 * its calls, the work a call asked for and what may be said aloud about it.
 *
 * The voice engine (native or a chain of parts) only carries words. Every
 * decision that has an effect is taken here, on the server, from durable
 * rows: a proposal must name a finalized turn of an open call, a request and
 * each of its jobs are reserved before anything starts, a job that may have
 * started without a receipt is never started again, and an announcement is
 * composed only at the moment it is handed over, after the call, the account's
 * access to the project and the job's announce rule have been read again.
 *
 * Three lifetimes are kept apart: the thread (one per account, survives every
 * call), the call (one per device at a time, the microphone's lifetime) and
 * the job (survives the call that asked for it; hanging up stops no work).
 *
 * Tables are additive and owned by this module: switching Live off leaves them
 * in place, readable by a daemon without the module.
 */
import { createHash, randomUUID } from 'node:crypto';
import type BetterSqlite3 from 'better-sqlite3';

type Db = BetterSqlite3.Database;

export type CallStatus = 'open' | 'closing' | 'closed';
/** `hangup`: the person hung up; their last words may still reach the journal.
 *  `abandon`: the context is gone (account switch, superseded call); nothing
 *  more is written for this call. */
export type CloseMode = 'hangup' | 'abandon';
export type JobState = 'reserved' | 'dispatching' | 'running' | 'uncertain' | 'done' | 'stopped' | 'frozen';
/** `to_verify`: two incompatible verdicts for one revision; nothing is said
 *  until the source settles it. `reviewed`: a reading with findings, no pass
 *  or fail to report. */
export type Verdict = 'success' | 'failure' | 'blocked' | 'refused' | 'reviewed' | 'to_verify';
export type AnnouncePolicy = 'never' | 'on_failure';
export type AnnounceState = 'none' | 'pending' | 'reserved' | 'delivered' | 'uncertain';

export type LiveErrorCode =
  | 'live_disabled' | 'live_call_not_found' | 'live_call_closed' | 'live_call_not_open'
  | 'live_proposal_conflict' | 'live_project_not_found' | 'live_turn_unknown' | 'live_turn_used'
  | 'live_job_key_repeated' | 'live_job_refused' | 'live_job_not_found';
export type LiveError = { error: LiveErrorCode; status: number; detail?: Record<string, string> };

export type CallRow = {
  id: string;
  thread_id: string;
  user_id: string;
  device_id: string;
  engine: string;
  status: CallStatus;
  close_mode: CloseMode | null;
  opened_at: number;
  closed_at: number | null;
  closing_deadline: number | null;
};

export type JobRow = {
  id: string;
  request_id: string;
  thread_id: string;
  user_id: string;
  project: string;
  agent: string;
  kind: string;
  action: string;
  source: string | null;
  state: JobState;
  receipt: string | null;
  verdict: Verdict | null;
  verdict_rev: number | null;
  result: string | null;
  policy: AnnouncePolicy;
  policy_version: number;
  announce_call: string | null;
  announce_state: AnnounceState;
  created_at: number;
  updated_at: number;
};

export type JobInput = { key: string; agent: string; kind: string; action: string; source?: string | null; announce: AnnouncePolicy };
export type ProposalInput = { proposalKey: string; turnId: string; project: string; jobs: JobInput[] };

/** A structured fact an executor hands back. `summary` is data for the
 *  interface to phrase, never a sentence composed by the daemon. */
export type JobResult = { rev: number; verdict: Exclude<Verdict, 'to_verify'>; summary: Record<string, unknown> };

export type Announcement = { id: string; jobId: string; project: string; agent: string; verdict: Verdict; summary: Record<string, unknown> };

export type LedgerDeps = {
  db: Db;
  now?: () => number;
  /** Whether the account may still see the project, read at every step that
   *  reveals something about it. */
  canAccess: (userId: string, project: string) => boolean;
  /** The Live option: off refuses new calls and new work, never tracking. */
  enabled: () => boolean;
};

/** A hung-up call keeps its journal open this long for the last words. */
export const CLOSING_GRACE_MS = 15_000;
/** A handed announcement not confirmed by then is "uncertain": never re-read. */
export const ANNOUNCE_CONFIRM_MS = 20_000;
/** Calls one account keeps open at once (each may hold a dialogue model). */
export const MAX_OPEN_CALLS = 4;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS live_threads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS live_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id TEXT NOT NULL,
  call_id TEXT NOT NULL,
  turn_id TEXT NOT NULL,
  role TEXT NOT NULL,
  text TEXT NOT NULL,
  journal_only INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE (call_id, turn_id)
);
CREATE TABLE IF NOT EXISTS live_calls (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  engine TEXT NOT NULL,
  status TEXT NOT NULL,
  close_mode TEXT,
  opened_at INTEGER NOT NULL,
  closed_at INTEGER,
  closing_deadline INTEGER
);
CREATE INDEX IF NOT EXISTS live_calls_device ON live_calls (user_id, device_id, status);
CREATE TABLE IF NOT EXISTS live_turns (
  call_id TEXT NOT NULL,
  turn_id TEXT NOT NULL,
  consumed_by TEXT,
  PRIMARY KEY (call_id, turn_id)
);
CREATE TABLE IF NOT EXISTS live_requests (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  call_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  turn_id TEXT NOT NULL,
  proposal_key TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  project TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (call_id, proposal_key)
);
CREATE TABLE IF NOT EXISTS live_jobs (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  project TEXT NOT NULL,
  agent TEXT NOT NULL,
  kind TEXT NOT NULL,
  action TEXT NOT NULL,
  source TEXT,
  state TEXT NOT NULL,
  receipt TEXT,
  verdict TEXT,
  verdict_rev INTEGER,
  result TEXT,
  policy TEXT NOT NULL,
  policy_version INTEGER NOT NULL DEFAULT 1,
  announce_call TEXT,
  announce_state TEXT NOT NULL DEFAULT 'none',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS live_jobs_thread ON live_jobs (thread_id, created_at);
CREATE TABLE IF NOT EXISTS live_announcements (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  call_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  state TEXT NOT NULL,
  reserved_at INTEGER NOT NULL
);
`;

function fail(error: LiveErrorCode, status: number, detail?: Record<string, string>): LiveError {
  return detail ? { error, status, detail } : { error, status };
}

export function isLiveError(value: unknown): value is LiveError {
  return !!value && typeof value === 'object' && typeof (value as LiveError).error === 'string' && typeof (value as LiveError).status === 'number';
}

/** What makes two proposals "the same": jobs are ordered, so the same words
 *  with jobs swapped are a different proposal. */
export function fingerprint(input: Omit<ProposalInput, 'proposalKey'>): string {
  const canonical = JSON.stringify({
    turn: input.turnId,
    project: input.project,
    jobs: input.jobs.map((j) => [j.key, j.agent, j.kind, j.action, j.source ?? null, j.announce]),
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export class LiveLedger {
  private readonly db: Db;
  private readonly now: () => number;
  private readonly deps: LedgerDeps;

  constructor(deps: LedgerDeps) {
    this.deps = deps;
    this.db = deps.db;
    this.now = deps.now ?? Date.now;
    this.db.exec(SCHEMA);
  }

  private tx<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }

  canSee(userId: string, project: string): boolean {
    return this.deps.canAccess(userId, project);
  }

  // ── Thread ────────────────────────────────────────────────────────────

  threadFor(userId: string): string {
    const row = this.db.prepare('SELECT id FROM live_threads WHERE user_id = ?').get(userId) as { id: string } | undefined;
    if (row) return row.id;
    const id = `lth_${randomUUID()}`;
    this.db.prepare('INSERT INTO live_threads (id, user_id, created_at) VALUES (?, ?, ?)').run(id, userId, this.now());
    return id;
  }

  /** The thread's messages, oldest first. Journal-only words (heard while the
   *  call was closing) are part of the record, flagged so. */
  messages(userId: string, limit = 200): Array<{ callId: string; turnId: string; role: string; text: string; journalOnly: boolean; at: number }> {
    const thread = this.threadFor(userId);
    const rows = this.db.prepare(
      'SELECT call_id, turn_id, role, text, journal_only, created_at FROM live_messages WHERE thread_id = ? ORDER BY id DESC LIMIT ?',
    ).all(thread, limit) as Array<{ call_id: string; turn_id: string; role: string; text: string; journal_only: number; created_at: number }>;
    return rows.reverse().map((r) => ({ callId: r.call_id, turnId: r.turn_id, role: r.role, text: r.text, journalOnly: r.journal_only === 1, at: r.created_at }));
  }

  /** Erases the thread and everything derived from it. Jobs already handed
   *  to agents keep running: their own missions keep their own history. */
  purgeThread(userId: string): void {
    const row = this.db.prepare('SELECT id FROM live_threads WHERE user_id = ?').get(userId) as { id: string } | undefined;
    if (!row) return;
    this.tx(() => {
      this.db.prepare("UPDATE live_calls SET status = 'closed', close_mode = 'abandon', closed_at = ? WHERE thread_id = ? AND status != 'closed'").run(this.now(), row.id);
      this.db.prepare('DELETE FROM live_messages WHERE thread_id = ?').run(row.id);
      this.db.prepare('DELETE FROM live_announcements WHERE thread_id = ?').run(row.id);
      this.db.prepare('DELETE FROM live_turns WHERE call_id IN (SELECT id FROM live_calls WHERE thread_id = ?)').run(row.id);
      this.db.prepare('DELETE FROM live_requests WHERE thread_id = ?').run(row.id);
      this.db.prepare('DELETE FROM live_jobs WHERE thread_id = ?').run(row.id);
      this.db.prepare('DELETE FROM live_calls WHERE thread_id = ?').run(row.id);
      this.db.prepare('DELETE FROM live_threads WHERE id = ?').run(row.id);
    });
  }

  // ── Call ──────────────────────────────────────────────────────────────

  /** The account's calls not closed yet, oldest first. */
  openCallIds(userId: string): string[] {
    const rows = this.db.prepare("SELECT id FROM live_calls WHERE user_id = ? AND status != 'closed' ORDER BY opened_at, rowid").all(userId) as Array<{ id: string }>;
    return rows.map((r) => r.id);
  }

  /** A new call on this device supersedes the previous one: one capture per
   *  account and device, whatever window asked. A device id is the browser's
   *  own word, so an account keeps at most `MAX_OPEN_CALLS`: past that, the
   *  oldest is superseded too. */
  openCall(userId: string, deviceId: string, engine: string): CallRow | LiveError {
    if (!this.deps.enabled()) return fail('live_disabled', 409);
    const now = this.now();
    return this.tx(() => {
      this.db.prepare(
        "UPDATE live_calls SET status = 'closed', close_mode = 'abandon', closed_at = ? WHERE user_id = ? AND device_id = ? AND status != 'closed'",
      ).run(now, userId, deviceId);
      // Only calls still open count: one hanging up keeps its grace for the last words and announcements.
      const others = (this.db.prepare("SELECT id FROM live_calls WHERE user_id = ? AND status = 'open' ORDER BY opened_at, rowid").all(userId) as Array<{ id: string }>).map((r) => r.id);
      for (const old of others.slice(0, Math.max(0, others.length - (MAX_OPEN_CALLS - 1)))) {
        this.db.prepare("UPDATE live_calls SET status = 'closed', close_mode = 'abandon', closed_at = ? WHERE id = ?").run(now, old);
      }
      this.expireAnnouncementsOfClosedCalls();
      const id = `lcall_${randomUUID()}`;
      const thread = this.threadFor(userId);
      this.db.prepare(
        "INSERT INTO live_calls (id, thread_id, user_id, device_id, engine, status, opened_at) VALUES (?, ?, ?, ?, ?, 'open', ?)",
      ).run(id, thread, userId, deviceId, engine, now);
      return this.call(id)!;
    });
  }

  call(callId: string): CallRow | undefined {
    const row = this.db.prepare('SELECT * FROM live_calls WHERE id = ?').get(callId) as CallRow | undefined;
    if (!row) return undefined;
    // A hung-up call whose grace ran out is closed, whoever reads it first.
    if (row.status === 'closing' && row.closing_deadline !== null && this.now() >= row.closing_deadline) {
      this.db.prepare("UPDATE live_calls SET status = 'closed', closed_at = ? WHERE id = ? AND status = 'closing'").run(this.now(), callId);
      return { ...row, status: 'closed', closed_at: this.now() };
    }
    return row;
  }

  /** The call, only for its owner: another account's call and a missing one
   *  get the same answer. */
  private owned(callId: string, userId: string): CallRow | LiveError {
    const row = this.call(callId);
    if (!row || row.user_id !== userId) return fail('live_call_not_found', 404);
    return row;
  }

  closeCall(callId: string, userId: string, mode: CloseMode): CallRow | LiveError {
    const row = this.owned(callId, userId);
    if (isLiveError(row)) return row;
    if (row.status === 'closed') return row;
    const now = this.now();
    this.tx(() => {
      if (mode === 'abandon') {
        this.db.prepare("UPDATE live_calls SET status = 'closed', close_mode = 'abandon', closed_at = ?, closing_deadline = NULL WHERE id = ?").run(now, callId);
      } else {
        this.db.prepare("UPDATE live_calls SET status = 'closing', close_mode = 'hangup', closing_deadline = ? WHERE id = ? AND status = 'open'").run(now + CLOSING_GRACE_MS, callId);
      }
      this.expireAnnouncementsOfClosedCalls(callId);
    });
    return this.call(callId)!;
  }

  /** The engine said its last word (or the grace ran out on the client). */
  finishCall(callId: string, userId: string): CallRow | LiveError {
    const row = this.owned(callId, userId);
    if (isLiveError(row)) return row;
    if (row.status === 'closing') {
      this.db.prepare("UPDATE live_calls SET status = 'closed', closed_at = ?, closing_deadline = NULL WHERE id = ?").run(this.now(), callId);
    }
    return this.call(callId)!;
  }

  // ── Turns ─────────────────────────────────────────────────────────────

  /**
   * A finalized turn. While the call is open a user turn can back a proposal;
   * while a hung-up call is closing it only reaches the journal (a restriction
   * said after "hang up" is kept, never acted upon); an abandoned or closed
   * call takes nothing.
   */
  addTurn(callId: string, userId: string, turn: { turnId: string; role: 'user' | 'assistant'; text: string }): { journalOnly: boolean; replayed: boolean } | LiveError {
    const row = this.owned(callId, userId);
    if (isLiveError(row)) return row;
    if (row.status === 'closed') return fail('live_call_closed', 409);
    const journalOnly = row.status === 'closing';
    return this.tx(() => {
      const inserted = this.db.prepare(
        'INSERT OR IGNORE INTO live_messages (thread_id, call_id, turn_id, role, text, journal_only, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(row.thread_id, callId, turn.turnId, turn.role, turn.text, journalOnly ? 1 : 0, this.now());
      if (inserted.changes === 0) return { journalOnly, replayed: true };
      if (turn.role === 'user' && !journalOnly) {
        this.db.prepare('INSERT OR IGNORE INTO live_turns (call_id, turn_id) VALUES (?, ?)').run(callId, turn.turnId);
      }
      return { journalOnly, replayed: false };
    });
  }

  /**
   * Erases words of the person that were not meant for Timon (it went on
   * standby over them). A turn that already backs a request stays: the
   * request's record needs it.
   */
  forgetTurn(callId: string, userId: string, turnId: string): { forgotten: boolean } | LiveError {
    const row = this.owned(callId, userId);
    if (isLiveError(row)) return row;
    return this.tx(() => {
      const used = this.db.prepare('SELECT consumed_by FROM live_turns WHERE call_id = ? AND turn_id = ?').get(callId, turnId) as { consumed_by: string | null } | undefined;
      if (used?.consumed_by) return { forgotten: false };
      this.db.prepare('DELETE FROM live_turns WHERE call_id = ? AND turn_id = ?').run(callId, turnId);
      const gone = this.db.prepare("DELETE FROM live_messages WHERE call_id = ? AND turn_id = ? AND role = 'user'").run(callId, turnId);
      return { forgotten: gone.changes > 0 };
    });
  }

  // ── Requests and jobs ─────────────────────────────────────────────────

  /**
   * A proposal of work, reserved durably before anything starts. The same
   * proposal key with the same content answers the first reservation again
   * (an engine repeating its event); with other content it is a conflict.
   * The turn must be a finalized user turn of this open call that no other
   * proposal has used: a duplicate never takes the next sentence's words.
   */
  propose(
    callId: string,
    userId: string,
    input: ProposalInput,
    validate: (job: JobInput, project: string) => string | null,
  ): { requestId: string; jobs: JobRow[]; replayed: boolean } | LiveError {
    if (!this.deps.enabled()) return fail('live_disabled', 409);
    const row = this.owned(callId, userId);
    if (isLiveError(row)) return row;
    if (row.status !== 'open') return fail('live_call_not_open', 409);
    const print = fingerprint(input);
    const existing = this.db.prepare('SELECT id, fingerprint FROM live_requests WHERE call_id = ? AND proposal_key = ?')
      .get(callId, input.proposalKey) as { id: string; fingerprint: string } | undefined;
    if (existing) {
      if (existing.fingerprint !== print) return fail('live_proposal_conflict', 409);
      return { requestId: existing.id, jobs: this.jobsOf(existing.id), replayed: true };
    }
    // Before the turn check: a project the account cannot see must not be
    // told apart from one that does not exist, whatever the turn.
    if (!this.deps.canAccess(userId, input.project)) return fail('live_project_not_found', 404);
    const turn = this.db.prepare('SELECT consumed_by FROM live_turns WHERE call_id = ? AND turn_id = ?')
      .get(callId, input.turnId) as { consumed_by: string | null } | undefined;
    if (!turn) return fail('live_turn_unknown', 409);
    if (turn.consumed_by) return fail('live_turn_used', 409, { request: turn.consumed_by });
    const keys = new Set<string>();
    for (const job of input.jobs) {
      if (keys.has(job.key)) return fail('live_job_key_repeated', 400, { job: job.key });
      keys.add(job.key);
      const refusal = validate(job, input.project);
      if (refusal) return fail('live_job_refused', 409, { job: job.key, reason: refusal });
    }
    const now = this.now();
    return this.tx(() => {
      const requestId = `lreq_${randomUUID()}`;
      this.db.prepare(
        'INSERT INTO live_requests (id, thread_id, call_id, user_id, turn_id, proposal_key, fingerprint, project, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(requestId, row.thread_id, callId, userId, input.turnId, input.proposalKey, print, input.project, now);
      this.db.prepare('UPDATE live_turns SET consumed_by = ? WHERE call_id = ? AND turn_id = ?').run(requestId, callId, input.turnId);
      const insert = this.db.prepare(
        `INSERT INTO live_jobs (id, request_id, thread_id, user_id, project, agent, kind, action, source, state, policy, announce_call, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'reserved', ?, ?, ?, ?)`,
      );
      for (const job of input.jobs) {
        insert.run(`ljob_${randomUUID()}`, requestId, row.thread_id, userId, input.project, job.agent, job.kind, job.action, job.source ?? null, job.announce, callId, now, now);
      }
      return { requestId, jobs: this.jobsOf(requestId), replayed: false };
    });
  }

  private jobsOf(requestId: string): JobRow[] {
    return this.db.prepare('SELECT * FROM live_jobs WHERE request_id = ? ORDER BY rowid').all(requestId) as JobRow[];
  }

  job(jobId: string): JobRow | undefined {
    return this.db.prepare('SELECT * FROM live_jobs WHERE id = ?').get(jobId) as JobRow | undefined;
  }

  /** The account's jobs, newest first, without those of projects it can no
   *  longer see: not their name, not their result. */
  jobs(userId: string, limit = 50): JobRow[] {
    const rows = this.db.prepare('SELECT * FROM live_jobs WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?').all(userId, limit) as JobRow[];
    return rows.filter((job) => this.deps.canAccess(userId, job.project));
  }

  /**
   * Takes a reserved job for dispatch. One consumer only: the row moves to
   * `dispatching` before the executor is called, so a second taker, a retry
   * or a restart finds it taken. With Live off, a job not started yet is
   * frozen instead, and switching Live back on does not revive it.
   */
  claim(jobId: string): JobRow | null {
    return this.tx(() => {
      if (!this.deps.enabled()) {
        this.db.prepare("UPDATE live_jobs SET state = 'frozen', updated_at = ? WHERE id = ? AND state = 'reserved'").run(this.now(), jobId);
        return null;
      }
      const res = this.db.prepare("UPDATE live_jobs SET state = 'dispatching', updated_at = ? WHERE id = ? AND state = 'reserved'").run(this.now(), jobId);
      return res.changes === 1 ? this.job(jobId)! : null;
    });
  }

  /** The executor's receipt: the external reference of the started work. */
  started(jobId: string, receipt: string): void {
    this.db.prepare("UPDATE live_jobs SET state = 'running', receipt = ?, updated_at = ? WHERE id = ? AND state IN ('dispatching', 'uncertain')").run(receipt, this.now(), jobId);
  }

  /** The executor failed in a way that says nothing about whether the work
   *  started: never retried automatically, shown as "state to verify". */
  uncertain(jobId: string): void {
    this.db.prepare("UPDATE live_jobs SET state = 'uncertain', updated_at = ? WHERE id = ? AND state = 'dispatching'").run(this.now(), jobId);
  }

  /**
   * After a restart: a job caught between "taken" and "receipt" may have
   * started. It is not taken again; `find` may still recover its receipt. A
   * running job whose work did not survive the restart (`alive` false) can no
   * longer be followed: it becomes "to verify" too, never restarted.
   */
  reconcile(find: (job: JobRow) => string | null, alive: (job: JobRow) => boolean): { recovered: number; uncertain: number } {
    const caught = this.db.prepare("SELECT * FROM live_jobs WHERE state = 'dispatching'").all() as JobRow[];
    let recovered = 0;
    for (const job of caught) {
      const receipt = find(job);
      if (receipt) { this.started(job.id, receipt); recovered += 1; } else this.uncertain(job.id);
    }
    const lost = (this.db.prepare("SELECT * FROM live_jobs WHERE state = 'running'").all() as JobRow[]).filter((job) => !alive(job));
    for (const job of lost) {
      this.db.prepare("UPDATE live_jobs SET state = 'uncertain', updated_at = ? WHERE id = ? AND state = 'running'").run(this.now(), job.id);
    }
    return { recovered, uncertain: caught.length - recovered + lost.length };
  }

  /** Jobs reserved and never taken: a restart hands them over again, since
   *  nothing of them can have started. */
  reservedJobs(): JobRow[] {
    return this.db.prepare("SELECT * FROM live_jobs WHERE state = 'reserved' ORDER BY rowid").all() as JobRow[];
  }

  runningJobs(): JobRow[] {
    return this.db.prepare("SELECT * FROM live_jobs WHERE state = 'running' ORDER BY rowid").all() as JobRow[];
  }

  /**
   * A verdict. The same verdict again for one revision is a duplicate; a
   * different one for the same revision makes the job `to_verify` and
   * silences it; a higher revision is a correction and replaces it. A job
   * stopped on request keeps its written result but is never announced.
   */
  recordResult(jobId: string, result: JobResult): JobRow | LiveError {
    const job = this.job(jobId);
    if (!job) return fail('live_job_not_found', 404);
    return this.tx(() => {
      const now = this.now();
      if (job.verdict_rev !== null && result.rev < job.verdict_rev) return job;
      if (job.verdict_rev !== null && result.rev === job.verdict_rev) {
        if (job.verdict === result.verdict || job.verdict === 'to_verify') return job;
        this.db.prepare("UPDATE live_jobs SET verdict = 'to_verify', announce_state = CASE WHEN announce_state = 'delivered' THEN 'delivered' ELSE 'none' END, updated_at = ? WHERE id = ?").run(now, jobId);
        return this.job(jobId)!;
      }
      const stopped = job.state === 'stopped';
      const announce: AnnounceState = !stopped && job.policy === 'on_failure' && result.verdict === 'failure' ? 'pending' : 'none';
      this.db.prepare(
        `UPDATE live_jobs SET state = CASE WHEN state = 'stopped' THEN 'stopped' ELSE 'done' END,
           verdict = ?, verdict_rev = ?, result = ?, announce_state = ?, updated_at = ? WHERE id = ?`,
      ).run(result.verdict, result.rev, JSON.stringify(result.summary), announce, now, jobId);
      return this.job(jobId)!;
    });
  }

  /** Stops jobs on request. Their pending announcements go with them. */
  stop(userId: string, jobIds: readonly string[]): JobRow[] | LiveError {
    const jobs = jobIds.map((id) => this.job(id));
    if (jobs.some((j) => !j || j.user_id !== userId || !this.deps.canAccess(userId, j.project))) return fail('live_job_not_found', 404);
    this.tx(() => {
      for (const id of jobIds) {
        this.db.prepare(
          "UPDATE live_jobs SET state = CASE WHEN state IN ('done') THEN state ELSE 'stopped' END, announce_state = CASE WHEN announce_state = 'delivered' THEN 'delivered' ELSE 'none' END, updated_at = ? WHERE id = ?",
        ).run(this.now(), id);
      }
    });
    return jobIds.map((id) => this.job(id)!);
  }

  /**
   * Changes what may be said about a job. `announceHere` hands the right to
   * announce to this call (a new call never inherits it from an older one).
   * Changing the rule never starts the job again.
   */
  setPolicy(callId: string, userId: string, jobId: string, policy: AnnouncePolicy, announceHere: boolean): JobRow | LiveError {
    const row = this.owned(callId, userId);
    if (isLiveError(row)) return row;
    if (row.status !== 'open') return fail('live_call_not_open', 409);
    const job = this.job(jobId);
    if (!job || job.user_id !== userId || !this.deps.canAccess(userId, job.project)) return fail('live_job_not_found', 404);
    this.tx(() => {
      const pending = policy === 'on_failure' && job.verdict === 'failure' && job.state !== 'stopped'
        && (job.announce_state === 'none' || job.announce_state === 'pending');
      this.db.prepare(
        `UPDATE live_jobs SET policy = ?, policy_version = policy_version + 1,
           announce_call = CASE WHEN ? THEN ? ELSE announce_call END,
           announce_state = CASE WHEN announce_state IN ('delivered', 'reserved', 'uncertain') THEN announce_state WHEN ? THEN 'pending' ELSE 'none' END,
           updated_at = ? WHERE id = ?`,
      ).run(policy, announceHere ? 1 : 0, callId, pending ? 1 : 0, this.now(), jobId);
    });
    return this.job(jobId)!;
  }

  // ── Announcements ─────────────────────────────────────────────────────

  private expireAnnouncementsOfClosedCalls(callId?: string): void {
    const now = this.now();
    const stale = this.db.prepare(
      `SELECT a.id, a.job_id FROM live_announcements a JOIN live_calls c ON c.id = a.call_id
       WHERE a.state = 'reserved' AND (c.status != 'open' OR a.reserved_at + ? <= ? ${callId ? 'OR a.call_id = ?' : ''})`,
    ).all(...(callId ? [ANNOUNCE_CONFIRM_MS, now, callId] : [ANNOUNCE_CONFIRM_MS, now])) as Array<{ id: string; job_id: string }>;
    for (const a of stale) {
      this.db.prepare("UPDATE live_announcements SET state = 'expired' WHERE id = ?").run(a.id);
      this.db.prepare("UPDATE live_jobs SET announce_state = 'uncertain', updated_at = ? WHERE id = ? AND announce_state = 'reserved'").run(now, a.job_id);
    }
  }

  /**
   * At a pause, the one thing that may be said now, if any. Everything is read
   * again at this moment: Live on, the call open and owned, the person silent
   * and the player free, no other announcement in flight for the thread, the
   * job's rule, the right of THIS call to announce it, and the account's
   * access to the project. The returned facts are handed over once: the
   * announcement is reserved, and stays "uncertain" without a confirmation.
   */
  nextAnnouncement(callId: string, userId: string, moment: { userSpeaking: boolean; playerBusy: boolean }): Announcement | null | LiveError {
    const row = this.owned(callId, userId);
    if (isLiveError(row)) return row;
    if (!this.deps.enabled() || row.status !== 'open') return null;
    if (moment.userSpeaking || moment.playerBusy) return null;
    return this.tx(() => {
      this.expireAnnouncementsOfClosedCalls();
      const inFlight = this.db.prepare("SELECT 1 FROM live_announcements WHERE thread_id = ? AND state = 'reserved'").get(row.thread_id);
      if (inFlight) return null;
      const candidates = this.db.prepare(
        "SELECT * FROM live_jobs WHERE thread_id = ? AND announce_state = 'pending' AND announce_call = ? AND policy = 'on_failure' AND verdict = 'failure' AND state = 'done' ORDER BY updated_at, rowid",
      ).all(row.thread_id, callId) as JobRow[];
      const job = candidates.find((j) => this.deps.canAccess(userId, j.project));
      if (!job) return null;
      const id = `lann_${randomUUID()}`;
      this.db.prepare("INSERT INTO live_announcements (id, job_id, call_id, thread_id, state, reserved_at) VALUES (?, ?, ?, ?, 'reserved', ?)").run(id, job.id, callId, row.thread_id, this.now());
      this.db.prepare("UPDATE live_jobs SET announce_state = 'reserved', updated_at = ? WHERE id = ?").run(this.now(), job.id);
      let summary: Record<string, unknown> = {};
      try { summary = JSON.parse(job.result ?? '{}') as Record<string, unknown>; } catch { /* an unreadable result says nothing */ }
      return { id, jobId: job.id, project: job.project, agent: job.agent, verdict: job.verdict as Verdict, summary };
    });
  }

  /** The player finished the announcement. Proves the sound went out, not
   *  that the person heard it. */
  confirmAnnouncement(callId: string, userId: string, announcementId: string): boolean | LiveError {
    const row = this.owned(callId, userId);
    if (isLiveError(row)) return row;
    return this.tx(() => {
      const ann = this.db.prepare("SELECT job_id FROM live_announcements WHERE id = ? AND call_id = ? AND state = 'reserved'").get(announcementId, callId) as { job_id: string } | undefined;
      if (!ann) return false;
      this.db.prepare("UPDATE live_announcements SET state = 'confirmed' WHERE id = ?").run(announcementId);
      this.db.prepare("UPDATE live_jobs SET announce_state = 'delivered', updated_at = ? WHERE id = ?").run(this.now(), ann.job_id);
      return true;
    });
  }
}
