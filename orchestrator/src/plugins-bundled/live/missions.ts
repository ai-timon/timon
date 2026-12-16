/**
 * The executor that hands a Live job to a real agent: one read-only mission
 * per job, started for the account that asked, on the agent the proposal
 * named.
 *
 * Read-only is Timon's own guarantee (`read-only-mission.ts`): the `plan`
 * mode at every turn, no MCP server, no connector, no web tool, no memory of
 * the person; a backend that cannot keep it refuses the job before anything
 * is reserved. It does not depend on what the model decides.
 *
 * The verdict comes from the mission's answer, and only from a structured
 * last line the brief asks for. A turn that ended without it, or a run the
 * agent could not finish, is a blocked check, never a pass: a mission that
 * ended proves nothing about the tests it was asked to read.
 */
import { readTestReport, type ExecutorReport, type LiveExecutor } from './executor.js';
import type { JobResult, JobRow } from './ledger.js';

export const MISSION_KINDS = ['test-report', 'doc-review'] as const;

/** The mark Live puts in a mission's source, to find it again after a restart. */
export const LIVE_JOB_META_KEY = 'live_job';

export type MissionsDeps = {
  /** Starts the read-only mission and returns its id. */
  spawn: (job: JobRow, brief: string) => Promise<string>;
  /** The mission a job started, found by its mark, if any. */
  findByJob: (jobId: string) => string | null;
  /** `running` while the mission may still answer; null when it is gone. */
  status: (missionId: string) => string | null;
  /** The answer of the mission's last finished turn, or null if none yet. */
  reply: (missionId: string, terminal?: string) => string | null;
  /** Calls back when a mission ends a turn or ends; returns the unsubscribe. */
  watch: (listener: (missionId: string, terminal: string | null) => void) => () => void;
  /** Why this agent cannot run a read-only mission, or null. */
  readOnlyRefusal: (agent: string) => string | null;
  agentInProject: (agent: string, project: string) => boolean;
};

export function missionBrief(job: Pick<JobRow, 'kind' | 'action' | 'project' | 'source'>): string {
  const source = job.source ? `Read: ${job.source} (path relative to the project folder).` : 'Find the most recent one in the project folder.';
  const format = job.kind === 'test-report'
    ? 'LIVE_RESULT {"finished":true,"total":<number>,"failed":<number>,"failures":[{"id":"…","title":"…","expected":"…","actual":"…"}]}\n'
      + 'If there is no report, or the run did not finish, write exactly: LIVE_RESULT {"finished":false}'
    : 'LIVE_RESULT {"findings":[{"first":"<sentence>","second":"<sentence it contradicts>"}]}\n'
      + 'With nothing to point out, write exactly: LIVE_RESULT {"findings":[]}';
  return [
    `Timon Live job on project ${job.project}, read only.`,
    job.action,
    source,
    'This mission is read-only: read and analyse only. Change no file, run nothing that writes, publish nothing.',
    'Report what you actually read; never guess a result.',
    'End your answer with exactly one line in this form, valid JSON after the keyword:',
    format,
  ].join('\n');
}

/** The verdict a mission's answer carries, from its last `LIVE_RESULT` line only. */
export function parseMissionResult(kind: string, answer: string | null): Pick<JobResult, 'verdict' | 'summary'> {
  const lines = (answer ?? '').split('\n').map((l) => l.trim()).filter((l) => l.startsWith('LIVE_RESULT '));
  const last = lines.at(-1);
  if (!last) return { verdict: 'blocked', summary: { reason: 'no_verdict' } };
  const json = last.slice('LIVE_RESULT '.length);
  if (kind === 'test-report') {
    const read = readTestReport(json);
    // `incomplete` here means the agent said it could not read a finished run.
    return read.verdict === 'blocked' && (read.summary as { reason?: string }).reason === 'incomplete'
      ? { verdict: 'blocked', summary: { reason: 'missing' } }
      : read;
  }
  try {
    const parsed = JSON.parse(json) as { findings?: unknown };
    if (!Array.isArray(parsed.findings)) return { verdict: 'blocked', summary: { reason: 'unreadable' } };
    const findings = parsed.findings.slice(0, 10).flatMap((f) => {
      const item = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
      return typeof item.first === 'string' && typeof item.second === 'string'
        ? [{ kind: 'contradiction' as const, first: item.first.slice(0, 500), second: item.second.slice(0, 500) }]
        : [];
    });
    return { verdict: 'reviewed', summary: { sections: [], findings } };
  } catch {
    return { verdict: 'blocked', summary: { reason: 'unreadable' } };
  }
}

export function missionsExecutor(deps: MissionsDeps): LiveExecutor & { follow(job: JobRow, report: ExecutorReport): void; close(): void } {
  /** Mission id → the job it serves and how to report it. */
  const followed = new Map<string, { job: JobRow; report: ExecutorReport }>();

  const missionOf = (job: JobRow): string | null => (job.receipt?.startsWith('mission:') ? job.receipt.slice('mission:'.length) : null);

  function settle(missionId: string, terminal: string | null): void {
    const entry = followed.get(missionId);
    if (!entry) return;
    const answer = deps.reply(missionId, terminal ?? undefined);
    if (answer === null) return; // the turn is not over yet
    followed.delete(missionId);
    entry.report(entry.job.id, { rev: 1, ...parseMissionResult(entry.job.kind, answer) });
  }

  const unwatch = deps.watch(settle);

  return {
    id: 'missions',
    // The agent's backend may run anywhere: strict local mode refuses it.
    local: false,
    validate(job, project) {
      if (!(MISSION_KINDS as readonly string[]).includes(job.kind)) return 'unsupported_kind';
      if (!deps.agentInProject(job.agent, project)) return 'agent_not_in_project';
      return deps.readOnlyRefusal(job.agent) ? 'agent_cannot_run_read_only' : null;
    },
    async start(job, report) {
      const missionId = await deps.spawn(job, missionBrief(job));
      followed.set(missionId, { job, report });
      // A very fast turn may have ended before we listened.
      settle(missionId, deps.status(missionId) === 'running' ? null : deps.status(missionId));
      return `mission:${missionId}`;
    },
    find(job) {
      const missionId = deps.findByJob(job.id);
      return missionId ? `mission:${missionId}` : null;
    },
    alive(job) {
      const missionId = missionOf(job);
      return missionId !== null && deps.status(missionId) !== null;
    },
    follow(job, report) {
      const missionId = missionOf(job);
      if (!missionId) return;
      followed.set(missionId, { job, report });
      const status = deps.status(missionId);
      settle(missionId, status === 'running' ? null : status);
    },
    close() { unwatch(); followed.clear(); },
  };
}
