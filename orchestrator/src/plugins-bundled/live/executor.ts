/**
 * Who does the work a Live request reserved.
 *
 * An executor validates a job before it is reserved, starts it once the
 * ledger handed it over, and reports a structured verdict. It never decides
 * what may be said aloud: the ledger does, from the verdict.
 *
 * The first executor is a read-only inspector standing in for an agent: it
 * reads one file of the project and derives a verdict from it, without a
 * model, a tool or a write. It lets the whole spoken path be tried on a
 * machine with no AI engine, and is shown as simulated wherever its results
 * appear. Its reading is bounded to the project's folder.
 */
import { readFile, readdir, stat } from 'node:fs/promises';
import type { Dirent } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { JobInput, JobResult, JobRow } from './ledger.js';

export type ExecutorReport = (jobId: string, result: JobResult) => void;

export type LiveExecutor = {
  id: string;
  /** Whether everything it runs stays on this machine (strict local mode). */
  local: boolean;
  /** Why the job cannot be accepted, or null. Read before the reservation. */
  validate(job: JobInput, project: string): string | null;
  /** Starts the job and resolves with its receipt. A rejection means the
   *  start may or may not have happened. */
  start(job: JobRow, report: ExecutorReport): Promise<string>;
  /** The receipt of a job caught by a restart, when the executor can prove
   *  it started; null otherwise. */
  find(job: JobRow): string | null;
  /** Whether a running job's work is still under way after a restart. */
  alive(job: JobRow): boolean;
  /** Follows again, after a restart, a running job whose work survived. */
  follow?(job: JobRow, report: ExecutorReport): void;
};

export const INSPECT_KINDS = ['test-report', 'doc-review'] as const;
export type InspectKind = (typeof INSPECT_KINDS)[number];

export type InspectDeps = {
  /** The project's folder, or null when it has none. */
  projectDir: (project: string) => string | null;
  /** Whether the agent belongs to the project. */
  agentInProject: (agent: string, project: string) => boolean;
  /** Delay before the verdict, per kind: lets a demo order the returns. */
  delayMs?: Partial<Record<InspectKind, number>>;
  wait?: (ms: number) => Promise<void>;
};

const SKIPPED_DIRS = new Set(['node_modules', 'dist', 'build', 'target', 'vendor']);
const FIND_DEPTH = 3;
const FIND_LIMIT = 2000;
/** Read on the path relative to the project: `reports/latest.json` is a report. */
const WANTED: Record<InspectKind, (rel: string) => boolean> = {
  'test-report': (p) => /\.json$/i.test(p) && /report|result/i.test(p),
  'doc-review': (p) => /\.md$/i.test(p),
};
/** Doc paths that win over any other markdown file of the project. */
const DOC_FIRST = /guide|readme|doc/i;

/** The file a job without a source reads: the most recent match of its kind
 *  in the project, a few levels deep, skipping hidden, dependency and build
 *  folders. Symbolic links are not followed, so a path never leaves the project. */
export async function findSource(root: string, kind: InspectKind): Promise<string | null> {
  const wanted = WANTED[kind];
  const found: Array<{ path: string; first: boolean; mtime: number }> = [];
  let seen = 0;
  async function walk(dir: string, depth: number): Promise<void> {
    let entries: Dirent[];
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (++seen > FIND_LIMIT) return;
      const path = join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < FIND_DEPTH && !SKIPPED_DIRS.has(e.name) && !e.name.startsWith('.')) await walk(path, depth + 1);
      } else if (e.isFile() && wanted(relative(root, path))) {
        try {
          found.push({ path, first: kind === 'doc-review' && DOC_FIRST.test(relative(root, path)), mtime: (await stat(path)).mtimeMs });
        } catch { /* removed meanwhile */ }
      }
    }
  }
  await walk(root, 0);
  found.sort((a, b) => Number(b.first) - Number(a.first) || b.mtime - a.mtime);
  return found[0]?.path ?? null;
}

function inside(root: string, file: string): boolean {
  const rel = relative(root, file);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

type Failure = { id: string; title: string; expected: unknown; actual: unknown };

/** A test report's verdict. Only a finished run with counts is a verdict: a
 *  run that did not finish, or a file without counts, blocks the check
 *  rather than passing or failing it. Field names are read in English and in
 *  the French of the demonstration fixtures. */
export function readTestReport(raw: string): Pick<JobResult, 'verdict' | 'summary'> {
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { verdict: 'blocked', summary: { reason: 'unreadable' } };
    data = parsed as Record<string, unknown>;
  } catch {
    return { verdict: 'blocked', summary: { reason: 'unreadable' } };
  }
  const pick = (...keys: string[]): unknown => keys.map((k) => data[k]).find((v) => v !== undefined);
  const finished = pick('finished', 'terminee'); // french-ok: demo fixture field
  const total = pick('total');
  const failed = pick('failed', 'echecs'); // french-ok: demo fixture field
  if (finished !== true || typeof total !== 'number' || typeof failed !== 'number') {
    return { verdict: 'blocked', summary: { reason: 'incomplete' } };
  }
  if (failed === 0) return { verdict: 'success', summary: { total, failed } };
  const list = pick('failures', 'tests_en_echec'); // french-ok: demo fixture field
  const failures: Failure[] = Array.isArray(list)
    ? list.slice(0, 5).map((f) => {
      const item = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
      return {
        id: String(item.id ?? ''),
        title: String(item.title ?? item.intitule ?? ''), // french-ok: demo fixture field
        expected: item.expected ?? item.attendu ?? null, // french-ok: demo fixture field
        actual: item.actual ?? item.obtenu ?? null, // french-ok: demo fixture field
      };
    })
    : [];
  return { verdict: 'failure', summary: { total, failed, failures } };
}

/** Phrases a reviewer checks for contradicting outcomes, per language. A
 *  stand-in for a reading agent: it only spots one statement made twice with
 *  opposite outcomes. */
const PROBES: ReadonlyArray<{ subject: RegExp; outcomes: [RegExp, RegExp] }> = [
  { subject: /clos[a-z]*\s+the\s+window/i, outcomes: [/\b(cancel|discard|lose)/i, /\b(keep|save|retain)/i] },
  // french-ok: the demonstration document is in French, the same probe in its words
  { subject: /ferm[a-z]*\s+(directement\s+)?la\s+fen.tre/i, outcomes: [/\bannul/i, /\bconserv/i] }, // french-ok: demo probe
];

export function reviewDocument(raw: string): Pick<JobResult, 'verdict' | 'summary'> {
  const sentences = raw.split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/^[#*\s]+|[*\s]+$/g, '')).filter(Boolean);
  const findings: Array<{ kind: 'contradiction'; first: string; second: string }> = [];
  for (const probe of PROBES) {
    const about = sentences.filter((s) => probe.subject.test(s));
    const a = about.find((s) => probe.outcomes[0].test(s));
    const b = about.find((s) => probe.outcomes[1].test(s));
    if (a && b) findings.push({ kind: 'contradiction', first: a, second: b });
  }
  const sections = raw.split('\n').filter((l) => /^#{1,3}\s/.test(l)).map((l) => l.replace(/^#+\s*/, '').trim());
  return { verdict: 'reviewed', summary: { sections, findings } };
}

export function inspectExecutor(deps: InspectDeps): LiveExecutor {
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((r) => { setTimeout(r, ms); }));
  const delays: Record<InspectKind, number> = { 'doc-review': 800, 'test-report': 2500, ...deps.delayMs };
  const inFlight = new Set<string>();

  function file(job: { source?: string | null }, project: string): string | null {
    const root = deps.projectDir(project);
    if (!root || !job.source) return null;
    const target = resolve(root, job.source);
    return inside(resolve(root), target) ? target : null;
  }

  return {
    id: 'inspect',
    local: true,
    validate(job, project) {
      if (!(INSPECT_KINDS as readonly string[]).includes(job.kind)) return 'unsupported_kind';
      if (!deps.agentInProject(job.agent, project)) return 'agent_not_in_project';
      if (!deps.projectDir(project)) return 'project_has_no_folder';
      // A missing source is accepted: the check looks for one, and reports
      // itself blocked when the project has none.
      if (job.source && !file(job, project)) return 'source_outside_project';
      return null;
    },
    async start(job, report) {
      const receipt = `inspect:${job.id}`;
      inFlight.add(job.id);
      void (async () => {
        await wait(delays[job.kind as InspectKind] ?? 0);
        const root = deps.projectDir(job.project);
        const path = job.source ? file(job, job.project)
          : root ? await findSource(resolve(root), job.kind as InspectKind) : null;
        let raw: string | null = null;
        if (path) { try { raw = await readFile(path, 'utf8'); } catch { raw = null; } }
        const outcome = raw === null
          ? { verdict: 'blocked' as const, summary: { reason: 'missing' } }
          : job.kind === 'test-report' ? readTestReport(raw) : reviewDocument(raw);
        inFlight.delete(job.id);
        report(job.id, { rev: 1, ...outcome });
      })();
      return receipt;
    },
    // Nothing outlives the daemon: a restart loses an inspection in flight,
    // so its start cannot be proven and the job stays to be verified.
    find: () => null,
    alive: (job) => inFlight.has(job.id),
  };
}
